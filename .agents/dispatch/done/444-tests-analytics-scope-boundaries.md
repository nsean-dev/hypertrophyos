---
tier: codex
attempts: 1
commit_paths:
  - app/src/lib/analyticsScope.ts
  - app/src/lib/analyticsScope.test.ts
  - PROGRESS.md
---

# Task: Deepen analytics-scope selection coverage

## Context
Read `AGENTS.md`, the dashboard analytics scope rules, and `analyticsScope.ts` plus tests.

## Goal
Cover undefined all-workout scope, null unavailable active-program scope, duplicate parent rows,
missing parents, repeated ids, empty inputs, and source-array immutability.

## Acceptance criteria
- Active-program scope includes only sets linked through the selected program's workout and slot chain.
- Undefined and null remain intentionally different and never silently fall back to all history.
- Duplicate parent rows do not duplicate output sets and no input collection is mutated.
- Run all required gates from the task template.

## On success
Commit with message `P4: deepen analytics scope coverage` and append exact gate results to `PROGRESS.md`.

---
2026-09-17T03:46:26Z | failed x2 (ollama; log: failed/444-tests-analytics-scope-boundaries.md.log)
