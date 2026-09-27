---
tier: codex
attempts: 0
commit_paths:
  - app/src/lib/bodyMetricTrend.ts
  - app/src/lib/bodyMetricTrend.test.ts
  - PROGRESS.md
---

# Task: Verify body-metric trend edge cases

## Context
Read `AGENTS.md`, `Data-Model.md` BodyMetric, the Body feature tests, and `bodyMetricTrend.ts`.

## Goal
Add focused coverage for empty/all-invalid snapshots, null gaps in each metric independently, tied
timestamps, unusual point limits, stable newest/previous selection, and non-mutation of query results.

## Acceptance criteria
- Invalid numeric values never appear in latest, previous, or series outputs.
- Bodyweight and body-fat trends are bounded independently and remain chronological.
- Snapshot count/latest timestamp semantics are explicit even when numeric values are absent.
- Run all required gates from the task template.

## On success
Commit with message `P4: verify body metric trend boundaries` and append exact gate results to `PROGRESS.md`.

---
2026-09-11T02:19:17Z | failed x2 (ollama; log: failed/439-tests-body-metric-trend-boundaries.md.log)

---
2026-09-23T16:20:32Z | completed by codex-a @ 114e86e87
