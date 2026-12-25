"""The wealth-by-decile picture has to carry the survey's current warnings."""

from __future__ import annotations

import sys
from pathlib import Path

import pandas as pd
import plotly.graph_objects as go
import pytest

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

import fetch_ons_wealth


@pytest.fixture
def layout(monkeypatch: pytest.MonkeyPatch, tmp_path: Path) -> go.Layout:
    figures: list[go.Figure] = []
    monkeypatch.setattr(fetch_ons_wealth, "CHART_DIR", tmp_path)
    monkeypatch.setattr(
        fetch_ons_wealth, "write_accessible_chart", lambda fig, *a, **k: figures.append(fig)
    )
    df = pd.DataFrame(
        {
            "decile": [str(n) for n in range(1, 11)],
            "total_wealth_bn": [13.9, 81.6, 197.6, 385.4, 655.0, 955.2, 1323.0, 1805.6, 2628.5, 5523.2],
        }
    )
    fetch_ons_wealth.build_chart(df)
    return figures[0].layout


def test_note_gives_the_corrected_response_rate(layout: go.Layout) -> None:
    text = layout.annotations[0].text
    assert "response rate fell to 43%" in text
    assert "to 41%" not in text


def test_note_says_ons_will_correct_the_figures(layout: go.Layout) -> None:
    text = layout.annotations[0].text
    assert "3 December 2026" in text
    assert "will publish corrected tables" in text


def test_note_fits_in_the_bottom_margin(layout: go.Layout) -> None:
    note = layout.annotations[0]
    lines = note.text.count("<br>") + 1
    # Plotly sets lines 1.3 times the font size apart.
    bottom = -note.yshift + lines * note.font.size * 1.3
    assert note.yanchor == "top"
    assert bottom <= layout.margin.b
