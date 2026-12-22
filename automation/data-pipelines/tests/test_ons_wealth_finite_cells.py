"""Call-site NaN-guard regression test for ``fetch_ons_wealth.process``.

#365 follow-up. ``fetch_ons_wealth`` was named in ``test_pipeline_finite_cells`` as a
``to_finite_float`` call site that was guarded but not yet call-site-tested. This file
closes that gap so a future refactor that reintroduces a bare ``float()`` (which would
let a blank / NaN / inf source cell leak into the published ``ons_wealth_by_decile.csv``)
is caught here rather than in production data.

``process()`` has three ``to_finite_float`` call sites across two parsers:

* ``_parse_decile_data`` value cell (the legacy parser; the col-1 site plus the
  col-2..5 recovery loop). A bad cell with no finite sibling drops the whole decile row.
* ``_parse_table_2_2`` value cell (the primary Jan-2025 parser). A bad cell drops that
  decile, and because the parser demands all 10 deciles it then rejects the partial
  block (returns ``None``) rather than publish a NaN-bearing table.

Discriminating signal (same as ``test_pipeline_finite_cells``): a working
``to_finite_float`` converts a non-finite cell to ``None`` (the row is dropped / the
block rejected), so a published ``inf`` or ``NaN`` can only come from a bare ``float()``
— ``float(float("nan"))`` is ``nan`` and ``float("inf")`` is ``inf``, both of which the
guard rejects.

The legacy parser is exercised end-to-end through ``process()`` (monkeypatching the two
pandas Excel readers and pointing ``PROCESSED_DIR`` at a tmp dir, mirroring
``test_hmrc_finite_cells``); the primary parser is exercised directly on a faithful
Table 2.2 frame because a dropped row there cascades to a ``None`` return that the
``process()`` fallback chain would obscure — with a clean-frame control so the rejection
test cannot pass vacuously.
"""

from __future__ import annotations

import sys
from pathlib import Path

import pandas as pd
import pytest

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

import fetch_ons_wealth


def _has_inf(series: pd.Series) -> bool:
    """True if any entry is +/-infinity — the unmistakable bare-``float()`` signature.

    ``to_finite_float`` converts a non-finite cell to ``None``, so a published ``inf``
    can only come from a bypassed bare ``float()``. ``isin`` matches both ``np.inf`` and
    ``float('inf')`` and is safe on object dtype.
    """
    return bool(series.isin([float("inf"), float("-inf")]).any())


def _has_nonfinite(series: pd.Series) -> bool:
    """True if any entry is NaN/None or +/-inf.

    Safe on the published wealth column, where every surviving row carries a real
    finite value — so any NaN/inf there is a leak, never a legitimate missing value.
    """
    return bool(series.isna().any() or _has_inf(series))


class _FakeExcelFile:
    """Stand-in for ``pd.ExcelFile`` exposing only the ``sheet_names`` ``process`` uses.

    The sheet name is irrelevant here because ``pd.read_excel`` is also stubbed to return
    our raw frame regardless of which sheet ``process`` selects.
    """

    def __init__(self, *_args: object, **_kwargs: object) -> None:
        self.sheet_names = ["Sheet1"]


def _drive_process(
    df_raw: pd.DataFrame, tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> pd.DataFrame:
    """Run ``process()`` against ``df_raw`` with the two pandas Excel readers stubbed."""
    monkeypatch.setattr(fetch_ons_wealth.pd, "ExcelFile", _FakeExcelFile)
    monkeypatch.setattr(fetch_ons_wealth.pd, "read_excel", lambda *_a, **_k: df_raw)
    monkeypatch.setattr(fetch_ons_wealth, "PROCESSED_DIR", tmp_path)
    return fetch_ons_wealth.process(tmp_path / "fake.xlsx")


# --- unrecognised layout: documented fallback, never a guess -----------------


def test_unrecognised_layout_uses_documented_fallback_not_a_guess(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    """A sheet without the Table 2.2 block is never guess-parsed.

    The removed legacy parser read any row under a "decile" header, which on the live
    workbook published two unrelated aggregate rows. Now the documented hard-coded
    Table 2.2 extract is used instead, and nothing non-finite reaches the CSV.
    """
    rows: list[list[object]] = [
        ["Decile", "Total net wealth (£bn)"],
        ["1st (poorest)", 13.9],
        ["2nd", float("nan")],
        ["3rd", "inf"],
        ["5th", 652.0],
    ]
    df = _drive_process(pd.DataFrame(rows), tmp_path, monkeypatch)

    assert df["decile"].tolist() == fetch_ons_wealth._build_fallback_data()["decile"].tolist()
    assert len(df) == 10
    assert not _has_nonfinite(df["total_wealth_bn"])
    published = pd.read_csv(tmp_path / "ons_wealth_by_decile.csv")
    assert len(published) == 10


# --- primary parser (_parse_table_2_2 value cell) ---------------------------


def _table_2_2_frame(decile5_value: object) -> pd.DataFrame:
    """A faithful minimal Table 2.2 block (Jan-2025 layout).

    Col 0 = component label (only on the first block row), col 1 = decile label,
    col 2 = the value (£m, the most-recent-wave / ``last_col`` column). Ten decile rows
    so a clean frame parses; ``decile5_value`` is the cell under test.
    """
    rows: list[list[object]] = [
        ["Total wealth, Great Britain", None, None],  # title (no "aggregate total wealth")
        ["Component", "Decile", "April 2020 to March 2022"],  # header
        ["Aggregate total wealth", "Total Wealth Decile 1 (lowest)", 100000],  # agg_row
        [None, "Total Wealth Decile 2", 200000],
        [None, "Total Wealth Decile 3", 300000],
        [None, "Total Wealth Decile 4", 400000],
        [None, "Total Wealth Decile 5", decile5_value],  # cell under test
        [None, "Total Wealth Decile 6", 600000],
        [None, "Total Wealth Decile 7", 700000],
        [None, "Total Wealth Decile 8", 800000],
        [None, "Total Wealth Decile 9", 900000],
        [None, "Total Wealth Decile 10 (highest)", 1000000],
    ]
    return pd.DataFrame(rows)


def test_primary_parser_publishes_ten_finite_deciles() -> None:
    """Control: a clean Table 2.2 block parses to 10 finite decile rows.

    Pairs with the rejection test below — it proves the fake frame is structurally valid,
    so a ``None`` return there can only be the dropped non-finite cell, not a broken fake.
    """
    result = fetch_ons_wealth._parse_table_2_2(_table_2_2_frame(500000))

    assert result is not None
    assert len(result) == 10
    assert not _has_nonfinite(result["total_wealth_bn"])


def test_primary_parser_rejects_block_with_a_nonfinite_cell() -> None:
    """A blank decile cell is dropped, so the partial block is rejected (not published).

    The decile-5 NaN is rejected at the ``last_col`` ``to_finite_float`` guard, leaving
    only 9 finite deciles; the parser requires all 10 and returns ``None`` so the caller
    falls back rather than publish a NaN-bearing table. A bare ``float(nan)`` would keep
    the row, give 10 records and return a NaN-bearing frame instead of ``None``.
    """
    result = fetch_ons_wealth._parse_table_2_2(_table_2_2_frame(float("nan")))

    assert result is None


# --- regression: stacked component blocks (live workbook shape) --------------


def _stacked_blocks_frame() -> pd.DataFrame:
    """Table 2.2 shaped like the real sheet: component blocks stacked one under another.

    Col 0 carries a component label only on the FIRST row of each block. The first
    decile column is an older wave and the last is the most recent, as in the workbook.
    """
    labels = ["Total Wealth Decile 1 (lowest)"] + [
        f"Total Wealth Decile {n}" for n in range(2, 10)
    ] + ["Total Wealth Decile 10 (highest)"]
    rows: list[list[object]] = [
        ["Table 2.2: Aggregate household total wealth", None, None, None],
        [None, None, None, None],
        [None, None, "July 2006\nto\nJune 2008", "April 2020\nto\nMarch 2022"],
    ]
    total = [-1372, 44294, 115561, 245328, 400064, 571050, 774884, 1053894, 1546515, 3713745]
    latest = [13897, 78424, 195622, 392482, 651950, 955204, 1322966, 1805596, 2628545, 5523204]
    for k, label in enumerate(labels):
        rows.append(
            ["Aggregate total wealth\n(£ millions)" if k == 0 else None, label, total[k], latest[k]]
        )
    # Second block: property wealth, with its own (negative) first deciles.
    for k, label in enumerate(labels):
        rows.append(["Aggregate property wealth (net)" if k == 0 else None, label, -8243 + k, -656 + k])
    return pd.DataFrame(rows)


def test_stacked_blocks_return_only_the_total_wealth_deciles() -> None:
    """The scan stops at the next component label (old code read 12 rows and rejected)."""
    result = fetch_ons_wealth._parse_table_2_2(_stacked_blocks_frame())

    assert result is not None
    assert result["decile"].tolist()[0] == "1st (poorest)"
    assert result["decile"].tolist()[-1] == "10th (richest)"
    assert result["total_wealth_bn"].tolist() == [
        13.9, 78.4, 195.6, 392.5, 652.0, 955.2, 1323.0, 1805.6, 2628.5, 5523.2,
    ]


def test_stacked_blocks_through_process_never_publish_aggregate_rows(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    """End to end: ten deciles in the CSV, no "Aggregate ..." labels (the live bug)."""
    df = _drive_process(_stacked_blocks_frame(), tmp_path, monkeypatch)

    assert len(df) == 10
    assert not df["decile"].str.contains("Aggregate").any()
    assert df["total_wealth_bn"].iloc[-1] == pytest.approx(5523.2)


def test_a_change_column_after_the_last_wave_is_not_read_as_wealth() -> None:
    frame = _stacked_blocks_frame()
    frame[4] = [None, None, "Change since last wave", *range(1000, 1000 + 1000 * (len(frame) - 3), 1000)]
    result = fetch_ons_wealth._parse_table_2_2(frame)

    assert result is not None
    assert result["total_wealth_bn"].iloc[-1] == pytest.approx(5523.2)


def test_a_suppressed_cell_in_the_latest_wave_never_falls_back_to_an_older_wave() -> None:
    frame = _stacked_blocks_frame()
    frame.iloc[3, 3] = "[u]"  # poorest decile, April 2020 to March 2022

    assert fetch_ons_wealth._parse_table_2_2(frame) is None
