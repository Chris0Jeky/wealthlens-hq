"""Tests for the tax composition data pipeline."""

from __future__ import annotations

import sys
from pathlib import Path

import pandas as pd
import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "automation" / "data-pipelines"))

DATA_PATH = (
    Path(__file__).resolve().parents[1]
    / "projects"
    / "wealthlens-dashboard"
    / "data"
    / "processed"
    / "tax_composition.csv"
)


@pytest.fixture()
def df() -> pd.DataFrame:
    """Load the processed tax composition CSV."""
    return pd.read_csv(DATA_PATH)


def test_csv_exists():
    """Processed CSV should exist after pipeline run."""
    assert DATA_PATH.exists(), f"Missing: {DATA_PATH}"


def test_required_columns(df: pd.DataFrame):
    """All expected columns must be present."""
    required = {
        "year", "income_tax_bn", "nics_bn", "cgt_bn", "iht_bn", "sdlt_bn",
        "work_taxes_bn", "wealth_taxes_bn", "total_selected_bn",
        "work_pct", "wealth_pct", "data_source",
    }
    missing = required - set(df.columns)
    assert not missing, f"Missing columns: {missing}"


def test_min_rows(df: pd.DataFrame):
    """The page shows 2018-19 to 2025-26: eight years."""
    assert len(df) >= 8, f"Only {len(df)} rows, expected >= 8"


def test_no_fully_null_rows(df: pd.DataFrame):
    """No row should be entirely null."""
    null_rows = df.isnull().all(axis=1).sum()
    assert null_rows == 0, f"{null_rows} fully-null rows"


def test_work_pct_plus_wealth_pct_near_100(df: pd.DataFrame):
    """Work % and wealth % should sum to ~100% for each year."""
    for _, row in df.iterrows():
        total = row["work_pct"] + row["wealth_pct"]
        assert 99.0 <= total <= 101.0, (
            f"Year {row['year']}: work_pct + wealth_pct = {total}, expected ~100"
        )


def test_work_taxes_dominate(df: pd.DataFrame):
    """Work taxes should be the large majority (>80%) in every year."""
    for _, row in df.iterrows():
        assert row["work_pct"] > 80, (
            f"Year {row['year']}: work_pct = {row['work_pct']}, expected > 80"
        )


def test_wealth_taxes_small_but_nonzero(df: pd.DataFrame):
    """Wealth taxes should be nonzero but small (<20%) in every year."""
    for _, row in df.iterrows():
        assert 0 < row["wealth_pct"] < 20, (
            f"Year {row['year']}: wealth_pct = {row['wealth_pct']}, "
            "expected 0 < x < 20"
        )


def test_individual_tax_amounts_positive(df: pd.DataFrame):
    """All individual tax amounts should be positive."""
    tax_cols = ["income_tax_bn", "nics_bn", "cgt_bn", "iht_bn", "sdlt_bn"]
    for col in tax_cols:
        assert (df[col] > 0).all(), f"{col} has non-positive values"


def test_derived_totals_consistent(df: pd.DataFrame):
    """work_taxes_bn should equal income_tax_bn + nics_bn, etc."""
    for _, row in df.iterrows():
        expected_work = row["income_tax_bn"] + row["nics_bn"]
        assert abs(row["work_taxes_bn"] - expected_work) < 0.1, (
            f"Year {row['year']}: work_taxes_bn mismatch"
        )
        expected_wealth = row["cgt_bn"] + row["iht_bn"] + row["sdlt_bn"]
        assert abs(row["wealth_taxes_bn"] - expected_wealth) < 0.1, (
            f"Year {row['year']}: wealth_taxes_bn mismatch"
        )


def test_data_source_column_valid(df: pd.DataFrame):
    """data_source should name the HMRC cash receipts table."""
    assert set(df["data_source"].unique()) == {"hmrc_cash_receipts"}


def test_official_extract_matches_hmrc_ns_table():
    """The committed extract carries the NS_Table.ods figures (pounds million / 1000)."""
    from fetch_tax_composition import _build_from_official_extract

    df = _build_from_official_extract()
    assert df["year"].tolist() == [
        "2018-19", "2019-20", "2020-21", "2021-22",
        "2022-23", "2023-24", "2024-25", "2025-26",
    ]
    latest = df[df["year"] == "2025-26"].iloc[0]
    assert latest["income_tax_bn"] == 326.932
    assert latest["nics_bn"] == 200.829
    assert latest["cgt_bn"] == 24.31
    assert latest["iht_bn"] == 8.467
    assert latest["sdlt_bn"] == 15.159


# --- live-parse completeness guard -------------------------------------------
# process() derives work/wealth totals from ALL FIVE tax columns, so _try_parse_live
# must reject a sheet missing one (return None -> committed extract) rather than
# hand back a frame missing a column.

_TAX_HEADERS = [
    "Income Tax",
    "National Insurance Contributions",
    "Capital Gains Tax",
    "Inheritance Tax",
    "Stamp Duty Land Tax",
]


def _write_receipts_ods(path: Path, headers: list[str]) -> None:
    """Write a Receipts_Annually sheet with the published years under ``headers``."""
    from fetch_tax_composition import _OFFICIAL_RECEIPTS_M

    rows: list[list[object]] = [["Year", *headers]]
    for rec in _OFFICIAL_RECEIPTS_M:
        start = int(str(rec["year"])[:4])
        values = [rec[k] for k in ("income_tax_m", "nics_m", "cgt_m", "iht_m", "sdlt_m")]
        rows.append([f"{start} to {start + 1}", *values])
    with pd.ExcelWriter(path, engine="openpyxl") as writer:
        pd.DataFrame(rows).to_excel(writer, sheet_name="Receipts_Annually", header=False, index=False)


def test_try_parse_live_accepts_a_complete_five_tax_sheet(tmp_path: Path):
    """A complete sheet parses to a frame carrying all five tax columns."""
    from fetch_tax_composition import _try_parse_live

    xlsx = tmp_path / "complete.xlsx"
    _write_receipts_ods(xlsx, _TAX_HEADERS)
    df = _try_parse_live(xlsx)

    assert df is not None
    assert {"income_tax_bn", "nics_bn", "cgt_bn", "iht_bn", "sdlt_bn"} <= set(df.columns)
    latest = df[df["year"] == "2024-25"].iloc[0]
    assert latest["income_tax_bn"] == 302.799  # 302,799 pounds million / 1000
    assert latest["sdlt_bn"] == 13.883


def test_try_parse_live_rejects_an_incomplete_tax_set(tmp_path: Path):
    """A sheet whose IHT/SDLT headers do not match returns None, not a short frame."""
    from fetch_tax_composition import _try_parse_live

    partial = [*_TAX_HEADERS[:3], "Death duties", "Property transfer levy"]
    xlsx = tmp_path / "partial.xlsx"
    _write_receipts_ods(xlsx, partial)
    assert _try_parse_live(xlsx) is None
