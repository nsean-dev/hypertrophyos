---
tier: local
attempts: 0
commit_paths:
  - app/src/lib/workoutSections.ts
  - app/src/lib/workoutSections.test.ts
  - app/src/features/workout/ActiveWorkout.tsx
  - app/src/features/workout/ActiveWorkout.test.tsx
  - PROGRESS.md
---

# Task: Prove superset ordering and grouping invariants

## Context
Read `AGENTS.md`, `Superset-Execution-Spec.md`, `Workout-Execution-Spec.md`, and current section
and ActiveWorkout tests.

## Goal
Verify contiguous superset blocks, stable ordering, group/ungroup operations, duplicate selections,
single-item groups, and guided traversal.

## Acceptance criteria
- A block contains exactly the selected exercises in source order and never absorbs an unrelated
  exercise.
- Cover gaps, invalid group IDs, empty selections, repeated toggles, and reorder boundaries.
- Verify logged sets and exercise IDs remain unchanged when grouping changes presentation only.
- Run all required gates from the task template.

## On success
Commit with message `P4: prove superset execution ordering` and append gate results to
`PROGRESS.md`.
