"""Regression test: GDHI region names come from the "Region name" column.

The 2023 edition of Table 3 reads ``ITL | ITL code | Region name | 1997 ... 2023``.
The parser guessed the name column by counting text cells, picked the ITL level column
(the first one), and published 238 rows all named "ITL3" / "ITL2" / "ITL1".

The fixture below has the same shape as the real sheet: a title row, a labelled header
row whose last year is a string, a UK row, an England ("Other") row, ITL1, ITL2 and ITL3
rows, and an unpublished ("[u]") cell.
"""

from __future__ import annotations

import sys
from pathlib import Path

import pandas as pd
import pytest

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

import fetch_ons_gdhi

HEADER = ["ITL", "ITL code", "Region name", 2019.0, 2020.0, 2021.0, 2022.0, "2023"]


def _years(latest: object) -> list[object]:
    """Four earlier waves (never read by the parser) then the latest-year cell."""
    return [1.0, 2.0, 3.0, 4.0, latest]


def _sheet(extra_itl3: int = 14) -> pd.DataFrame:
    rows: list[list[object]] = [
        ["Table 3: GDHI per head of population at current basic prices, pounds", *([None] * 7)],
        HEADER,
        ["UK", "UK", "United Kingdom", *_years(24836)],
        ["Other", "TLB", "England", *_years(25425)],
        ["ITL1", "TLC", "North East", *_years(19977)],
        ["ITL2", "TLC3", "Tees Valley", *_years(18500)],
        ["ITL3", "TLC31", "Hartlepool and Stockton-on-Tees", *_years(18400)],
        ["ITL1", "TLI", "London", *_years(35361)],
        ["ITL2", "TLI3", "Inner London - West", *_years(79000)],
        ["ITL3", "TLI31", "Camden", *_years(61657)],
        ["ITL3", "TLI32", "Westminster and City of London", *_years(79555)],
        ["ITL3", "TLN0G", "Unpublished area", *_years("[u]")],
    ]
    for k in range(extra_itl3):
        rows.append(["ITL3", f"TLZ{k:02d}", f"Area {k:02d}", *_years(20000 + 100 * k)])
    return pd.DataFrame(rows)


def test_region_names_are_names_not_itl_levels() -> None:
    df = fetch_ons_gdhi._parse_gdhi_per_head(_sheet())

    assert df is not None
    regions = df["region"].tolist()
    assert not {"ITL1", "ITL2", "ITL3", "UK", "Other"} & set(regions)
    assert len(regions) == len(set(regions)), "no duplicate region names"
    assert "United Kingdom" in regions
    assert {"North East", "London"} <= set(regions)
    assert df["year"].unique().tolist() == [2023]


def test_selection_is_uk_itl1_and_the_extremes_with_real_values() -> None:
    df = fetch_ons_gdhi._parse_gdhi_per_head(_sheet())

    assert df is not None
    by_region = df.set_index("region")["gdhi_per_head"].to_dict()
    assert by_region["United Kingdom"] == 24836.0
    assert by_region["London"] == 35361.0
    assert by_region["Westminster and City of London"] == 79555.0
    # Lowest and highest ITL3 areas are kept, the middle of the table is not.
    assert "Area 00" in by_region and "Area 13" in by_region
    assert "Area 06" not in by_region
    # ITL2, the England aggregate and the unpublished cell are not published.
    assert not {"Tees Valley", "Inner London - West", "England", "Unpublished area"} & set(by_region)
    assert df["gdhi_per_head"].is_monotonic_decreasing


def test_parser_rejects_a_frame_it_cannot_name_rows_in() -> None:
    """No year header at all: None, so process() uses the documented fallback."""
    assert fetch_ons_gdhi._parse_gdhi_per_head(pd.DataFrame([["ITL", "ITL code", "Region name"]])) is None


@pytest.mark.parametrize("bad", ["ITL1", "ITL2", "ITL3"])
def test_old_failure_mode_is_gone(bad: str) -> None:
    """The live bug: every row named after its level."""
    df = fetch_ons_gdhi._parse_gdhi_per_head(_sheet())
    assert df is not None
    assert bad not in df["region"].tolist()


def test_levels_come_from_the_codes_when_the_itl_column_is_missing() -> None:
    """The United Kingdom row must survive a table that drops the level column."""
    with_levels = fetch_ons_gdhi._parse_gdhi_per_head(_sheet())
    sheet = _sheet().drop(columns=0)
    sheet = sheet.set_axis(range(sheet.shape[1]), axis=1)
    without = fetch_ons_gdhi._parse_gdhi_per_head(sheet)

    assert with_levels is not None and without is not None
    pd.testing.assert_frame_equal(with_levels, without)


@pytest.mark.parametrize("heading", ["2023 [p]", "2023 (provisional)", 2023.0])
def test_a_note_on_the_latest_year_does_not_select_the_year_before(heading: str | float) -> None:
    sheet = _sheet()
    sheet.iloc[1, 7] = heading
    df = fetch_ons_gdhi._parse_gdhi_per_head(sheet)
    assert df is not None
    assert set(df["year"]) == {2023}
    assert df.loc[df["region"] == "United Kingdom", "gdhi_per_head"].item() == 24836


def test_a_note_on_the_region_heading_still_finds_the_names() -> None:
    sheet = _sheet()
    sheet.iloc[1, 2] = "Region name [note 1]"
    df = fetch_ons_gdhi._parse_gdhi_per_head(sheet)
    assert df is not None
    assert "United Kingdom" in df["region"].tolist()


def test_a_renamed_region_heading_is_refused_not_guessed() -> None:
    sheet = _sheet()
    sheet.iloc[1, 2] = "Territory"
    assert fetch_ons_gdhi._parse_gdhi_per_head(sheet) is None
