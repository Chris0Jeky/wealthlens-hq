"""Generate the UK median weekly pay dataset from ONS ASHE Table 1.1a and CPI D7BT.

Sources:
    ONS Annual Survey of Hours and Earnings (ASHE) Table 1, "Earnings and hours
    worked, all employees": Table 1.1a, weekly pay, gross, all employees,
    United Kingdom, median. One release per year (the revised release where ONS
    publishes one).
    URL: https://www.ons.gov.uk/employmentandlabourmarket/peopleinwork/
         earningsandworkinghours/datasets/allemployeesashetable1
    ONS CPI INDEX 00: ALL ITEMS, 2015=100, annual average (series D7BT, MM23).
    URL: https://www.ons.gov.uk/economy/inflationandpriceindices/timeseries/d7bt/mm23
    Licence: OGL v3.0

The ASHE workbook layout and asset URL change between releases, so this
pipeline keeps the official extract as an explicit, reviewed table (read from
the workbooks on the access date) and writes the exact CSV/JSON artifacts
consumed by the backend and the static frontend.

The nominal medians are ONS figures. The 2024-prices series is OUR conversion,
not an ONS-published real series: nominal x (CPI D7BT 2024 / CPI D7BT year),
rounded to 0.1 pound.

Series breaks: the series joins separate annual ASHE releases. ONS publishes two
2006 versions; this extract uses the one consistent with the 2007 methodology.
2011 is the release revised on the SOC 2010 basis. From 2021 ONS codes
occupations to SOC 2020. Estimates for 2020 and 2021 include furloughed
employees. ONS says data from 2023 onwards might not be directly comparable
with 2022 and earlier years.

Output:
    projects/wealthlens-dashboard/data/processed/wage_stagnation.csv
    projects/wealthlens-dashboard/frontend/public/data/wage-stagnation.json
    projects/wealthlens-dashboard/frontend/public/data/wage-stagnation-metadata.json
"""

from __future__ import annotations

import json
import logging
from pathlib import Path
from typing import Any

import pandas as pd

logger = logging.getLogger(__name__)

ROOT = Path(__file__).resolve().parents[2]
PROCESSED_DIR = ROOT / "projects" / "wealthlens-dashboard" / "data" / "processed"
STATIC_DATA_DIR = ROOT / "projects" / "wealthlens-dashboard" / "frontend" / "public" / "data"

SOURCE = "ONS Annual Survey of Hours and Earnings (ASHE), Table 1.1a, with CPI index D7BT"
SOURCE_SHORT = "ONS ASHE Table 1.1a, CPI D7BT"
SOURCE_URL = (
    "https://www.ons.gov.uk/employmentandlabourmarket/peopleinwork/"
    "earningsandworkinghours/datasets/allemployeesashetable1"
)
CPI_URL = "https://www.ons.gov.uk/economy/inflationandpriceindices/timeseries/d7bt/mm23"
ACCESS_DATE = "2026-12-22"
PRICE_YEAR = 2024

CSV_OUTPUT = PROCESSED_DIR / "wage_stagnation.csv"
STATIC_OUTPUT = STATIC_DATA_DIR / "wage-stagnation.json"
STATIC_METADATA_OUTPUT = STATIC_DATA_DIR / "wage-stagnation-metadata.json"

# ONS ASHE Table 1.1a, All Employees, UK, median gross weekly pay (pounds, nominal).
ASHE_MEDIAN_WEEKLY_NOMINAL: dict[int, float] = {
    2000: 299.6,
    2001: 312.5,
    2002: 324.8,
    2003: 334.8,
    2004: 345.5,
    2005: 349.1,
    2006: 363.0,
    2007: 376.0,
    2008: 388.8,
    2009: 397.1,
    2010: 403.8,
    2011: 400.0,
    2012: 405.8,
    2013: 415.3,
    2014: 417.9,
    2015: 425.1,
    2016: 438.4,
    2017: 448.5,
    2018: 460.0,
    2019: 479.1,
    2020: 479.1,
    2021: 505.1,
    2022: 533.7,
    2023: 574.9,
    2024: 613.5,
    2025: 641.7,
}

# ONS CPI INDEX 00: ALL ITEMS 2015=100, annual average (D7BT, MM23).
CPI_D7BT_ANNUAL: dict[int, float] = {
    2000: 72.7,
    2001: 73.6,
    2002: 74.5,
    2003: 75.5,
    2004: 76.5,
    2005: 78.1,
    2006: 79.9,
    2007: 81.8,
    2008: 84.7,
    2009: 86.6,
    2010: 89.4,
    2011: 93.4,
    2012: 96.1,
    2013: 98.5,
    2014: 100.0,
    2015: 100.0,
    2016: 100.7,
    2017: 103.4,
    2018: 105.9,
    2019: 107.8,
    2020: 108.7,
    2021: 111.6,
    2022: 121.7,
    2023: 130.5,
    2024: 133.9,
    2025: 138.4,
}


NOTES = (
    "nominal_weekly: ONS ASHE Table 1.1a, weekly pay, gross, All Employees, United Kingdom, median "
    "(pounds). real_weekly: our conversion to 2024 prices, nominal_weekly x CPI D7BT 2024 / CPI "
    "D7BT of the year (ONS CPI index, 2015=100, annual average); ONS does not publish this real "
    "series. All employees, not full-time only. Series breaks: separate annual releases are joined; "
    "ONS publishes two 2006 versions (this extract uses the one consistent with the 2007 "
    "methodology, 363.0; the other gives 364.1); 2011 is the release revised on SOC 2010; from "
    "2021 occupations are coded to SOC 2020; 2020 and 2021 include furloughed employees; ONS says "
    "data from 2023 onwards might not be directly comparable with 2022 and earlier. 2025 is the "
    "revised release; 2026 is provisional and not used. The 1.5% a year line drawn on the chart "
    "is an assumption added by WealthLens, not an ONS figure and not a forecast."
)


def build_dataframe() -> pd.DataFrame:
    """Return nominal median pay, the CPI index and our 2024-prices conversion."""
    rows = []
    for year in sorted(ASHE_MEDIAN_WEEKLY_NOMINAL):
        nominal = ASHE_MEDIAN_WEEKLY_NOMINAL[year]
        cpi = CPI_D7BT_ANNUAL[year]
        real = round(nominal * CPI_D7BT_ANNUAL[PRICE_YEAR] / cpi, 1)
        rows.append(
            {"year": year, "nominal_weekly": nominal, "cpi_d7bt": cpi, "real_weekly": real}
        )
    return pd.DataFrame(rows)


def write_processed_csv(df: pd.DataFrame) -> None:
    """Write the backend CSV artifact."""
    PROCESSED_DIR.mkdir(parents=True, exist_ok=True)
    df.to_csv(CSV_OUTPUT, index=False)
    logger.info("Processed data saved to %s", CSV_OUTPUT)


def write_static_json(df: pd.DataFrame) -> None:
    """Write the static frontend dataset and metadata artifacts."""
    STATIC_DATA_DIR.mkdir(parents=True, exist_ok=True)
    records = df.to_dict(orient="records")

    dataset_payload = {
        "title": "Real Wage Stagnation",
        "description": (
            "UK median gross weekly pay, all employees, nominal and in 2024 prices"
        ),
        "source": SOURCE,
        "source_url": SOURCE_URL,
        "access_date": ACCESS_DATE,
        "data": records,
        "notes": NOTES,
    }
    STATIC_OUTPUT.write_text(_format_dataset_json(dataset_payload), encoding="utf-8")
    logger.info("Static data saved to %s", STATIC_OUTPUT)

    metadata_payload = {
        "slug": "wage-stagnation",
        "title": "Real Wage Stagnation",
        "description": (
            "UK median gross weekly pay, all employees, nominal (ONS ASHE) and in 2024 prices "
            "(our CPI conversion)."
        ),
        "source": SOURCE_SHORT,
        "source_url": SOURCE_URL,
        "category": "Income",
        "last_updated": ACCESS_DATE,
    }
    STATIC_METADATA_OUTPUT.write_text(
        json.dumps(metadata_payload, indent=2, ensure_ascii=False) + "\n",
        encoding="utf-8",
    )
    logger.info("Static metadata saved to %s", STATIC_METADATA_OUTPUT)


def _format_dataset_json(payload: dict[str, Any]) -> str:
    """Format dataset JSON with compact records to match committed artifacts."""
    lines = [
        "{",
        f'  "title": {json.dumps(payload["title"])},',
        f'  "description": {json.dumps(payload["description"])},',
        f'  "source": {json.dumps(payload["source"])},',
        f'  "source_url": {json.dumps(payload["source_url"])},',
        f'  "access_date": {json.dumps(payload["access_date"])},',
        '  "data": [',
    ]
    data = payload["data"]
    for index, record in enumerate(data):
        suffix = "," if index < len(data) - 1 else ""
        lines.append(
            f'    {{ "year": {record["year"]}, "nominal_weekly": {record["nominal_weekly"]}, '
            f'"cpi_d7bt": {record["cpi_d7bt"]}, "real_weekly": {record["real_weekly"]} }}'
            f"{suffix}"
        )
    lines.extend(
        [
            "  ],",
            f'  "notes": {json.dumps(payload["notes"], ensure_ascii=False)}',
            "}",
        ]
    )
    return "\n".join(lines) + "\n"


def main() -> None:
    df = build_dataframe()
    write_processed_csv(df)
    write_static_json(df)
    logger.info("Generated %d wage-stagnation rows.", len(df))


if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO, format="%(levelname)s: %(message)s")
    main()
