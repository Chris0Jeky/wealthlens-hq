"""Which HMRC tables ``fetch_tax_composition`` publishes, and which it refuses.

``_try_parse_live`` reads HMRC ``NS_Table.ods`` (sheet ``Receipts_Annually``): a header
row naming the five taxes, then one row per financial year (labels like
``"2023 to 2024"``). The page describes 2018-19 to 2025-26 and quotes the figures, so:

* a complete, unrevised table is published as live data, without any later part year;
* a blank, ``"nan"``, ``"inf"`` or ``"[x]"`` cell (values a bare ``float()`` could let
  through as NaN or infinity) leaves its year incomplete, and the committed official
  extract is published instead of a table with a hole in it;
* a revised figure also publishes the extract, so the chart cannot contradict the text.

The Excel reader is monkeypatched and ``PROCESSED_DIR`` points at a tmp dir.
"""

from __future__ import annotations

import json
import sys
from pathlib import Path

import pandas as pd
import pytest

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

import fetch_tax_composition as tc

YEARS = [str(rec["year"]) for rec in tc._OFFICIAL_RECEIPTS_M]
_NUMERIC = [
    *tc._TAX_COLUMNS, "work_taxes_bn", "wealth_taxes_bn", "total_selected_bn", "work_pct", "wealth_pct",
]


def _table() -> pd.DataFrame:
    """A ``Receipts_Annually``-shaped sheet: an older year, the published years, a part year."""
    rows: list[list[object]] = [
        ["Tax receipts", None, None, None, None, None],
        ["Year", *tc._TAX_COLUMNS.values()],
        ["2017 to 2018", 180000, 131000, 7800, 5200, 12900],
    ]
    for rec in tc._OFFICIAL_RECEIPTS_M:
        start = int(str(rec["year"])[:4])
        rows.append([f"{start} to {start + 1}", *(rec[k.replace("_bn", "_m")] for k in tc._TAX_COLUMNS)])
    rows.append(["2026 to 2027", 170000, 104000, 2100, 4400, 8000])
    return pd.DataFrame(rows, dtype=object)


def _publish(raw: pd.DataFrame, tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> tuple[pd.DataFrame, str]:
    """Run ``process()`` on a crafted sheet; return the published CSV and its data_type."""
    monkeypatch.setattr(tc.pd, "read_excel", lambda *_a, **_k: raw)
    monkeypatch.setattr(tc, "PROCESSED_DIR", tmp_path)
    tc.process(tmp_path / "fake.ods")
    meta = json.loads((tmp_path / "tax_composition.meta.json").read_text(encoding="utf-8"))
    return pd.read_csv(tmp_path / "tax_composition.csv"), meta["data_type"]


def test_a_complete_table_is_published_live_without_the_part_year(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    df, data_type = _publish(_table(), tmp_path, monkeypatch)
    assert data_type == "live_ons"
    assert df["year"].tolist() == YEARS


@pytest.mark.parametrize("bad", ["inf", "nan", "[x]", "", float("nan")])
@pytest.mark.parametrize(("row", "col"), [(3, 3), (6, 2), (10, 1)])
def test_an_unreadable_cell_publishes_the_extract(
    bad: str | float, row: int, col: int, tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    raw = _table()
    raw.iat[row, col] = bad
    df, data_type = _publish(raw, tmp_path, monkeypatch)
    assert data_type == "static_published"
    assert df["year"].tolist() == YEARS
    assert df[_NUMERIC].notna().all().all()
    assert not df[_NUMERIC].isin([float("inf"), float("-inf")]).any().any()


def test_a_revised_figure_publishes_the_extract(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    raw = _table()
    raw.iat[10, 3] = 24410  # CGT 2025-26; the page quotes 24.3
    df, data_type = _publish(raw, tmp_path, monkeypatch)
    assert data_type == "static_published"
    assert df["cgt_bn"].iloc[-1] == 24.31


def test_the_chart_html_never_shows_a_year_the_page_does_not_describe(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    """The deploy copies this HTML without checking it, so the pipeline has to."""
    monkeypatch.setattr(tc.pd, "read_excel", lambda *_a, **_k: _table())
    monkeypatch.setattr(tc, "PROCESSED_DIR", tmp_path)
    monkeypatch.setattr(tc, "CHART_DIR", tmp_path)
    tc.build_chart(tc.process(tmp_path / "fake.ods"))
    html = (tmp_path / "tax_composition.html").read_text(encoding="utf-8")
    assert "2025-26" in html
    assert "2026-27" not in html


@pytest.mark.parametrize("content", [b"<html>Service unavailable</html>", b"PK\x03\x04 cut short"])
def test_a_download_that_is_not_a_workbook_publishes_the_extract(
    content: bytes, tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    """An error page or a cut-off file must fall back, not stop the publish (real reader, no mock)."""
    monkeypatch.setattr(tc, "PROCESSED_DIR", tmp_path)
    broken = tmp_path / "NS_Table.ods"
    broken.write_bytes(content)
    tc.process(broken)
    meta = json.loads((tmp_path / "tax_composition.meta.json").read_text(encoding="utf-8"))
    assert meta["data_type"] == "static_published"
