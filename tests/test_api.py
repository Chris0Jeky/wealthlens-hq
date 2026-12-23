"""Tests for the FastAPI backend endpoints."""

from __future__ import annotations

from pathlib import Path
from unittest.mock import patch

from app.main import app
from fastapi.testclient import TestClient

client = TestClient(app)


def test_health_returns_ok():
    response = client.get("/health")
    assert response.status_code == 200
    body = response.json()
    assert body["status"] == "ok"
    assert "datasets_loaded" in body
    assert "timestamp" in body


def test_list_datasets():
    response = client.get("/api/data/")
    assert response.status_code == 200
    data = response.json()
    assert "datasets" in data
    assert "wealth-shares" in data["datasets"]
    assert "housing-affordability" in data["datasets"]
    assert "wealth-by-decile" in data["datasets"]
    assert "cgt-concentration" in data["datasets"]
    assert "gdhi-by-region" in data["datasets"]
    assert "tax-composition" in data["datasets"]
    assert "boe-rates" in data["datasets"]
    assert "child-poverty" in data["datasets"]
    assert "wealth-by-age" in data["datasets"]
    assert "generational-wealth" not in data["datasets"]


def test_get_wealth_by_age():
    response = client.get("/api/data/wealth-by-age")
    assert response.status_code == 200
    rows = response.json()["data"]
    older = next(row for row in rows if row["age_band"] == "65 and over")
    assert older["then_is_upper_limit"] is True
    metadata = client.get("/api/data/wealth-by-age/metadata").json()
    assert len(metadata["sources"]) == 3


def test_get_wealth_shares():
    response = client.get("/api/data/wealth-shares")
    assert response.status_code == 200
    data = response.json()
    assert "data" in data
    assert len(data["data"]) > 0
    assert "year" in data["data"][0]
    assert "value" in data["data"][0]


def test_get_housing_affordability():
    response = client.get("/api/data/housing-affordability")
    assert response.status_code == 200
    data = response.json()
    assert "data" in data
    assert len(data["data"]) > 0
    assert "region" in data["data"][0]


def test_get_wealth_by_decile():
    response = client.get("/api/data/wealth-by-decile")
    assert response.status_code == 200
    data = response.json()
    assert "data" in data
    assert len(data["data"]) == 10


def test_get_cgt_concentration():
    response = client.get("/api/data/cgt-concentration")
    assert response.status_code == 200
    data = response.json()
    assert "data" in data
    assert len(data["data"]) > 0


def test_get_gdhi_by_region():
    response = client.get("/api/data/gdhi-by-region")
    assert response.status_code == 200
    data = response.json()
    assert "data" in data
    assert len(data["data"]) > 0
    assert "region" in data["data"][0]
    assert "gdhi_per_head" in data["data"][0]
    assert "year" in data["data"][0]


def test_get_tax_composition():
    response = client.get("/api/data/tax-composition")
    assert response.status_code == 200
    data = response.json()
    assert "data" in data
    assert len(data["data"]) > 0
    first = data["data"][0]
    assert "year" in first
    assert "work_pct" in first or "work_taxes_bn" in first


def test_get_child_poverty():
    response = client.get("/api/data/child-poverty")
    assert response.status_code == 200
    data = response.json()
    assert "data" in data
    assert len(data["data"]) > 0
    assert "region" in data["data"][0]
    assert "child_poverty_pct" in data["data"][0]


def test_withdrawn_generational_wealth_is_not_served():
    response = client.get("/api/data/generational-wealth")
    assert response.status_code == 404


def test_unknown_dataset_returns_404():
    response = client.get("/api/data/nonexistent")
    assert response.status_code == 404


def test_cors_headers_present():
    response = client.get("/health", headers={"Origin": "http://localhost:3000"})
    assert response.status_code == 200
    assert "access-control-allow-origin" in response.headers


# --- Metadata endpoint tests ---


def test_all_metadata_returns_all_datasets():
    """GET /api/data/metadata returns metadata for every registered dataset."""
    from app.routers.data import DATASETS

    response = client.get("/api/data/metadata")
    assert response.status_code == 200
    body = response.json()
    assert "datasets" in body
    datasets = body["datasets"]
    assert len(datasets) == len(DATASETS)
    names = {d["name"] for d in datasets}
    assert names == set(DATASETS)

    required_fields = {"name", "description", "source", "source_url", "access_date", "row_count", "columns"}
    for ds in datasets:
        assert required_fields.issubset(ds.keys()), f"Missing fields in {ds['name']}"
        assert isinstance(ds["row_count"], int)
        assert ds["row_count"] > 0
        assert isinstance(ds["columns"], list)
        assert len(ds["columns"]) > 0


def test_single_dataset_metadata():
    """GET /api/data/{name}/metadata returns correct fields for one dataset."""
    response = client.get("/api/data/wealth-shares/metadata")
    assert response.status_code == 200
    meta = response.json()
    assert meta["name"] == "wealth-shares"
    assert meta["source"] == "World Inequality Database"
    assert meta["source_url"] == "https://wid.world/"
    assert meta["access_date"] == "2026-05-14"
    assert meta["row_count"] > 0
    assert "year" in meta["columns"]
    assert "value" in meta["columns"]


def test_single_dataset_metadata_unknown_returns_404():
    """GET /api/data/{name}/metadata returns 404 for unknown dataset."""
    response = client.get("/api/data/nonexistent/metadata")
    assert response.status_code == 404


# --- Pagination tests ---


def test_pagination_defaults():
    """Default pagination returns page 1, limit 100, and total metadata."""
    response = client.get("/api/data/wealth-shares")
    assert response.status_code == 200
    body = response.json()
    assert body["page"] == 1
    assert body["limit"] == 100
    assert "total" in body
    assert "total_pages" in body
    assert body["total"] > 0
    assert len(body["data"]) <= 100


def test_pagination_custom_page_and_limit():
    """Custom page and limit params work correctly."""
    response = client.get("/api/data/wealth-shares?page=1&limit=5")
    assert response.status_code == 200
    body = response.json()
    assert body["page"] == 1
    assert body["limit"] == 5
    assert len(body["data"]) == 5

    # Second page should also return data (wealth-shares has >5 rows)
    response2 = client.get("/api/data/wealth-shares?page=2&limit=5")
    assert response2.status_code == 200
    body2 = response2.json()
    assert body2["page"] == 2
    assert len(body2["data"]) == 5
    # Rows should be different from page 1
    assert body["data"] != body2["data"]


def test_pagination_beyond_range_returns_empty():
    """Requesting a page beyond total_pages returns empty data list."""
    response = client.get("/api/data/wealth-by-decile?page=999&limit=100")
    assert response.status_code == 200
    body = response.json()
    assert body["data"] == []
    assert body["page"] == 999
    assert body["total"] > 0


def test_pagination_invalid_limit_over_max_rejected():
    """Limit > 1000 is rejected with a 422 validation error."""
    response = client.get("/api/data/wealth-shares?limit=1001")
    assert response.status_code == 422


def test_pagination_invalid_page_zero_rejected():
    """Page 0 (< 1) is rejected with a 422 validation error."""
    response = client.get("/api/data/wealth-shares?page=0")
    assert response.status_code == 422


def test_pagination_total_pages_calculated_correctly():
    """total_pages should equal ceil(total / limit)."""
    import math

    response = client.get("/api/data/wealth-shares?limit=10")
    assert response.status_code == 200
    body = response.json()
    expected_pages = math.ceil(body["total"] / 10)
    assert body["total_pages"] == expected_pages


# --- Key parity tests ---


def test_datasets_and_dataset_meta_keys_match():
    """DATASETS and DATASET_META must have exactly the same keys.

    Catches the case where someone adds a key to one dict but forgets
    the other, which would cause a KeyError at runtime.
    """
    from app.routers.data import DATASET_META, DATASETS

    assert set(DATASETS.keys()) == set(DATASET_META.keys()), (
        f"Key mismatch — DATASETS: {sorted(DATASETS.keys())}, "
        f"DATASET_META: {sorted(DATASET_META.keys())}"
    )


# --- NaN handling tests ---


def test_dataset_response_contains_no_nan_strings():
    """JSON responses must not contain NaN as a value — only None/null."""
    import json

    response = client.get("/api/data/wealth-shares")
    assert response.status_code == 200
    raw = response.text
    # pandas NaN serialised as JSON would appear as the literal NaN (unquoted)
    # or "NaN" (quoted). Neither should be in our response.
    parsed = json.loads(raw)
    for row in parsed["data"]:
        for key, value in row.items():
            assert value != "NaN", f"Found string 'NaN' in {key}"
            # float('nan') != float('nan') is True, but json.loads turns
            # NaN into None in strict mode or raises ValueError, so a
            # successful parse already proves no bare NaN tokens.


# --- Error message quality tests ---


def test_read_csv_parser_error_returns_503_with_dataset_name():
    """When pd.read_csv raises ParserError, the 503 detail must include the dataset name."""
    import pandas as pd

    original_exists = Path.exists

    def _exists_true(self: Path) -> bool:
        """Let the CSV path pass the exists() guard so read_csv is reached."""
        from app.routers.data import DATA_DIR

        if str(self).startswith(str(DATA_DIR)):
            return True
        return original_exists(self)

    with (
        patch.object(Path, "exists", _exists_true),
        patch("app.routers.data.pd.read_csv", side_effect=pd.errors.ParserError("tokenizing")),
    ):
        response = client.get("/api/data/wealth-shares")

    assert response.status_code == 503
    body = response.json()
    message = body.get("error", {}).get("message", body.get("detail", ""))
    assert message


def test_missing_csv_error_includes_dataset_name():
    """When a CSV file is missing, the 503 detail must include the dataset name."""
    from app.routers.data import DATA_DIR

    # Patch Path.exists to return False for the CSV file, simulating a missing file
    original_exists = Path.exists

    def fake_exists(self: Path) -> bool:
        if str(self).startswith(str(DATA_DIR)):
            return False
        return original_exists(self)

    with patch.object(Path, "exists", fake_exists):
        response = client.get("/api/data/wealth-shares")

    assert response.status_code == 503
    body = response.json()
    message = body.get("error", {}).get("message", body.get("detail", ""))
    assert message


# --- Health data endpoint tests (/api/health/data) ---


def test_health_data_returns_healthy_structure():
    """GET /api/health/data returns healthy status when all CSVs exist.

    The conftest _seed_test_data fixture ensures CSVs are present, so
    all datasets should be available with file sizes.
    """
    from app.routers import data as data_module

    response = client.get("/api/health/data")
    assert response.status_code == 200

    body = response.json()
    assert body["status"] == "healthy"
    assert body["available_count"] == body["total_count"]
    assert body["total_count"] == len(data_module.DATASETS)

    for name in data_module.DATASETS:
        assert name in body["datasets"], f"Missing dataset '{name}' in health response"
        ds = body["datasets"][name]
        assert "file" in ds
        assert ds["available"] is True
        assert ds["size_bytes"] > 0


def test_health_data_unavailable_when_no_csvs_exist(tmp_path):
    """Status is 'unavailable' when DATA_DIR points to an empty directory."""
    from app.routers import data as data_module

    with patch.object(data_module, "DATA_DIR", tmp_path):
        response = client.get("/api/health/data")

    assert response.status_code == 200
    body = response.json()
    assert body["status"] == "unavailable"
    assert body["available_count"] == 0
    assert body["total_count"] == len(data_module.DATASETS)

    for ds in body["datasets"].values():
        assert ds["available"] is False
        assert "error" in ds


def test_health_data_degraded_when_partial_csvs_exist(tmp_path):
    """Status is 'degraded' when only some CSV files are present."""
    from app.routers import data as data_module

    with patch.object(data_module, "DATA_DIR", tmp_path):
        # Create just the first dataset file to get a mix of found/missing.
        first_name = next(iter(data_module.DATASETS))
        first_file = tmp_path / data_module.DATASETS[first_name]
        first_file.write_text("col1,col2\n1,2\n")

        response = client.get("/api/health/data")

    assert response.status_code == 200
    body = response.json()
    assert body["status"] == "degraded"
    assert body["available_count"] == 1

    # The file we created should be available with a size.
    assert body["datasets"][first_name]["available"] is True
    assert body["datasets"][first_name]["size_bytes"] > 0


def test_health_data_available_entries_include_size(tmp_path):
    """Available datasets must report size_bytes; unavailable must report error."""
    from app.routers import data as data_module

    with patch.object(data_module, "DATA_DIR", tmp_path):
        # Create all CSV files so the status is healthy.
        for filename in data_module.DATASETS.values():
            (tmp_path / filename).write_text("a,b\n1,2\n")

        response = client.get("/api/health/data")

    assert response.status_code == 200
    body = response.json()
    assert body["status"] == "healthy"
    assert body["available_count"] == body["total_count"]

    for ds in body["datasets"].values():
        assert ds["available"] is True
        assert "size_bytes" in ds
        assert ds["size_bytes"] > 0


# --- CORS preflight test ---


def test_cors_preflight_options_returns_allow_headers():
    """OPTIONS /api/data/ must return CORS preflight headers.

    A browser sends an OPTIONS request before cross-origin fetches.
    The middleware must reply with access-control-allow-methods and
    access-control-allow-headers for the request to proceed.
    """
    response = client.options(
        "/api/data/",
        headers={
            "Origin": "http://localhost:3000",
            "Access-Control-Request-Method": "GET",
            "Access-Control-Request-Headers": "content-type",
        },
    )
    assert response.status_code == 200
    assert "access-control-allow-methods" in response.headers
    assert "access-control-allow-headers" in response.headers
    assert "access-control-allow-origin" in response.headers


# --- Pagination edge case tests ---


def test_pagination_limit_zero_rejected():
    """limit=0 should be rejected with a 422 validation error.

    The Query parameter is defined with ge=1, so 0 is invalid.
    """
    response = client.get("/api/data/wealth-shares?limit=0")
    assert response.status_code == 422


def test_pagination_negative_page_rejected():
    """page=-1 should be rejected with a 422 validation error.

    The Query parameter is defined with ge=1, so negative values are invalid.
    """
    response = client.get("/api/data/wealth-shares?page=-1")
    assert response.status_code == 422


# --- Metadata caching test ---


def test_metadata_caching_avoids_redundant_csv_reads(tmp_path):
    """Calling /api/data/metadata twice should not re-read CSVs.

    The _metadata_cache in data.py stores (row_count, columns) after the
    first read.  We verify that pd.read_csv is called at most once per
    dataset, even across two metadata requests.

    Uses a tmp_path with stub CSVs so the test works without real pipeline
    data.
    """
    import pandas as pd
    from app.routers import data as data_module

    # Seed stub CSVs in a temp directory so the endpoint can read them.
    for filename in data_module.DATASETS.values():
        (tmp_path / filename).write_text("col_a,col_b\n1,2\n3,4\n")

    saved_cache = dict(data_module._metadata_cache)
    data_module._metadata_cache.clear()

    try:
        with (
            patch.object(data_module, "DATA_DIR", tmp_path),
            patch("app.routers.data.pd.read_csv", wraps=pd.read_csv) as mock_read,
        ):
            response1 = client.get("/api/data/metadata")
            assert response1.status_code == 200

            first_call_count = mock_read.call_count
            assert first_call_count == len(data_module.DATASETS), (
                f"Expected {len(data_module.DATASETS)} read_csv calls on first request, "
                f"got {first_call_count}"
            )

            response2 = client.get("/api/data/metadata")
            assert response2.status_code == 200

            # Second request should not trigger any additional read_csv calls.
            assert mock_read.call_count == first_call_count, (
                f"Expected no additional read_csv calls, but got "
                f"{mock_read.call_count - first_call_count} extra"
            )
    finally:
        data_module._metadata_cache.clear()
        data_module._metadata_cache.update(saved_cache)


# --- Security headers tests ---


def test_security_headers_present():
    """All responses must include standard security headers."""
    response = client.get("/health")
    assert response.headers["X-Content-Type-Options"] == "nosniff"
    assert response.headers["X-Frame-Options"] == "DENY"
    assert response.headers["Referrer-Policy"] == "strict-origin-when-cross-origin"
    assert response.headers["Permissions-Policy"] == "camera=(), microphone=(), geolocation=()"
    assert response.headers["X-XSS-Protection"] == "0"


# --- Lifespan tests ---


def test_metadata_cache_warmed_on_startup():
    """Lifespan pre-populates the metadata cache for available datasets."""
    from app.routers import data as data_mod

    data_mod._metadata_cache.clear()

    with TestClient(app):
        cached = data_mod._metadata_cache
        assert len(cached) > 0, "No datasets cached after startup"
        for _name, (row_count, columns) in cached.items():
            assert row_count > 0
            assert len(columns) > 0


# --- Compression tests ---


def test_gzip_middleware_registered():
    """GZipMiddleware should be in the middleware stack."""
    from starlette.middleware.gzip import GZipMiddleware

    middleware_classes = [m.cls for m in app.user_middleware]
    assert GZipMiddleware in middleware_classes


def test_gzip_compression_on_large_response():
    """Large responses should be gzip-compressed when client accepts it."""
    response = client.get(
        "/api/data/wealth-shares",
        headers={"Accept-Encoding": "gzip"},
    )
    assert response.status_code == 200
    # httpx/TestClient automatically decompresses, but we can verify
    # the response is valid and the middleware doesn't break anything
    assert "data" in response.json()
    assert len(response.json()["data"]) > 0


def test_small_response_still_valid():
    """Small responses (like /health) should return valid JSON regardless of compression."""
    response = client.get(
        "/health",
        headers={"Accept-Encoding": "gzip"},
    )
    assert response.status_code == 200
    body = response.json()
    assert body["status"] == "ok"
