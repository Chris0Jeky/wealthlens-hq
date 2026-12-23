"""Tests for build_council_map on three made-up councils."""

from __future__ import annotations

import json
import sys
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

import build_council_map as build

G = build.GRID


def _council(code: str, *rings: list[list[float]]) -> dict[str, object]:
    return {"attributes": {build.CODE_FIELD: code}, "geometry": {"rings": list(rings)}}


def _square(x: float, y: float, size: float) -> list[list[float]]:
    return [[x, y], [x, y + size], [x + size, y + size], [x + size, y], [x, y]]


def test_draws_england_and_wales_with_north_up() -> None:
    drawing = build.build(
        [
            _council("E06000001", _square(0, 0, 10 * G)),
            _council("W06000001", _square(10 * G, 0, 20 * G)),
            _council("S12000005", _square(0, 900 * G, 10 * G)),
        ]
    )
    assert set(drawing["paths"]) == {"E06000001", "W06000001"}
    assert (drawing["width"], drawing["height"]) == (30, 20)
    # The south-west corner of the map is at the bottom left of the drawing.
    assert drawing["paths"]["E06000001"] == "M0 20l0-10 10 0 0 10z"


def test_a_ring_smaller_than_the_grid_is_left_out_but_a_council_is_not() -> None:
    island = _square(50 * G, 50 * G, G / 10)
    drawing = build.build([_council("E06000001", _square(0, 0, 10 * G), island)])
    assert drawing["paths"]["E06000001"].count("M") == 1
    with pytest.raises(ValueError, match="E06000002"):
        build.build([_council("E06000001", _square(0, 0, 10 * G)), _council("E06000002", island)])


def test_refuses_a_file_without_our_councils() -> None:
    with pytest.raises(ValueError, match="No council"):
        build.build([_council("S12000005", _square(0, 0, 10 * G))])


def test_refuses_the_first_page_of_a_longer_answer(tmp_path: Path) -> None:
    features = [_council("E06000001", _square(0, 0, 10 * G))]
    whole = tmp_path / "whole.json"
    whole.write_text(json.dumps({"features": features}), encoding="utf-8")
    assert build.read_features(whole) == features
    page = tmp_path / "page.json"
    page.write_text(json.dumps({"features": features, "exceededTransferLimit": True}), encoding="utf-8")
    with pytest.raises(ValueError, match="only a part"):
        build.read_features(page)
