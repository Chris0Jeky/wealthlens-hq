"""Tests for the /api/version and /api/version/debug endpoints."""

from __future__ import annotations

import os
import platform
from pathlib import Path
from unittest.mock import patch

import pytest
from app.main import _read_git_head, _resolve_git_dir, app
from fastapi.testclient import TestClient

client = TestClient(app)


# ---------------------------------------------------------------------------
# /api/version — public, safe for unauthenticated access
# ---------------------------------------------------------------------------


def test_version_returns_200() -> None:
    response = client.get("/api/version")
    assert response.status_code == 200


def test_version_contains_only_public_keys() -> None:
    response = client.get("/api/version")
    data = response.json()
    expected_keys = {"version", "datasets_available", "status"}
    assert set(data.keys()) == expected_keys


def test_version_is_0_2_0() -> None:
    response = client.get("/api/version")
    data = response.json()
    assert data["version"] == "0.2.0"


def test_version_datasets_available_is_positive_int() -> None:
    response = client.get("/api/version")
    data = response.json()
    assert isinstance(data["datasets_available"], int)
    assert data["datasets_available"] > 0


def test_version_status_is_ok() -> None:
    response = client.get("/api/version")
    data = response.json()
    assert data["status"] == "ok"


# ---------------------------------------------------------------------------
# /api/version/debug — only available in non-production environments
# ---------------------------------------------------------------------------


def test_version_debug_returns_200_in_dev() -> None:
    with patch.dict(os.environ, {"APP_ENV": "development"}):
        response = client.get("/api/version/debug")
    assert response.status_code == 200


def test_version_debug_contains_all_expected_keys() -> None:
    with patch.dict(os.environ, {"APP_ENV": "development"}):
        response = client.get("/api/version/debug")
    data = response.json()
    expected_keys = {
        "version",
        "commit",
        "environment",
        "python_version",
        "datasets_available",
        "uptime_seconds",
    }
    assert set(data.keys()) == expected_keys


def test_version_debug_python_version_is_safe() -> None:
    """python_version must be just the version number, no build paths."""
    with patch.dict(os.environ, {"APP_ENV": "development"}):
        response = client.get("/api/version/debug")
    data = response.json()
    assert data["python_version"] == platform.python_version()
    # Should not contain filesystem paths
    assert "/" not in data["python_version"]
    assert "\\" not in data["python_version"]


def test_version_debug_commit_is_string() -> None:
    with patch.dict(os.environ, {"APP_ENV": "development"}):
        response = client.get("/api/version/debug")
    data = response.json()
    assert isinstance(data["commit"], str)
    assert len(data["commit"]) > 0


def test_version_debug_uptime_is_non_negative_float() -> None:
    with patch.dict(os.environ, {"APP_ENV": "development"}):
        response = client.get("/api/version/debug")
    data = response.json()
    assert isinstance(data["uptime_seconds"], float)
    assert data["uptime_seconds"] >= 0


def test_version_debug_returns_404_in_production() -> None:
    with patch.dict(os.environ, {"APP_ENV": "production"}):
        response = client.get("/api/version/debug")
    assert response.status_code == 404


def test_version_debug_closed_for_production_variants() -> None:
    """Any production-like value (case-insensitive) is 404 — not just exact 'production'."""
    for value in ("Production", "PRODUCTION", "PROD", "prod"):
        with patch.dict(os.environ, {"APP_ENV": value}):
            response = client.get("/api/version/debug")
        assert response.status_code == 404, f"APP_ENV={value!r} should be closed"


def test_version_debug_closed_for_unknown_env() -> None:
    """An unrecognised APP_ENV fails CLOSED (not open)."""
    with patch.dict(os.environ, {"APP_ENV": "totally-unknown"}):
        response = client.get("/api/version/debug")
    assert response.status_code == 404


def test_version_debug_open_for_unset_app_env() -> None:
    """APP_ENV unset defaults to development -> open (local dev still works)."""
    with patch.dict(os.environ):
        os.environ.pop("APP_ENV", None)
        response = client.get("/api/version/debug")
    assert response.status_code == 200


def test_version_debug_open_for_staging() -> None:
    with patch.dict(os.environ, {"APP_ENV": "staging"}):
        response = client.get("/api/version/debug")
    assert response.status_code == 200


def test_version_debug_uses_git_commit_env_var() -> None:
    """GIT_COMMIT env var should be preferred over local Git metadata."""
    with patch.dict(os.environ, {"GIT_COMMIT": "abc1234567890", "APP_ENV": "development"}):
        # Need to reimport to pick up the env var — but since _git_commit
        # is resolved at import time, we test the function directly.
        from app.main import _get_git_commit

        commit = _get_git_commit()
    assert commit == "abc1234"


@pytest.mark.parametrize("storage", ["loose", "packed"])
@pytest.mark.parametrize("absolute", [False, True], ids=["relative-commondir", "absolute-commondir"])
def test_linked_worktree_reports_its_own_commit(tmp_path: Path, storage: str, absolute: bool) -> None:
    common = tmp_path / "main" / ".git"
    private = common / "worktrees" / "experiment"
    private.mkdir(parents=True)
    checkout = tmp_path / "linked"
    checkout.mkdir()
    (checkout / ".git").write_text("gitdir: ../main/.git/worktrees/experiment\n")
    (private / "commondir").write_text((str(common) if absolute else "../..") + "\n")
    (private / "HEAD").write_text("ref: refs/heads/experiment\n")
    (common / "HEAD").write_text("ref: refs/heads/main\n")
    expected, other = "a" * 40, "b" * 40
    if storage == "loose":
        branches = common / "refs" / "heads"
        branches.mkdir(parents=True)
        (branches / "experiment").write_text(expected + "\n")
        (branches / "main").write_text(other + "\n")
        # A loose ref overrides its pre-update packed version.
        (common / "packed-refs").write_text(f"{other} refs/heads/experiment\n")
    else:
        (common / "packed-refs").write_text(f"{other} refs/heads/main\n{expected} refs/heads/experiment\n")

    git_dir = _resolve_git_dir(checkout)
    assert git_dir == private
    assert _read_git_head(git_dir) == expected


def test_linked_detached_head_does_not_need_shared_refs(tmp_path: Path) -> None:
    expected = "c" * 40
    (tmp_path / "HEAD").write_text(expected + "\n")
    (tmp_path / "commondir").write_text("missing\n")
    assert _read_git_head(tmp_path) == expected


@pytest.mark.parametrize("marker", [b"\n", b"missing\n", b"\xff"])
def test_unreadable_shared_refs_do_not_guess_a_commit(tmp_path: Path, marker: bytes) -> None:
    (tmp_path / "HEAD").write_text("ref: refs/heads/experiment\n")
    (tmp_path / "commondir").write_bytes(marker)
    assert _read_git_head(tmp_path) is None
