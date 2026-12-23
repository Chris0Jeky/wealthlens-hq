"""Draw the councils of England and Wales as SVG paths, for "The night map".

Source: ONS Geography, Local Authority Districts (December 2025) Boundaries UK BUC, the
"ultra generalised, clipped to the coastline" set (Open Government Licence v3.0, contains
OS data). ONS gives British National Grid metres. This script keeps the councils of England
and Wales, rounds every corner to a grid of ``GRID`` metres and writes one path per council.
Neighbours share corners in the source, and rounding moves a shared corner the same way for
both, so no gaps open between them.

Unlike the data pipelines this one does not download anything. Councils change rarely, so a
new year is two commands::

    curl -o lad.json "<SERVICE>/query?where=1%3D1&outFields=*&outSR=27700&f=json"
    python automation/data-pipelines/build_council_map.py lad.json

Writes ``frontend/src/assets/maps/councils.json``: the size of the drawing, and code -> path.
Not in ``run_all.py``.
"""

from __future__ import annotations

import argparse
import json
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "projects/wealthlens-dashboard/frontend/src/assets/maps/councils.json"

SERVICE = (
    "https://services1.arcgis.com/ESMARspQHYMw9BZ9/arcgis/rest/services/"
    "Local_Authority_Districts_DEC_2025_Boundaries_UK_BUC/FeatureServer/0"
)
CODE_FIELD = "LAD25CD"
GRID = 250  # metres to one unit of the drawing

Point = tuple[int, int]


def tidy_ring(points: list[Point]) -> list[Point]:
    """Drop the closing point and corners that rounding made the same as the one before."""
    kept: list[Point] = []
    for point in points:
        if not kept or kept[-1] != point:
            kept.append(point)
    if len(kept) > 1 and kept[0] == kept[-1]:
        kept.pop()
    return kept


def ring_path(points: list[Point]) -> str:
    """One closed ring as relative moves, which are shorter than absolute ones."""
    x, y = points[0]
    steps = [f"M{x} {y}l"]
    for nx, ny in points[1:]:
        steps.append(f"{nx - x} {ny - y} ")
        x, y = nx, ny
    return "".join(steps).strip().replace(" -", "-") + "z"


def read_features(path: Path) -> list[dict[str, Any]]:
    """The features of an ONS answer, which must be the whole set and not its first page."""
    source = json.loads(path.read_text(encoding="utf-8"))
    if source.get("exceededTransferLimit"):
        raise ValueError(f"{path} holds only a part of the councils: ask the service for the rest")
    return list(source["features"])


def build(features: list[dict[str, Any]]) -> dict[str, Any]:
    """Turn the ONS features into the drawing. North is up, so y is turned over."""
    wanted = {
        f["attributes"][CODE_FIELD]: f["geometry"]["rings"] for f in features if f["attributes"][CODE_FIELD][0] in "EW"
    }
    if not wanted:
        raise ValueError("No council of England or Wales in the file")
    corners = [corner for rings in wanted.values() for ring in rings for corner in ring]
    west = min(x for x, _ in corners)
    north = max(y for _, y in corners)

    def place(corner: list[float]) -> Point:
        return round((corner[0] - west) / GRID), round((north - corner[1]) / GRID)

    paths: dict[str, str] = {}
    for code, rings in sorted(wanted.items()):
        drawn = [tidy_ring([place(corner) for corner in ring]) for ring in rings]
        whole = [ring for ring in drawn if len(ring) >= 3]
        if not whole:
            raise ValueError(f"{code} is smaller than the grid")
        paths[code] = "".join(ring_path(ring) for ring in whole)
    places = [place(corner) for corner in corners]
    return {
        "width": max(x for x, _ in places),
        "height": max(y for _, y in places),
        "paths": paths,
    }


def main() -> None:
    """Read the ONS file named on the command line and write the drawing."""
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("boundaries", type=Path, help="the JSON answer of the ONS service")
    args = parser.parse_args()
    drawing = build(read_features(args.boundaries))
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps(drawing, separators=(",", ":")) + "\n", encoding="utf-8", newline="\n")
    print(f"{len(drawing['paths'])} councils, {OUT.stat().st_size / 1024:.0f} KB: {OUT}")


if __name__ == "__main__":
    main()
