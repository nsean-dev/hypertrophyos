---
tier: codex
attempts: 0
commit_paths:
  - app/src/lib/historyTime.ts
  - app/src/lib/historyTime.test.ts
  - PROGRESS.md
---

# Task: Deepen history as-of boundary coverage

## Context
Read `AGENTS.md`, the derived-history rules in `Technical-Design-Document.md`, and `historyTime.ts` plus tests.

## Goal
Add tests for every null/present timestamp combination, inclusive exact boundaries, future rows,
negative/invalid as-of behavior, readonly input arrays, and completed-versus-live report boundaries.
Keep the source-of-truth rows unchanged and keep all filters pure.

## Acceptance criteria
- No future authored or logged row is visible at an as-of boundary.
- Exact-boundary rows remain visible, including rows with an allowed null timestamp.
- Generic timestamp filtering works for non-set row shapes without mutating input.
- Run all required gates from the task template.

## On success
Commit with message `P4: deepen history time boundary coverage` and append exact gate results to `PROGRESS.md`.

---
2026-09-11T02:10:25Z | failed x2 (ollama; log: failed/438-tests-history-time-boundaries.md.log)

---
2026-09-23T15:55:28Z | completed by codex-a @ dfb008365
