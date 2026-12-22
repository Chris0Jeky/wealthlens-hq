# Region: data-pipelines

Reproducible fetch/process/chart scripts feeding the dashboard. Root seam map:
`/AGENT_MAP.md`.

## Invariants

- `run_all.py::SCRIPTS` is the ONE list of pipelines (guarded by `test_run_all.py`);
  never maintain a second list in Makefiles or workflows.
- Every dataset records source name, URL, access date, format, licence, update pattern
  (registry: `research/data-sources/data-source-registry.md`; licences additionally in
  `projects/wealthlens-dashboard/docs/data-licences.md`).
- Outputs land in `projects/wealthlens-dashboard/data/processed/` and `charts/` —
  committed last-good data is what the site serves (decision D-D); a fetch failure must
  fail closed, never publish partial data.
- A parser that cannot recognise its sheet returns None (the documented hard-coded
  fallback is used, where one exists) or exits non-zero (the committed data stays); never
  add a "best guess" parser. Where page text names a period, the parser or contract accepts
  that period only: a new edition changes the text and the pinned period together. `scripts/generate_static_api.py`
  checks each dataset against `scripts/dataset_contracts.py` before overwriting the
  committed `public/data` files; a failing slug keeps its last-good JSON, CSV and
  metadata and prints `::warning::`. A new dataset or column change needs its contract
  updated in the same PR (`tests/test_static_api_last_good_guard.py` guards the pairing).
- No fabricated statistics, ever. A pipeline that cannot cite its source does not ship.

## Verify

- `make pipeline-test` (offline unit tests) + `make validate` (CSV validation).
- Live fetches: `make pipelines` (network; known upstream breakage tracked in #494 —
  the weekly cron is being disabled in PR #495, leaving manual `workflow_dispatch`).
