---
tier: local
attempts: 0
commit_paths:
  - app/src/lib/exerciseHistory.ts
  - app/src/lib/exerciseHistory.test.ts
  - app/src/lib/exerciseInsights.ts
  - app/src/lib/exerciseInsights.test.ts
  - app/src/lib/previousPerformance.ts
  - app/src/lib/previousPerformance.test.ts
  - app/src/ui/hooks.ts
  - app/src/features/history/ExerciseHistory.tsx
  - app/src/features/history/ExerciseHistory.test.tsx
  - PROGRESS.md
---

# Task: Verify exercise history, insights, and previous-performance boundaries

## Context
Read `AGENTS.md`, `Data-Model.md` §ExerciseSet, `Workout-Reports-Spec.md`, and the existing history,
insight, and previous-performance tests.

## Goal
Cover empty history, future rows, same-day ordering, warmups, unilateral sides, timed/cardio rows,
custom exercises, missing metadata, and unit conversion.

## Acceptance criteria
- Every helper has explicit as-of-time behavior and deterministic tie-breaking.
- Previous-performance lookup never selects a future row or an unrelated exercise/workout.
- Insights handle zero/invalid values without NaN or misleading records.
- Add regression tests for any discovered issue without changing the data model.
- Run all required gates from the task template.

## On success
Commit with message `P4: verify exercise history boundaries` and append the gate results to
`PROGRESS.md`.

## Resolution

Completed 2026-08-31T02:18:39Z in commit `a2336e7` (`P4: verify exercise history boundaries`).
Exercise History, Top Exercises, and previous-performance selection now require explicit inclusive
as-of times; future and malformed rows remain inert; timed/warm-up rows cannot become rep/load
records; custom and unilateral source semantics remain intact; and same-time sessions plus set rows
use stable id tie-breaks. Previous-performance candidates recheck exercise, workout, and slot
associations while preserving exact prior rows for display. No schema, backup, or design-doc change.
Mutation checks killed future-row admission, unrelated-exercise selection, removed equal-time
tie-breaking, and removed timed classification. Gates: helper 28/28; focused UI 64/64; lint 0; full
1353/1353 across 124 files with no unhandled errors; production build and public artifact check green
(1808 files, 1746 exercise images); diff check green.
