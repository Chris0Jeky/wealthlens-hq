"""Last-good guard for scripts/generate_static_api.py.

The Pages deploy regenerates ``frontend/public/data`` from live upstream files. A
misparsed upstream file used to overwrite the good committed JSON, CSV and metadata.
Each dataset now has an explicit contract (``scripts/dataset_contracts.py``); a dataset
that breaks it keeps its committed files, prints a ``::warning::`` line and the run goes on.
"""

from __future__ import annotations

import json
import sys
from pathlib import Path

import pytest

SCRIPTS_DIR = Path(__file__).resolve().parents[1] / "scripts"
if str(SCRIPTS_DIR) not in sys.path:
    sys.path.insert(0, str(SCRIPTS_DIR))

import dataset_contracts as dc  # type: ignore[import-not-found]  # noqa: E402
import generate_static_api as gsa  # noqa: E402

PUBLIC = gsa.OUT_DIR  # the committed last-good data, read only here


def _committed_rows(slug: str) -> list[dict]:
    rows: list[dict] = json.loads((PUBLIC / f"{slug}.json").read_text(encoding="utf-8"))["data"]
    return rows


def test_every_dataset_has_a_contract() -> None:
    assert set(gsa.DATASETS) == set(dc.CONTRACTS)


@pytest.mark.parametrize("slug", sorted(gsa.DATASETS))
def test_contract_accepts_the_committed_dataset(slug: str) -> None:
    assert dc.contract_problems(slug, _committed_rows(slug)) == []


# --- contracts reject the three live failures and other bad shapes ----------


def test_wealth_by_decile_rejects_the_live_two_row_frame() -> None:
    rows = [
        {"decile": "Aggregate total wealth", "total_wealth_bn": -1372.0},
        {"decile": "Aggregate property wealth", "total_wealth_bn": -8243.0},
    ]
    assert dc.contract_problems("wealth-by-decile", rows)


def test_wealth_by_decile_rejects_negative_or_unordered_values() -> None:
    good = _committed_rows("wealth-by-decile")
    negative = [dict(r) for r in good]
    negative[1]["total_wealth_bn"] = -1.4
    swapped = [dict(r) for r in good]
    swapped[3]["total_wealth_bn"], swapped[4]["total_wealth_bn"] = (
        good[4]["total_wealth_bn"],
        good[3]["total_wealth_bn"],
    )
    assert any("zero or negative" in p for p in dc.contract_problems("wealth-by-decile", negative))
    assert any("ascending" in p for p in dc.contract_problems("wealth-by-decile", swapped))
    assert dc.contract_problems("wealth-by-decile", good[:9])


def test_wealth_by_decile_allows_a_negative_poorest_tenth() -> None:
    """ONS published -1.372bn for the poorest tenth in July 2006 to June 2008."""
    rows = [dict(r) for r in _committed_rows("wealth-by-decile")]
    rows[0]["total_wealth_bn"] = -1.4
    assert dc.contract_problems("wealth-by-decile", rows) == []


def test_cgt_rejects_a_total_row_read_as_a_band() -> None:
    rows = [dict(r) for r in _committed_rows("cgt-concentration")]
    total = sum(r["total_gains_millions"] for r in rows)
    for r in rows:
        r["share_of_gains_pct"] = round(r["total_gains_millions"] / (2 * total) * 100, 1)
    rows.append(
        {
            "gain_band": "Total",
            "band_lower": 0.0,
            "num_taxpayers_thousands": 551.0,
            "total_gains_millions": total,
            "share_of_gains_pct": 100.0,
            "share_of_taxpayers_pct": 50.0,
        }
    )
    problems = dc.contract_problems("cgt-concentration", rows)
    assert any("total row" in p for p in problems)
    assert any("share_of_gains_pct sums to" in p for p in problems)


def test_gdhi_rejects_level_names_duplicates_and_a_missing_uk() -> None:
    rows = [{"region": "ITL3", "gdhi_per_head": 20000.0 + i, "year": 2023} for i in range(12)]
    problems = dc.contract_problems("gdhi-by-region", rows)
    assert any("level or code" in p for p in problems)
    assert any("duplicate" in p for p in problems)
    assert any("United Kingdom" in p for p in problems)
    named = [{"region": f"Area {i}", "gdhi_per_head": 20000.0 + i, "year": 2024} for i in range(11)]
    assert any("United Kingdom" in p for p in dc.contract_problems("gdhi-by-region", named))
    named.append({"region": "United Kingdom", "gdhi_per_head": 24836.0, "year": 2024})
    assert any("areas named" in p for p in dc.contract_problems("gdhi-by-region", named))
    named[0]["region"], named[1]["region"] = "Leicester", "Westminster and City of London"
    assert dc.contract_problems("gdhi-by-region", named) == []


@pytest.mark.parametrize(
    ("slug", "column", "other"),
    [("gdhi-by-region", "year", 2023), ("gdhi-by-region", "year", 2025), ("cgt-concentration", "tax_year", "2023-24")],
)
def test_a_period_the_page_text_does_not_describe_is_refused(slug: str, column: str, other: object) -> None:
    rows = [dict(r) | {column: other} for r in _committed_rows(slug)]
    assert any("page text describes" in p for p in dc.contract_problems(slug, rows))


def test_published_period_pins_for_pay_and_tax() -> None:
    assert dc.PUBLISHED_PRODUCTIVITY_FIRST_YEAR == 2000
    assert dc.PUBLISHED_PRODUCTIVITY_LAST_YEAR == 2025
    assert dc.PUBLISHED_TAX_LAST_YEAR == "2025-26"
    pay = [dict(r) for r in _committed_rows("productivity-pay")]
    assert pay[0]["year"] == 2000 and pay[0]["productivity_index"] == 100 and pay[0]["pay_index"] == 100
    assert len(pay) == 26
    assert any("page text describes" in p for p in dc.contract_problems("productivity-pay", pay[:-1]))
    assert any("base year" in p for p in dc.contract_problems("productivity-pay", pay[1:]))
    tax = [dict(r) for r in _committed_rows("tax-composition")]
    assert tax[-1]["year"] == "2025-26" and len(tax) == 8
    assert any("page text describes" in p for p in dc.contract_problems("tax-composition", tax[:-1]))


@pytest.mark.parametrize(
    ("slug", "missing"), [("productivity-pay", 2018), ("tax-composition", "2018-19"), ("tax-composition", "2021-22")]
)
def test_a_missing_year_inside_the_published_range_is_refused(slug: str, missing: object) -> None:
    rows = [dict(r) for r in _committed_rows(slug) if r["year"] != missing]
    assert any(f"missing {missing}" in p for p in dc.contract_problems(slug, rows))


def test_a_revision_that_contradicts_the_page_text_is_refused() -> None:
    # KAB9 for 2000 revised from 313 to 314 pounds moves the 2025 index from 123.7 to 123.3.
    pay = [dict(r) for r in _committed_rows("productivity-pay")]
    pay[-1]["pay_index"] = 123.3
    assert any("page text says 123.7" in p for p in dc.contract_problems("productivity-pay", pay))
    tax = [dict(r) for r in _committed_rows("tax-composition")]
    tax[-1]["cgt_bn"] = 24.41
    assert any("page text says 24.3" in p for p in dc.contract_problems("tax-composition", tax))


def test_wealth_shares_and_housing_and_others_reject_bad_values() -> None:
    shares = [dict(r) for r in _committed_rows("wealth-shares")]
    shares[0]["value"] = 94.58  # percent, not a fraction
    assert dc.contract_problems("wealth-shares", shares)
    only_top1 = [r for r in _committed_rows("wealth-shares") if r["percentile"] == "p99p100"]
    assert any("p90p100" in p for p in dc.contract_problems("wealth-shares", only_top1))

    housing = [dict(r) for r in _committed_rows("housing-affordability")]
    housing[0]["ratio"] = -3.0
    assert dc.contract_problems("housing-affordability", housing)

    pay = [dict(r) for r in _committed_rows("productivity-pay")]
    for r in pay:
        if r["year"] == 2000:
            r["pay_index"] = 80.0
    assert dc.contract_problems("productivity-pay", pay)

    tax = [dict(r) for r in _committed_rows("tax-composition")]
    tax[0]["work_pct"] = 40.0
    assert dc.contract_problems("tax-composition", tax)

    boe = [dict(r) for r in _committed_rows("boe-rates")]
    boe[0]["bank_rate"] = 560.0
    assert dc.contract_problems("boe-rates", boe)

    poverty = [dict(r) for r in _committed_rows("child-poverty")]
    poverty[1]["region"] = poverty[0]["region"]
    assert dc.contract_problems("child-poverty", poverty)


# --- the generator keeps last-good data on a contract failure ----------------

LAST_GOOD = {
    "gdhi-by-region.json": '{"data": [{"region": "United Kingdom"}], "last_good": true}',
    "gdhi-by-region.csv": "region\nUnited Kingdom\n",
    "gdhi-by-region-metadata.json": '{"name": "gdhi-by-region", "last_good": true}',
}

GOOD_CSV = (
    "region,gdhi_per_head,year\n"
    + "".join(f"Area {i},{20000 + i},2024\n" for i in range(9))
    + "Leicester,16786,2024\nWestminster and City of London,84292,2024\nUnited Kingdom,24836,2024\n"
)
BAD_CSV = "region,gdhi_per_head,year\n" + "".join(f"ITL3,{20000 + i},2024\n" for i in range(12))


def _setup(tmp_path: Path, monkeypatch: pytest.MonkeyPatch, csv_text: str) -> Path:
    data_dir = tmp_path / "processed"
    data_dir.mkdir()
    (data_dir / "ons_gdhi_by_region.csv").write_text(csv_text, encoding="utf-8")
    out_dir = tmp_path / "out"
    out_dir.mkdir()
    for name, text in LAST_GOOD.items():
        (out_dir / name).write_text(text, encoding="utf-8")
    monkeypatch.setattr(gsa, "DATA_DIR", data_dir)
    monkeypatch.setattr(gsa, "OUT_DIR", out_dir)
    monkeypatch.setattr(gsa, "DATASETS", {"gdhi-by-region": "ons_gdhi_by_region.csv"})
    monkeypatch.setattr(gsa, "generate_simulator_static", lambda out: 0)
    return out_dir


def test_bad_data_keeps_last_good_files_and_warns(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch, capsys: pytest.CaptureFixture[str]
) -> None:
    out_dir = _setup(tmp_path, monkeypatch, BAD_CSV)

    gsa.main()  # continues: does not raise or exit

    for name, text in LAST_GOOD.items():
        assert (out_dir / name).read_text(encoding="utf-8") == text
    warning = next(line for line in capsys.readouterr().out.splitlines() if line.startswith("::warning::"))
    assert "gdhi-by-region" in warning and "level or code" in warning
    listing = json.loads((out_dir / "datasets.json").read_text(encoding="utf-8"))
    assert listing["datasets"] == ["gdhi-by-region"]
    all_meta = json.loads((out_dir / "all-metadata.json").read_text(encoding="utf-8"))
    assert all_meta["datasets"][0]["last_good"] is True


def test_good_data_replaces_last_good(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch, capsys: pytest.CaptureFixture[str]
) -> None:
    out_dir = _setup(tmp_path, monkeypatch, GOOD_CSV)

    gsa.main()

    assert "::warning::" not in capsys.readouterr().out
    data = json.loads((out_dir / "gdhi-by-region.json").read_text(encoding="utf-8"))
    assert data["total"] == 12 and "last_good" not in data
    assert "Area 0" in (out_dir / "gdhi-by-region.csv").read_text(encoding="utf-8")
    meta = json.loads((out_dir / "gdhi-by-region-metadata.json").read_text(encoding="utf-8"))
    assert meta["row_count"] == 12


def test_bad_data_with_no_last_good_publishes_nothing(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch, capsys: pytest.CaptureFixture[str]
) -> None:
    out_dir = _setup(tmp_path, monkeypatch, BAD_CSV)
    for name in LAST_GOOD:
        (out_dir / name).unlink()

    with pytest.raises(SystemExit) as stop:  # nothing to serve at all: fail loudly
        gsa.main()

    assert stop.value.code == 1
    assert not (out_dir / "gdhi-by-region.json").exists()
    assert "::warning::" in capsys.readouterr().out
    assert not (out_dir / "datasets.json").exists()


@pytest.mark.parametrize(
    ("age", "change"),
    [
        ("65 and over", {"then_is_upper_limit": False}),
        ("65 and over", {"note_2006_08": "Median published by ONS"}),
        ("65 and over", {"median_2006_08_in_2018_20_prices_gbp": 903_100}),
        ("25 to 34", {"then_is_upper_limit": True}),
        ("25 to 34", {"median_2018_20_gbp": 76_900}),
    ],
)
def test_wealth_by_age_rejects_an_unmarked_limit_or_a_changed_figure(age: str, change: dict) -> None:
    rows = [{**r, **change} if r["age_band"] == age else dict(r) for r in _committed_rows("wealth-by-age")]
    assert dc.contract_problems("wealth-by-age", rows)
