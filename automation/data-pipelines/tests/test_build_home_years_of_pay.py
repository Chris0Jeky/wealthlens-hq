"""Tests for build_home_years_of_pay on a tiny workbook made up for the purpose.

The fixture copies the layout of the ONS file: a title row, a header row, then one row per
place; region tables lead with a code and a name, council tables with four cells. Pay that
ONS worked out from weekly pay is bold grey, and a year with no data is ``[x]``.
"""

from __future__ import annotations

import json
import sys
from collections.abc import Sequence
from pathlib import Path

import pytest
from openpyxl import Workbook
from openpyxl.styles import Font

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

import build_home_years_of_pay as build

YEARS = [1997, 1998, 1999]
GREY_BOLD = Font(bold=True, color="FFD3D3D3")


def _sheet(wb: Workbook, name: str, header: Sequence[object], rows: Sequence[Sequence[object]]) -> None:
    ws = wb.create_sheet(name)
    ws.append([f"Table {name} - Median, made up for a test"])
    ws.append(header)
    for row in rows:
        ws.append(row)


def make_workbook(path: Path, *, bad_cell: object = None, drop_year_from_5c: bool = False) -> Path:
    wb = Workbook()
    wb.remove(wb.active)
    region_head = ["Code", "Name", *[f"Year ending Sep {y}" for y in YEARS]]
    region_ratio_head = ["Code", "Name", *[str(y) for y in YEARS]]
    _sheet(
        wb,
        "1a",
        region_head,
        [
            ["E92000001", "England", 60000, 66000.5, 72000],
            ["E12000001", "North East", 46500, 47500, 50000],
        ],
    )
    _sheet(
        wb,
        "1b",
        region_ratio_head,
        [
            ["E92000001", "England", 17000, 18000, 18200],
            ["E12000001", "North East", 15600, 15800, 16300],
        ],
    )
    _sheet(
        wb,
        "1c",
        region_ratio_head,
        [
            ["E92000001", "England", 3.53, 3.67, 3.96],
            ["E12000001", "North East", 2.98, 3.01, 3.07],
        ],
    )
    council_head = ["Country/Region code", "Country/Region name", "Local authority code", "Local authority name"]
    _sheet(
        wb,
        "5a",
        [*council_head, *[f"Year ending Sep {y}" for y in YEARS]],
        [
            ["E12000001", "North East", "E06000001", "Hartlepool", 40000, 42000, 44000],
            ["E12000001", "North East", "E08000037", "Gateshead", "[x]", 45000, 46000],
        ],
    )
    _sheet(
        wb,
        "5b",
        [*council_head, *[str(y) for y in YEARS]],
        [
            ["E12000001", "North East", "E06000001", "Hartlepool", 15000, 15500, 16000],
            ["E12000001", "North East", "E08000037", "Gateshead", "[x]", 15800, 16100],
        ],
    )
    five_c = [
        ["E12000001", "North East", "E06000001", "Hartlepool", 2.67, 2.71, bad_cell or 2.75],
        ["E12000001", "North East", "E08000037", "Gateshead", "[x]", 2.85, 2.86],
    ]
    five_c_head = [*council_head, *[str(y) for y in (YEARS[:-1] if drop_year_from_5c else YEARS)]]
    if drop_year_from_5c:
        five_c = [row[:-1] for row in five_c]
    _sheet(wb, "5c", five_c_head, five_c)
    # Hartlepool 1997 and 1998 pay come from weekly pay; so does Gateshead 1999.
    wb["1b"]["C3"].font = GREY_BOLD
    wb["1b"]["D3"].font = GREY_BOLD
    wb["5b"]["E3"].font = GREY_BOLD
    wb["5b"]["F3"].font = GREY_BOLD
    wb["5b"]["G4"].font = GREY_BOLD
    wb.save(path)
    return path


def test_reads_regions_and_copies_the_published_ratio(tmp_path: Path) -> None:
    regions, _ = build.build(make_workbook(tmp_path / "aff.xlsx"), "2026-03-26", "2026-12-23")
    assert regions["years"] == YEARS
    england, north_east = regions["places"]
    assert (england["code"], england["name"], england["kind"]) == ("E92000001", "England", "country")
    assert north_east["kind"] == "region"
    assert england["ratio"] == [3.53, 3.67, 3.96]
    assert england["pay"] == [17000, 18000, 18200]
    # A median price can end in .5; it is kept, and whole prices stay whole numbers.
    assert england["price"] == [60000, 66000.5, 72000]
    assert regions["source"]["released"] == "2026-03-26"
    assert regions["source"]["licence"] == "Open Government Licence v3.0"


def test_does_not_recompute_the_ratio(tmp_path: Path) -> None:
    # 60,000 / 17,000 is 3.529..., the workbook says 3.53: the workbook wins.
    regions, _ = build.build(make_workbook(tmp_path / "aff.xlsx"), "2026-03-26", "2026-12-23")
    assert regions["places"][0]["ratio"][0] == 3.53


def test_a_missing_year_stays_missing_and_is_never_a_zero(tmp_path: Path) -> None:
    _, councils = build.build(make_workbook(tmp_path / "aff.xlsx"), "2026-03-26", "2026-12-23")
    hartlepool, gateshead = councils["councils"]
    assert gateshead["ratio"] == [None, 2.85, 2.86]
    assert gateshead["price"][0] is None and gateshead["pay"][0] is None
    assert None not in hartlepool["ratio"]
    assert 0 not in gateshead["ratio"] + gateshead["price"] + gateshead["pay"]


def test_reads_the_bold_grey_weekly_pay_years(tmp_path: Path) -> None:
    regions, councils = build.build(make_workbook(tmp_path / "aff.xlsx"), "2026-03-26", "2026-12-23")
    assert regions["places"][0]["weekly"] == [1997, 1998]
    assert regions["places"][1]["weekly"] == []
    hartlepool, gateshead = councils["councils"]
    assert hartlepool["weekly"] == [1997, 1998]
    assert gateshead["weekly"] == [1999]


def test_councils_carry_their_region_code_not_its_name(tmp_path: Path) -> None:
    _, councils = build.build(make_workbook(tmp_path / "aff.xlsx"), "2026-03-26", "2026-12-23")
    assert [(c["code"], c["name"], c["region"]) for c in councils["councils"]] == [
        ("E06000001", "Hartlepool", "E12000001"),
        ("E08000037", "Gateshead", "E12000001"),
    ]


def test_refuses_text_that_is_not_a_number_or_a_missing_marker(tmp_path: Path) -> None:
    path = make_workbook(tmp_path / "aff.xlsx", bad_cell="see note 4")
    with pytest.raises(build.WorkbookError, match=r"E06000001"):
        build.build(path, "2026-03-26", "2026-12-23")


def test_refuses_tables_that_cover_different_years(tmp_path: Path) -> None:
    path = make_workbook(tmp_path / "aff.xlsx", drop_year_from_5c=True)
    with pytest.raises(build.WorkbookError, match="different years"):
        build.build(path, "2026-03-26", "2026-12-23")


def test_refuses_price_and_pay_tables_that_have_swapped_places(tmp_path: Path) -> None:
    path = make_workbook(tmp_path / "aff.xlsx")
    from openpyxl import load_workbook

    wb = load_workbook(path)
    wb["5a"].title, wb["5b"].title = "swap", "5a"
    wb["swap"].title = "5b"
    wb.save(path)
    with pytest.raises(build.WorkbookError, match="is not the ratio"):
        build.build(path, "2026-03-26", "2026-12-23")


def test_refuses_a_ratio_that_is_not_price_over_pay(tmp_path: Path) -> None:
    path = make_workbook(tmp_path / "aff.xlsx", bad_cell=2.31)
    with pytest.raises(build.WorkbookError, match=r"E06000001, 1999: 44000 over 16000 is not the ratio 2\.31"):
        build.build(path, "2026-03-26", "2026-12-23")


@pytest.mark.parametrize("title", ["Table 5c - Lower quartile, not the median", "Table 5c - Ratio", None])
def test_refuses_a_table_whose_title_does_not_say_median(tmp_path: Path, title: str | None) -> None:
    path = make_workbook(tmp_path / "aff.xlsx")
    from openpyxl import load_workbook

    wb = load_workbook(path)
    wb["5c"]["A1"] = title
    wb.save(path)
    with pytest.raises(build.WorkbookError, match="Table 5c is not a table of medians"):
        build.build(path, "2026-03-26", "2026-12-23")


def test_refuses_a_workbook_without_a_sheet(tmp_path: Path) -> None:
    path = make_workbook(tmp_path / "aff.xlsx")
    from openpyxl import load_workbook

    wb = load_workbook(path)
    del wb["5b"]
    wb.save(path)
    with pytest.raises(build.WorkbookError, match="no sheet 5b"):
        build.build(path, "2026-03-26", "2026-12-23")


def test_command_writes_both_files_compactly_and_stops_on_error(
    tmp_path: Path, capsys: pytest.CaptureFixture[str]
) -> None:
    path = make_workbook(tmp_path / "aff.xlsx")
    out = tmp_path / "out"
    code = build.main([str(path), "--released", "2026-03-26", "--accessed", "2026-12-23", "--out-dir", str(out)])
    assert code == 0
    regions = json.loads((out / build.REGIONS_FILE).read_text(encoding="utf-8"))
    councils = json.loads((out / build.COUNCILS_FILE).read_text(encoding="utf-8"))
    assert regions["source"]["accessed"] == "2026-12-23"
    assert len(councils["councils"]) == 2
    text = (out / build.COUNCILS_FILE).read_text(encoding="utf-8")
    assert '": ' not in text and ", " not in text  # no padding after a colon or a comma

    broken = make_workbook(tmp_path / "broken.xlsx", bad_cell="n/a")
    out2 = tmp_path / "out2"
    assert build.main([str(broken), "--released", "2026-03-26", "--out-dir", str(out2)]) == 1
    assert not out2.exists()
    assert "Refusing to write" in capsys.readouterr().err
