"""Per-dataset data contracts for the static API generator.

``generate_static_api.py`` checks each dataset's rows against its contract before it
overwrites the committed last-good JSON, CSV and metadata. A contract is an explicit,
narrow statement of what the published rows must look like (row counts, labels, ranges,
sums). It is not a schema for every column: it exists to stop a misparsed upstream file
(a "Total" row read as a band, a level column read as a region name, ten deciles
replaced by two aggregate rows) from reaching the live site.

Each checker takes the rows as plain dicts and returns a list of problems. An empty list
means the rows are acceptable. Checkers never raise on malformed rows; they report.
"""

from __future__ import annotations

import itertools
import math
import re
from collections.abc import Callable
from datetime import date
from typing import Any

Rows = list[dict[str, Any]]

MAX_YEAR = date.today().year + 5

DECILE_LABELS = [
    "1st (poorest)", "2nd", "3rd", "4th", "5th", "6th", "7th", "8th", "9th", "10th (richest)",
]
# A bare ONS level label or code is never a region name.
_LEVEL_OR_CODE = re.compile(r"^(itl\d?|tl[a-z0-9]{0,5}|uk|other|nan|none|)$", re.IGNORECASE)
# The period the page text and headline figures of each dataset were written for. A file for
# any other period is refused, so the last-good data stays until the text is updated with it.
PUBLISHED_CGT_TAX_YEAR = "2024-25"
PUBLISHED_GDHI_YEAR = 2024
# productivity-pay is written for 2000 to 2025 (2000 = 100); tax-composition for 2018-19 to 2025-26.
PUBLISHED_PRODUCTIVITY_FIRST_YEAR = 2000
PUBLISHED_PRODUCTIVITY_LAST_YEAR = 2025
PUBLISHED_TAX_FIRST_YEAR = 2018
PUBLISHED_TAX_LAST_YEAR = "2025-26"
# Figures the two pages quote, to one decimal place. A revision that changes one of them is
# refused, so the chart and its text cannot disagree; update both together, then these.
PUBLISHED_PRODUCTIVITY_FIGURES: dict[int | str, dict[str, float]] = {
    2008: {"productivity_index": 113.5, "pay_index": 118.1},
    2009: {"productivity_index": 111.7, "pay_index": 115.8},
    2010: {"productivity_index": 115.9, "pay_index": 115.6},
    2018: {"productivity_index": 126.1, "pay_index": 115.0},
    2020: {"productivity_index": 136.8, "pay_index": 117.8},
    2025: {"productivity_index": 134.3, "pay_index": 123.7, "gap_pct": 8.6},
}
PUBLISHED_TAX_FIGURES: dict[int | str, dict[str, float]] = {
    "2023-24": {"work_taxes_bn": 454.4, "wealth_taxes_bn": 33.6, "cgt_bn": 14.5},
    "2024-25": {"cgt_bn": 13.7},
    "2025-26": {
        "income_tax_bn": 326.9, "nics_bn": 200.8, "cgt_bn": 24.3, "iht_bn": 8.5, "sdlt_bn": 15.2,
        "work_taxes_bn": 527.8, "wealth_taxes_bn": 47.9, "work_pct": 91.7, "wealth_pct": 8.3,
    },
}
# The highest and lowest areas the GDHI page names. If either is missing the text is wrong.
PUBLISHED_GDHI_AREAS = frozenset({"Westminster and City of London", "Leicester"})
_TOTAL_LABELS = frozenset({"total", "all", "grand total", "sub-total", "subtotal"})


def _num(value: Any) -> float | None:
    """Return a finite float for a real number, else None (bools and strings are not numbers)."""
    if isinstance(value, bool) or not isinstance(value, (int, float)):
        return None
    number = float(value)
    return number if math.isfinite(number) else None


def _col(rows: Rows, name: str, problems: list[str], *, allow_missing: bool = False) -> list[float | None]:
    """Collect a numeric column; report non-numeric cells (missing ones only if allowed)."""
    values: list[float | None] = []
    bad = 0
    for row in rows:
        number = _num(row.get(name))
        if number is None and not (allow_missing and row.get(name) is None):
            bad += 1
        values.append(number)
    if bad:
        problems.append(f"{bad} row(s) have a missing or non-numeric '{name}'")
    return values


def _one_period(rows: Rows, name: str, expected: str | int, problems: list[str]) -> None:
    """Every row must be for the period the page text describes."""
    found = sorted({str(row.get(name)) for row in rows})
    if any(row.get(name) != expected for row in rows):
        problems.append(f"{name} is {', '.join(found[:3])}, but the page text describes {expected}")


def _last_period(rows: Rows, name: str, expected: str | int, problems: list[str]) -> None:
    """The newest period must be the one the page text describes (older years may remain)."""
    values = [row.get(name) for row in rows if row.get(name) is not None]
    if values and max(values, key=str) != expected:
        problems.append(f"latest {name} is {max(values, key=str)}, but the page text describes {expected}")


def _every_period(rows: Rows, name: str, expected: list[Any], problems: list[str]) -> None:
    """The rows must be exactly the periods the page describes, with none missing."""
    found = {row.get(name) for row in rows}
    missing = [str(period) for period in expected if period not in found]
    if missing:
        problems.append(f"{name} is missing {', '.join(missing[:3])}, which the page text describes")
    extra = sorted(str(period) for period in found - set(expected))
    if extra:
        problems.append(f"{name} has {', '.join(extra[:3])}, which the page text does not describe")


def _quoted_figures(
    rows: Rows, name: str, figures: dict[int | str, dict[str, float]], problems: list[str]
) -> None:
    """Every figure the page quotes must still round to the quoted value."""
    by_period = {row.get(name): row for row in rows}
    for period, quoted in figures.items():
        for column, expected in quoted.items():
            value = _num(by_period.get(period, {}).get(column))
            if value is not None and round(value, 1) != expected:
                problems.append(f"{column} for {period} is {value:g}, but the page text says {expected:g}")


def _text(rows: Rows, name: str, problems: list[str]) -> list[str]:
    """Collect a text column; report missing or blank labels."""
    values = [str(row.get(name) or "").strip() for row in rows]
    if not all(values):
        problems.append(f"{sum(not v for v in values)} row(s) have a blank '{name}'")
    return values


def _min_rows(rows: Rows, minimum: int, problems: list[str]) -> bool:
    if len(rows) < minimum:
        problems.append(f"expected at least {minimum} rows, got {len(rows)}")
        return False
    return True


def _unique(values: list[Any], what: str, problems: list[str]) -> None:
    if len(set(values)) != len(values):
        problems.append(f"duplicate {what}")


def _in_range(values: list[float | None], low: float, high: float, what: str, problems: list[str]) -> None:
    outside = [v for v in values if v is not None and not low <= v <= high]
    if outside:
        problems.append(f"{what} outside {low:g} to {high:g}, e.g. {outside[0]:g}")


def check_wealth_shares(rows: Rows) -> list[str]:
    """WID shares: values are fractions in 0 to 1 and both headline percentiles exist."""
    problems: list[str] = []
    if not _min_rows(rows, 20, problems):
        return problems
    values = _col(rows, "value", problems)
    _in_range(values, 0.0, 1.0, "share value", problems)
    years = _col(rows, "year", problems)
    _in_range(years, 1800, MAX_YEAR, "year", problems)
    variables = _text(rows, "variable", problems)
    _unique(list(zip(years, variables, strict=True)), "(year, variable) pairs", problems)
    percentiles = {str(r.get("percentile") or "") for r in rows}
    for needed in ("p90p100", "p99p100"):
        if needed not in percentiles:
            problems.append(f"percentile {needed} is missing")
    by_key = {
        (r.get("year"), r.get("percentile")): _num(r.get("value")) for r in rows
    }
    for (year, percentile), top10 in by_key.items():
        if percentile != "p90p100" or top10 is None:
            continue
        top1 = by_key.get((year, "p99p100"))
        if top1 is not None and top1 > top10:
            problems.append(f"top 1% share exceeds top 10% share in {year}")
            break
    return problems


def check_housing_affordability(rows: Rows) -> list[str]:
    """House-price-to-earnings ratios are positive, one row per (region, year)."""
    problems: list[str] = []
    if not _min_rows(rows, 100, problems):
        return problems
    ratios = _col(rows, "ratio", problems)
    if any(v is not None and v <= 0 for v in ratios):
        problems.append("a housing ratio is zero or negative")
    _in_range(ratios, 0.0, 50.0, "housing ratio", problems)
    years = _col(rows, "year", problems)
    _in_range(years, 1990, MAX_YEAR, "year", problems)
    regions = _text(rows, "region", problems)
    _unique(list(zip(years, regions, strict=True)), "(region, year) pairs", problems)
    return problems


def check_wealth_by_decile(rows: Rows) -> list[str]:
    """Exactly ten deciles, in order and ascending (GBP billions).

    Net wealth can be below zero for the poorest tenth (ONS published -1.4 for July 2006
    to June 2008), so only that decile may be negative, and only slightly.
    """
    problems: list[str] = []
    labels = [str(r.get("decile") or "").strip() for r in rows]
    if labels != DECILE_LABELS:
        problems.append(f"deciles must be exactly {DECILE_LABELS}, got {labels}")
    values = _col(rows, "total_wealth_bn", problems)
    if None in values:
        return problems
    numbers = [v for v in values if v is not None]
    if any(v <= 0 for v in numbers[1:]):
        problems.append("a decile value above the poorest tenth is zero or negative")
    if any(b < a for a, b in itertools.pairwise(numbers)):
        problems.append("decile values are not ascending")
    _in_range(values, -100.0, 100_000.0, "decile wealth (GBP bn)", problems)
    return problems


def check_cgt_concentration(rows: Rows) -> list[str]:
    """Gain bands only: no total row, band shares add up to about 100 percent."""
    problems: list[str] = []
    if not _min_rows(rows, 5, problems):
        return problems
    bands = _text(rows, "gain_band", problems)
    if any(b.lower() in _TOTAL_LABELS for b in bands):
        problems.append("a total row is present as a gain band")
    lower = _col(rows, "band_lower", problems)
    _unique(lower, "band_lower values", problems)
    _in_range(lower, 0.0, 100_000_000.0, "band_lower", problems)
    gains = _col(rows, "total_gains_millions", problems)
    if any(v is not None and v < 0 for v in gains):
        problems.append("total_gains_millions is negative")
    shares = _col(rows, "share_of_gains_pct", problems)
    _in_range(shares, 0.0, 100.0, "share_of_gains_pct", problems)
    numbers = [v for v in shares if v is not None]
    if numbers and not 98.0 <= sum(numbers) <= 102.0:
        problems.append(f"share_of_gains_pct sums to {sum(numbers):.1f}, expected about 100")
    if numbers and max(numbers) >= 90.0:
        problems.append(f"one band holds {max(numbers):.1f}% of all gains")
    taxpayers = _col(rows, "share_of_taxpayers_pct", problems, allow_missing=True)
    present = [v for v in taxpayers if v is not None]
    if present and not 0.0 <= sum(present) <= 105.0:
        problems.append(f"share_of_taxpayers_pct sums to {sum(present):.1f}")
    _one_period(rows, "tax_year", PUBLISHED_CGT_TAX_YEAR, problems)
    return problems


def check_productivity_pay(rows: Rows) -> list[str]:
    """Indices are positive, equal 100 at the 2000 base year and run to the year the text names."""
    problems: list[str] = []
    if not _min_rows(rows, 20, problems):
        return problems
    years = _col(rows, "year", problems)
    _in_range(years, 1900, MAX_YEAR, "year", problems)
    _unique(years, "years", problems)
    for name in ("productivity_index", "pay_index"):
        values = _col(rows, name, problems)
        if any(v is not None and v <= 0 for v in values):
            problems.append(f"{name} is zero or negative")
        _in_range(values, 0.0, 1000.0, name, problems)
    _in_range(_col(rows, "gap_pct", problems), -50.0, 100.0, "gap_pct", problems)
    for row in rows:
        if row.get("year") == PUBLISHED_PRODUCTIVITY_FIRST_YEAR:
            for name in ("productivity_index", "pay_index"):
                value = _num(row.get(name))
                if value is not None and abs(value - 100.0) > 0.5:
                    problems.append(f"{name} is {value:g} at the 2000 base year, expected 100")
    if years and not any(y == PUBLISHED_PRODUCTIVITY_FIRST_YEAR for y in years):
        problems.append(f"year {PUBLISHED_PRODUCTIVITY_FIRST_YEAR} (the base year, 2000 = 100) is missing")
    _last_period(rows, "year", PUBLISHED_PRODUCTIVITY_LAST_YEAR, problems)
    _every_period(
        rows, "year",
        list(range(PUBLISHED_PRODUCTIVITY_FIRST_YEAR, PUBLISHED_PRODUCTIVITY_LAST_YEAR + 1)),
        problems,
    )
    _quoted_figures(rows, "year", PUBLISHED_PRODUCTIVITY_FIGURES, problems)
    return problems


def check_gdhi_by_region(rows: Rows) -> list[str]:
    """Region names are names (never ITL codes or levels), unique, with the UK present."""
    problems: list[str] = []
    if not _min_rows(rows, 10, problems):
        return problems
    names = _text(rows, "region", problems)
    codes = sorted({n for n in names if _LEVEL_OR_CODE.match(n)})
    if codes:
        problems.append(f"region name is a level or code: {codes[:3]}")
    if len(set(names)) != len(names):
        problems.append("duplicate region names")
    if "United Kingdom" not in names:
        problems.append("'United Kingdom' is missing")
    missing = sorted(PUBLISHED_GDHI_AREAS - set(names))
    if missing:
        problems.append(f"areas named in the page text are missing: {missing}")
    values = _col(rows, "gdhi_per_head", problems)
    _in_range(values, 5_000.0, 200_000.0, "gdhi_per_head (GBP)", problems)
    _one_period(rows, "year", PUBLISHED_GDHI_YEAR, problems)
    return problems


def check_tax_composition(rows: Rows) -> list[str]:
    """Tax year rows whose work and wealth totals and percentages are internally consistent."""
    problems: list[str] = []
    if not _min_rows(rows, 3, problems):
        return problems
    years = _text(rows, "year", problems)
    _unique(years, "years", problems)
    _last_period(rows, "year", PUBLISHED_TAX_LAST_YEAR, problems)
    last_start = int(PUBLISHED_TAX_LAST_YEAR[:4])
    _every_period(
        rows, "year",
        [f"{y}-{(y + 1) % 100:02d}" for y in range(PUBLISHED_TAX_FIRST_YEAR, last_start + 1)],
        problems,
    )
    _quoted_figures(rows, "year", PUBLISHED_TAX_FIGURES, problems)
    for row in rows:
        parts = {
            name: _num(row.get(name))
            for name in (
                "income_tax_bn", "nics_bn", "cgt_bn", "iht_bn", "sdlt_bn",
                "work_taxes_bn", "wealth_taxes_bn", "total_selected_bn", "work_pct", "wealth_pct",
            )
        }
        label = row.get("year")
        if any(v is None for v in parts.values()):
            problems.append(f"{label}: a tax figure is missing or non-numeric")
            continue
        if any(v < 0 for v in parts.values() if v is not None):  # type: ignore[operator]
            problems.append(f"{label}: a tax figure is negative")
        if abs(parts["work_pct"] + parts["wealth_pct"] - 100.0) > 1.0:  # type: ignore[operator]
            problems.append(f"{label}: work and wealth percentages do not sum to 100")
        if abs(parts["work_taxes_bn"] + parts["wealth_taxes_bn"] - parts["total_selected_bn"]) > 1.0:  # type: ignore[operator]
            problems.append(f"{label}: work plus wealth taxes differ from the selected total")
    return problems


def check_boe_rates(rows: Rows) -> list[str]:
    """Monthly Bank Rate and CPI series with unique ISO dates and plausible percentages."""
    problems: list[str] = []
    # 12 rows: the pipeline's labelled illustrative fallback (33 rows) must still pass;
    # the committed official series has 322.
    if not _min_rows(rows, 12, problems):
        return problems
    dates = _text(rows, "date", problems)
    _unique(dates, "dates", problems)
    if any(not re.match(r"^\d{4}-\d{2}-\d{2}$", d) for d in dates if d):
        problems.append("a date is not YYYY-MM-DD")
    bank = _col(rows, "bank_rate", problems, allow_missing=True)
    if not any(v is not None for v in bank):
        problems.append("no bank_rate values")
    _in_range(bank, 0.0, 25.0, "bank_rate", problems)
    _in_range(_col(rows, "cpi_annual", problems, allow_missing=True), -10.0, 30.0, "cpi_annual", problems)
    return problems


def check_child_poverty(rows: Rows) -> list[str]:
    """Regional child poverty: one row per region, percentages and counts plausible."""
    problems: list[str] = []
    if not _min_rows(rows, 9, problems):
        return problems
    names = _text(rows, "region", problems)
    _unique(names, "region names", problems)
    if any(_LEVEL_OR_CODE.match(n) for n in names if n):
        problems.append("a region name is a level or code")
    pct = _col(rows, "child_poverty_pct", problems)
    if any(v is not None and v <= 0 for v in pct):
        problems.append("child_poverty_pct is zero or negative")
    _in_range(pct, 0.0, 100.0, "child_poverty_pct", problems)
    _in_range(_col(rows, "national_avg_pct", problems), 0.0, 100.0, "national_avg_pct", problems)
    counts = _col(rows, "children_in_poverty", problems)
    if any(v is not None and v <= 0 for v in counts):
        problems.append("children_in_poverty is zero or negative")
    return problems


AGE_BANDS = [
    "16 to 24", "25 to 34", "35 to 44", "45 to 54", "55 to 64", "65 and over", "All ages",
]
# Figures the wealth-by-age page text quotes (pounds).
PUBLISHED_AGE_FIGURES: dict[int | str, dict[str, float]] = {
    "25 to 34": {"median_2006_08_in_2018_20_prices_gbp": 78_300, "median_2018_20_gbp": 76_800},
    "35 to 44": {"median_2006_08_in_2018_20_prices_gbp": 208_200, "median_2018_20_gbp": 198_100},
    "55 to 64": {"median_2006_08_in_2018_20_prices_gbp": 506_600, "median_2018_20_gbp": 556_100},
    "65 and over": {"median_2006_08_in_2018_20_prices_gbp": 386_000, "median_2018_20_gbp": 467_700},
    "All ages": {"median_2006_08_in_2018_20_prices_gbp": 252_900, "median_2018_20_gbp": 302_500},
}


def check_wealth_by_age(rows: Rows) -> list[str]:
    """Seven age bands in order; only the 65+ earlier figure is an upper limit."""
    problems: list[str] = []
    labels = [str(r.get("age_band") or "").strip() for r in rows]
    if labels != AGE_BANDS:
        problems.append(f"age bands must be exactly {AGE_BANDS}, got {labels}")
    for name in (
        "median_2006_08_gbp",
        "median_2006_08_in_2018_20_prices_gbp",
        "median_2018_20_gbp",
        "households_2006_08",
        "households_2018_20",
    ):
        values = _col(rows, name, problems)
        if any(v is not None and v <= 0 for v in values):
            problems.append(f"{name} is zero or negative")
    for row in rows:
        if row.get("then_is_upper_limit") is not (row.get("age_band") == "65 and over"):
            problems.append("then_is_upper_limit must be true for '65 and over' and for no other row")
            break
        limit_note = str(row.get("note_2006_08") or "").startswith("Upper limit, not a median")
        if limit_note is not row["then_is_upper_limit"]:
            problems.append("note_2006_08 must say 'Upper limit, not a median' exactly where it is one")
            break
    _quoted_figures(rows, "age_band", PUBLISHED_AGE_FIGURES, problems)
    return problems


CONTRACTS: dict[str, Callable[[Rows], list[str]]] = {
    "wealth-shares": check_wealth_shares,
    "housing-affordability": check_housing_affordability,
    "wealth-by-decile": check_wealth_by_decile,
    "cgt-concentration": check_cgt_concentration,
    "productivity-pay": check_productivity_pay,
    "gdhi-by-region": check_gdhi_by_region,
    "tax-composition": check_tax_composition,
    "boe-rates": check_boe_rates,
    "child-poverty": check_child_poverty,
    "wealth-by-age": check_wealth_by_age,
}


def contract_problems(slug: str, rows: Rows) -> list[str]:
    """Problems with ``rows`` for ``slug``; a slug with no contract has none to report."""
    check = CONTRACTS.get(slug)
    return check(rows) if check else []
