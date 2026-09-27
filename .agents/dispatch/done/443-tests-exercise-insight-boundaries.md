---
tier: codex
attempts: 1
commit_paths:
  - app/src/lib/exerciseInsights.ts
  - app/src/lib/exerciseInsights.test.ts
  - PROGRESS.md
---

# Task: Harden top-exercise insight boundaries

## Context
Read `AGENTS.md`, the analytics/derived-history rules, `exerciseInsights.ts`, and its tests.

## Goal
Add tests for non-finite as-of/bodyweight/limit inputs, exact as-of inclusion, invalid reps/weights/
multiplier/partial-rep combinations, deterministic ties, missing metadata, and bounded output ordering.

## Acceptance criteria
- Future, unresolved, zero-volume, and non-finite rows never produce misleading insight records.
- Bodyweight and unilateral volume continue to use the shared volume contract.
- Output is deterministic, finite, limited, and source arrays/maps remain untouched.
- Run all required gates from the task template.

## On success
Commit with message `P4: harden exercise insight boundaries` and append exact gate results to `PROGRESS.md`.

---
2026-09-17T03:23:00Z | failed x2 (ollama; log: failed/443-tests-exercise-insight-boundaries.md.log)
2026-09-23 | Reconciled complete at commit 8b500a4. Verified commit contains PROGRESS.md and exerciseInsights.test.ts only. Dispatcher post-worker lint, full tests, build/public check, and diff check passed (dispatch.log through 10:49:56). Automatic completion requeued the task solely because another owner's operations.test.ts remained dirty; that file was not staged or changed during reconciliation. Coding worker and gate processes exited; PAUSE retained.
