"""Regression test: the HMRC "Total" row is a total, never a gain band.

The live 2025 workbook closes each band table with a row labelled "Total" (the older
editions said "All"). ``fetch_hmrc_stats.process`` only recognised "All", so "Total" was
published as a band with a lower bound of 0, doubling the denominator: every share was
halved and the "Total" row itself showed 50%.

The fixture is shaped like sheet ``2_1a_2024-25`` of Table_2_2025_Size_of_gain.ods
(ten note rows, a header, thirteen bands, a Total row), cut to four bands.
"""

from __future__ import annotations

import sys
from pathlib import Path

import pandas as pd
import pytest

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

import fetch_hmrc_stats


class _FakeExcelFile:
    def __init__(self, *_args: object, **_kwargs: object) -> None:
        self.sheet_names = ["Contents", "2_1a_2024-25", "2_1b_2024-25"]


def _raw_frame(total_label: str, total_gains: float = 1000.0) -> pd.DataFrame:
    rows: list[list[object]] = [["note", None, None, None] for _ in range(10)]
    rows.append(
        ["Range of gain (Lower limit £)", "Number of individuals",
         "Amounts of gains for individuals", "Amounts of tax for individuals"]
    )
    rows += [
        ["0", 100, 100, 10],
        ["10,000", 50, 200, 20],
        ["100,000", 10, 300, 30],
        ["1,000,000", 2, 400, 40],
        [total_label, 162, total_gains, 100],
    ]
    return pd.DataFrame(rows)


def _run(frame: pd.DataFrame, tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> pd.DataFrame:
    monkeypatch.setattr(fetch_hmrc_stats.pd, "ExcelFile", _FakeExcelFile)
    monkeypatch.setattr(fetch_hmrc_stats.pd, "read_excel", lambda *_a, **_k: frame)
    monkeypatch.setattr(fetch_hmrc_stats, "PROCESSED_DIR", tmp_path)
    return fetch_hmrc_stats.process({"table2": tmp_path / "fake.ods"})


@pytest.mark.parametrize("label", ["Total", "total", "All", "Total [note 1]"])
def test_total_row_is_not_a_band(
    label: str, tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    df = _run(_raw_frame(label), tmp_path, monkeypatch)

    assert "Total" not in df["gain_band"].tolist()
    assert df["gain_band"].tolist() == ["£0+", "£10,000+", "£100,000+", "£1,000,000+"]
    assert df["share_of_gains_pct"].tolist() == [10.0, 20.0, 30.0, 40.0]
    assert df["share_of_gains_pct"].sum() == pytest.approx(100.0, abs=0.5)


def test_tax_year_is_recorded_from_the_sheet_name(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    df = _run(_raw_frame("Total"), tmp_path, monkeypatch)

    assert set(df["tax_year"]) == {"2024-25"}
    assert pd.read_csv(tmp_path / "hmrc_cgt_concentration.csv")["tax_year"].iloc[0] == "2024-25"


def test_bands_that_do_not_add_up_to_the_total_fail_closed(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    """Moved columns or a stray sub-total must not publish shares that miss 100%."""
    with pytest.raises(SystemExit):
        _run(_raw_frame("Total", total_gains=5000.0), tmp_path, monkeypatch)
    assert not (tmp_path / "hmrc_cgt_concentration.csv").exists()


def test_gains_are_found_by_heading_when_the_columns_swap(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    """Tax must never be published as gains because the two columns changed places."""
    frame = _raw_frame("Total")
    df = _run(frame[[0, 1, 3, 2]].set_axis([0, 1, 2, 3], axis=1), tmp_path, monkeypatch)

    assert df["total_gains_millions"].tolist() == [100.0, 200.0, 300.0, 400.0]


def test_cumulative_shares_use_amounts_and_stop_at_a_suppressed_count(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    frame = _raw_frame("Total")
    frame.iloc[13, 1] = "[c]"  # the £100,000 band's count is suppressed
    df = _run(frame, tmp_path, monkeypatch)

    assert df["cumul_gains_from_top_pct"].tolist() == [100.0, 90.0, 70.0, 40.0]
    assert df["cumul_taxpayers_from_top_pct"].iloc[3] == 1.2  # 2 of 162
    assert df["cumul_taxpayers_from_top_pct"].iloc[:3].isna().all()


def test_no_total_row_and_a_suppressed_count_leaves_taxpayer_shares_unknown(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    frame = _raw_frame("Total").iloc[:-1]
    frame.iloc[13, 1] = "[c]"
    df = _run(frame, tmp_path, monkeypatch)

    assert df["share_of_taxpayers_pct"].isna().all()
    assert df["share_of_gains_pct"].tolist() == [10.0, 20.0, 30.0, 40.0]


def test_a_band_with_blank_gains_is_refused_not_dropped(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    """Dropping the band would keep the gains within tolerance but lose its taxpayers."""
    frame = _raw_frame("Total")
    frame.iloc[11, 2] = None
    frame.iloc[15, 2] = 905
    with pytest.raises(SystemExit):
        _run(frame, tmp_path, monkeypatch)
