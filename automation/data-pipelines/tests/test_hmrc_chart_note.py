"""The sentence under the capital gains chart quotes the chart's own data."""

from __future__ import annotations

import sys
from pathlib import Path

import pandas as pd
import pytest

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

import fetch_hmrc_stats


def _frame(people: float = 1.5, gains: float = 54.5) -> pd.DataFrame:
    return pd.DataFrame(
        {
            "gain_band": ["£1m to £2m", "£2m to £5m", "£5m+"],
            "band_lower": [1_000_000.0, 2_000_000.0, 5_000_000.0],
            "num_taxpayers_thousands": [9.0, 6.0, 3.0],
            "total_gains_millions": [12_800.0, 16_500.0, 48_400.0],
            "share_of_gains_pct": [10.7, 13.8, 40.6],
            "share_of_taxpayers_pct": [1.6, 1.1, 0.5],
            "cumul_gains_from_top_pct": [65.2, gains, 40.6],
            "cumul_taxpayers_from_top_pct": [3.1, people, 0.5],
            "tax_year": ["2024-25"] * 3,
        }
    )


def test_note_quotes_both_shares_from_the_frame() -> None:
    note = fetch_hmrc_stats.top_band_note(_frame(people=1.4, gains=53.2))
    assert "About 1.4% of individuals" in note
    assert "made 53.2% of all individuals' gains" in note


@pytest.mark.parametrize("missing", ["people", "gains"])
def test_note_is_left_out_when_a_share_is_suppressed(missing: str) -> None:
    assert fetch_hmrc_stats.top_band_note(_frame(**{missing: float("nan")})) == ""


def test_note_is_left_out_when_the_band_is_not_published() -> None:
    frame = _frame()
    assert fetch_hmrc_stats.top_band_note(frame[frame["band_lower"] != 2_000_000]) == ""


def test_chart_carries_the_note(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(fetch_hmrc_stats, "CHART_DIR", tmp_path)
    fetch_hmrc_stats.build_chart(_frame())
    html = (tmp_path / "hmrc_cgt_concentration.html").read_text(encoding="utf-8")
    assert "made 54.5% of all individuals' gains" in html
    assert "vast majority" not in html
