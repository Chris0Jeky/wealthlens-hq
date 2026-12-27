"""The hand-written page at /charts/ must agree with the data the site serves.

``projects/wealthlens-dashboard/charts/index.html`` is copied into every deploy, but no
pipeline writes it, so its sentences can fall behind the figures. Each figure it quotes is
checked here against the committed JSON behind the matching chart.
"""

from __future__ import annotations

import html
import json
import re
from pathlib import Path
from typing import Any

import pytest

DASHBOARD = Path(__file__).resolve().parents[1] / "projects" / "wealthlens-dashboard"
DATA_DIR = DASHBOARD / "frontend" / "public" / "data"


def _cards() -> dict[str, str]:
    """Visible text of each card, keyed by the chart file it links to."""
    page = (DASHBOARD / "charts" / "index.html").read_text(encoding="utf-8")
    cards = re.findall(r'<article class="chart-card">(.*?)</article>', page, flags=re.S)
    result = {}
    for card in cards:
        link = re.search(r'href="([^"]+)\.html"', card)
        assert link, "every card links to its chart"
        text = html.unescape(re.sub(r"<[^>]+>", " ", card))
        result[link.group(1)] = re.sub(r"\s+", " ", text).strip()
    return result


def _rows(slug: str) -> list[dict[str, Any]]:
    rows: list[dict[str, Any]] = json.loads(
        (DATA_DIR / f"{slug}.json").read_text(encoding="utf-8")
    )["data"]
    return rows


@pytest.fixture(scope="module")
def cards() -> dict[str, str]:
    return _cards()


def test_every_card_is_checked_and_its_chart_exists(cards: dict[str, str]) -> None:
    assert set(cards) == {
        "wid_wealth_shares_gb",
        "ons_housing_affordability",
        "ons_wealth_by_decile",
        "hmrc_cgt_concentration",
        "productivity_pay_gap",
    }
    for name in cards:
        assert (DASHBOARD / "charts" / f"{name}.html").exists()


def test_wealth_shares_card(cards: dict[str, str]) -> None:
    rows = _rows("wealth-shares")
    first, last = min(r["year"] for r in rows), max(r["year"] for r in rows)
    share = {r["percentile"]: r["value"] * 100 for r in rows if r["year"] == last}
    card = cards["wid_wealth_shares_gb"]
    assert f"({first}\u2013{last})" in card
    assert (
        f"In {last} the top 10% held {share['p90p100']:.1f}% "
        f"and the top 1% held {share['p99p100']:.1f}%." in card
    )


def test_housing_card(cards: dict[str, str]) -> None:
    london = sorted(
        (r for r in _rows("housing-affordability") if r["region"] == "London"),
        key=lambda r: r["year"],
    )
    first, last = london[0], london[-1]
    assert (
        f"London's ratio was {first['ratio']:.1f} in {first['year']} "
        f"and {last['ratio']:.1f} in {last['year']}." in cards["ons_housing_affordability"]
    )


def test_wealth_by_decile_card(cards: dict[str, str]) -> None:
    wealth = [r["total_wealth_bn"] for r in _rows("wealth-by-decile")]
    total = sum(wealth)
    card = cards["ons_wealth_by_decile"]
    assert f"wealthiest 10% of households held {wealth[-1] / total * 100:.0f}% " in card
    assert f"least wealthy 10% held {wealth[0] / total * 100:.1f}%." in card
    # research/methodology/was-caveats.md: every WAS figure carries this visibly.
    assert "accredited official statistics status suspended in June 2025" in card
    # ONS notice of 3 December 2026 on April 2018 to March 2022. Drop it with the new tables.
    assert "3 December 2026" in card
    assert "will publish corrected tables" in card


def test_capital_gains_card(cards: dict[str, str]) -> None:
    band = next(r for r in _rows("cgt-concentration") if r["band_lower"] == 2_000_000)
    assert (
        f"In {band['tax_year']}, about {band['cumul_taxpayers_from_top_pct']:.1f}% of individuals "
        f"with Capital Gains Tax to pay had gains of £2m or more. "
        f"They made {band['cumul_gains_from_top_pct']:.1f}% of all individuals' gains."
        in cards["hmrc_cgt_concentration"]
    )


def test_output_and_pay_card(cards: dict[str, str]) -> None:
    rows = sorted(_rows("productivity-pay"), key=lambda r: r["year"])
    first, last = rows[0], rows[-1]
    card = cards["productivity_pay_gap"]
    assert (
        f"From {first['year']} to {last['year']}, UK output per hour rose by "
        f"{last['productivity_index'] - 100:.0f}%. Average weekly earnings in Great Britain "
        f"rose by {last['pay_index'] - 100:.0f}% after inflation." in card
    )
    earnings_ahead = [r["year"] for r in rows[1:] if r["gap_pct"] < 0]
    output_ahead = [r["year"] for r in rows[1:] if r["gap_pct"] > 0]
    # One crossing only, otherwise the sentence below would be wrong.
    assert max(earnings_ahead) < min(output_ahead)
    assert (
        f"Measured from {first['year']}, earnings had grown more until {max(earnings_ahead)}, "
        f"and output per hour has been ahead since {min(output_ahead)}." in card
    )
