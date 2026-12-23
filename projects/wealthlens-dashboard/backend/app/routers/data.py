"""Data endpoints — serves processed CSV datasets as JSON.

Provides dataset listing, paginated data access, metadata with
source citations for every dataset, and a health-check endpoint
that reports CSV availability.
"""

from __future__ import annotations

import json
import logging
import math
import os
from datetime import UTC, date, datetime
from pathlib import Path as FilePath
from typing import Any, Literal

import pandas as pd
from fastapi import APIRouter, HTTPException, Path, Query, Response
from fastapi.responses import StreamingResponse
from pydantic import BaseModel

from app.routers.schemas import (
    DatasetColumnsResponse,
    DatasetListResponse,
    DatasetMetadataResponse,
    DatasetSummaryResponse,
    FreshnessResponse,
    PaginatedDatasetResponse,
)


class SourceMetadataResponse(DatasetMetadataResponse):
    """Expose the checked source evidence used by the child-poverty caveat."""

    download_url: str | None = None
    tables: list[str] | None = None
    period: str | None = None
    measure: str | None = None


class AllSourceMetadataResponse(BaseModel):
    """Catalogue metadata including the same source evidence as individual entries."""

    datasets: list[SourceMetadataResponse]


logger = logging.getLogger("wealthlens.data")

router = APIRouter()

DATA_DIR = FilePath(__file__).resolve().parents[3] / "data" / "processed"

# Cache durations — data is updated weekly at most, so cache aggressively.
_CACHE_METADATA = "public, max-age=3600"  # 1 hour for list/metadata endpoints
_CACHE_DATA = "public, max-age=300"  # 5 minutes for paginated data (params vary)

# Cache for metadata derived from CSV reads (row_count, columns).
# Populated lazily by _build_metadata to avoid re-reading CSVs on every
# metadata request.  Safe because the processed data is read-only at runtime.
# Cache is populated once per process lifetime. Restart the server after
# pipeline re-runs to pick up new or changed data files.
_metadata_cache: dict[str, tuple[int, list[str]]] = {}

DATASETS: dict[str, str] = {
    "wealth-shares": "wid_wealth_shares_gb.csv",
    "housing-affordability": "ons_housing_affordability_by_region.csv",
    "wealth-by-decile": "ons_wealth_by_decile.csv",
    "cgt-concentration": "hmrc_cgt_concentration.csv",
    "productivity-pay": "productivity_pay_gap.csv",
    "gdhi-by-region": "ons_gdhi_by_region.csv",
    "tax-composition": "tax_composition.csv",
    "boe-rates": "boe_rates.csv",
    "child-poverty": "child_poverty_by_region.csv",
    "wage-stagnation": "wage_stagnation.csv",
    "wealth-by-age": "wealth_by_age.csv",
}

# Source citations — every dataset must document where the data came from.
DATASET_META: dict[str, dict[str, Any]] = {
    "wealth-shares": {
        "description": "Top 1%/10% wealth shares in the UK",
        "source": "World Inequality Database",
        "source_url": "https://wid.world/",
        "access_date": "2026-05-14",
    },
    "housing-affordability": {
        "description": "House price to earnings ratio by region",
        "source": "ONS",
        "source_url": (
            "https://www.ons.gov.uk/peoplepopulationandcommunity/housing/"
            "datasets/ratioofhousepricetoworkplacebasedearnings"
            "lowerquartileandmedian"
        ),
        "access_date": "2026-05-14",
    },
    "wealth-by-decile": {
        "description": "Total net wealth by decile",
        "source": "ONS Wealth and Assets Survey",
        "source_url": (
            "https://www.ons.gov.uk/peoplepopulationandcommunity/"
            "personalandhouseholdfinances/incomeandwealth/datasets/"
            "totalwealthwealthingreatbritain"
        ),
        "access_date": "2026-05-14",
    },
    "cgt-concentration": {
        "description": "Capital gains by size of gain",
        "source": "HMRC",
        "source_url": "https://www.gov.uk/government/statistics/capital-gains-tax-statistics",
        "access_date": "2026-05-14",
    },
    "productivity-pay": {
        "description": "UK output per hour vs. real average weekly earnings, indexed to 100 at 2000",
        "source": "ONS output per hour (LZVB) and average weekly earnings (KAB9), deflated by CPIH (L522)",
        "source_url": (
            "https://www.ons.gov.uk/employmentandlabourmarket/peopleinwork/labourproductivity/timeseries/lzvb/prdy"
        ),
        "access_date": "2026-12-22",
    },
    "gdhi-by-region": {
        "description": "Gross disposable household income per head by region",
        "source": "ONS Regional GDHI",
        "source_url": (
            "https://www.ons.gov.uk/economy/regionalaccounts/"
            "grossdisposablehouseholdincome/datasets/"
            "regionalgrossdisposablehouseholdincomegdhi"
        ),
        "access_date": "2026-05-16",
    },
    "tax-composition": {
        "description": "UK cash receipts from five taxes: work taxes (Income Tax, NICs) vs wealth taxes (CGT, IHT, SDLT)",
        "source": "HMRC tax receipts and NIC statistics (NS_Table.ods, cash receipts)",
        "source_url": "https://www.gov.uk/government/statistics/hmrc-tax-and-nics-receipts-for-the-uk",
        "access_date": "2026-12-22",
    },
    "boe-rates": {
        "description": "Monthly average of official Bank Rate (BoE IUMABEDR) and CPI annual inflation (ONS D7G7, MM23).",
        "source": "Bank of England / ONS",
        "source_url": "https://www.bankofengland.co.uk/boeapps/database/",
        # The access date belongs to the recorded fetch, never a hard-coded API vintage.
        "access_date": "",
    },
    "child-poverty": {
        "description": "HBAI regional relative low income after housing costs, 2022/23 to 2024/25 (three-year average)",
        "source": "DWP Households Below Average Income (HBAI), tables 4.16ts and 4.17ts",
        "source_url": "https://www.gov.uk/government/statistics/households-below-average-income-for-financial-years-ending-1995-to-2025",
        "access_date": "2026-12-22",
        "download_url": "https://assets.publishing.service.gov.uk/media/69c2902a7e02b81c0d1c7762/hbai-data_tables-2025.zip",
        "tables": ["4.16ts", "4.17ts"],
        "period": "2022/23 to 2024/25 (three-year average)",
        "measure": "Children below 60% of contemporary median equivalised disposable household income after housing costs",
    },
    "wage-stagnation": {
        "description": "Median gross weekly pay, all employees, nominal and in 2024 prices",
        "source": "ONS Annual Survey of Hours and Earnings (ASHE), Table 1.1a, with CPI index D7BT",
        "source_url": (
            "https://www.ons.gov.uk/employmentandlabourmarket/peopleinwork/earningsandworkinghours/datasets/allemployeesashetable1"
        ),
        "access_date": "2026-12-22",
    },
    "wealth-by-age": {
        "description": (
            "Median household wealth by age of the household head, Great Britain, "
            "2006 to 2008 and 2018 to 2020"
        ),
        "source": "ONS Wealth and Assets Survey (ad hoc 006054 and 14240) and CPIH deflators (Table 2.15)",
        "source_url": (
            "https://www.ons.gov.uk/peoplepopulationandcommunity/"
            "personalandhouseholdfinances/incomeandwealth/adhocs/"
            "14240meanandmedianwealthbycomponentandageofhouseholdreferencepersonhrpgreatbritainapril2018tomarch2020"
        ),
        "access_date": "2026-12-23",
        "sources": [
            {
                "name": "ONS ad hoc 006054, wealth by age 2006 to 2008",
                "url": (
                    "https://www.ons.gov.uk/peoplepopulationandcommunity/"
                    "personalandhouseholdfinances/incomeandwealth/adhocs/"
                    "006054breakdownoftotalwealthbyagebandjuly2006tojune2014"
                ),
            },
            {
                "name": "ONS ad hoc 14240, wealth by age 2018 to 2020",
                "url": (
                    "https://www.ons.gov.uk/peoplepopulationandcommunity/"
                    "personalandhouseholdfinances/incomeandwealth/adhocs/"
                    "14240meanandmedianwealthbycomponentandageofhouseholdreferencepersonhrpgreatbritainapril2018tomarch2020"
                ),
            },
            {
                "name": "ONS Table 2.15, price deflators",
                "url": (
                    "https://www.ons.gov.uk/peoplepopulationandcommunity/"
                    "personalandhouseholdfinances/incomeandwealth/datasets/"
                    "totalwealthwealthingreatbritain"
                ),
            },
        ],
    },
}


def _child_poverty_source_matches(sidecar: dict[str, Any]) -> bool:
    """Require the pinned HBAI source, tables, AHC measure and averaging period.

    The access date is the fetch's own record (any ISO date), not part of the pin:
    the download URL already pins the exact table pack.
    """
    expected = DATASET_META["child-poverty"]
    try:
        date.fromisoformat(sidecar["access_date"])
    except (KeyError, TypeError, ValueError):
        return False
    return all(
        sidecar.get(key) == expected[key]
        for key in ("source", "source_url", "download_url", "tables", "period", "measure")
    )


def _metadata_citation(dataset_name: str, data_type: str | None) -> dict[str, Any]:
    """Never certify retained legacy child-poverty files with the HBAI citation."""
    if dataset_name == "child-poverty" and data_type not in ("live_ons", "static_published"):
        return {
            "description": "Child poverty figures with unverified source, measure and period",
            "source": "Unverified child-poverty data",
            "source_url": "",
            "access_date": "",
        }
    if dataset_name == "child-poverty":
        # Verified above, so the sidecar exists and carries an ISO access date.
        sidecar_path = (DATA_DIR / DATASETS[dataset_name]).with_suffix(".meta.json")
        try:
            access_date = json.loads(sidecar_path.read_bytes())["access_date"]
        except (OSError, ValueError, KeyError, TypeError):
            access_date = DATASET_META[dataset_name]["access_date"]
        return {**DATASET_META[dataset_name], "access_date": access_date}
    return dict(_citation_metadata(dataset_name))


def _read_csv(dataset_name: str) -> pd.DataFrame:
    """Read a dataset CSV, raising appropriate HTTP errors.

    Handles missing files (503) and corrupt/locked/empty/encoding issues
    so that callers always receive a clear error message with the dataset
    name rather than an opaque 500.  The OSError catch covers
    PermissionError, IsADirectoryError, FileNotFoundError (TOCTOU race),
    and Windows file-locking errors.
    """
    csv_path = DATA_DIR / DATASETS[dataset_name]
    if not csv_path.exists():
        logger.warning("Dataset file not found: %s", dataset_name)
        raise HTTPException(
            status_code=503,
            detail=f"Dataset file not found: {dataset_name} — run the pipeline first",
        )
    try:
        return pd.read_csv(csv_path)
    except (
        pd.errors.ParserError,
        pd.errors.EmptyDataError,
        OSError,
        UnicodeDecodeError,
    ) as e:
        # Log the full traceback server-side (logger.exception, in an except
        # block) — the underlying exception can include the filesystem path
        # (e.g. OSError "[Errno 13] ... '/abs/path.csv'"), which is exactly the
        # diagnostic detail we want in logs, never in the response. Defence-in-
        # depth: the registered 5xx handler already replaces the detail of any
        # >=500 response with a generic message, so the exception was not
        # client-visible — but don't BUILD a detail string out of a raw
        # exception regardless. dataset_name is a validated DATASETS allowlist
        # slug, so it is safe to echo back in the (generic) detail.
        logger.exception("Failed to read dataset '%s'", dataset_name)
        raise HTTPException(
            status_code=503,
            detail=f"Failed to read dataset '{dataset_name}'",
        ) from e


def _citation_metadata(dataset_name: str) -> dict[str, Any]:
    """Prefer recorded pipeline citations, then the committed last-good static reference."""
    if dataset_name != "boe-rates":
        return DATASET_META[dataset_name]
    sidecar_path = (DATA_DIR / DATASETS[dataset_name]).with_suffix(".meta.json")
    static_path = FilePath(__file__).resolve().parents[3] / "frontend/public/data/boe-rates-metadata.json"
    for path in (sidecar_path, static_path):
        try:
            metadata = json.loads(path.read_bytes())
            sources = metadata["sources"]
            if not isinstance(sources, list) or not sources:
                continue
            return {
                "description": metadata["description"],
                "source": " / ".join(source["name"] for source in sources),
                "source_url": metadata.get("source_url", sources[0]["url"]),
                "access_date": metadata.get("access_date") or "",
                "sources": sources,
            }
        except (OSError, ValueError, KeyError, TypeError):
            # The data_type helper independently marks missing/corrupt evidence unverified.
            continue
    # Backend-only distributions may omit the static assets. Keep the catalog available.
    return {**DATASET_META[dataset_name], "sources": []}


def _build_metadata(dataset_name: str) -> dict[str, Any]:
    """Build the full metadata dict for a single dataset.

    Uses a module-level cache so that CSV files are only read once for
    row_count and column information.
    """
    if dataset_name not in _metadata_cache:
        df = _read_csv(dataset_name)
        row_count = len(df)
        _metadata_cache[dataset_name] = (row_count, list(df.columns))
        logger.info("Cached metadata for %s (%d rows)", dataset_name, row_count)

    row_count, columns = _metadata_cache[dataset_name]

    last_updated = _get_last_updated(dataset_name)
    data_type = _get_data_type(dataset_name)
    meta = _metadata_citation(dataset_name, data_type)

    return {
        "name": dataset_name,
        **meta,
        "available": True,
        "row_count": row_count,
        "columns": columns,
        "last_updated": last_updated,
        "data_type": data_type,
        **{key: meta[key] for key in ("download_url", "tables", "period", "measure") if key in meta},
    }


def _build_metadata_safe(dataset_name: str) -> dict[str, Any]:
    """Per-dataset metadata that DEGRADES rather than failing the whole catalog.

    The /metadata catalog must keep serving every dataset's source citations even
    if one CSV is temporarily missing (a partial pipeline run) — source-citation
    visibility is mission-critical. On ANY per-dataset failure this returns the
    static citation fields with available=False, row_count=None, columns=[] (the
    last_updated/data_type helpers already degrade to None), mirroring the
    per-dataset degradation the freshness/health endpoints already use. The
    single-dataset endpoint stays strict (503), so it never returns available=False.

    The catch is intentionally broad (any Exception, logged with traceback): the
    whole point is that one dataset can never black out the catalog, so an
    unexpected read-time error degrades just that entry rather than 503-ing all.

    LIMITATION: row_count/columns are cached for a successfully-read dataset (see
    _metadata_cache), so a CSV deleted *after* it was first read still reports
    available=True until the cache is cleared or the process restarts — consistent
    with the cache's documented restart-to-refresh contract. The uncached
    /api/health/data endpoint always reflects current filesystem state.
    """
    try:
        return _build_metadata(dataset_name)
    except Exception:
        logger.exception("metadata: %s unavailable; serving citation-only entry", dataset_name)
        # The recovery path must NOT itself raise — its whole purpose is to keep the
        # catalog up when one dataset fails — so degrade each provenance helper to
        # None on any error (a single bad sidecar can never 500 every dataset's
        # citations). The helpers already swallow expected errors; this is the
        # belt-and-braces backstop for anything unexpected.
        try:
            last_updated = _get_last_updated(dataset_name)
        except Exception:
            logger.exception("metadata recovery: last_updated failed for %s", dataset_name)
            last_updated = None
        try:
            data_type = _get_data_type(dataset_name)
        except Exception:
            logger.exception("metadata recovery: data_type failed for %s", dataset_name)
            data_type = "unverified" if dataset_name in ("productivity-pay", "boe-rates", "child-poverty") else None
        meta = _metadata_citation(dataset_name, data_type)
        return {
            "name": dataset_name,
            **meta,
            "available": False,
            "row_count": None,
            "columns": [],
            "last_updated": last_updated,
            "data_type": data_type,
        }


# --- Freshness tracking ---
# Thresholds for classifying dataset freshness.
FRESHNESS_FRESH_HOURS = 168  # 7 days
FRESHNESS_STALE_HOURS = 720  # 30 days


def _get_last_updated(dataset_name: str) -> str | None:
    """Return the ISO 8601 UTC modification time of a dataset's CSV file.

    Returns None if the file does not exist or cannot be stat'd.
    """
    csv_path = DATA_DIR / DATASETS[dataset_name]
    try:
        mtime = csv_path.stat().st_mtime
        return datetime.fromtimestamp(mtime, tz=UTC).isoformat()
    except OSError as exc:
        logger.warning("Cannot stat dataset %s: %s", dataset_name, exc)
        return None


def _get_data_type(dataset_name: str) -> str | None:
    """Return the ``data_type`` from a dataset's ``.meta.json`` sidecar.

    The data pipelines write a sidecar (e.g. ``productivity_pay_gap.meta.json``)
    next to each processed CSV recording provenance:
    - ``"live_ons"`` — fetched live from the official source;
    - ``"illustrative_fallback"`` — an illustrative composite (figures are
      derived/example, not official); the frontend surfaces a data-honesty caveat;
    - ``"static_published"`` — REAL published figures compiled statically into the
      repo (not a live fetch and not invented), e.g. child poverty. Distinct from
      ``illustrative_fallback`` precisely so the UI never mislabels real
      published data as "example data".

    Deliberately UNCACHED (unlike row_count/columns): a pipeline rerun that
    switches a dataset between live and fallback data must be reflected without
    a server restart. CSV provenance markers are corroborated on every read.

    Missing provenance for productivity-pay, boe-rates (which can be synthetic) or
    child-poverty, invalid sidecars, mismatched HBAI source evidence and contradictory
    CSV markers return "unverified". Other legacy datasets without a sidecar retain
    None; verified static_published data stays genuine.
    """
    sidecar_path = (DATA_DIR / DATASETS[dataset_name]).with_suffix(".meta.json")
    try:
        raw = sidecar_path.read_bytes()
    except FileNotFoundError:
        return "unverified" if dataset_name in ("productivity-pay", "boe-rates", "child-poverty") else None
    except OSError as exc:
        # A present-but-unreadable sidecar is an error, not "no provenance": for an
        # illustrative dataset, unknown provenance must retain a public caveat.
        logger.warning("Cannot read data_type sidecar for %s: %s", dataset_name, exc)
        return "unverified"
    try:
        # json.loads decodes the bytes itself: malformed JSON raises JSONDecodeError,
        # and non-UTF8 byte corruption raises UnicodeDecodeError (a ValueError, NOT an
        # OSError) — both must be caught here, or a binary-corrupt sidecar would
        # escape and 500 the whole /metadata catalog.
        sidecar = json.loads(raw)
    except (json.JSONDecodeError, UnicodeDecodeError) as exc:
        logger.warning("Corrupt data_type sidecar for %s: %s", dataset_name, exc)
        return "unverified"
    value = sidecar.get("data_type") if isinstance(sidecar, dict) else None
    if not isinstance(value, str) or value not in ("live_ons", "illustrative_fallback", "static_published"):
        logger.warning("Invalid data_type sidecar for %s", dataset_name)
        return "unverified"
    if dataset_name == "child-poverty" and not _child_poverty_source_matches(sidecar):
        logger.warning("Unverified HBAI source, tables or period for child-poverty")
        return "unverified"
    # Read uncached so a pipeline rerun cannot leave a stale provenance decision.
    try:
        df = _read_csv(dataset_name)
    except HTTPException:
        return "unverified"
    if "data_type" in df.columns and not df["data_type"].eq(value).all():
        logger.warning("Conflicting CSV and sidecar data_type for %s", dataset_name)
        return "unverified"
    return value


def _freshness_status(age_hours: float) -> Literal["fresh", "stale", "expired"]:
    """Classify a dataset's age into fresh/stale/expired."""
    if age_hours <= FRESHNESS_FRESH_HOURS:
        return "fresh"
    if age_hours <= FRESHNESS_STALE_HOURS:
        return "stale"
    return "expired"


def health_data() -> dict[str, Any]:
    """Check availability of all configured CSV datasets.

    Returns overall status (healthy/degraded/unavailable) plus per-dataset
    detail including file size when available.  No auth required — this is
    a health / monitoring endpoint.
    """
    datasets_status: dict[str, dict[str, Any]] = {}
    available_count = 0

    for name, filename in DATASETS.items():
        csv_path = DATA_DIR / filename
        entry: dict[str, Any] = {"file": filename}
        try:
            with open(csv_path, "rb") as f:
                size = os.fstat(f.fileno()).st_size
            entry["available"] = True
            entry["size_bytes"] = size
            available_count += 1
        except OSError as exc:
            entry["available"] = False
            entry["error"] = getattr(exc, "strerror", None) or type(exc).__name__
        datasets_status[name] = entry

    total = len(DATASETS)
    if available_count == total:
        status = "healthy"
    elif available_count > 0:
        status = "degraded"
    else:
        status = "unavailable"

    logger.info("Health check: %s (%d/%d datasets available)", status, available_count, total)

    return {
        "status": status,
        "datasets": datasets_status,
        "available_count": available_count,
        "total_count": total,
    }


@router.get("/", response_model=DatasetListResponse, summary="List available datasets")
def list_datasets(response: Response) -> dict[str, list[str]]:
    """Return the names of all configured datasets.

    The returned list can be used to build URLs for the paginated data
    and metadata endpoints.
    """
    response.headers["Cache-Control"] = _CACHE_METADATA
    return {"datasets": list(DATASETS.keys())}


@router.get(
    "/freshness",
    response_model=FreshnessResponse,
    summary="Dataset freshness status",
)
def dataset_freshness(response: Response) -> dict[str, Any]:
    """Return freshness status for all datasets.

    Reads the modification time of each CSV file to determine how
    recently the data was updated.  Classifies each dataset as
    fresh (within 7 days), stale (within 30 days), or expired (older).
    Returns null for last_updated and age_hours if the file is missing.
    """
    response.headers["Cache-Control"] = _CACHE_METADATA
    now = datetime.now(tz=UTC)
    datasets_freshness: dict[str, dict[str, Any]] = {}

    for name in DATASETS:
        csv_path = DATA_DIR / DATASETS[name]
        try:
            mtime = csv_path.stat().st_mtime
            last_updated_dt = datetime.fromtimestamp(mtime, tz=UTC)
            # Clamp at 0: a file mtime in the future (clock skew across build/deploy
            # hosts, restore-from-backup, an image with future-dated files) would make
            # age negative, which fails the response model's age_hours>=0 and 500s the
            # WHOLE endpoint (blacking out every dataset). A future-dated file is simply
            # treated as just-updated (fresh).
            age_hours = max(0.0, (now - last_updated_dt).total_seconds() / 3600)
            datasets_freshness[name] = {
                "last_updated": last_updated_dt.isoformat(),
                "age_hours": round(age_hours, 1),
                "status": _freshness_status(age_hours),
            }
        except OSError as exc:
            logger.warning("Cannot stat dataset %s for freshness: %s", name, exc)
            datasets_freshness[name] = {
                "last_updated": None,
                "age_hours": None,
                "status": "unknown",
            }

    return {
        "datasets": datasets_freshness,
        "thresholds": {
            "fresh_hours": FRESHNESS_FRESH_HOURS,
            "stale_hours": FRESHNESS_STALE_HOURS,
        },
    }


@router.get(
    "/metadata",
    response_model=AllSourceMetadataResponse,
    summary="Metadata for all datasets",
)
def all_datasets_metadata(response: Response) -> dict[str, list[dict[str, Any]]]:
    """Return metadata with source citations for every dataset.

    Each entry includes the dataset description, data source name and URL,
    access date, row count, and column names. If a dataset's CSV is missing or
    unreadable, that entry degrades to ``available: false`` (citations still
    present, row_count null, columns empty) rather than failing the whole
    catalog — see ``_build_metadata_safe``.
    """
    response.headers["Cache-Control"] = _CACHE_METADATA
    # Build defensively: one missing/unreadable CSV must not 503 the whole catalog
    # (and take down every other dataset's source citations with it).
    return {"datasets": [_build_metadata_safe(name) for name in DATASETS]}


@router.get(
    "/{dataset_name}/metadata",
    response_model=SourceMetadataResponse,
    summary="Metadata for one dataset",
)
def dataset_metadata(
    response: Response,
    dataset_name: str = Path(
        ...,
        pattern=r"^[a-z0-9-]{1,50}$",
        description="Dataset identifier (lowercase, digits, hyphens only)",
    ),
) -> dict[str, Any]:
    """Return metadata with source citation for a single dataset.

    Args:
        dataset_name: Slug identifying the dataset (e.g. ``wealth-shares``).

    Raises:
        HTTPException 404: If *dataset_name* is not recognised.
    """
    if dataset_name not in DATASETS:
        raise HTTPException(status_code=404, detail=f"Unknown dataset: {dataset_name}")
    response.headers["Cache-Control"] = _CACHE_METADATA
    return _build_metadata(dataset_name)


@router.get("/{dataset_name}/columns", response_model=DatasetColumnsResponse)
def dataset_columns(
    dataset_name: str = Path(
        ...,
        pattern=r"^[a-z0-9-]{1,50}$",
        description="Dataset identifier (lowercase, digits, hyphens only)",
    ),
) -> dict[str, Any]:
    """Return per-column metadata: dtype, null count, unique count."""
    if dataset_name not in DATASETS:
        raise HTTPException(status_code=404, detail=f"Unknown dataset: {dataset_name}")

    if dataset_name in _columns_cache:
        return _columns_cache[dataset_name]

    df = _read_csv(dataset_name)
    columns = []
    for col in df.columns:
        columns.append(
            {
                "name": col,
                "dtype": str(df[col].dtype),
                "null_count": int(df[col].isna().sum()),
                "unique_count": int(df[col].nunique()),
            }
        )
    result: dict[str, Any] = {"dataset": dataset_name, "row_count": len(df), "columns": columns}
    _columns_cache[dataset_name] = result
    return result


_columns_cache: dict[str, dict[str, Any]] = {}

_summary_cache: dict[str, dict[str, Any]] = {}


@router.get(
    "/{dataset_name}/summary", response_model=DatasetSummaryResponse, summary="Summary statistics for a dataset"
)
def dataset_summary(
    dataset_name: str = Path(
        ...,
        pattern=r"^[a-z0-9-]{1,50}$",
        description="Dataset identifier (lowercase, digits, hyphens only)",
    ),
) -> dict[str, Any]:
    """Return descriptive statistics for numeric columns in a dataset."""
    if dataset_name not in DATASETS:
        raise HTTPException(status_code=404, detail=f"Unknown dataset: {dataset_name}")

    if dataset_name in _summary_cache:
        return _summary_cache[dataset_name]

    df = _read_csv(dataset_name)
    numeric_cols = df.select_dtypes(include="number").columns.tolist()

    summaries = []
    for col in numeric_cols:
        series = df[col].dropna()
        summaries.append(
            {
                "column": col,
                "count": int(series.count()),
                "mean": round(float(series.mean()), 4) if len(series) > 0 else None,
                "std": round(float(series.std()), 4) if len(series) > 1 else None,
                "min": round(float(series.min()), 4) if len(series) > 0 else None,
                "max": round(float(series.max()), 4) if len(series) > 0 else None,
                "median": round(float(series.median()), 4) if len(series) > 0 else None,
            }
        )

    result: dict[str, Any] = {
        "dataset": dataset_name,
        "row_count": len(df),
        "numeric_columns": summaries,
    }
    _summary_cache[dataset_name] = result
    return result


@router.get("/{dataset_name}/download", summary="Download dataset as CSV")
def download_dataset(
    dataset_name: str = Path(
        ...,
        pattern=r"^[a-z0-9-]{1,50}$",
        description="Dataset identifier (lowercase, digits, hyphens only)",
    ),
) -> StreamingResponse:
    """Download a dataset as a CSV file streamed directly from disk."""
    if dataset_name not in DATASETS:
        raise HTTPException(status_code=404, detail=f"Unknown dataset: {dataset_name}")

    csv_path = DATA_DIR / DATASETS[dataset_name]
    if not csv_path.exists():
        raise HTTPException(
            status_code=503,
            detail=f"Dataset file not found: {dataset_name} — run the pipeline first",
        )

    # Open (and stat) BEFORE building the response: once StreamingResponse starts, the 200
    # status and Content-Length are already sent, so a failure inside the generator would
    # surface as a truncated 200 instead of an error status.
    try:
        f = open(csv_path, "rb")  # noqa: SIM115 - closed by iterfile once streaming ends
        size = os.fstat(f.fileno()).st_size
    except OSError as e:
        # Covers PermissionError, FileNotFoundError (TOCTOU race) and Windows file locks.
        # The exception text may hold the filesystem path, so log it, never echo it.
        logger.exception("Failed to open dataset '%s' for download", dataset_name)
        raise HTTPException(
            status_code=503,
            detail=f"Failed to read dataset '{dataset_name}'",
        ) from e

    def iterfile():
        with f:
            yield from f

    return StreamingResponse(
        iterfile(),
        media_type="text/csv",
        headers={
            "Content-Disposition": f'attachment; filename="{dataset_name}.csv"',
            "Content-Length": str(size),
        },
    )


@router.get(
    "/{dataset_name}",
    response_model=PaginatedDatasetResponse,
    summary="Get paginated dataset rows",
)
def get_dataset(
    response: Response,
    dataset_name: str = Path(
        ...,
        pattern=r"^[a-z0-9-]{1,50}$",
        description="Dataset identifier (lowercase, digits, hyphens only)",
    ),
    page: int = Query(default=1, ge=1, description="Page number (1-indexed)"),
    limit: int = Query(default=100, ge=1, le=1000, description="Rows per page (max 1000)"),
) -> dict[str, Any]:
    """Return a processed dataset as a paginated list of row objects.

    Args:
        dataset_name: Slug identifying the dataset (e.g. ``wealth-shares``).
        page: 1-indexed page number.  Defaults to ``1``.
        limit: Number of rows per page, between 1 and 1000.  Defaults to ``100``.

    Raises:
        HTTPException 404: If *dataset_name* is not recognised.
    """
    if dataset_name not in DATASETS:
        raise HTTPException(status_code=404, detail=f"Unknown dataset: {dataset_name}")

    response.headers["Cache-Control"] = _CACHE_DATA
    df = _read_csv(dataset_name)

    total = len(df)
    total_pages = math.ceil(total / limit) if total > 0 else 1

    start = (page - 1) * limit
    end = start + limit
    # Slice first, then replace NaN with None on the (<=limit-row) page so JSON
    # serialization emits explicit nulls instead of silently leaking pandas NaN.
    # NOTE: where(cond, other=None) is a no-op for NaN under pandas 3.x (it leaves
    # NaN in place), so cast to object first — that makes the substitution apply
    # across pandas 2.x and 3.x. (A leaked non-finite float would otherwise rely
    # entirely on FastAPI's serializer to coerce it to null, masking a missing/
    # suppressed source cell.) Doing this AFTER pagination keeps the object-cast
    # bounded to the returned page rather than the whole frame on every request.
    page_df = df.iloc[start:end].copy()
    page_df = page_df.astype(object).where(pd.notna(page_df), None)  # type: ignore[arg-type]

    return {
        "data": page_df.to_dict(orient="records"),
        "page": page,
        "limit": limit,
        "total": total,
        "total_pages": total_pages,
    }


# --- Module-level guard ---
# Fail fast at import time if someone adds a dataset to one dict but not the other.
assert set(DATASETS.keys()) == set(DATASET_META.keys()), (
    "DATASETS and DATASET_META keys must match — "
    f"DATASETS has {set(DATASETS.keys())}, DATASET_META has {set(DATASET_META.keys())}"
)
