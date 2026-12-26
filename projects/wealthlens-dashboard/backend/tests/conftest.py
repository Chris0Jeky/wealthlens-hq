"""Shared test fixtures for the WealthLens backend test suite."""

from __future__ import annotations

import importlib
import json
import os
import sys
from pathlib import Path
from types import ModuleType

import pytest

# Keep any explicitly enabled test rate limit high; the application default is
# disabled unless RATE_LIMIT_ENABLED is set.
os.environ.setdefault("RATE_LIMIT_RPM", "10000")


@pytest.fixture()
def pipeline_module(tmp_path: Path) -> ModuleType:
    """Import the fetch_productivity_pay pipeline module.

    Adds the automation/data-pipelines directory to sys.path temporarily
    so the module can be imported even though it lives outside the
    backend package.  Also patches PROCESSED_DIR to use a temp directory
    so tests don't write to the real data folder.
    """
    repo_root = Path(__file__).resolve().parents[4]
    pipeline_dir = repo_root / "automation" / "data-pipelines"

    # Temporarily add pipeline dir to sys.path
    sys_path_entry = str(pipeline_dir)
    if sys_path_entry not in sys.path:
        sys.path.insert(0, sys_path_entry)

    # Import (or reload) the module
    if "fetch_productivity_pay" in sys.modules:
        mod = importlib.reload(sys.modules["fetch_productivity_pay"])
    else:
        mod = importlib.import_module("fetch_productivity_pay")

    # Patch PROCESSED_DIR to a temp directory so tests don't touch real data
    mod.PROCESSED_DIR = tmp_path  # type: ignore[attr-defined]

    return mod


@pytest.fixture()
def synthetic_catalog(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> Path:
    """Exercise real CSV reads and metadata without downloaded or published data.

    Every test gets a private directory and cache, both restored at teardown.
    The values deliberately describe invented records, not economic estimates.
    """
    from app.routers import data

    rows = "record,label\n" + "".join(f"{i},fixture-{i}\n" for i in range(1, 13))
    for filename in data.DATASETS.values():
        (tmp_path / filename).write_text(rows, encoding="utf-8")

    # The BoE route has two schema-specific column checks. The values are invented.
    rates_csv = tmp_path / data.DATASETS["boe-rates"]
    rates_csv.write_text("date,bank_rate\n2000-01,1.25\n2000-02,2.50\n", encoding="utf-8")
    # This catalog entry consults a citation sidecar before its static-data fallback.
    # Supply a synthetic sidecar rather than accidentally mixing published metadata
    # with invented fixtures.
    rates_csv.with_suffix(".meta.json").write_text(
        json.dumps({
            "description": "Synthetic API test records",
            "sources": [{"name": "Synthetic fixture (Bank of England metadata test)",
                         "url": "https://example.invalid/fixture"}],
            "access_date": "2000-01-01",
            "data_type": "illustrative_fallback",
        }),
        encoding="utf-8",
    )
    monkeypatch.setattr(data, "DATA_DIR", tmp_path)
    monkeypatch.setattr(data, "_metadata_cache", {})
    return tmp_path
