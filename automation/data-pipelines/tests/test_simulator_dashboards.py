"""Tests for the simulator dashboard generator.

The generator is deterministic (seeded synth population + fixed registries), so the
committed fixtures under ``projects/wealthlens-dashboard/data/simulator/`` must
equal a fresh run. This turns "forgot to regenerate after a simulator change" from
a silent data-staleness bug into a test failure.

Requires the in-repo ``wealthlens_sim`` package, which the generator puts on the
path via its own ``sys.path`` shim when imported.
"""

from __future__ import annotations

import json
import re
import sys
from pathlib import Path

# Add the pipeline dir to the path so we can import the generator by module name
# (matches the convention in test_validate.py).
sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from generate_simulator_dashboards import (
    _POP_HOUSEHOLDS,
    _POP_SEED,
    OUT_DIR,
    SCENARIOS,
    build_payloads,
)
from nation_split_range import NATIONS
from wealthlens_sim.synth import SynthConfig, generate_population


def _assert_json_close(actual: object, expected: object, path: str = "") -> None:
    """Recursively compare two JSON structures; floats with tolerance.

    Mirrors the simulator's own golden-file comparison: structure/keys/strings/ints
    are exact, but floats use a relative+absolute tolerance so last-bit numpy/Pareto
    differences across platforms (fixtures generated on one OS, CI on another) do not
    flag a fresh-but-equivalent build as stale.
    """
    assert type(actual) is type(expected), f"type mismatch at {path}: {type(actual)} != {type(expected)}"
    # The type-identity assert above guarantees actual matches expected at runtime;
    # the per-branch isinstance asserts narrow `actual` (typed `object`) for mypy and
    # are no-ops at runtime.
    if isinstance(expected, dict):
        assert isinstance(actual, dict)
        assert actual.keys() == expected.keys(), f"key mismatch at {path}: {set(actual)} != {set(expected)}"
        for key in expected:
            _assert_json_close(actual[key], expected[key], f"{path}.{key}")
    elif isinstance(expected, list):
        assert isinstance(actual, list)
        assert len(actual) == len(expected), f"length mismatch at {path}"
        for i, (a, e) in enumerate(zip(actual, expected, strict=True)):
            _assert_json_close(a, e, f"{path}[{i}]")
    elif isinstance(expected, float):
        assert isinstance(actual, float)
        assert abs(actual - expected) <= 1e-9 * max(1.0, abs(expected)) + 1e-12, (
            f"float mismatch at {path}: {actual} != {expected}"
        )
    else:
        assert actual == expected, f"value mismatch at {path}: {actual!r} != {expected!r}"


def test_committed_fixtures_match_a_fresh_generation() -> None:
    """Every committed fixture equals a fresh deterministic build (no staleness)."""
    fresh = build_payloads()
    for scenario_id, payload in fresh.items():
        path = OUT_DIR / f"{scenario_id}.json"
        assert path.exists(), f"missing fixture for {scenario_id}"
        committed = json.loads(path.read_text(encoding="utf-8"))
        try:
            _assert_json_close(committed, payload)
        except AssertionError as exc:
            raise AssertionError(
                f"projects/wealthlens-dashboard/data/simulator/{scenario_id}.json is stale — "
                "re-run automation/data-pipelines/generate_simulator_dashboards.py and commit"
                f" ({exc})"
            ) from exc


def test_no_orphan_fixtures() -> None:
    """No fixture on disk lacks a scenario in the generator (and vice versa)."""
    on_disk = {p.stem for p in OUT_DIR.glob("*.json")}
    assert on_disk == set(SCENARIOS)


def test_headline_revenue_is_plausibly_scaled() -> None:
    """A coarse data-plausibility floor: no scenario should publish an absurd

    headline (the synth IHT ~100x overshoot is excluded for exactly this reason).
    A 1-2% wealth tax over GB should be tens of £bn, not hundreds or thousands.
    """
    for scenario_id, payload in build_payloads().items():
        central = payload["total_revenue_gbp_bn"]["central"]
        assert 0 <= central < 200, f"{scenario_id} headline {central} £bn looks implausible"


def test_method_page_nation_table_matches_the_live_population() -> None:
    """The nation table on /methodology is the population behind the committed files."""
    # The page and docs/NATION_SPLIT.md name these two values in words.
    assert (_POP_HOUSEHOLDS, _POP_SEED) == (2_000, 20)
    population = generate_population(SynthConfig(n_households=_POP_HOUSEHOLDS, seed=_POP_SEED))
    view = OUT_DIR.parents[1] / "frontend" / "src" / "views" / "MethodologyView.vue"
    rows = re.findall(
        r'nation: "(\w+)", onsBn: (\d+), modelBn: (\d+), gap: (-?\d+), '
        r"households: (\d+), aboveMillion: (\d+)",
        view.read_text(encoding="utf-8"),
    )
    assert {row[0] for row in rows} == set(NATIONS)
    for nation, ons_bn, model_bn, gap, households, above in rows:
        members = [h for h in population.households if h.nation.value == nation.lower()]
        model_total = sum(h.total_net_wealth * h.weight for h in members)
        assert int(ons_bn) == round(NATIONS[nation].total / 1e9)
        assert int(model_bn) == round(model_total / 1e9)
        assert int(gap) == round(100 * (model_total / NATIONS[nation].total - 1))
        assert int(households) == len(members)
        assert int(above) == sum(h.total_net_wealth > 1_000_000 for h in members)
