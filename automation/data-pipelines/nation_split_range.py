"""How far a 1% tax above £1m could range in each nation, given only what ONS publishes.

Supports docs/NATION_SPLIT.md, which explains why the site shows no split by nation.
Every curve here matches a nation's published total and quartile points exactly. Only
the top quarter, whose shape ONS does not publish by nation, is allowed to vary. The
results are the extremes of this one family of curves, not bounds.

Source: ONS Total Wealth in Great Britain, Tables 2.7 and 2.8, April 2020 to March 2022,
released 24 January 2025, accessed 2026-12-22.
https://www.ons.gov.uk/peoplepopulationandcommunity/personalandhouseholdfinances/incomeandwealth/datasets/totalwealthwealthingreatbritain

    python automation/data-pipelines/nation_split_range.py
"""

from __future__ import annotations

from typing import NamedTuple

import numpy as np

THRESHOLD = 1_000_000.0
RATE = 0.01
#: Pareto exponents tried for the top tenth; lower means more wealth at the very top.
ALPHA_RANGE = (1.5, 4.0)
_POINTS = 20_000


class Nation(NamedTuple):
    """Published figures for one nation (£, households)."""

    total: float
    households: float
    p25: float
    median: float
    p75: float


NATIONS = {
    "England": Nation(11_952_170e6, 23_136_000, 72_200, 300_100, 681_100),
    "Scotland": Nation(1_041_963e6, 2_506_000, 57_500, 239_500, 546_100),
    "Wales": Nation(573_756e6, 1_348_000, 72_900, 266_900, 585_100),
}


def revenue_for(nation: Nation, p90: float) -> float | None:
    """Revenue in £ if the top tenth starts at ``p90``, or None if no allowed tail fits."""
    rank = (np.arange(_POINTS) + 0.5) / _POINTS
    rank = rank[rank < 0.9]
    wealth = np.interp(
        rank,
        [0.25, 0.5, 0.75, 0.9],
        np.log([nation.p25, nation.median, nation.p75, p90]),
    )
    # A straight line from nothing to the 25th percentile, geometric steps above it.
    wealth = np.where(rank < 0.25, nation.p25 * rank / 0.25, np.exp(wealth))
    top_mean = (nation.total / nation.households - wealth.sum() / _POINTS) / 0.1
    if top_mean <= p90:
        return None
    alpha = top_mean / (top_mean - p90)
    if not ALPHA_RANGE[0] <= alpha <= ALPHA_RANGE[1]:
        return None
    below = (p90 / THRESHOLD) ** alpha * THRESHOLD / (alpha - 1)
    top_excess = top_mean - THRESHOLD if p90 >= THRESHOLD else below
    body_excess = np.clip(wealth - THRESHOLD, 0, None).sum() / _POINTS
    return float(RATE * nation.households * (body_excess + 0.1 * top_excess))


def revenue_range(nation: Nation) -> tuple[float, float]:
    """Lowest and highest revenue in £ over the curves tried."""
    starts = np.arange(nation.p75 * 1.05, nation.p75 * 3.2, 5_000)
    fits = [r for r in (revenue_for(nation, float(p90)) for p90 in starts) if r is not None]
    return min(fits), max(fits)


if __name__ == "__main__":
    for name, nation in NATIONS.items():
        low, high = revenue_range(nation)
        print(f"{name}: £{low / 1e9:.2f}bn to £{high / 1e9:.2f}bn, {high / low:.1f} times")
