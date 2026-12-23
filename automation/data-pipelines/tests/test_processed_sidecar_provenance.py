"""Do not certify an unverified fallback as official published statistics.

Child poverty refuses the legacy constants and fetches the official HBAI tables
instead.
"""

from __future__ import annotations

import sys
from pathlib import Path

import pandas as pd
import pytest

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

import fetch_child_poverty


def test_child_poverty_writer_refuses_unverified_fallback(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    """A legacy fallback flag cannot bypass the official-source requirement."""
    monkeypatch.setattr(fetch_child_poverty, "PROCESSED_DIR", tmp_path)
    with pytest.raises(ValueError, match="fallback"):
        fetch_child_poverty.process(pd.DataFrame(), is_fallback=True)
    assert not list(tmp_path.iterdir())
