"""The productivity-pay pipeline's official extract: ONS LZVB, KAB9 and L522, 2000 = 100.

KAB9 starts in 2000, so the old 1997 base cannot be built from official series.
These tests pin the base year, the provenance marker and the arithmetic, and tie
the committed public data file to the pipeline's extract.
"""

from __future__ import annotations

import json
from pathlib import Path

import fetch_productivity_pay as pp
import pytest

PUBLIC = (
    Path(__file__).resolve().parents[3]
    / "projects" / "wealthlens-dashboard" / "frontend" / "public" / "data"
)


@pytest.fixture
def processed(tmp_path: Path, monkeypatch: pytest.MonkeyPatch):
    monkeypatch.setattr(pp, "PROCESSED_DIR", tmp_path)
    df, is_fallback = pp.process(None, None, None)
    return df, is_fallback, tmp_path


def test_base_year_is_2000_and_both_series_start_at_100(processed) -> None:
    df, is_fallback, _ = processed
    assert pp.BASE_YEAR == 2000
    assert is_fallback is True
    first = df.iloc[0]
    assert (int(first["year"]), first["productivity_index"], first["pay_index"]) == (2000, 100.0, 100.0)
    assert int(df["year"].min()) == 2000 and int(df["year"].max()) == 2025


def test_sidecar_marks_official_static_extract_not_illustrative(processed) -> None:
    _, _, tmp = processed
    meta = json.loads((tmp / "productivity_pay_gap.meta.json").read_text(encoding="utf-8"))
    assert meta["data_type"] == "static_published"
    assert meta["base_year"] == 2000
    assert "LZVB" in meta["series"]["productivity"]
    assert "KAB9" in meta["series"]["pay"]
    assert "L522" in meta["series"]["deflator"]


def test_index_arithmetic_matches_the_official_annual_values(processed) -> None:
    df, _, _ = processed
    row = df[df["year"] == 2025].iloc[0]
    assert row["productivity_index"] == round(pp.LZVB_ANNUAL[2025] / pp.LZVB_ANNUAL[2000] * 100, 1)
    real = lambda y: pp.KAB9_ANNUAL[y] / pp.L522_ANNUAL[y]  # noqa: E731
    assert row["pay_index"] == round(real(2025) / real(2000) * 100, 1)
    # Values re-read from the ONS time-series files on 2026-12-22.
    assert round(row["productivity_index"], 1) == 134.3
    assert round(row["pay_index"], 1) == 123.7


def test_series_ids_are_the_index_series_not_the_rate_series() -> None:
    assert "/lzvb/" in pp.PRODUCTIVITY_URL
    assert "/kab9/" in pp.AWE_URL
    assert "/l522/" in pp.CPIH_URL


def test_committed_public_data_equals_the_pipeline_extract(processed) -> None:
    df, _, _ = processed
    committed = json.loads((PUBLIC / "productivity-pay.json").read_text(encoding="utf-8"))["data"]
    assert [
        (r["year"], r["productivity_index"], r["pay_index"], r["gap_pct"]) for r in committed
    ] == [
        (int(r.year), r.productivity_index, r.pay_index, r.gap_pct) for r in df.itertuples()
    ]
    meta = json.loads((PUBLIC / "productivity-pay-metadata.json").read_text(encoding="utf-8"))
    assert meta["data_type"] == "static_published"
