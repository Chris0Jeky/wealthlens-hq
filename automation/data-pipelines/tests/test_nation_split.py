"""Pins the figures the method page and docs/NATION_SPLIT.md quote on results by nation."""

from __future__ import annotations

import re
from pathlib import Path

import generate_simulator_dashboards as dashboards
import nation_split_range as split
import pytest
from wealthlens_sim.synth import SynthConfig, generate_population

_VIEW = Path(__file__).resolve().parents[3] / "projects/wealthlens-dashboard/frontend/src/views/MethodologyView.vue"


def test_method_page_model_columns_match_the_live_population() -> None:
    """The page's model totals and counts are those of the committed simulator files."""
    # The page and docs/NATION_SPLIT.md name these two values in words.
    assert (dashboards._POP_HOUSEHOLDS, dashboards._POP_SEED) == (2_000, 20)
    population = generate_population(SynthConfig(n_households=dashboards._POP_HOUSEHOLDS, seed=dashboards._POP_SEED))
    rows = re.findall(
        r'nation: "(\w+)", onsBn: (\d+), modelBn: (\d+), gap: (-?\d+), households: (\d+), aboveMillion: (\d+)',
        _VIEW.read_text(encoding="utf-8"),
    )
    assert {row[0] for row in rows} == set(split.NATIONS)
    for nation, ons_bn, model_bn, gap, households, above in rows:
        members = [h for h in population.households if h.nation.value == nation.lower()]
        assert int(ons_bn) == round(split.NATIONS[nation].total / 1e9)
        model_total = sum(h.total_net_wealth * h.weight for h in members)
        assert int(model_bn) == round(model_total / 1e9)
        assert int(gap) == round(100 * (model_total / split.NATIONS[nation].total - 1))
        assert int(households) == len(members)
        assert int(above) == sum(h.total_net_wealth > 1_000_000 for h in members)


@pytest.mark.parametrize(
    ("nation", "low", "high"),
    [("England", 26.4, 33.1), ("Scotland", 1.57, 2.61), ("Wales", 0.74, 1.33)],
)
def test_quoted_revenue_ranges(nation: str, low: float, high: float) -> None:
    """The quoted ranges are what the fitted curves give."""
    got_low, got_high = split.revenue_range(split.NATIONS[nation])
    assert got_low / 1e9 == pytest.approx(low, abs=0.05 if nation == "England" else 0.005)
    assert got_high / 1e9 == pytest.approx(high, abs=0.05 if nation == "England" else 0.005)
