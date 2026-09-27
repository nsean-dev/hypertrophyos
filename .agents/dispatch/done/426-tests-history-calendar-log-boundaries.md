---
tier: local
attempts: 0
commit_paths:
  - app/src/features/history/Calendar.tsx
  - app/src/features/history/Calendar.test.tsx
  - app/src/features/history/Log.tsx
  - app/src/features/history/Log.test.tsx
  - app/src/features/history/ExerciseHistory.tsx
  - app/src/features/history/ExerciseHistory.test.tsx
  - PROGRESS.md
---

# Task: Deepen history calendar and log boundary coverage

## Context
Read `AGENTS.md`, `Workout-Reports-Spec.md`, `Data-Model.md` §Logging entities, and the existing history tests.

## Goal
Verify local-day grouping, month navigation, empty days, future dates, paused/completed status,
activity rows, exercise filters, and stable ordering.

## Acceptance criteria
- Use explicit timestamps around month/year and local-midnight boundaries.
- Future source rows never appear in current history; valid past rows remain visible.
- Missing exercise metadata and empty sessions render an actionable, non-crashing state.
- Run all required gates from the task template.

## On success
Commit with message `P4: deepen history boundary coverage` and append gate results to `PROGRESS.md`.
