"""Fetch ONS Gross Disposable Household Income (GDHI) per head by region.

Source: ONS Regional Gross Disposable Household Income (OGL v3.0)
Dataset: GDHI per head at current prices, all ITL regions.
Edition: 1997 to 2024.
URL: https://www.ons.gov.uk/economy/regionalaccounts/grossdisposablehouseholdincome/datasets/regionalgrossdisposablehouseholdincomegdhi
Accessed: 2026-12-22

Note: GDHI is income after taxes and benefits — the amount households
have available for spending or saving.  Per-head figures divide total
GDHI by the resident population of each region.  The ONS publishes at
ITL1 (nations/regions), ITL2 (counties/groups), and ITL3 (local
authority groups).  This pipeline publishes a readable selection of the
most recent year: the UK average, the 12 ITL1 nations and regions, and the
highest and lowest ITL3 areas, to show the range of regional inequality.
ITL2 rows and the England aggregate are left out.  The fallback dataset
holds the same published 2024 values.
"""

from __future__ import annotations

import logging
import re
import zipfile
from datetime import date
from pathlib import Path

import pandas as pd
import plotly.graph_objects as go
import requests
from _cells import is_present, to_finite_float
from chart_html import write_accessible_chart

logger = logging.getLogger(__name__)
REQUEST_TIMEOUT_SECONDS = 90

try:
    from openpyxl.utils.exceptions import InvalidFileException
except ImportError:  # pragma: no cover
    InvalidFileException = type("InvalidFileException", (OSError,), {})  # type: ignore[assignment,misc]

ROOT = Path(__file__).resolve().parents[2]
DATA_DIR = ROOT / "projects" / "wealthlens-dashboard" / "data"
RAW_DIR = DATA_DIR / "raw"
PROCESSED_DIR = DATA_DIR / "processed"
CHART_DIR = ROOT / "projects" / "wealthlens-dashboard" / "charts"

# Primary URL: latest ONS Regional GDHI XLSX (1997 to 2024 edition).
XLSX_URL = (
    "https://www.ons.gov.uk/file?uri=/economy/regionalaccounts/"
    "grossdisposablehouseholdincome/datasets/"
    "regionalgrossdisposablehouseholdincomegdhi/"
    "1997to2024/"
    "regionalgrossdisposablehouseholdincomeallitlregions2024.xlsx"
)

# Fallback URL: the same file at its "current" address. Never an older edition: the
# page text names the year, so older data under it would be wrong.
XLSX_FALLBACK_URL = (
    "https://www.ons.gov.uk/file?uri=/economy/regionalaccounts/"
    "grossdisposablehouseholdincome/datasets/"
    "regionalgrossdisposablehouseholdincomegdhi/"
    "current/"
    "regionalgrossdisposablehouseholdincomeallitlregions2024.xlsx"
)

ACCESS_DATE = date.today().isoformat()

# Note markers ONS adds to a year heading, such as "[p]" or "(provisional)".
_NOTE_MARKER = re.compile(r"\([^)]*\)|\[[^\]]*\]")

# ONS level labels in the "ITL" column of the 2023 edition tables.
ITL_LEVELS = frozenset({"UK", "ITL1", "ITL2", "ITL3"})
# How many of the highest and of the lowest ITL3 areas go into the published selection.
EXTREME_ITL3_COUNT = 5


def fetch() -> Path | None:
    """Download the ONS Regional GDHI XLSX.

    Tries the primary URL first, then the fallback.  Returns the path
    to the downloaded file, or None if both URLs fail (the pipeline
    will then use the saved ONS 2024 values).
    """
    RAW_DIR.mkdir(parents=True, exist_ok=True)
    out_path = RAW_DIR / "ons_gdhi_by_region.xlsx"

    urls = [
        ("primary", XLSX_URL),
        ("fallback", XLSX_FALLBACK_URL),
    ]

    for label, url in urls:
        logger.info("Downloading ONS GDHI data (%s URL)...", label)
        try:
            resp = requests.get(url, timeout=REQUEST_TIMEOUT_SECONDS)
            resp.raise_for_status()
        except requests.RequestException as exc:
            logger.warning("%s download failed: %s", label.capitalize(), exc)
            continue

        try:
            out_path.write_bytes(resp.content)
        except OSError as exc:
            logger.warning("Could not write file (%s: %s)", type(exc).__name__, exc)
            continue

        logger.info("Saved to %s (%d KB)", out_path, len(resp.content) // 1024)
        return out_path

    logger.error(
        "Both primary and fallback ONS GDHI download URLs failed. "
        "The ONS may have reorganised their download paths. "
        "Check: https://www.ons.gov.uk/economy/regionalaccounts/"
        "grossdisposablehouseholdincome/datasets/"
        "regionalgrossdisposablehouseholdincomegdhi — "
        "Falling back to the saved ONS 2024 values."
    )
    return None


def process(xlsx_path: Path | None) -> tuple[pd.DataFrame, bool]:
    """Extract GDHI per head by region from the XLSX.

    The ONS GDHI workbook has multiple sheets.  We look for a sheet
    containing "per head" data (typically named something like
    "Table 3" or containing "GDHI per head" in early rows).  The
    layout has region names in column 0-1 and year columns across
    the top.  We extract the most recent year's values.

    If the XLSX cannot be parsed, falls back to the saved official 2024 values.

    Returns:
        A tuple of (DataFrame, is_fallback) where is_fallback is True
        when the saved values were used instead of the live ONS file.
    """
    PROCESSED_DIR.mkdir(parents=True, exist_ok=True)

    if xlsx_path is None:
        logger.info("No XLSX available, using the saved ONS 2024 values.")
        df = _build_fallback_data()
        return _save_and_return(df), True

    try:
        xl = pd.ExcelFile(xlsx_path, engine="openpyxl")
    except (zipfile.BadZipFile, InvalidFileException, ValueError, OSError) as exc:
        logger.warning("Cannot open XLSX (%s: %s)", type(exc).__name__, exc)
        logger.warning("Falling back to the saved ONS 2024 values.")
        df = _build_fallback_data()
        return _save_and_return(df), True

    logger.info("Available sheets: %s", xl.sheet_names)

    # Find the per-head sheet.  ONS naming varies between editions:
    # "Table 3", "GDHI per head", etc.
    target_sheet = _find_per_head_sheet(xl)
    if target_sheet is None:
        logger.warning("Could not find GDHI per-head sheet. Falling back.")
        df = _build_fallback_data()
        return _save_and_return(df), True

    logger.info("Reading sheet: '%s'", target_sheet)
    try:
        df_raw = pd.read_excel(
            xlsx_path, sheet_name=target_sheet, header=None, engine="openpyxl",
        )
    except (zipfile.BadZipFile, InvalidFileException, ValueError, OSError) as exc:
        logger.warning("Cannot read sheet (%s: %s)", type(exc).__name__, exc)
        df = _build_fallback_data()
        return _save_and_return(df), True

    parsed = _parse_gdhi_per_head(df_raw)
    if parsed is None or parsed.empty:
        logger.warning("Could not parse GDHI per-head data. Falling back.")
        df = _build_fallback_data()
        return _save_and_return(df), True

    return _save_and_return(parsed), False


def _save_and_return(df: pd.DataFrame) -> pd.DataFrame:
    """Save the processed DataFrame to CSV and return it."""
    out_path = PROCESSED_DIR / "ons_gdhi_by_region.csv"
    df.to_csv(out_path, index=False)
    logger.info("Processed data saved to %s", out_path)
    logger.info("%d rows across %d regions", len(df), df["region"].nunique())
    return df


def _find_per_head_sheet(xl: pd.ExcelFile) -> str | None:
    """Find the sheet containing GDHI per-head data.

    Strategy:
    1. Look for a sheet named "Table 3" (common in recent editions).
    2. Look for any sheet with "per head" in the name.
    3. Scan the first few rows of each sheet for "per head" text.
    """
    # Direct name match. Sheet names are typed int | str by the pandas stubs, so
    # coerce to str before string ops / returning the declared str | None.
    for raw_name in xl.sheet_names:
        name = str(raw_name)
        stripped = name.strip()
        if stripped == "Table 3":
            return name
        if "per head" in stripped.lower():
            return name

    # Content scan — read first 10 rows of each sheet
    for raw_name in xl.sheet_names:
        name = str(raw_name)
        try:
            df_peek = pd.read_excel(
                xl, sheet_name=name, header=None, nrows=10, engine="openpyxl",
            )
        except (ValueError, TypeError, KeyError, zipfile.BadZipFile, InvalidFileException) as exc:
            logger.debug("Skipping unreadable sheet '%s': %s", name, exc)
            continue

        for i in range(len(df_peek)):
            row_text = " ".join(
                str(v).lower() for v in df_peek.iloc[i].values if pd.notna(v)
            )
            if "per head" in row_text and "gdhi" in row_text:
                return name

    return None


def _parse_gdhi_per_head(df_raw: pd.DataFrame) -> pd.DataFrame | None:
    """Parse GDHI per-head values from the raw sheet.

    Expected layout (varies slightly between editions):
        - A title/header area in the first few rows
        - A row containing year columns (1997, 1998, ..., 2023)
        - Data rows with: ITL code, region name, values per year

    We extract the most recent year's values.  When ITL codes are
    present, we filter to keep only the most granular level (ITL3)
    and discard parent/aggregate rows (ITL1/ITL2/UK total) so the
    chart is not distorted by double-counting.
    """
    # Find the row containing year headers
    year_row = None
    years: list[int] = []
    year_cols: list[int] = []

    for i in range(min(20, len(df_raw))):
        row_years: list[int] = []
        row_year_cols: list[int] = []
        for col_idx in range(len(df_raw.columns)):
            val = df_raw.iloc[i, col_idx]
            try:
                # "2024 [p]" and "2024 (provisional)" are still 2024.
                year = int(float(_NOTE_MARKER.sub("", str(val)).strip()))
                if 1990 <= year <= 2030:
                    row_years.append(year)
                    row_year_cols.append(col_idx)
            except (ValueError, TypeError):
                continue
        # A row with 5+ year values is likely the header
        if len(row_years) >= 5:
            year_row = i
            years = row_years
            year_cols = row_year_cols
            break

    if year_row is None:
        logger.warning("Could not find year header row in GDHI sheet.")
        return None

    logger.info(
        "Found %d years: %d-%d (header at row %d)",
        len(years), min(years), max(years), year_row,
    )

    # Use the most recent year
    latest_year = max(years)
    latest_col = year_cols[years.index(latest_year)]

    # Locate the name / code / level columns from the header row's own labels
    # ("ITL", "ITL code", "Region name").  Guessing the name column by counting
    # text cells picks the ITL level column ("ITL3", "ITL2"), which then becomes
    # the published region name.
    name_col, code_col, level_col = _find_label_columns(df_raw, year_row)
    labelled = name_col is not None
    if name_col is None:
        if any(
            is_present(df_raw.iloc[year_row, c]) and str(df_raw.iloc[year_row, c]).strip()
            for c in range(min(year_cols))
        ):
            logger.warning("GDHI header has labels but no region name column; refusing to guess.")
            return None
        # Older layouts carry no labels at all: fall back to the text-density heuristic.
        name_col = _find_name_column(df_raw, year_row)
        code_col = 0 if name_col > 0 else None
        level_col = None

    records: list[dict[str, object]] = []
    for i in range(year_row + 1, len(df_raw)):
        region = (
            str(df_raw.iloc[i, name_col]).strip()
            if is_present(df_raw.iloc[i, name_col])
            else ""
        )
        if not region or region == "nan" or region.startswith("Source"):
            continue

        # Skip non-numeric / blank (NaN) cells and non-positive values (section
        # headers or footnotes). to_finite_float rejects NaN so a blank cell can't
        # write a NaN GDHI into the published dataset.
        gdhi = to_finite_float(df_raw.iloc[i, latest_col])
        if gdhi is None or gdhi <= 0:
            continue

        itl_code = ""
        if code_col is not None and is_present(df_raw.iloc[i, code_col]):
            itl_code = str(df_raw.iloc[i, code_col]).strip()
        level = ""
        if level_col is not None and is_present(df_raw.iloc[i, level_col]):
            level = str(df_raw.iloc[i, level_col]).strip().upper()
        elif labelled:
            level = _level_from_code(itl_code)

        records.append({
            "region": region,
            "gdhi_per_head": round(gdhi, 0),
            "year": latest_year,
            "itl_code": itl_code,
            "level": level,
        })

    if not records:
        logger.warning("No GDHI per-head records extracted.")
        return None

    df = pd.DataFrame(records)

    # Without a level column, keep only the most granular ITL level by code length.
    has_levels = df["level"].isin(ITL_LEVELS).any()
    df = _select_readable_rows(df) if has_levels else _filter_to_leaf_itl_level(df)

    df = df.drop(columns=["itl_code", "level"])
    df = df.sort_values("gdhi_per_head", ascending=False).reset_index(drop=True)

    logger.info(
        "Extracted %d regions. Highest: %s (%s), Lowest: %s (%s)",
        len(df),
        df.iloc[0]["region"],
        f"£{df.iloc[0]['gdhi_per_head']:,.0f}",
        df.iloc[-1]["region"],
        f"£{df.iloc[-1]['gdhi_per_head']:,.0f}",
    )

    return df


def _find_label_columns(
    df_raw: pd.DataFrame, header_row: int
) -> tuple[int | None, int | None, int | None]:
    """Return (name, code, level) column indexes read from the header labels.

    The 2023 edition header row reads ``ITL | ITL code | Region name | 1997 ...``.
    ``name`` is None when the header carries no "Region name" label.
    """
    name_col = code_col = level_col = None
    for col in range(len(df_raw.columns)):
        cell = df_raw.iloc[header_row, col]
        if not is_present(cell):
            continue
        label = " ".join(_NOTE_MARKER.sub(" ", str(cell)).lower().split())
        if label in ("region name", "region", "area name", "name"):
            name_col = col
        elif label == "itl code":
            code_col = col
        elif label == "itl":
            level_col = col
    return name_col, code_col, level_col


def _level_from_code(itl_code: str) -> str:
    """ITL level read from the code, for a labelled table with no "ITL" column."""
    code = itl_code.upper()
    if code in ("UK", "TL", "K02000001"):
        return "UK"
    if code.startswith("TL") and code != "TLB":  # TLB is the England aggregate
        return {1: "ITL1", 2: "ITL2", 3: "ITL3"}.get(len(code) - 2, "")
    return ""


def _select_readable_rows(df: pd.DataFrame) -> pd.DataFrame:
    """Keep a readable selection from the full ITL table.

    The table holds 238 areas (UK, England, 12 ITL1, 46 ITL2, 182 ITL3).  The chart
    needs a handful: the UK average, the 12 ITL1 nations and regions, and the
    ``EXTREME_ITL3_COUNT`` highest and lowest ITL3 areas.  All values are the
    published ones; nothing is estimated.  ITL2 and the England aggregate are dropped
    (ITL2 mostly repeats its ITL1 or ITL3 neighbour).
    """
    uk = df[df["level"] == "UK"]
    itl1 = df[df["level"] == "ITL1"]
    itl3 = df[df["level"] == "ITL3"].sort_values("gdhi_per_head", ascending=False)
    extremes = pd.concat([itl3.head(EXTREME_ITL3_COUNT), itl3.tail(EXTREME_ITL3_COUNT)])
    picked = pd.concat([uk, itl1, extremes]).drop_duplicates(subset="region")
    logger.info(
        "Selected %d rows: %d UK, %d ITL1, %d ITL3 extremes (of %d ITL3).",
        len(picked), len(uk), len(itl1), len(extremes), len(itl3),
    )
    return picked.copy()


def _filter_to_leaf_itl_level(df: pd.DataFrame) -> pd.DataFrame:
    """Keep only the most granular ITL level, removing parent/aggregate rows.

    ONS ITL codes: 'TL' prefix + 1 letter = ITL1 (e.g. 'TLC'),
    + 2 chars = ITL2 (e.g. 'TLC1'), + 3+ chars = ITL3 (e.g. 'TLC11').
    The UK total row uses code 'TL' or 'K02000001'.

    If no valid ITL codes are found, returns the DataFrame unchanged.
    """
    # Classify each row's ITL level by code length after the 'TL' prefix
    itl_codes = df["itl_code"].str.strip()
    tl_mask = itl_codes.str.upper().str.startswith("TL")

    if tl_mask.sum() < 5:
        # Not enough ITL codes to reliably filter — return as-is
        logger.info("Few ITL codes found (%d); skipping hierarchy filter.", tl_mask.sum())
        return df

    # Compute code length for TL-prefixed rows (length after "TL" prefix)
    suffix_lengths = itl_codes[tl_mask].str.len() - 2  # subtract "TL" prefix
    max_suffix = suffix_lengths.max()

    if max_suffix <= 1:
        # Only ITL1 data available — keep everything
        logger.info("Only ITL1-level data found; keeping all rows.")
        return df

    # Keep rows at the most granular level (longest suffix)
    keep_mask = tl_mask & ((itl_codes.str.len() - 2) == max_suffix)
    # Also keep rows without TL codes (e.g. "United Kingdom" with code
    # "K02000001") only if they are clearly not aggregates — but since
    # we cannot be sure, drop non-TL rows when filtering is active.
    filtered = df[keep_mask].copy()

    logger.info(
        "Filtered from %d to %d rows (keeping ITL level with suffix length %d).",
        len(df), len(filtered), max_suffix,
    )

    return filtered


def _find_name_column(df_raw: pd.DataFrame, year_row: int) -> int:
    """Determine which column contains region names.

    Typically column 1 (after the ITL code in column 0), but we verify
    by checking which of the first few columns has the most non-numeric
    text values in the data rows.
    """
    best_col = 1
    best_count = 0

    for col in range(min(3, len(df_raw.columns))):
        text_count = 0
        for i in range(year_row + 1, min(year_row + 20, len(df_raw))):
            val = df_raw.iloc[i, col]
            if is_present(val):
                s = str(val).strip()
                if s and not s.replace(".", "").replace("-", "").isdigit():
                    text_count += 1
        if text_count > best_count:
            best_count = text_count
            best_col = col

    return best_col


def _build_fallback_data() -> pd.DataFrame:
    """The official 2024 selection, kept here for when the ONS file cannot be read.

    These are the published values, not estimates: the same rows that ``process``
    extracts from the live workbook (UK, the 12 ITL1 areas, and the five highest and
    five lowest ITL3 areas), so a failed download can never publish anything else.

    Source: ONS Regional GDHI, 1997 to 2024, Table 3 (per head, current basic prices).
    URL: https://www.ons.gov.uk/economy/regionalaccounts/grossdisposablehouseholdincome/datasets/regionalgrossdisposablehouseholdincomegdhi
    Accessed: 2026-12-22
    Licence: OGL v3.0
    """
    regions = [
        ("Westminster and City of London", 84292),
        ("Kensington & Chelsea and Hammersmith & Fulham", 80152),
        ("Camden", 72346),
        ("Wandsworth", 49715),
        ("Haringey and Islington", 41415),
        ("London", 36487),
        ("South East", 29577),
        ("East of England", 26795),
        ("United Kingdom", 25965),
        ("South West", 25924),
        ("Scotland", 24283),
        ("East Midlands", 22761),
        ("North West", 22523),
        ("Northern Ireland", 22258),
        ("West Midlands", 22064),
        ("Yorkshire and The Humber", 21913),
        ("Wales", 21469),
        ("North East", 20562),
        ("Kingston upon Hull, City of", 17731),
        ("Blackburn with Darwen", 17707),
        ("Nottingham", 17696),
        ("Sandwell", 17273),
        ("Leicester", 16786),
    ]

    return pd.DataFrame({
        "region": [r[0] for r in regions],
        "gdhi_per_head": [float(r[1]) for r in regions],
        "year": [2024] * len(regions),
    })


def build_chart(df: pd.DataFrame, *, is_fallback: bool = False) -> None:
    """Generate a bar chart of GDHI per head by region, sorted high to low.

    Args:
        df: DataFrame with columns 'region', 'gdhi_per_head', 'year'.
        is_fallback: True when the saved ONS values were used because the
            live file could not be read.  Adds a note to the chart.

    The highest London areas and the lowest areas are highlighted.
    """
    CHART_DIR.mkdir(parents=True, exist_ok=True)

    # Sort highest to lowest
    df_sorted = df.sort_values("gdhi_per_head", ascending=True).copy()

    # Limit to top/bottom regions for readability if there are many
    if len(df_sorted) > 40:
        top = df_sorted.tail(15)
        bottom = df_sorted.head(10)
        df_sorted = pd.concat([bottom, top]).drop_duplicates()
        df_sorted = df_sorted.sort_values("gdhi_per_head", ascending=True)

    # Colour logic: highlight specific regions
    highlight_high = {
        "Westminster", "Kensington and Chelsea, and Hammersmith and Fulham",
        "Camden and City of London",
        # Names as published in the 2023 edition.
        "Westminster and City of London",
        "Kensington & Chelsea and Hammersmith & Fulham",
        "Camden",
    }
    highlight_low = {
        "Blackpool", "Nottingham", "Leicester",
        "Blackburn with Darwen", "Kingston upon Hull, City of", "Sandwell",
    }
    uk_avg = {"United Kingdom"}

    colours = []
    for region in df_sorted["region"]:
        if region in highlight_high:
            colours.append("#d62728")  # Red — extreme wealth
        elif region in highlight_low:
            colours.append("#1f77b4")  # Blue — deprived areas
        elif region in uk_avg:
            colours.append("#2ca02c")  # Green — UK average
        else:
            colours.append("#aec7e8")  # Light blue — other regions

    year = df_sorted["year"].iloc[0]

    fig = go.Figure()

    fig.add_trace(go.Bar(
        x=df_sorted["gdhi_per_head"],
        y=df_sorted["region"],
        orientation="h",
        marker_color=colours,
        text=[f"£{v:,.0f}" for v in df_sorted["gdhi_per_head"]],
        textposition="outside",
        textfont=dict(size=10),
        hovertemplate=(
            "%{y}<br>GDHI per head: £%{x:,.0f}<extra></extra>"
        ),
    ))

    # Find UK average for reference line
    uk_row = df_sorted[df_sorted["region"] == "United Kingdom"]
    uk_avg_val = uk_row["gdhi_per_head"].iloc[0] if not uk_row.empty else None

    shapes = []
    if uk_avg_val is not None:
        shapes.append(dict(
            type="line",
            x0=uk_avg_val, x1=uk_avg_val,
            y0=-0.5, y1=len(df_sorted) - 0.5,
            line=dict(color="#2ca02c", width=2, dash="dash"),
        ))

    data_note = (
        "Saved ONS 2024 values (the live ONS file could not be read). "
        if is_fallback
        else ""
    )

    fig.update_layout(
        title=dict(
            text=(
                "Gross Disposable Household Income per Head "
                f"by Region ({year})"
            ),
            font=dict(size=16),
        ),
        xaxis=dict(
            title="GDHI per head (£, current prices)",
            tickfont=dict(size=12),
            tickprefix="£",
            tickformat=",",
            gridcolor="#e0e0e0",
        ),
        yaxis=dict(
            tickfont=dict(size=10),
            gridcolor="#e0e0e0",
        ),
        plot_bgcolor="white",
        paper_bgcolor="white",
        font=dict(
            family="system-ui, -apple-system, sans-serif",
            color="#1a1a1a",
        ),
        margin=dict(l=280, b=120, r=80),
        showlegend=False,
        shapes=shapes,
        height=max(500, len(df_sorted) * 28),
        annotations=[
            dict(
                text=(
                    f"{data_note}"
                    "Source: ONS Regional Gross Disposable Household "
                    f"Income · OGL v3.0 · Accessed {ACCESS_DATE}"
                    "<br>"
                    "GDHI = income after taxes and benefits. "
                    "Red = highest areas, blue = lowest areas, "
                    "green dashed line = UK average."
                ),
                xref="paper", yref="paper",
                x=0, y=-0.12,
                showarrow=False,
                font=dict(size=10, color="#666666"),
            )
        ],
    )

    out_path = CHART_DIR / "ons_gdhi_by_region.html"
    write_accessible_chart(
        fig,
        out_path,
        title=f"GDHI per Head by Region ({year})",
        description=(
            "Horizontal bar chart showing gross disposable household "
            f"income per head across UK regions in {year}, sorted from "
            "highest to lowest. The highest London "
            "areas are highlighted in red and the lowest areas in blue."
        ),
    )


def main() -> None:
    """Fetch ONS GDHI data, process, and generate chart."""
    xlsx_path = fetch()
    df, is_fallback = process(xlsx_path)
    build_chart(df, is_fallback=is_fallback)
    logger.info("Done. Open the chart HTML in a browser to view.")


if __name__ == "__main__":
    logging.basicConfig(
        level=logging.INFO,
        format="%(levelname)s: %(message)s",
    )
    main()
