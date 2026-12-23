"""Median household wealth by age of the household head, 2006-08 and 2018-20.

The figures are transcribed from three published ONS spreadsheets (all Open
Government Licence v3.0, read on 2026-12-23). Nothing is estimated. The only
arithmetic is WealthLens's own: the 2006-08 medians are put into April 2018 to
March 2020 prices with the CPIH deflators ONS publishes for this survey.

"Age" is the age of the household reference person: the person with the highest
income among joint householders, or the older one if their incomes are equal.

Two traps in the source files, both handled here:

* The 2006-08 file gives a "65 and over" median of 702,300. That is the three
  older bands' medians added together, which is not a median. It is not used.
  The three bands were published separately, and the median of a combined group
  cannot be higher than the highest median among its parts, so the highest of
  the three is carried as an UPPER LIMIT (``then_is_upper_limit``).
* The 2012-14 column of the same file was later revised by ONS. It is not used.
"""

from __future__ import annotations

import json
import logging
from decimal import ROUND_HALF_UP, Decimal
from pathlib import Path

import pandas as pd
import plotly.graph_objects as go
from chart_html import write_accessible_chart

ROOT = Path(__file__).resolve().parents[2]
DATA_DIR = ROOT / "projects" / "wealthlens-dashboard" / "data"
PROCESSED_DIR = DATA_DIR / "processed"
CHART_DIR = ROOT / "projects" / "wealthlens-dashboard" / "charts"

ACCESS_DATE = "2026-12-23"
LICENCE = "Open Government Licence v3.0"
ONS_WEALTH = (
    "https://www.ons.gov.uk/peoplepopulationandcommunity/"
    "personalandhouseholdfinances/incomeandwealth/"
)

# Source A: ONS ad hoc 006054, sheet "Breakdown of wealth, by HRP age".
THEN_SOURCE = {
    "name": (
        "ONS ad hoc 006054: Breakdown of total wealth by age band of household "
        "reference person, Great Britain, July 2006 to June 2014"
    ),
    "url": ONS_WEALTH + "adhocs/006054breakdownoftotalwealthbyagebandjuly2006tojune2014",
    "released": "2016-08-25",
    "sheet": "Breakdown of wealth, by HRP age",
    "licence": LICENCE,
    "access_date": ACCESS_DATE,
}
# Source B: ONS ad hoc 14240, sheet "Table 1".
NOW_SOURCE = {
    "name": (
        "ONS ad hoc 14240: Mean and median wealth by component and age of household "
        "reference person, Great Britain, April 2018 to March 2020"
    ),
    "url": ONS_WEALTH
    + "adhocs/14240meanandmedianwealthbycomponentandageofhouseholdreference"
    "personhrpgreatbritainapril2018tomarch2020",
    "released": "2022-02-03",
    "corrected": "2025-05-16",
    "sheet": "Table 1",
    "licence": LICENCE,
    "access_date": ACCESS_DATE,
}
# Source C: ONS Total wealth dataset, sheet "Table 2.15".
DEFLATOR_SOURCE = {
    "name": "ONS Total wealth: wealth in Great Britain, Table 2.15 (CPIH deflators)",
    "url": ONS_WEALTH + "datasets/totalwealthwealthingreatbritain",
    "released": "2025-01-24",
    "sheet": "Table 2.15",
    "licence": LICENCE,
    "access_date": ACCESS_DATE,
}
SOURCES = [THEN_SOURCE, NOW_SOURCE, DEFLATOR_SOURCE]
SOURCE = "ONS Wealth and Assets Survey (ad hoc 006054 and 14240) and CPIH deflators (Table 2.15)"

# Table 2.15, column C: row 4 (Wave 1) and row 11 (Round 7). Both deflate to
# April 2020 to March 2022 prices, so their ratio moves 2006-08 into 2018-20.
DEFLATOR_2006_08 = Decimal("1.331203")
DEFLATOR_2018_20 = Decimal("1.035277")

# Source A, July 2006 to June 2008: (median, column T; households surveyed, column R).
THEN_PUBLISHED: dict[str, tuple[int, int]] = {
    "16 to 24": (13_000, 533),  # row 6
    "25 to 34": (60_900, 2_130),  # row 7
    "35 to 44": (161_900, 3_405),  # row 8
    "45 to 54": (275_300, 3_110),  # row 9
    "55 to 64": (394_000, 3_221),  # row 10
    "All ages": (196_700, 17_316),  # row 15
}
# The three older bands, published separately for 2006-08 (rows 11 to 13).
THEN_OLDER_PARTS: dict[str, tuple[int, int]] = {
    "65 to 74": (300_200, 2_621),  # row 11
    "75 to 84": (225_200, 1_789),  # row 12
    "85 and over": (176_900, 507),  # row 13
}
# Row 14, column R. Its median cell (T14, 702,300) is the sum error described above.
THEN_65_AND_OVER_HOUSEHOLDS = 4_917

# Source B, April 2018 to March 2020: (median, column L; households surveyed, column M).
NOW_PUBLISHED: dict[str, tuple[int, int]] = {
    "16 to 24": (22_300, 130),  # row 5
    "25 to 34": (76_800, 1_133),  # row 8
    "35 to 44": (198_100, 2_080),  # row 11
    "45 to 54": (366_600, 3_019),  # row 14
    "55 to 64": (556_100, 3_574),  # row 17
    "65 and over": (467_700, 7_605),  # row 20
    "All ages": (302_500, 17_541),  # row 21, "All persons"
}

# Carried in every row, so a downloaded file explains itself.
THEN_MEDIAN_NOTE = "Median published by ONS"
THEN_LIMIT_NOTE = (
    "Upper limit, not a median: the highest of the medians of "
    "ages 65 to 74, 75 to 84 and 85 and over"
)

logger = logging.getLogger(__name__)


def in_2018_20_prices(value: int) -> int:
    """Put a July 2006 to June 2008 figure into April 2018 to March 2020 prices.

    Rounded to the nearest 100 pounds, the precision ONS publishes medians at.
    """
    real = Decimal(value) * DEFLATOR_2006_08 / DEFLATOR_2018_20
    return int((real / 100).quantize(Decimal(1), rounding=ROUND_HALF_UP) * 100)


def build_rows() -> pd.DataFrame:
    """One row per age band, youngest first and "All ages" last."""
    rows = []
    for age_band, (now_median, now_households) in NOW_PUBLISHED.items():
        upper_limit = age_band == "65 and over"
        if upper_limit:
            then_median = max(median for median, _ in THEN_OLDER_PARTS.values())
            then_households = THEN_65_AND_OVER_HOUSEHOLDS
        else:
            then_median, then_households = THEN_PUBLISHED[age_band]
        rows.append(
            {
                "age_band": age_band,
                "median_2006_08_gbp": then_median,
                "median_2006_08_in_2018_20_prices_gbp": in_2018_20_prices(then_median),
                "median_2018_20_gbp": now_median,
                "households_2006_08": then_households,
                "households_2018_20": now_households,
                "then_is_upper_limit": upper_limit,
                "note_2006_08": THEN_LIMIT_NOTE if upper_limit else THEN_MEDIAN_NOTE,
            }
        )
    return pd.DataFrame(rows)


def process() -> pd.DataFrame:
    """Write the CSV and its provenance sidecar."""
    df = build_rows()
    PROCESSED_DIR.mkdir(parents=True, exist_ok=True)
    df.to_csv(PROCESSED_DIR / "wealth_by_age.csv", index=False)
    meta = {
        "source": SOURCE,
        "source_url": NOW_SOURCE["url"],
        "sources": SOURCES,
        "access_date": ACCESS_DATE,
        "data_type": "static_published",
        "row_count": len(df),
        "licence": LICENCE,
        "geography": "Great Britain",
        "unit": "Households, by the age of the household reference person",
        "measure": "Median total household wealth, net of debts",
        "price_basis": "April 2018 to March 2020 prices (CPIH) where stated",
        "formula": (
            f"2006-08 value * {DEFLATOR_2006_08} / {DEFLATOR_2018_20}, "
            "rounded to the nearest 100 pounds (WealthLens arithmetic on ONS figures)"
        ),
        "update_pattern": "Fixed comparison of two past survey periods; ONS may correct the 2018-20 figures",
    }
    (PROCESSED_DIR / "wealth_by_age.meta.json").write_text(
        json.dumps(meta, indent=2) + "\n", encoding="utf-8"
    )
    return df


def _money(value: int, upper_limit: bool = False) -> str:
    """Format pounds; an upper limit is always worded as one."""
    return f"at most £{value:,}" if upper_limit else f"£{value:,}"


def build_chart(df: pd.DataFrame) -> None:
    """Write the standalone paired-bar chart page."""
    CHART_DIR.mkdir(parents=True, exist_ok=True)
    then_text = [
        _money(value, limit)
        for value, limit in zip(
            df["median_2006_08_in_2018_20_prices_gbp"], df["then_is_upper_limit"], strict=True
        )
    ]
    now_text = [_money(value) for value in df["median_2018_20_gbp"]]

    fig = go.Figure()
    for name, column, text, colour, pattern in (
        (
            "July 2006 to June 2008",
            "median_2006_08_in_2018_20_prices_gbp",
            then_text,
            "#8a857f",
            ["/" if limit else "" for limit in df["then_is_upper_limit"]],
        ),
        ("April 2018 to March 2020", "median_2018_20_gbp", now_text, "#C8161D", None),
    ):
        fig.add_trace(go.Bar(
            name=name,
            y=df["age_band"],
            x=df[column],
            orientation="h",
            marker=dict(color=colour, pattern=dict(shape=pattern) if pattern else None),
            text=text,
            textposition="outside",
            hovertemplate=f"%{{y}}<br>{name}: %{{text}}<extra></extra>",
        ))

    description = (
        "Median total household wealth by age of the household reference person, Great Britain, "
        "July 2006 to June 2008 and April 2018 to March 2020, both in April 2018 to March 2020 "
        "prices. The 2006 to 2008 figure for 65 and over is an upper limit, not a published median. "
        f"Source: {SOURCE}. Accessed {ACCESS_DATE}."
    )
    fig.update_layout(
        title=dict(text="The same age, twelve years on", font=dict(size=18)),
        barmode="group",
        xaxis=dict(
            title="Median household wealth (April 2018 to March 2020 prices)",
            tickprefix="£",
            gridcolor="#e0e0e0",
            range=[0, int(df["median_2018_20_gbp"].max() * 1.3)],
        ),
        yaxis=dict(title="", autorange="reversed"),
        legend=dict(orientation="h", y=1.08),
        plot_bgcolor="white",
        paper_bgcolor="white",
        font=dict(family="system-ui, -apple-system, sans-serif", color="#1a1a1a"),
        height=620,
        margin=dict(l=110, b=130),
        annotations=[
            dict(
                text=(
                    f'Sources: <a href="{THEN_SOURCE["url"]}">ONS ad hoc 006054</a>, '
                    f'<a href="{NOW_SOURCE["url"]}">ONS ad hoc 14240</a>, '
                    f'<a href="{DEFLATOR_SOURCE["url"]}">ONS Table 2.15</a>.<br>'
                    f"OGL v3.0 · Accessed {ACCESS_DATE} · 2006-08 put into 2018-20 prices by WealthLens."
                ),
                xref="paper", yref="paper", x=0, y=-0.2,
                showarrow=False, align="left",
                font=dict(size=11, color="#666666"),
            ),
        ],
    )
    write_accessible_chart(
        fig,
        CHART_DIR / "wealth_by_age.html",
        title="Median household wealth by age, 2006-08 and 2018-20",
        description=description,
    )


def main() -> None:
    """Write the dataset and chart."""
    build_chart(process())


if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO, format="%(levelname)s: %(message)s")
    main()
