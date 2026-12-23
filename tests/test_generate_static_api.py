"""Regression tests for scripts/generate_static_api.py NaN handling.

A blank/suppressed source cell (pandas NaN) must serialise to JSON ``null``, not
the invalid-JSON literal ``NaN``. The generator previously used
``df.where(pd.notna(df), other=None)``, which is ineffective for float columns
(pandas re-coerces None back to NaN), so ``cgt-concentration.json`` shipped a
literal ``NaN`` that no browser ``fetch().json()`` / ``JSON.parse`` can read.

These tests lock the two halves of the fix: record-level NaN->None sanitisation,
and ``allow_nan=False`` strict serialisation as a build-time guard.
"""

import json
import sys
from pathlib import Path

import pytest

SCRIPTS_DIR = Path(__file__).resolve().parents[1] / "scripts"
if str(SCRIPTS_DIR) not in sys.path:
    sys.path.insert(0, str(SCRIPTS_DIR))

import generate_static_api as gsa  # noqa: E402


@pytest.fixture(autouse=True)
def _no_dataset_contracts(monkeypatch: pytest.MonkeyPatch) -> None:
    """These tests exercise staging, provenance and rollback with toy CSVs.

    Several reuse real slugs ("wealth-shares", "boe-rates") with two-column rows, which
    the per-dataset contracts rightly reject. The contracts have their own tests in
    ``test_static_api_last_good_guard.py``.
    """
    monkeypatch.setattr(gsa, "contract_problems", lambda slug, rows: [])


@pytest.mark.parametrize("fail_at", range(1, 8))
@pytest.mark.parametrize("has_last_good", [True, False])
def test_promotion_failure_restores_complete_snapshot(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch, fail_at: int, has_last_good: bool
) -> None:
    """A failed replacement restores old bytes and removes newly published files."""
    data_dir = tmp_path / "processed"
    data_dir.mkdir()
    (data_dir / "t.csv").write_text("year,value\n2024,42\n", encoding="utf-8")
    out_dir = tmp_path / "out"
    out_dir.mkdir()
    if has_last_good:
        for name in ("all-metadata.json", "datasets.json", "t.json", "t-metadata.json",
                     "simulator/scenarios.json", "freshness.json"):
            path = out_dir / name
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_bytes(b"old snapshot\r\n")
    before = {p.relative_to(out_dir): p.read_bytes() for p in out_dir.rglob("*") if p.is_file()}
    dirs_before = {p.relative_to(out_dir) for p in out_dir.rglob("*") if p.is_dir()}
    monkeypatch.setattr(gsa, "DATA_DIR", data_dir)
    monkeypatch.setattr(gsa, "OUT_DIR", out_dir)
    monkeypatch.setattr(gsa, "DATASETS", {"t": "t.csv"})

    def simulator(out: Path) -> None:
        out.mkdir()
        (out / "scenarios.json").write_text('{"scenarios":[]}', encoding="utf-8")
        (out / "new.json").write_text('{"new":true}', encoding="utf-8")

    monkeypatch.setattr(gsa, "generate_simulator_static", simulator)
    replace = Path.replace
    calls = 0

    def fail_promotion(source: Path, target: Path) -> Path:
        nonlocal calls
        if source.is_relative_to(tmp_path) and target.is_relative_to(out_dir):
            calls += 1
            if calls == fail_at:
                raise OSError("injected promotion failure")
        return replace(source, target)

    monkeypatch.setattr(Path, "replace", fail_promotion)
    with pytest.raises(OSError, match="injected promotion failure"):
        gsa.main()

    assert {p.relative_to(out_dir): p.read_bytes() for p in out_dir.rglob("*") if p.is_file()} == before
    assert {p.relative_to(out_dir) for p in out_dir.rglob("*") if p.is_dir()} == dirs_before
    assert set(tmp_path.iterdir()) == {data_dir, out_dir}


def test_backup_failure_does_not_start_promotion(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    out_dir = tmp_path / "out"
    out_dir.mkdir()
    staged = tmp_path / "staged"
    staged.mkdir()
    for name in ("a.json", "b.json"):
        (out_dir / name).write_bytes(b"old")
        (staged / name).write_bytes(b"new")
    monkeypatch.setattr(gsa, "OUT_DIR", out_dir)

    def fail_copy(*args: object) -> None:
        raise OSError("backup unavailable")

    monkeypatch.setattr(gsa.shutil, "copy2", fail_copy)
    with pytest.raises(OSError, match="backup unavailable"):
        gsa._promote_static_api(staged)
    assert {p.name: p.read_bytes() for p in out_dir.iterdir()} == {"a.json": b"old", "b.json": b"old"}
    assert set(tmp_path.iterdir()) == {out_dir, staged}


def test_real_filesystem_promotion_error_rolls_back(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    """A file blocking a nested output gives a real OS error after one replacement."""
    out_dir = tmp_path / "out"
    out_dir.mkdir()
    (out_dir / "a.json").write_bytes(b"old")
    (out_dir / "nested").write_bytes(b"blocking file")
    staged = tmp_path / "staged"
    (staged / "nested").mkdir(parents=True)
    (staged / "a.json").write_bytes(b"new")
    (staged / "nested" / "b.json").write_bytes(b"new")
    monkeypatch.setattr(gsa, "OUT_DIR", out_dir)
    with pytest.raises(OSError):
        gsa._promote_static_api(staged)
    assert {p.name: p.read_bytes() for p in out_dir.iterdir()} == {"a.json": b"old", "nested": b"blocking file"}
    assert set(tmp_path.iterdir()) == {out_dir, staged}


def test_rollback_failure_retains_recovery_backup(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    out_dir = tmp_path / "out"
    out_dir.mkdir()
    staged = tmp_path / "staged"
    staged.mkdir()
    for name in ("a.json", "b.json"):
        (out_dir / name).write_bytes(b"old")
        (staged / name).write_bytes(b"new")
    monkeypatch.setattr(gsa, "OUT_DIR", out_dir)
    replace = Path.replace

    def fail_replace(source: Path, target: Path) -> Path:
        if source.name == "b.json" or source.parent != staged:
            raise OSError("filesystem unavailable")
        return replace(source, target)

    monkeypatch.setattr(Path, "replace", fail_replace)
    with pytest.raises(RuntimeError, match="rollback failed; backups retained in") as raised:
        gsa._promote_static_api(staged)
    backup, = tmp_path.glob(".static-api-backup-*")
    assert str(backup) in str(raised.value)
    assert (backup / "a.json").read_bytes() == b"old"
    assert (backup / "b.json").read_bytes() == b"old"


def _write_csv(tmp_path: Path, text: str) -> Path:
    path = tmp_path / "dataset.csv"
    path.write_text(text, encoding="utf-8")
    return path


def test_blank_cell_becomes_none_not_nan(tmp_path: Path) -> None:
    """A blank numeric cell parses to None (JSON null), not float NaN."""
    csv = _write_csv(
        tmp_path,
        # The second row's suppressed taxpayer count is blank -> pandas NaN.
        "gain_band,band_lower,num_taxpayers_thousands\n"
        "A,0.0,2.0\n"
        "B,3000.0,\n",
    )
    records = gsa._read_csv_as_records(csv)

    assert records[1]["num_taxpayers_thousands"] is None
    # Surrounding values are untouched.
    assert records[0]["num_taxpayers_thousands"] == 2.0
    assert records[1]["gain_band"] == "B"
    assert records[1]["band_lower"] == 3000.0


def test_records_serialise_as_strict_valid_json(tmp_path: Path) -> None:
    """Sanitised records pass json.dumps(allow_nan=False) and round-trip."""
    csv = _write_csv(
        tmp_path,
        "a,b\n1.0,\n,2.0\n",  # one blank per row
    )
    records = gsa._read_csv_as_records(csv)

    # allow_nan=False is the generator's build-time guard: it must not raise,
    # must emit `null` (never the invalid `NaN` token), and must round-trip
    # through a strict JSON parser (what the browser does).
    out = json.dumps({"data": records}, allow_nan=False)
    assert "NaN" not in out
    assert "null" in out
    assert json.loads(out) == {"data": records}


def _run_generator_on(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch, csv_text: str
) -> Path:
    """Drive the generator's REAL main() write path over a single tmp dataset.

    Points DATA_DIR (input CSVs) and OUT_DIR (output JSON) at tmp dirs, restricts
    DATASETS to one slug, and no-ops the simulator step (independent of CSV data
    and needs the registry/fixtures). Returns the output dir.
    """
    in_dir = tmp_path / "in"
    in_dir.mkdir()
    out_dir = tmp_path / "out"
    (in_dir / "t.csv").write_text(csv_text, encoding="utf-8")
    monkeypatch.setattr(gsa, "DATA_DIR", in_dir)
    monkeypatch.setattr(gsa, "OUT_DIR", out_dir)
    monkeypatch.setattr(gsa, "DATASETS", {"t": "t.csv"})
    monkeypatch.setattr(gsa, "generate_simulator_static", lambda *args: 0)
    gsa.main()
    return out_dir


def test_generator_write_path_emits_valid_json_for_blank_cells(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    """End-to-end: main()'s real write produces strict-valid JSON (null, not NaN).

    Unlike the unit tests above (which call a local json.dumps), this exercises
    the generator's ACTUAL data_path.write_text(json.dumps(..., allow_nan=False))
    so the record-sanitisation half is locked through the real seam, on the exact
    cgt-concentration failure shape (a blank/suppressed float cell).
    """
    out_dir = _run_generator_on(
        tmp_path, monkeypatch, "band,count\nA,2.0\nB,\n"
    )
    raw = (out_dir / "t.json").read_text(encoding="utf-8")
    assert "NaN" not in raw
    parsed = json.loads(raw)  # strict parse — what the browser's fetch().json() does
    assert parsed["data"][1]["count"] is None
    assert parsed["data"][0]["count"] == 2.0


def test_generator_write_path_fails_loud_on_a_nonfinite_leak(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    """End-to-end: the allow_nan=False guard half actually bites.

    An ``inf`` cell survives _read_csv_as_records (it only nulls NaN), so it
    reaches main()'s write and must trip allow_nan=False. If a future edit drops
    allow_nan=False from the generator's writes, this test fails (the file would
    instead be written with the invalid `Infinity` token) — which the earlier
    unit tests, using a local json.dumps, would NOT catch.
    """
    with pytest.raises(ValueError):
        _run_generator_on(tmp_path, monkeypatch, "a,b\n1.0,inf\n")


@pytest.mark.parametrize("has_last_good", [False, True])
def test_header_only_csv_cannot_publish_empty_data(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch, has_last_good: bool
) -> None:
    """A header-only CSV must not replace its dataset's public artifacts."""
    data_dir = tmp_path / "processed"
    data_dir.mkdir()
    (data_dir / "wid.csv").write_text("variable,year,value\n", encoding="utf-8")
    out_dir = tmp_path / "out"
    out_dir.mkdir()
    if has_last_good:
        artifacts = {
            "wealth-shares.json": '{"data":[{"year":2020,"value":0.21}]}',
            "wealth-shares-metadata.json": '{"name":"wealth-shares","row_count":1}',
            "wealth-shares.csv": "year,value\n2020,0.21\n",
            "datasets.json": '{"datasets":["wealth-shares"]}',
            "all-metadata.json": '{"datasets":[{"name":"wealth-shares","row_count":1}]}',
        }
        for filename, content in artifacts.items():
            (out_dir / filename).write_text(content, encoding="utf-8")
    before = {path.name: path.read_bytes() for path in out_dir.iterdir()}
    monkeypatch.setattr(gsa, "DATA_DIR", data_dir)
    monkeypatch.setattr(gsa, "OUT_DIR", out_dir)
    monkeypatch.setattr(gsa, "DATASETS", {"wealth-shares": "wid.csv"})
    monkeypatch.setattr(gsa, "generate_simulator_static", lambda *args: 0)

    with pytest.raises(ValueError, match=r"wealth-shares.*no rows"):
        gsa.main()

    assert {path.name: path.read_bytes() for path in out_dir.iterdir()} == before


@pytest.mark.parametrize("has_last_good", [False, True])
@pytest.mark.parametrize("failure", ["empty", "nonfinite", "metadata", "simulator"])
def test_later_failure_preserves_all_public_outputs(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch, has_last_good: bool, failure: str
) -> None:
    """A late validation failure must not publish any part of a new export."""
    data_dir = tmp_path / "processed"
    data_dir.mkdir()
    (data_dir / "fresh.csv").write_text("year,value\n2024,42\n", encoding="utf-8")
    out_dir = tmp_path / "out"
    out_dir.mkdir()
    if has_last_good:
        artifacts = {
            "wealth-shares.json": '{"data":[{"year":2020,"value":21}]}',
            "wealth-shares-metadata.json": '{"name":"wealth-shares","row_count":1}',
            "wealth-shares.csv": "year,value\n2020,21\n",
            "boe-rates.json": '{"data":[{"bank_rate":1}]}',
            "boe-rates-metadata.json": '{"name":"boe-rates","row_count":1}',
            "boe-rates.csv": "bank_rate\n1\n",
            "datasets.json": '{"datasets":["wealth-shares","boe-rates"]}',
            "all-metadata.json": '{"datasets":[]}',
            "freshness.json": '{"wealth-shares":{"last_updated":"2020-01-01"}}',
            "simulator/first.json": '{"old":true}',
            "simulator/scenarios.json": '{"scenarios":[]}',
        }
        for filename, content in artifacts.items():
            path = out_dir / filename
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_text(content, encoding="utf-8")
    before = {p.relative_to(out_dir): p.read_bytes() for p in out_dir.rglob("*") if p.is_file()}
    monkeypatch.setattr(gsa, "DATA_DIR", data_dir)
    monkeypatch.setattr(gsa, "OUT_DIR", out_dir)
    monkeypatch.setattr(gsa, "DATASETS", {"wealth-shares": "fresh.csv", "boe-rates": "later.csv"})
    error: type[Exception]
    if failure == "simulator":
        sim_src = tmp_path / "sim-input"
        sim_src.mkdir()
        (sim_src / "first.json").write_text(
            json.dumps(dict.fromkeys(gsa._SIM_REQUIRED_KEYS, "test")), encoding="utf-8"
        )
        monkeypatch.setattr(gsa, "SIM_SRC_DIR", sim_src)
        monkeypatch.setattr(gsa, "SIM_OUT_DIR", out_dir / "simulator")
        monkeypatch.setattr(gsa, "_load_simulator_scenarios", lambda: {
            "first": {"name": "First", "description": "Test fixture"},
            "missing": {"name": "Missing", "description": "Missing fixture"},
        })
        error, message = FileNotFoundError, "missing"
    else:
        monkeypatch.setattr(gsa, "generate_simulator_static", lambda *args: 0)
        csv_text = {
            "empty": "bank_rate\n",
            "nonfinite": "bank_rate\ninf\n",
            "metadata": "bank_rate\n4\n",
        }[failure]
        (data_dir / "later.csv").write_text(csv_text, encoding="utf-8")
        if failure == "metadata":
            (data_dir / "later.meta.json").write_text('{"data_type":"live_ons"}', encoding="utf-8")
            error, message = KeyError, "sources"
        else:
            error, message = ValueError, "no rows" if failure == "empty" else "Out of range"

    with pytest.raises(error, match=message):
        gsa.main()

    assert {p.relative_to(out_dir): p.read_bytes() for p in out_dir.rglob("*") if p.is_file()} == before
    assert set(tmp_path.iterdir()) == {data_dir, out_dir} | ({sim_src} if failure == "simulator" else set())


def test_success_publishes_staged_export_and_preserves_curated_files(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    """Publish rows, mirrors, catalogue and scenarios together after generation."""
    data_dir = tmp_path / "processed"
    data_dir.mkdir()
    (data_dir / "fresh.csv").write_text("year,value\n2024,42\n", encoding="utf-8")
    out_dir = tmp_path / "out"
    out_dir.mkdir()
    preserved = {
        "boe-rates.json": '{"data":[{"bank_rate":1}]}',
        "boe-rates-metadata.json": '{"name":"boe-rates","row_count":1}',
        "boe-rates.csv": "bank_rate\n1\n",
        "freshness.json": '{"wealth-shares":{"last_updated":"2020-01-01"}}',
        "wage-stagnation.json": '[{"year":2020,"wage":100}]',
        "wage-stagnation-metadata.json": '{"name":"wage-stagnation","source":"Test"}',
    }
    for filename, content in preserved.items():
        (out_dir / filename).write_text(content, encoding="utf-8")
    before = {name: (out_dir / name).read_bytes() for name in preserved}
    (out_dir / "wealth-shares.json").write_text('{"old":true}', encoding="utf-8")
    sim_src = tmp_path / "sim-input"
    sim_src.mkdir()
    payload = dict.fromkeys(gsa._SIM_REQUIRED_KEYS, "test")
    (sim_src / "first.json").write_text(json.dumps(payload), encoding="utf-8")
    monkeypatch.setattr(gsa, "DATA_DIR", data_dir)
    monkeypatch.setattr(gsa, "OUT_DIR", out_dir)
    monkeypatch.setattr(gsa, "DATASETS", {"wealth-shares": "fresh.csv", "boe-rates": "absent.csv"})
    monkeypatch.setattr(gsa, "SIM_SRC_DIR", sim_src)
    monkeypatch.setattr(gsa, "_load_simulator_scenarios", lambda: {
        "first": {"name": "First", "description": "Test fixture"},
    })

    gsa.main()

    assert json.loads((out_dir / "wealth-shares.json").read_text())["data"] == [{"year": 2024, "value": 42}]
    assert (out_dir / "wealth-shares.csv").read_text() == "year,value\n2024,42\n"
    assert json.loads((out_dir / "datasets.json").read_text())["datasets"] == ["wealth-shares", "boe-rates"]
    catalogue = json.loads((out_dir / "all-metadata.json").read_text())["datasets"]
    assert [entry["name"] for entry in catalogue] == ["wealth-shares", "boe-rates", "wage-stagnation"]
    assert catalogue[0] == json.loads((out_dir / "wealth-shares-metadata.json").read_text())
    assert catalogue[1] == json.loads(preserved["boe-rates-metadata.json"])
    assert catalogue[2]["row_count"] == 1
    assert (out_dir / "wage-stagnation.csv").read_text() == "year,wage\n2020,100\n"
    assert json.loads((out_dir / "simulator/first.json").read_text()) == payload
    assert json.loads((out_dir / "simulator/scenarios.json").read_text())["scenarios"] == [
        {"id": "first", "name": "First", "description": "Test fixture"}
    ]
    assert {name: (out_dir / name).read_bytes() for name in preserved} == before
    assert set(tmp_path.iterdir()) == {data_dir, out_dir, sim_src}


def test_generator_emits_csv_mirror_with_data_type_column(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    """RFC-001a: main() writes {slug}.csv next to the JSON, and a known
    provenance data_type travels IN the artifact as a trailing column."""
    data_dir = tmp_path / "processed"
    data_dir.mkdir()
    (data_dir / "t.csv").write_text("band,count\nA,2.0\nB,\n", encoding="utf-8")
    (data_dir / "t.meta.json").write_text(
        json.dumps({"data_type": "illustrative_fallback"}), encoding="utf-8"
    )
    out_dir = tmp_path / "out"
    monkeypatch.setattr(gsa, "DATA_DIR", data_dir)
    monkeypatch.setattr(gsa, "OUT_DIR", out_dir)
    monkeypatch.setattr(gsa, "DATASETS", {"t": "t.csv"})
    monkeypatch.setattr(gsa, "generate_simulator_static", lambda *args: 0)
    gsa.main()

    lines = (out_dir / "t.csv").read_text(encoding="utf-8").strip().splitlines()
    assert lines[0] == "band,count,data_type"
    assert lines[1] == "A,2.0,illustrative_fallback"
    # None cells serialise as empty strings, never as "None"/NaN
    assert lines[2] == "B,,illustrative_fallback"


@pytest.mark.parametrize(
    ("sidecar", "csv_type", "expected"),
    [
        ('{"data_type":"illustrative_fallback"}', "illustrative_fallback", "illustrative_fallback"),
        (None, "illustrative_fallback", "unverified"),
        ("{ corrupt", "illustrative_fallback", "unverified"),
        ('{"data_type":"live_ons"}', "illustrative_fallback", "unverified"),
        ('{"data_type":"bogus"}', "illustrative_fallback", "unverified"),
        ("[]", "illustrative_fallback", "unverified"),
        ('{"data_type":"live_ons"}', "live_ons", "live_ons"),
        ('{"data_type":"static_published"}', "static_published", "static_published"),
    ],
)
def test_generator_preserves_unverified_provenance(
    tmp_path: Path,
    monkeypatch: pytest.MonkeyPatch,
    sidecar: str | None,
    csv_type: str,
    expected: str,
) -> None:
    csv_path = tmp_path / "productivity_pay_gap.csv"
    csv_path.write_text(f"year,data_type\n1997,{csv_type}\n", encoding="utf-8")
    if sidecar is not None:
        csv_path.with_suffix(".meta.json").write_text(sidecar, encoding="utf-8")
    out_dir = tmp_path / "out"
    monkeypatch.setattr(gsa, "DATA_DIR", tmp_path)
    monkeypatch.setattr(gsa, "OUT_DIR", out_dir)
    monkeypatch.setattr(gsa, "DATASETS", {"productivity-pay": csv_path.name})
    monkeypatch.setattr(gsa, "generate_simulator_static", lambda *args: 0)
    gsa.main()

    metadata = json.loads((out_dir / "productivity-pay-metadata.json").read_text(encoding="utf-8"))
    assert metadata["data_type"] == expected
    catalog = json.loads((out_dir / "all-metadata.json").read_text(encoding="utf-8"))
    assert catalog["datasets"][0]["data_type"] == expected
    assert (out_dir / "productivity-pay.csv").read_text(encoding="utf-8").splitlines()[1] == f"1997,{expected}"


def test_generator_skips_csv_mirror_for_excluded_slug(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    """A slug in CSV_MIRROR_EXCLUDED gets its JSON but no CSV download."""
    data_dir = tmp_path / "processed"
    data_dir.mkdir()
    (data_dir / "r.csv").write_text("a,b\n1,2\n", encoding="utf-8")
    out_dir = tmp_path / "out"
    monkeypatch.setattr(gsa, "DATA_DIR", data_dir)
    monkeypatch.setattr(gsa, "OUT_DIR", out_dir)
    monkeypatch.setattr(gsa, "DATASETS", {"restricted-set": "r.csv"})
    monkeypatch.setattr(gsa, "CSV_MIRROR_EXCLUDED", frozenset({"restricted-set"}))
    monkeypatch.setattr(gsa, "generate_simulator_static", lambda *args: 0)
    gsa.main()

    assert (out_dir / "restricted-set.json").exists()
    assert not (out_dir / "restricted-set.csv").exists()


@pytest.mark.parametrize("case", [
    "current", "static-current", "legacy", "missing", "corrupt", "source", "source_url",
    "download_url", "tables", "period", "measure", "access_date", "later-fetch",
])
def test_child_poverty_static_metadata_requires_hbai_sidecar(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch, case: str
) -> None:
    current = json.loads((SCRIPTS_DIR.parent / "projects/wealthlens-dashboard/frontend/public/data"
                          / "child-poverty-metadata.json").read_text(encoding="utf-8"))
    sidecar = current.copy()
    if case == "static-current":
        sidecar["data_type"] = "static_published"
    elif case == "later-fetch":
        # A re-fetch of the pinned table pack on another day stays verified.
        sidecar["access_date"] = "2027-01-15"
    elif case == "legacy":
        sidecar = {
            "data_type": "static_published",
            "source": "DWP/HMRC Children in Low Income Families",
            "source_url": "https://www.gov.uk/government/statistics/children-in-low-income-families-local-area-statistics-2014-to-2023",
            "access_date": "2026-05-16",
        }
    elif case not in ("current", "missing", "corrupt"):
        sidecar[case] = ["4.16ts"] if case == "tables" else "mismatch"
    verified = case in ("current", "static-current", "later-fetch")
    csv = tmp_path / "child_poverty_by_region.csv"
    csv.write_text(
        "region,child_poverty_pct,children_in_poverty,national_avg_pct,above_national_avg\n"
        + ("North East,34,200000,30,True\n" if verified else "North East,38,185000,29.8,True\n"),
        encoding="utf-8",
    )
    if case != "missing":
        csv.with_suffix(".meta.json").write_text(
            "{ corrupt" if case == "corrupt" else json.dumps(sidecar), encoding="utf-8"
        )
    out_dir = tmp_path / "out"
    monkeypatch.setattr(gsa, "DATA_DIR", tmp_path)
    monkeypatch.setattr(gsa, "OUT_DIR", out_dir)
    monkeypatch.setattr(gsa, "DATASETS", {"child-poverty": csv.name})
    monkeypatch.setattr(gsa, "generate_simulator_static", lambda *args: 0)
    gsa.main()
    metadata = json.loads((out_dir / "child-poverty-metadata.json").read_text(encoding="utf-8"))
    catalogue = json.loads((out_dir / "all-metadata.json").read_text(encoding="utf-8"))["datasets"][0]
    assert metadata == catalogue
    if verified:
        assert metadata["data_type"] == sidecar["data_type"]
        for key in ("source", "source_url", "access_date", "download_url", "tables", "period", "measure"):
            assert metadata[key] == sidecar[key]
    else:
        assert metadata["data_type"] == "unverified"
        assert metadata["source"] == "Unverified child-poverty data"
        assert metadata["source_url"] == ""
        assert "HBAI" not in json.dumps(metadata)
        assert "download_url" not in metadata
        records = json.loads((out_dir / "child-poverty.json").read_text(encoding="utf-8"))["data"]
        assert records[0]["child_poverty_pct"] == 38
        assert records[0]["children_in_poverty"] == 185000
        assert (out_dir / "child-poverty.csv").read_text(encoding="utf-8").splitlines()[1].endswith(",unverified")


def test_missing_csv_keeps_committed_last_good_entry(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    """A fail-closed pipeline leaves no processed CSV on a fresh checkout (#741).

    The committed public files must stay byte-identical and the dataset must stay
    in datasets.json and all-metadata.json (decision D-D: serve last-good data).
    """
    data_dir = tmp_path / "processed"
    data_dir.mkdir()
    (data_dir / "fresh.csv").write_text("a,b\n1,2\n", encoding="utf-8")
    out_dir = tmp_path / "out"
    out_dir.mkdir()
    last_good_data = b'{"data": [{"date": "2026-09-01", "bank_rate": 4.0}]}'
    last_good_meta = b'{"name": "boe-rates", "source": "Bank of England / ONS", "access_date": "2026-10-22"}'
    (out_dir / "boe-rates.json").write_bytes(last_good_data)
    (out_dir / "boe-rates-metadata.json").write_bytes(last_good_meta)
    monkeypatch.setattr(gsa, "DATA_DIR", data_dir)
    monkeypatch.setattr(gsa, "OUT_DIR", out_dir)
    monkeypatch.setattr(gsa, "DATASETS", {"wealth-shares": "fresh.csv", "boe-rates": "absent.csv"})
    monkeypatch.setattr(gsa, "generate_simulator_static", lambda *args: 0)
    gsa.main()

    assert (out_dir / "boe-rates.json").read_bytes() == last_good_data
    assert (out_dir / "boe-rates-metadata.json").read_bytes() == last_good_meta
    listing = json.loads((out_dir / "datasets.json").read_text(encoding="utf-8"))
    assert listing["datasets"] == ["wealth-shares", "boe-rates"]
    catalogue = json.loads((out_dir / "all-metadata.json").read_text(encoding="utf-8"))["datasets"]
    assert json.loads(last_good_meta) in catalogue


def test_missing_csv_without_last_good_is_skipped(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    """With no committed last-good files the dataset is still skipped, not invented."""
    data_dir = tmp_path / "processed"
    data_dir.mkdir()
    (data_dir / "fresh.csv").write_text("a,b\n1,2\n", encoding="utf-8")
    out_dir = tmp_path / "out"
    monkeypatch.setattr(gsa, "DATA_DIR", data_dir)
    monkeypatch.setattr(gsa, "OUT_DIR", out_dir)
    monkeypatch.setattr(gsa, "DATASETS", {"wealth-shares": "fresh.csv", "boe-rates": "absent.csv"})
    monkeypatch.setattr(gsa, "generate_simulator_static", lambda *args: 0)
    gsa.main()

    listing = json.loads((out_dir / "datasets.json").read_text(encoding="utf-8"))
    assert listing["datasets"] == ["wealth-shares"]
    assert not (out_dir / "boe-rates.json").exists()
