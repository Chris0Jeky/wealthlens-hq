"""Pins the revenue ranges that docs/NATION_SPLIT.md and the method page quote.

The model columns on the method page are pinned in test_simulator_dashboards.py, which
runs where the simulator's own dependencies are installed.
"""

from __future__ import annotations

import sys
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from nation_split_range import NATIONS, revenue_range


@pytest.mark.parametrize(
    ("nation", "low", "high", "within"),
    [("England", 26.4, 33.1, 0.05), ("Scotland", 1.57, 2.61, 0.005), ("Wales", 0.74, 1.33, 0.005)],
)
def test_quoted_revenue_ranges(nation: str, low: float, high: float, within: float) -> None:
    """The quoted ranges are what the fitted curves give, in £bn."""
    got_low, got_high = revenue_range(NATIONS[nation])
    assert got_low / 1e9 == pytest.approx(low, abs=within)
    assert got_high / 1e9 == pytest.approx(high, abs=within)
