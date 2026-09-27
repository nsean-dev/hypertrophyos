---
tier: local
attempts: 0
commit_paths:
  - app/src/features/workout/ExerciseLogCard.tsx
  - app/src/features/workout/ExerciseLogCard.test.tsx
  - app/src/features/history/WorkoutDetail.tsx
  - app/src/features/history/WorkoutDetail.test.tsx
  - app/src/features/history/ExerciseHistory.tsx
  - app/src/features/history/ExerciseHistory.test.tsx
  - app/src/db/operations.ts
  - app/src/db/operations.test.ts
  - app/src/lib/csv.ts
  - app/src/lib/csv.test.ts
  - PROGRESS.md
---

# Task: Verify per-set notes survive the full history path

## Context
Read `AGENTS.md`, `Set-Notes-Spec.md`, `Data-Model.md` §ExerciseSet, and current logging/history
tests.

## Goal
Test note creation, whitespace normalization, editing, clearing, long text, warmup/working-set
display, and export/restore round trips.

## Acceptance criteria
- Notes remain attached to the same atomic set and do not leak between rows or exercises.
- Empty notes normalize consistently without deleting unrelated fields.
- History renders notes readably and backup/CSV behavior matches the documented contract.
- Failed note updates leave the prior note intact.
- Run all required gates from the task template.

## On success
Commit with message `P4: verify set note history round trips` and append gate results to
`PROGRESS.md`.
