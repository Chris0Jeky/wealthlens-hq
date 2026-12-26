"""Tests for Cache-Control response headers on dataset endpoints.

Verifies that:
- List and metadata endpoints return ``Cache-Control: public, max-age=3600``.
- Paginated data endpoints return ``Cache-Control: public, max-age=300``.
- Error responses (404) do NOT carry cache headers.

CSV-backed tests use temporary synthetic datasets on every checkout.
"""

from __future__ import annotations

import pytest
from app.main import app
from app.routers.data import DATASETS
from fastapi.testclient import TestClient

client = TestClient(app)

_first_dataset = next(iter(DATASETS))
pytestmark = pytest.mark.usefixtures("synthetic_catalog")


# ------------------------------------------------------------------
# List endpoint — /api/data/
# ------------------------------------------------------------------


class TestListDatasetCacheHeader:
    """GET /api/data/ should return a 1-hour cache header."""

    def test_cache_control_present(self) -> None:
        response = client.get("/api/data/")
        assert response.status_code == 200
        assert response.headers.get("cache-control") == "public, max-age=3600"


# ------------------------------------------------------------------
# All-metadata endpoint — /api/data/metadata
# ------------------------------------------------------------------


class TestAllMetadataCacheHeader:
    """GET /api/data/metadata should return a 1-hour cache header."""

    def test_cache_control_present(self) -> None:
        response = client.get("/api/data/metadata")
        assert response.status_code == 200
        assert response.headers.get("cache-control") == "public, max-age=3600"


# ------------------------------------------------------------------
# Single-dataset metadata — /api/data/{name}/metadata
# ------------------------------------------------------------------


class TestSingleMetadataCacheHeader:
    """GET /api/data/{name}/metadata should return a 1-hour cache header."""

    def test_cache_control_present(self) -> None:
        response = client.get(f"/api/data/{_first_dataset}/metadata")
        assert response.status_code == 200
        assert response.headers.get("cache-control") == "public, max-age=3600"


# ------------------------------------------------------------------
# Paginated data — /api/data/{name}
# ------------------------------------------------------------------


class TestDataEndpointCacheHeader:
    """GET /api/data/{name} should return a 5-minute cache header."""

    def test_cache_control_present(self) -> None:
        response = client.get(f"/api/data/{_first_dataset}")
        assert response.status_code == 200
        assert response.headers.get("cache-control") == "public, max-age=300"


# ------------------------------------------------------------------
# Error responses — must NOT carry cache headers
# ------------------------------------------------------------------


class TestErrorResponseNoCacheHeader:
    """Error responses must NOT carry Cache-Control headers."""

    def test_404_data_no_cache_header(self) -> None:
        response = client.get("/api/data/nonexistent-dataset")
        assert response.status_code == 404
        assert "cache-control" not in response.headers

    def test_404_metadata_no_cache_header(self) -> None:
        response = client.get("/api/data/nonexistent-dataset/metadata")
        assert response.status_code == 404
        assert "cache-control" not in response.headers
