"""Build the data behind "The year you turned 18" from the ONS affordability workbook.

Source: ONS, House price to workplace-based earnings ratio (Open Government Licence v3.0),
the workbook ``aff1ratioofhousepricetoworkplacebasedearnings.xlsx``. Tables read:

- 1a, 1b, 1c: median house price, median pay and their ratio, for England, Wales,
  England and Wales and the nine English regions.
- 5a, 5b, 5c: the same three for every local authority district.

Unlike the other pipelines this one does not download anything. ONS publishes the workbook
once a year (March), so the next release is one command:

    python automation/data-pipelines/build_home_years_of_pay.py path/to/aff1.xlsx \
        --released 2027-03-25

The published ratio is copied, never recomputed. A year ONS marks ``[x]`` (no data) is
written as ``null`` and stays missing; it is never filled or turned into a zero. Pay that
ONS worked out from weekly pay is bold grey in the workbook; those years are listed in
``weekly``. The script reads that formatting, and stops if it cannot recognise a sheet,
so a changed layout never produces a best guess.

Writes two files into ``frontend/public/data``: ``home-years-of-pay.json`` (countries and
regions, small, bundled into the page) and ``home-years-of-pay-councils.json`` (every
council, fetched only when a visitor opens the council search). Both are whitelisted in
the repository ``.gitignore``. This script is deliberately not in ``run_all.py``.
"""

from __future__ import annotations

import argparse
import json
import math
import re
import sys
from datetime import date
from pathlib import Path
from typing import Any

from openpyxl import load_workbook
from openpyxl.worksheet.worksheet import Worksheet

ROOT = Path(__file__).resolve().parents[2]
OUT_DIR = ROOT / "projects" / "wealthlens-dashboard" / "frontend" / "public" / "data"

REGIONS_FILE = "home-years-of-pay.json"
COUNCILS_FILE = "home-years-of-pay-councils.json"

SOURCE_NAME = "ONS, House price to workplace-based earnings ratio"
SOURCE_URL = (
    "https://www.ons.gov.uk/peoplepopulationandcommunity/housing/datasets/"
    "ratioofhousepricetoworkplacebasedearningslowerquartileandmedian"
)
LICENCE = "Open Government Licence v3.0"
TABLES = "1a, 1b, 1c, 5a, 5b, 5c"

# Cells ONS leaves without a figure. Anything else that is not a number is an error.
MISSING_MARKERS = {"[x]", "[c]", "[z]", "[u]", "[low]", ""}
# ONS: "BOLD, grey formatting means that annualised weekly earnings are used".
GREY = "FFD3D3D3"

# Region sheets: the first two columns are a code and a name. Council sheets: four.
REGION_LEAD = 2
COUNCIL_LEAD = 4

# ONS prints the ratio to two decimal places, so it can be half a hundredth out.
RATIO_SLACK = 0.0051

COUNTRY_CODES = {"K04000001", "E92000001", "W92000004"}


class WorkbookError(ValueError):
    """The workbook is not laid out the way this script reads it."""


Row = dict[str, Any]


def _years(header: list[object], lead: int, sheet: str) -> list[tuple[int, int]]:
    """Return (column index, year) for the year columns, which must run on unbroken."""
    found: list[tuple[int, int]] = []
    for index in range(lead, len(header)):
        match = re.search(r"(\d{4})$", str(header[index] or "").strip())
        if match:
            found.append((index, int(match.group(1))))
    if not found:
        raise WorkbookError(f"Table {sheet}: no year columns in the header row")
    years = [year for _, year in found]
    if years != list(range(years[0], years[0] + len(years))):
        raise WorkbookError(f"Table {sheet}: years are not consecutive: {years}")
    if [i for i, _ in found] != list(range(found[0][0], found[0][0] + len(found))):
        raise WorkbookError(f"Table {sheet}: year columns are not side by side")
    return found


def _number(value: object, where: str) -> float | None:
    """A finite number, None for a cell ONS marks as having no data, else an error."""
    if value is None:
        return None
    if isinstance(value, bool):
        raise WorkbookError(f"{where}: a true/false value where a number belongs")
    if isinstance(value, (int, float)):
        if not math.isfinite(value):
            raise WorkbookError(f"{where}: {value!r} is not a finite number")
        return float(value)
    text = str(value).strip().lower()
    if text in MISSING_MARKERS:
        return None
    raise WorkbookError(f"{where}: cannot read {value!r} as a number or a missing marker")


def _tidy(value: float, digits: int) -> float | int:
    """Strip float noise and keep the published figure: a whole number stays an int.

    A median price can end in .5 (the middle of two sales), so a price is not forced to a
    whole number; anything with more than ``digits`` decimals is a changed layout.
    """
    rounded = round(value, digits)
    if abs(value - rounded) > 1e-6:
        raise WorkbookError(f"{value!r} has more than {digits} decimal places")
    return int(rounded) if rounded == int(rounded) else rounded


def _is_weekly(cell: Any) -> bool:
    """Bold grey: ONS annualised weekly pay instead of using annual pay."""
    font = cell.font
    colour = font.color.rgb if font is not None and font.color is not None else None
    return bool(font is not None and font.b and colour == GREY)


def _read_table(
    ws: Worksheet, lead: int, digits: int, sheet: str
) -> tuple[list[int], dict[str, tuple[list[object], list[float | int | None], list[bool]]]]:
    """Read one table: years, then code -> (the lead cells, the figures, bold-grey flags)."""
    rows = list(ws.iter_rows(min_row=2))
    if not rows:
        raise WorkbookError(f"Table {sheet} is empty")
    header = [cell.value for cell in rows[0]]
    columns = _years(header, lead, sheet)
    code_at = 2 if lead == COUNCIL_LEAD else 0  # the council code follows the region cells
    table: dict[str, tuple[list[object], list[float | int | None], list[bool]]] = {}
    for row in rows[1:]:
        code = row[code_at].value
        if not code:
            continue  # a blank line or a footnote under the table
        code = str(code).strip()
        if code in table:
            raise WorkbookError(f"Table {sheet}: {code} appears twice")
        figures: list[float | int | None] = []
        flags: list[bool] = []
        for index, year in columns:
            cell = row[index]
            number = _number(cell.value, f"Table {sheet}, {code}, {year}")
            figures.append(None if number is None else _tidy(number, digits))
            flags.append(number is not None and _is_weekly(cell))
        table[code] = ([c.value for c in row[:lead]], figures, flags)
    if not table:
        raise WorkbookError(f"Table {sheet} has no rows")
    return [year for _, year in columns], table


def _read_trio(workbook: Any, sheets: tuple[str, str, str], lead: int) -> tuple[list[int], dict[str, Row]]:
    """Read price, pay and ratio tables, and join them by code. All three must agree."""
    for name in sheets:
        if name not in workbook.sheetnames:
            raise WorkbookError(f"The workbook has no sheet {name}")
        # The lower-quartile tables have the same layout, and only their titles say so.
        title = str(workbook[name].cell(row=1, column=1).value or "").lower()
        if "median" not in title or "quartile" in title:
            raise WorkbookError(f"Table {name} is not a table of medians: {title!r}")
    price_years, prices = _read_table(workbook[sheets[0]], lead, 2, sheets[0])
    pay_years, pays = _read_table(workbook[sheets[1]], lead, 2, sheets[1])
    ratio_years, ratios = _read_table(workbook[sheets[2]], lead, 2, sheets[2])
    if not (price_years == pay_years == ratio_years):
        raise WorkbookError(f"Tables {', '.join(sheets)} cover different years")
    if not (prices.keys() == pays.keys() == ratios.keys()):
        raise WorkbookError(f"Tables {', '.join(sheets)} list different places")
    places: dict[str, Row] = {}
    for code, (lead_cells, ratio, _flags) in ratios.items():
        weekly_flags = pays[code][2]
        # Prove the three belong together: price over pay has to give the ratio ONS printed,
        # to its two decimal places.
        for year, price, pay, printed in zip(ratio_years, prices[code][1], pays[code][1], ratio, strict=True):
            if price is None or pay is None or printed is None:
                continue
            if pay <= 0 or abs(price / pay - printed) > RATIO_SLACK:
                raise WorkbookError(
                    f"Tables {', '.join(sheets)}, {code}, {year}: {price} over {pay} is not the ratio {printed}"
                )
        places[code] = {
            "code": code,
            "lead": lead_cells,
            "price": prices[code][1],
            "pay": pays[code][1],
            "ratio": ratio,
            "weekly": [year for year, flag in zip(ratio_years, weekly_flags, strict=True) if flag],
        }
    return ratio_years, places


def _kind(code: str) -> str:
    if code == "K04000001":
        return "combined"
    return "country" if code in COUNTRY_CODES else "region"


def build(workbook_path: Path, released: str, accessed: str) -> tuple[dict[str, Any], dict[str, Any]]:
    """Return the regions document and the councils document."""
    workbook = load_workbook(workbook_path, data_only=True)
    years, regions = _read_trio(workbook, ("1a", "1b", "1c"), REGION_LEAD)
    council_years, councils = _read_trio(workbook, ("5a", "5b", "5c"), COUNCIL_LEAD)
    if years != council_years:
        raise WorkbookError("Region and council tables cover different years")

    source = {
        "name": SOURCE_NAME,
        "url": SOURCE_URL,
        "tables": TABLES,
        "released": released,
        "accessed": accessed,
        "licence": LICENCE,
    }
    places = [
        {
            "code": row["code"],
            "name": str(row["lead"][1]).strip(),
            "kind": _kind(row["code"]),
            "price": row["price"],
            "pay": row["pay"],
            "ratio": row["ratio"],
            "weekly": row["weekly"],
        }
        for row in regions.values()
    ]
    if not any(p["code"] == "E92000001" for p in places):
        raise WorkbookError("Table 1c has no row for England (E92000001)")

    region_codes = {p["code"] for p in places}
    council_rows = []
    for row in councils.values():
        region = str(row["lead"][0]).strip()
        if region not in region_codes:
            raise WorkbookError(f"{row['code']}: its region {region!r} is not in Table 1c")
        council_rows.append(
            {
                "code": row["code"],
                "name": str(row["lead"][3]).strip(),
                "region": region,
                "price": row["price"],
                "pay": row["pay"],
                "ratio": row["ratio"],
                "weekly": row["weekly"],
            }
        )
    names = [c["name"] for c in council_rows]
    if len(set(names)) != len(names):
        raise WorkbookError("Two councils share a name")

    regions_doc = {"source": source, "years": years, "places": places}
    councils_doc = {"years": years, "councils": council_rows}
    return regions_doc, councils_doc


def write(out_dir: Path, regions_doc: dict[str, Any], councils_doc: dict[str, Any]) -> list[Path]:
    """Write both files compactly. Nothing is written unless both documents are whole."""
    out_dir.mkdir(parents=True, exist_ok=True)
    written = []
    for name, document in ((REGIONS_FILE, regions_doc), (COUNCILS_FILE, councils_doc)):
        path = out_dir / name
        path.write_text(
            json.dumps(document, separators=(",", ":"), ensure_ascii=False) + "\n",
            encoding="utf-8",
        )
        written.append(path)
    return written


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__.split("\n", 1)[0])
    parser.add_argument("workbook", type=Path, help="the ONS .xlsx file")
    parser.add_argument("--released", required=True, help="ONS release date, YYYY-MM-DD")
    parser.add_argument("--accessed", default=date.today().isoformat(), help="date read")
    parser.add_argument("--out-dir", type=Path, default=OUT_DIR)
    args = parser.parse_args(argv)
    try:
        regions_doc, councils_doc = build(args.workbook, args.released, args.accessed)
    except WorkbookError as error:
        print(f"Refusing to write: {error}", file=sys.stderr)
        return 1
    for path in write(args.out_dir, regions_doc, councils_doc):
        print(f"Wrote {path} ({path.stat().st_size:,} bytes)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
