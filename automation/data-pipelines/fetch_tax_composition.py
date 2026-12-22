"""Fetch UK tax revenue composition data and generate chart.

Source: HMRC "tax receipts and National Insurance contributions for the UK"
statistics table (``NS_Table.ods``, sheet ``Receipts_Annually``, cash receipts
in pounds million by financial year). OGL v3.0.
https://www.gov.uk/government/statistics/hmrc-tax-and-nics-receipts-for-the-uk

Shows the proportion of five selected taxes from work (Income Tax + NICs) vs
wealth (Capital Gains Tax + Inheritance Tax + Stamp Duty Land Tax). The five do
not include VAT, corporation tax, council tax, fuel duty or other taxes.

Definitions from the HMRC notes: Income Tax is gross of personal tax credits;
Inheritance Tax excludes non-cash elements; Stamp Duty Land Tax excludes SDLT
devolved to Scotland (from April 2015) and Wales (from April 2018), so it covers
England and Northern Ireland.

The pipeline finds the current ``NS_Table.ods`` through the GOV.UK content API
and parses ``Receipts_Annually`` for the years the page describes (2018-19 to
2025-26). The page text quotes these receipts and their shares, so the live table
is used only when it has every year and gives the same figures. Otherwise
the pipeline uses the committed official extract below (read from the 20 November
2026 release on 2026-12-22) and logs which years moved, so the text and the
extract can be updated together. The sidecar marks the extract
``static_published``. There is no illustrative data.
"""

from __future__ import annotations

import json
import logging
import zipfile
from datetime import date
from pathlib import Path

import pandas as pd
import plotly.graph_objects as go
import requests
from _cells import to_finite_float
from chart_html import write_accessible_chart

ROOT = Path(__file__).resolve().parents[2]
DATA_DIR = ROOT / "projects" / "wealthlens-dashboard" / "data"
RAW_DIR = DATA_DIR / "raw"
PROCESSED_DIR = DATA_DIR / "processed"
CHART_DIR = ROOT / "projects" / "wealthlens-dashboard" / "charts"

# GOV.UK content API for the statistics page; the ``NS_Table.ods`` attachment URL
# changes with every release, so it is looked up here rather than hard-coded.
HMRC_PAGE_API = (
    "https://www.gov.uk/api/content/government/statistics/"
    "hmrc-tax-and-nics-receipts-for-the-uk"
)
HMRC_TABLE_NAME = "NS_Table.ods"
RECEIPTS_SHEET = "Receipts_Annually"
FIRST_YEAR = 2018  # first financial year shown on the page (2018-19)
LAST_YEAR = 2025  # last financial year shown (2025-26); a part year is never plotted
STATIC_EXTRACT_ACCESS_DATE = "2026-12-22"
STATIC_EXTRACT_RELEASE = "20 November 2026"

ACCESS_DATE = date.today().isoformat()

logger = logging.getLogger(__name__)
REQUEST_TIMEOUT_SECONDS = 60


# ---------------------------------------------------------------------------
# Official extract (used only when the live download or parse fails)
# ---------------------------------------------------------------------------
# HMRC NS_Table.ods, sheet Receipts_Annually, cash receipts in pounds million,
# columns Income Tax, National Insurance Contributions, Capital Gains Tax,
# Inheritance Tax and Stamp Duty Land Tax, release of 20 November 2026.
_OFFICIAL_RECEIPTS_M: list[dict[str, object]] = [
    {"year": "2018-19", "income_tax_m": 191030, "nics_m": 136850, "cgt_m": 9191, "iht_m": 5359, "sdlt_m": 11942},
    {"year": "2019-20", "income_tax_m": 193243, "nics_m": 142871, "cgt_m": 9826, "iht_m": 5122, "sdlt_m": 11601},
    {"year": "2020-21", "income_tax_m": 193742, "nics_m": 143460, "cgt_m": 11131, "iht_m": 5326, "sdlt_m": 8668},
    {"year": "2021-22", "income_tax_m": 220612, "nics_m": 158043, "cgt_m": 15263, "iht_m": 6054, "sdlt_m": 14098},
    {"year": "2022-23", "income_tax_m": 248358, "nics_m": 177445, "cgt_m": 16929, "iht_m": 7087, "sdlt_m": 15359},
    {"year": "2023-24", "income_tax_m": 275255, "nics_m": 179190, "cgt_m": 14493, "iht_m": 7499, "sdlt_m": 11614},
    {"year": "2024-25", "income_tax_m": 302799, "nics_m": 172518, "cgt_m": 13687, "iht_m": 8249, "sdlt_m": 13883},
    {"year": "2025-26", "income_tax_m": 326932, "nics_m": 200829, "cgt_m": 24310, "iht_m": 8467, "sdlt_m": 15159},
]

_TAX_COLUMNS = {
    "income_tax_bn": "Income Tax",
    "nics_bn": "National Insurance Contributions",
    "cgt_bn": "Capital Gains Tax",
    "iht_bn": "Inheritance Tax",
    "sdlt_bn": "Stamp Duty Land Tax",
}


def fetch() -> Path | None:
    """Download the HMRC receipts table (``NS_Table.ods``) from GOV.UK.

    Returns the path to the downloaded file, or None if the lookup or download
    fails (in which case the pipeline uses the committed official extract).
    """
    RAW_DIR.mkdir(parents=True, exist_ok=True)
    out_path = RAW_DIR / HMRC_TABLE_NAME

    logger.info("Looking up the HMRC receipts table...")
    try:
        page = requests.get(HMRC_PAGE_API, timeout=REQUEST_TIMEOUT_SECONDS)
        page.raise_for_status()
        attachments = page.json().get("details", {}).get("attachments", [])
        url = next(
            (a["url"] for a in attachments if str(a.get("url", "")).endswith(HMRC_TABLE_NAME)),
            None,
        )
        if url is None:
            logger.warning("No %s attachment found on the HMRC page.", HMRC_TABLE_NAME)
            return None
        resp = requests.get(url, timeout=REQUEST_TIMEOUT_SECONDS)
        resp.raise_for_status()
        out_path.write_bytes(resp.content)
        logger.info("Saved to %s (%d KB)", out_path, len(resp.content) // 1024)
        return out_path
    except (requests.RequestException, ValueError, OSError) as exc:
        logger.warning(
            "Could not download HMRC receipts (%s). Using the committed official extract.",
            exc,
        )
        return None


def _try_parse_live(table_path: Path) -> pd.DataFrame | None:
    """Parse annual cash receipts from the HMRC ``NS_Table.ods`` workbook.

    ``Receipts_Annually`` has one row per financial year (labelled like
    "2023 to 2024") and one column per tax. Returns None if the layout is not
    recognised, a year or one of the five taxes is missing, or a figure the page
    quotes has been revised, so the caller uses the
    committed official extract rather than a partial composition.
    """
    try:
        df_raw = pd.read_excel(table_path, sheet_name=RECEIPTS_SHEET, header=None)
    except (ValueError, TypeError, KeyError, OSError, ImportError, zipfile.BadZipFile) as exc:
        logger.warning("Could not read sheet '%s': %s", RECEIPTS_SHEET, exc)
        return None

    # Header row: the one naming every tax column we need.
    header_row = None
    for i in range(min(15, len(df_raw))):
        labels = {str(c).strip() for c in df_raw.iloc[i].tolist()}
        if set(_TAX_COLUMNS.values()) <= labels:
            header_row = i
            break
    if header_row is None:
        logger.warning("Could not locate the tax-name header row in '%s'.", RECEIPTS_SHEET)
        return None
    header_labels = [str(c).strip() for c in df_raw.iloc[header_row].tolist()]
    col_idx = {key: header_labels.index(name) for key, name in _TAX_COLUMNS.items()}

    records = []
    for i in range(header_row + 1, len(df_raw)):
        label = str(df_raw.iloc[i, 0]).strip()
        parts = label.split(" to ")
        if len(parts) != 2 or not (parts[0].isdigit() and parts[1].isdigit()):
            continue
        start = int(parts[0])
        if not FIRST_YEAR <= start <= LAST_YEAR:
            continue
        row_data: dict[str, object] = {"year": f"{start}-{parts[1][2:]}"}
        all_valid = True
        for key, idx in col_idx.items():
            # to_finite_float rejects blank (NaN), "[x]" and non-numeric cells, so an
            # incomplete year is dropped rather than written as a NaN or zero (and the
            # missing year then sends the caller to the official extract).
            value = to_finite_float(df_raw.iloc[i, idx])
            if value is None:
                all_valid = False
                break
            row_data[key] = round(value / 1000, 3)  # pounds million to pounds billion
        if all_valid:
            records.append(row_data)

    df = pd.DataFrame(records)
    if not _matches_published(df):
        return None
    logger.info("Parsed %d years from the live HMRC table.", len(df))
    return df


def _matches_published(df: pd.DataFrame) -> bool:
    """True when the live table has every published year and none of them has been revised."""
    published = _build_from_official_extract()
    if df.empty or df["year"].tolist() != published["year"].tolist():
        logger.warning("The live HMRC table does not have every year from 2018-19 to 2025-26.")
        return False
    columns = list(_TAX_COLUMNS)
    moved = (df[columns] - published[columns]).abs().gt(0.0005).any(axis=1)  # GBP 0.5m
    if moved.any():
        logger.warning(
            "::warning::HMRC revised receipts for %s; the page still shows the %s release "
            "until its text and extract are updated.",
            df.loc[moved, "year"].tolist(), STATIC_EXTRACT_RELEASE,
        )
        return False
    return True


def _build_from_official_extract() -> pd.DataFrame:
    """Build the DataFrame from the committed official extract (pounds billion)."""
    rows = []
    for rec in _OFFICIAL_RECEIPTS_M:
        row: dict[str, object] = {"year": rec["year"]}
        for key in _TAX_COLUMNS:
            row[key] = round(float(rec[key.replace("_bn", "_m")]) / 1000, 3)  # type: ignore[arg-type]
        rows.append(row)
    return pd.DataFrame(rows)


def _write_sidecar_meta(csv_path: Path, *, is_static: bool) -> None:
    """Record provenance next to the CSV: live HMRC table or committed official extract."""
    meta = {
        "data_type": "static_published" if is_static else "live_ons",
        "generated": date.today().isoformat(),
        "access_date": STATIC_EXTRACT_ACCESS_DATE if is_static else ACCESS_DATE,
        "csv_file": csv_path.name,
        "source": "HMRC tax receipts and NIC statistics table NS_Table.ods, sheet Receipts_Annually",
        "measure": "cash receipts, pounds billion (HMRC publishes pounds million)",
        "release": STATIC_EXTRACT_RELEASE if is_static else "latest on GOV.UK",
    }
    csv_path.with_suffix(".meta.json").write_text(json.dumps(meta, indent=2) + "\n", encoding="utf-8")


def process(xlsx_path: Path | None) -> pd.DataFrame:
    """Parse or load tax composition data, compute work vs wealth totals."""
    PROCESSED_DIR.mkdir(parents=True, exist_ok=True)

    # Try the live table first, then the committed official extract
    df: pd.DataFrame | None = None
    data_source = "hmrc_cash_receipts"
    is_static = False

    if xlsx_path is not None:
        df = _try_parse_live(xlsx_path)

    if df is None:
        logger.info(
            "Using the committed official extract (HMRC NS_Table, %s release).", STATIC_EXTRACT_RELEASE
        )
        df = _build_from_official_extract()
        is_static = True

    # Compute derived columns
    df["work_taxes_bn"] = df["income_tax_bn"] + df["nics_bn"]
    df["wealth_taxes_bn"] = df["cgt_bn"] + df["iht_bn"] + df["sdlt_bn"]
    df["total_selected_bn"] = df["work_taxes_bn"] + df["wealth_taxes_bn"]
    safe_total = df["total_selected_bn"].replace(0, pd.NA)
    df["work_pct"] = (df["work_taxes_bn"] / safe_total * 100).round(1)
    df["wealth_pct"] = (df["wealth_taxes_bn"] / safe_total * 100).round(1)
    df["data_source"] = data_source

    out_path = PROCESSED_DIR / "tax_composition.csv"
    df.to_csv(out_path, index=False)
    _write_sidecar_meta(out_path, is_static=is_static)
    logger.info(
        "Processed: %d years, latest work taxes %.1f%%, wealth taxes %.1f%%",
        len(df),
        df["work_pct"].iloc[-1],
        df["wealth_pct"].iloc[-1],
    )

    return df


def build_chart(df: pd.DataFrame) -> None:
    """Generate stacked bar chart of work vs wealth tax proportions."""
    CHART_DIR.mkdir(parents=True, exist_ok=True)

    latest = df.iloc[-1]
    source_label = (
        f"Source: HMRC tax receipts and NICs, cash receipts (NS_Table.ods) · OGL v3.0 · "
        f"Accessed {STATIC_EXTRACT_ACCESS_DATE}"
    )

    fig = go.Figure()

    # Stacked bar: work taxes
    fig.add_trace(go.Bar(
        x=df["year"],
        y=df["work_taxes_bn"],
        name="Work taxes (Income Tax + NICs)",
        marker_color="#1f77b4",
        text=[f"£{v:.0f}bn" for v in df["work_taxes_bn"]],
        textposition="inside",
        textfont=dict(size=11, color="white"),
        hovertemplate=(
            "%{x}<br>"
            "Work taxes: £%{y:.0f}bn (%{customdata[0]:.1f}%)<br>"
            "<extra></extra>"
        ),
        customdata=[[pct] for pct in df["work_pct"]],
    ))

    # Stacked bar: wealth taxes
    fig.add_trace(go.Bar(
        x=df["year"],
        y=df["wealth_taxes_bn"],
        name="Wealth taxes (CGT + IHT + SDLT)",
        marker_color="#d62728",
        text=[f"£{v:.0f}bn" for v in df["wealth_taxes_bn"]],
        textposition="inside",
        textfont=dict(size=11, color="white"),
        hovertemplate=(
            "%{x}<br>"
            "Wealth taxes: £%{y:.0f}bn (%{customdata[0]:.1f}%)<br>"
            "<extra></extra>"
        ),
        customdata=[[pct] for pct in df["wealth_pct"]],
    ))

    fig.update_layout(
        title=dict(
            text=(
                "UK Tax Revenue: Work vs Wealth<br>"
                "<sub>Income Tax + NICs vs Capital Gains Tax + Inheritance Tax + Stamp Duty</sub>"
            ),
            font=dict(size=18),
        ),
        xaxis=dict(
            title="Tax year",
            tickfont=dict(size=12),
            gridcolor="#e0e0e0",
        ),
        yaxis=dict(
            title="Revenue (£ billions)",
            tickfont=dict(size=14),
            gridcolor="#e0e0e0",
        ),
        barmode="stack",
        legend=dict(
            font=dict(size=12),
            orientation="h",
            yanchor="bottom",
            y=1.02,
            xanchor="left",
            x=0,
        ),
        plot_bgcolor="white",
        paper_bgcolor="white",
        font=dict(family="system-ui, -apple-system, sans-serif", color="#1a1a1a"),
        margin=dict(b=160),
        annotations=[
            dict(
                text=(
                    f"{source_label}<br>"
                    f"In {latest['year']}, Income Tax and NICs made up "
                    f"{latest['work_pct']:.1f}% of receipts from these five taxes and "
                    f"CGT, IHT and SDLT {latest['wealth_pct']:.1f}%. "
                    f"Other taxes (VAT, corporation tax, council tax and more) are not included."
                ),
                xref="paper", yref="paper",
                x=0, y=-0.32,
                showarrow=False,
                font=dict(size=11, color="#666666"),
            )
        ],
    )

    out_path = CHART_DIR / "tax_composition.html"
    write_accessible_chart(
        fig,
        out_path,
        title="UK Tax Revenue Composition: Work vs Wealth",
        description=(
            "Stacked bar chart comparing UK cash receipts from Income Tax "
            "and NICs with receipts from Capital Gains Tax, Inheritance Tax "
            "and Stamp Duty Land Tax, 2018-19 to 2025-26."
        ),
    )


def main() -> None:
    """Fetch HMRC tax receipts data and generate composition chart."""
    xlsx_path = fetch()
    df = process(xlsx_path)
    build_chart(df)
    logger.info("Done. Open the chart HTML in a browser to view.")


if __name__ == "__main__":
    logging.basicConfig(
        level=logging.INFO,
        format="%(levelname)s: %(message)s",
    )
    main()
