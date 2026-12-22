"""Fetch and process UK productivity vs. pay data (the "scissors chart").

Source, productivity:
    ONS series LZVB, "UK Whole Economy: Output per hour worked SA", index
    2024 = 100, annual.
    URL: https://www.ons.gov.uk/employmentandlabourmarket/peopleinwork/
         labourproductivity/timeseries/lzvb/prdy
    Licence: OGL v3.0

Source, pay:
    ONS series KAB9, "AWE: Whole Economy Level (pounds): Seasonally Adjusted
    Total Pay Excluding Arrears", annual. KAB9 starts in 2000, so 2000 is the
    base year (the earlier pay index could not come from KAB9).
    URL: https://www.ons.gov.uk/employmentandlabourmarket/peopleinwork/
         earningsandworkinghours/timeseries/kab9/emp
    Deflator: ONS series L522, "CPIH INDEX 00: ALL ITEMS 2015=100", annual.
    URL: https://www.ons.gov.uk/economy/inflationandpriceindices/
         timeseries/l522/mm23
    Licence: OGL v3.0

Real pay = KAB9 / L522, rebased so that 2000 = 100. The deflation and the
rebasing are WealthLens's calculation, not an ONS-published series.

The pipeline fetches the three annual series live from the ONS time-series
endpoint and keeps the years the page describes (2000 to 2025). The page text
quotes these figures to one decimal place, so the live data is used only when it
is complete and gives the same figures. If a series is unavailable, a year is
missing, or ONS has revised a value, the pipeline uses the committed official
extract below (the annual values read from the same ONS series on 2026-12-22)
and logs which figures moved, so the text and the extract can be updated
together. The sidecar marks the extract ``static_published`` and live data
``live_ons``. There is no illustrative data.

Output: projects/wealthlens-dashboard/data/processed/productivity_pay_gap.csv
Columns: year, productivity_index, pay_index, gap_pct
Both indices are normalised to 100 at the base year (2000). gap_pct is the
productivity index divided by the pay index, minus 1, in percent.
"""

from __future__ import annotations

import json
import logging
from datetime import date
from pathlib import Path

import pandas as pd
import plotly.graph_objects as go
import requests
from _cells import to_finite_float
from chart_html import write_accessible_chart

logger = logging.getLogger(__name__)
REQUEST_TIMEOUT_SECONDS = 60

ROOT = Path(__file__).resolve().parents[2]
DATA_DIR = ROOT / "projects" / "wealthlens-dashboard" / "data"
RAW_DIR = DATA_DIR / "raw"
PROCESSED_DIR = DATA_DIR / "processed"
CHART_DIR = ROOT / "projects" / "wealthlens-dashboard" / "charts"

ACCESS_DATE = date.today().isoformat()

# Base year for index normalisation (both series = 100 in this year). KAB9
# starts in 2000, the first full year of the average weekly earnings series.
BASE_YEAR = 2000
# Last year the page describes. A newer ONS year waits until the text is updated.
LAST_YEAR = 2025

# Access date of the committed official extract below.
STATIC_EXTRACT_ACCESS_DATE = "2026-12-22"

# --- ONS time-series API endpoints ---
# LZVB = Output per hour worked, whole economy, SA (index 2024=100). LZVD, the
# series this pipeline used before, is the annual % change, not an index.
PRODUCTIVITY_URL = (
    "https://www.ons.gov.uk/employmentandlabourmarket/peopleinwork/"
    "labourproductivity/timeseries/lzvb/prdy/data"
)

# KAB9 = Average Weekly Earnings, total pay excluding arrears, whole economy (pounds, SA)
AWE_URL = (
    "https://www.ons.gov.uk/employmentandlabourmarket/peopleinwork/"
    "earningsandworkinghours/timeseries/kab9/emp/data"
)

# L522 = CPIH index (2015=100) for deflating nominal AWE to real terms. L55O,
# used before, is the CPIH annual rate (%), not the index.
CPIH_URL = (
    "https://www.ons.gov.uk/economy/inflationandpriceindices/"
    "timeseries/l522/mm23/data"
)

# Official extract: the annual values of the three ONS series, read from the ONS
# time-series files on STATIC_EXTRACT_ACCESS_DATE (ONS release dates: LZVB
# 2026-11-17, KAB9 2026-12-15, L522 2026-12-16). Used when the live fetch fails.
LZVB_ANNUAL: dict[int, float] = {
    2000: 76.1,
    2001: 77.1,
    2002: 78.6,
    2003: 80.3,
    2004: 81.1,
    2005: 83.2,
    2006: 84.1,
    2007: 86.2,
    2008: 86.4,
    2009: 85.0,
    2010: 88.2,
    2011: 89.7,
    2012: 90.2,
    2013: 90.8,
    2014: 90.8,
    2015: 90.7,
    2016: 91.5,
    2017: 94.5,
    2018: 96.0,
    2019: 96.4,
    2020: 104.1,
    2021: 101.9,
    2022: 101.0,
    2023: 100.1,
    2024: 100.0,
    2025: 102.2,
}

KAB9_ANNUAL: dict[int, float] = {
    2000: 313.0,
    2001: 329.0,
    2002: 339.0,
    2003: 350.0,
    2004: 365.0,
    2005: 382.0,
    2006: 400.0,
    2007: 420.0,
    2008: 434.0,
    2009: 434.0,
    2010: 444.0,
    2011: 455.0,
    2012: 461.0,
    2013: 466.0,
    2014: 471.0,
    2015: 482.0,
    2016: 494.0,
    2017: 505.0,
    2018: 520.0,
    2019: 538.0,
    2020: 547.0,
    2021: 580.0,
    2022: 616.0,
    2023: 659.0,
    2024: 694.0,
    2025: 728.0,
}

L522_ANNUAL: dict[int, float] = {
    2000: 73.4,
    2001: 74.6,
    2002: 75.7,
    2003: 76.7,
    2004: 77.8,
    2005: 79.4,
    2006: 81.4,
    2007: 83.3,
    2008: 86.2,
    2009: 87.9,
    2010: 90.1,
    2011: 93.6,
    2012: 96.0,
    2013: 98.2,
    2014: 99.6,
    2015: 100.0,
    2016: 101.0,
    2017: 103.6,
    2018: 106.0,
    2019: 107.8,
    2020: 108.9,
    2021: 111.6,
    2022: 120.5,
    2023: 128.6,
    2024: 132.9,
    2025: 138.0,
}



def _fetch_ons_timeseries(url: str, label: str) -> pd.DataFrame | None:
    """Fetch an ONS time-series JSON endpoint.

    Returns a DataFrame with columns [date, value] containing annual
    observations, or None if the request fails.
    """
    logger.info("Fetching ONS %s data...", label)
    try:
        resp = requests.get(url, timeout=REQUEST_TIMEOUT_SECONDS)
        resp.raise_for_status()
    except requests.RequestException as exc:
        logger.warning("Failed to fetch %s: %s", label, exc)
        return None

    try:
        data = resp.json()
    except ValueError as exc:
        logger.warning("Invalid JSON from %s endpoint: %s", label, exc)
        return None

    # The ONS JSON response has keys "years", "quarters", "months".
    # We want annual data from "years".
    years_data = data.get("years", [])
    if not years_data:
        logger.warning("No annual data found in %s response.", label)
        return None

    records = []
    for entry in years_data:
        try:
            year = int(entry.get("year", entry.get("date", "")))
        except (ValueError, TypeError):
            continue
        # to_finite_float rejects a blank/NaN/inf value so it can't slip into the
        # index normalisation downstream as a NaN observation.
        value = to_finite_float(entry.get("value", ""))
        if value is None:
            continue
        records.append({"year": year, "value": value})

    if not records:
        logger.warning("Could not parse any annual records from %s.", label)
        return None

    df = pd.DataFrame(records)
    logger.info("Fetched %d annual observations for %s (%d-%d).",
                len(df), label, df["year"].min(), df["year"].max())
    return df


def fetch() -> tuple[pd.DataFrame | None, pd.DataFrame | None, pd.DataFrame | None]:
    """Fetch productivity, AWE, and CPIH time-series from the ONS.

    Returns (productivity_df, awe_df, cpih_df) — any may be None if the
    API is unavailable.
    """
    RAW_DIR.mkdir(parents=True, exist_ok=True)

    prod_df = _fetch_ons_timeseries(PRODUCTIVITY_URL, "productivity (LZVB)")
    awe_df = _fetch_ons_timeseries(AWE_URL, "AWE total pay (KAB9)")
    cpih_df = _fetch_ons_timeseries(CPIH_URL, "CPIH (L522)")

    # Save raw data for reproducibility
    for df, name in [
        (prod_df, "ons_productivity_lzvb.csv"),
        (awe_df, "ons_awe_kab9.csv"),
        (cpih_df, "ons_cpih_l522.csv"),
    ]:
        if df is not None:
            path = RAW_DIR / name
            df.to_csv(path, index=False)
            logger.info("Raw data saved to %s", path)

    return prod_df, awe_df, cpih_df


def _write_sidecar_meta(csv_path: Path, *, is_fallback: bool) -> None:
    """Write a .meta.json sidecar next to the CSV indicating data provenance.

    ``live_ons`` when the three series were fetched live, ``static_published``
    when the committed official extract was used. Either way the figures are
    ONS-published values; the sidecar records the series, base year and date.
    """
    meta_path = csv_path.with_suffix(".meta.json")
    meta = {
        "data_type": "static_published" if is_fallback else "live_ons",
        "generated": date.today().isoformat(),
        "access_date": STATIC_EXTRACT_ACCESS_DATE if is_fallback else ACCESS_DATE,
        "csv_file": csv_path.name,
        "base_year": BASE_YEAR,
        "series": {
            "productivity": "ONS LZVB output per hour worked, whole economy, index 2024=100",
            "pay": "ONS KAB9 AWE total pay excluding arrears, whole economy, SA, pounds",
            "deflator": "ONS L522 CPIH index 2015=100",
        },
        "method": "pay_index = (KAB9 / L522) rebased to 100 in the base year; WealthLens calculation",
    }
    meta_path.write_text(json.dumps(meta, indent=2) + "\n", encoding="utf-8")
    logger.info("Sidecar metadata written to %s", meta_path)


def _static_extract() -> tuple[pd.DataFrame, pd.DataFrame, pd.DataFrame]:
    """Return the committed official annual extract as (prod, awe, cpih) frames."""
    def frame(values: dict[int, float]) -> pd.DataFrame:
        return pd.DataFrame({"year": list(values), "value": list(values.values())})

    return frame(LZVB_ANNUAL), frame(KAB9_ANNUAL), frame(L522_ANNUAL)


def _compute_indices(
    prod_df: pd.DataFrame, awe_df: pd.DataFrame, cpih_df: pd.DataFrame
) -> pd.DataFrame | None:
    """Rebase productivity and CPIH-deflated pay to BASE_YEAR = 100.

    Returns None when the inputs cannot give a valid index (no base-year row or a
    non-positive base value), so the caller can use the official static extract.
    """
    merged = awe_df.merge(cpih_df, on="year", suffixes=("_awe", "_cpih"))

    # Guard against division by zero / NaN in CPIH values
    bad_cpih = (merged["value_cpih"].isna()) | (merged["value_cpih"] <= 0)
    if bad_cpih.any():
        bad_years = merged.loc[bad_cpih, "year"].tolist()
        logger.warning(
            "Dropping %d rows with invalid CPIH values (<=0 or NaN): years %s",
            bad_cpih.sum(),
            bad_years,
        )
        merged = merged[~bad_cpih].copy()

    if merged.empty:
        logger.warning("No valid rows after filtering CPIH.")
        return None

    # Real AWE = nominal AWE / (CPIH / 100)
    merged["real_awe"] = merged["value_awe"] / (merged["value_cpih"] / 100)

    # Merge with productivity
    merged = merged.merge(
        prod_df.rename(columns={"value": "productivity"}),
        on="year",
    )

    base_row = merged[merged["year"] == BASE_YEAR]
    if base_row.empty:
        logger.warning("Base year %d not found in data.", BASE_YEAR)
        return None

    prod_base = float(base_row["productivity"].iloc[0])
    pay_base = float(base_row["real_awe"].iloc[0])

    # Guard against zero base values: would cause division by zero
    if prod_base <= 0 or pay_base <= 0:
        logger.warning(
            "Base year %d has zero/negative values (prod=%.2f, pay=%.2f).",
            BASE_YEAR, prod_base, pay_base,
        )
        return None

    df = pd.DataFrame({
        "year": merged["year"],
        "productivity_index": round(merged["productivity"] / prod_base * 100, 1),
        "pay_index": round(merged["real_awe"] / pay_base * 100, 1),
    })

    # Guard against zero/NaN pay_index before division
    safe_pay = df["pay_index"].replace(0, float("nan"))
    df["gap_pct"] = round(
        (df["productivity_index"] - df["pay_index"]) / safe_pay * 100,
        1,
    )
    df["gap_pct"] = df["gap_pct"].fillna(0.0)

    return df.sort_values("year").reset_index(drop=True)


def _matches_published(df: pd.DataFrame) -> bool:
    """True when live indices cover every published year and equal the page's figures.

    The page quotes the indices to one decimal place, which is how they are stored, so
    any difference would leave the chart and its text saying different things.
    """
    published = _compute_indices(*_static_extract())
    if published is None or df["year"].tolist() != published["year"].tolist():
        logger.warning(
            "Live ONS series do not cover every year from %d to %d.", BASE_YEAR, LAST_YEAR
        )
        return False
    columns = ["productivity_index", "pay_index", "gap_pct"]
    moved = (df[columns] - published[columns]).abs().gt(0.05).any(axis=1)
    if moved.any():
        logger.warning(
            "::warning::ONS revised productivity or pay for %s; the page still shows the "
            "%s figures until its text and extract are updated.",
            df.loc[moved, "year"].tolist(), STATIC_EXTRACT_ACCESS_DATE,
        )
        return False
    return True


def process(
    prod_df: pd.DataFrame | None,
    awe_df: pd.DataFrame | None,
    cpih_df: pd.DataFrame | None,
) -> tuple[pd.DataFrame, bool]:
    """Process ONS series into normalised productivity vs. pay indices.

    If any input is None, cannot be indexed, misses a year or differs from the
    figures the page quotes, the committed official extract is used instead.

    Returns (df, is_fallback) where is_fallback is True when the committed
    official extract was used instead of live ONS data (sidecar data_type
    ``static_published``).
    """
    PROCESSED_DIR.mkdir(parents=True, exist_ok=True)
    out_path = PROCESSED_DIR / "productivity_pay_gap.csv"

    df = None
    if prod_df is not None and awe_df is not None and cpih_df is not None:
        df = _compute_indices(prod_df, awe_df, cpih_df)
        if df is not None:
            df = df[df["year"].between(BASE_YEAR, LAST_YEAR)].reset_index(drop=True)
            if not _matches_published(df):
                df = None
    is_fallback = df is None
    if df is None:
        logger.warning("Using the committed official extract of the ONS series.")
        df = _compute_indices(*_static_extract())
        if df is None:  # the committed extract always has the base year
            raise RuntimeError("Committed official extract cannot be indexed")

    df.to_csv(out_path, index=False)
    _write_sidecar_meta(out_path, is_fallback=is_fallback)
    logger.info("Processed data saved to %s", out_path)
    logger.info("%d rows", len(df))
    return df, is_fallback


def build_chart(df: pd.DataFrame, *, is_fallback: bool = False) -> None:
    """Generate the productivity vs. pay 'scissors chart'."""
    CHART_DIR.mkdir(parents=True, exist_ok=True)

    # is_fallback only changes the provenance label: both modes are ONS figures.
    data_caveat = ""

    fig = go.Figure()

    # Productivity line
    fig.add_trace(go.Scatter(
        x=df["year"],
        y=df["productivity_index"],
        mode="lines",
        name="Output per hour (LZVB)",
        line=dict(color="#1f77b4", width=3),
        hovertemplate="Productivity: %{y:.1f}<br>Year: %{x}<extra></extra>",
    ))

    # Real pay line
    fig.add_trace(go.Scatter(
        x=df["year"],
        y=df["pay_index"],
        mode="lines",
        name="Real average weekly earnings (KAB9 / L522)",
        line=dict(color="#d62728", width=3),
        hovertemplate="Real pay: %{y:.1f}<br>Year: %{x}<extra></extra>",
    ))

    # Shade the gap between the two lines where productivity > pay
    fig.add_trace(go.Scatter(
        x=list(df["year"]) + list(df["year"][::-1]),
        y=list(df["productivity_index"]) + list(df["pay_index"][::-1]),
        fill="toself",
        fillcolor="rgba(31, 119, 180, 0.08)",
        line=dict(width=0),
        showlegend=False,
        hoverinfo="skip",
    ))

    # Add base-year reference line
    fig.add_hline(
        y=100,
        line_dash="dot",
        line_color="#999",
        line_width=1,
        annotation_text=f"Base year ({BASE_YEAR} = 100)",
        annotation_position="bottom right",
        annotation_font_size=10,
        annotation_font_color="#999",
    )

    # Get the latest gap for the annotation
    latest = df.iloc[-1]
    latest_gap = latest["gap_pct"]

    fig.update_layout(
        title=dict(
            text="The UK Productivity-Pay Gap",
            font=dict(size=20),
        ),
        xaxis=dict(
            title="Year",
            tickfont=dict(size=13),
            gridcolor="#e0e0e0",
        ),
        yaxis=dict(
            title=f"Index ({BASE_YEAR} = 100)",
            tickfont=dict(size=13),
            gridcolor="#e0e0e0",
            rangemode="tozero",
        ),
        legend=dict(
            font=dict(size=12),
            yanchor="top",
            y=0.99,
            xanchor="left",
            x=0.01,
            bgcolor="rgba(255,255,255,0.8)",
        ),
        plot_bgcolor="white",
        paper_bgcolor="white",
        font=dict(family="system-ui, -apple-system, sans-serif", color="#1a1a1a"),
        margin=dict(b=160),
        annotations=[
            dict(
                text=(
                    f"Source: ONS output per hour (LZVB) and ONS average weekly earnings (KAB9) "
                    f"deflated by CPIH (L522) - OGL v3.0 - "
                    f"Accessed {STATIC_EXTRACT_ACCESS_DATE if is_fallback else ACCESS_DATE}<br>"
                    f"In {int(latest['year'])}, the productivity index was "
                    f"{latest_gap:.1f}% above the real pay index "
                    f"(both {BASE_YEAR} = 100). Pay index is a WealthLens calculation."
                    f"{data_caveat}"
                ),
                xref="paper", yref="paper",
                x=0, y=-0.28,
                showarrow=False,
                font=dict(size=10, color="#666666"),
            )
        ],
    )

    out_path = CHART_DIR / "productivity_pay_gap.html"
    write_accessible_chart(
        fig,
        out_path,
        title="The UK Productivity-Pay Gap",
        description=(
            "Line chart comparing UK output per hour with real average weekly "
            "earnings since 2000, both indexed to 100 in 2000."
        ),
    )


def main() -> None:
    """Fetch productivity and pay data, process, and generate chart."""
    prod_df, awe_df, cpih_df = fetch()
    df, is_fallback = process(prod_df, awe_df, cpih_df)
    if is_fallback:
        logger.warning(
            "Pipeline used the committed official extract (static_published), "
            "not a live fetch."
        )
    build_chart(df, is_fallback=is_fallback)
    logger.info("Done. Open the chart HTML in a browser to view.")


if __name__ == "__main__":
    logging.basicConfig(
        level=logging.INFO,
        format="%(levelname)s: %(message)s",
    )
    main()
