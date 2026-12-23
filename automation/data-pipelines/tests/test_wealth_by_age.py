"""The by-age comparison must carry the ONS figures and nothing made up."""

from __future__ import annotations

import json
import sys
from pathlib import Path

import pandas as pd
import pytest

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

import fetch_wealth_by_age as wa

# Typed out a second time on purpose, from the published tables: median 2006-08
# as published, the same in 2018-20 prices, median 2018-20, households surveyed
# in each period, and whether the 2006-08 figure is only an upper limit.
EXPECTED = {
    "16 to 24": (13_000, 16_700, 22_300, 533, 130, False),
    "25 to 34": (60_900, 78_300, 76_800, 2_130, 1_133, False),
    "35 to 44": (161_900, 208_200, 198_100, 3_405, 2_080, False),
    "45 to 54": (275_300, 354_000, 366_600, 3_110, 3_019, False),
    "55 to 64": (394_000, 506_600, 556_100, 3_221, 3_574, False),
    "65 and over": (300_200, 386_000, 467_700, 4_917, 7_605, True),
    "All ages": (196_700, 252_900, 302_500, 17_316, 17_541, False),
}


def test_rows_match_the_published_tables_in_age_order() -> None:
    df = wa.build_rows()
    assert list(df["age_band"]) == list(EXPECTED)
    got = {row[0]: tuple(row[1:-1]) for row in df.itertuples(index=False, name=None)}
    assert got == EXPECTED


def test_a_downloaded_row_says_when_the_older_figure_is_only_a_limit() -> None:
    for _, row in wa.build_rows().iterrows():
        assert row["note_2006_08"].startswith("Upper limit, not a median") == row["then_is_upper_limit"]


def test_real_prices_recompute_from_the_two_deflators() -> None:
    """Recompute in floating point, independently of the pipeline's Decimal path."""
    df = wa.build_rows()
    for published, real in zip(
        df["median_2006_08_gbp"], df["median_2006_08_in_2018_20_prices_gbp"], strict=True
    ):
        assert real == round(published * 1.331203 / 1.035277 / 100) * 100


def test_65_and_over_is_the_highest_of_the_older_medians_never_their_sum() -> None:
    medians = [median for median, _ in wa.THEN_OLDER_PARTS.values()]
    households = [count for _, count in wa.THEN_OLDER_PARTS.values()]
    row = wa.build_rows().set_index("age_band").loc["65 and over"]
    assert row["median_2006_08_gbp"] == max(medians)
    assert sum(medians) == 702_300  # the figure in the ONS file that must not appear
    assert 702_300 not in set(wa.build_rows()["median_2006_08_gbp"])
    assert row["households_2006_08"] == sum(households)
    assert row["median_2018_20_gbp"] - row["median_2006_08_in_2018_20_prices_gbp"] == 81_700


def test_process_writes_the_csv_and_all_three_sources(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(wa, "PROCESSED_DIR", tmp_path)
    wa.process()

    df = pd.read_csv(tmp_path / "wealth_by_age.csv")
    assert len(df) == len(EXPECTED)
    assert df["then_is_upper_limit"].tolist() == [False] * 5 + [True, False]

    meta = json.loads((tmp_path / "wealth_by_age.meta.json").read_text(encoding="utf-8"))
    assert meta["data_type"] == "static_published"
    assert [s["released"] for s in meta["sources"]] == ["2016-08-25", "2022-02-03", "2025-01-24"]
    for source in meta["sources"]:
        assert source["url"].startswith("https://www.ons.gov.uk/")
        assert source["licence"] == "Open Government Licence v3.0"
        assert source["access_date"] == "2026-12-23"
    assert meta["sources"][1]["corrected"] == "2025-05-16"


def test_chart_words_the_older_figure_as_a_limit(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(wa, "CHART_DIR", tmp_path)
    wa.build_chart(wa.build_rows())
    page = (tmp_path / "wealth_by_age.html").read_text(encoding="utf-8")
    # Plotly writes the pound sign raw or escaped, depending on the JSON library installed.
    page = page.replace("\\u00a3", "£")
    assert "at most £386,000" in page
    assert page.count("386,000") == page.count("at most £386,000")
