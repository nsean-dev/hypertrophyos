---
tier: codex
attempts: 0
commit_paths:
  - app/src/features/workout/ActiveWorkout.tsx
  - app/src/features/workout/ActiveWorkout.test.tsx
  - app/src/features/workout/GuidedExerciseLogCard.tsx
  - app/src/features/workout/GuidedExerciseLogCard.test.tsx
  - app/src/lib/workoutSections.ts
  - app/src/lib/workoutSections.test.ts
  - PROGRESS.md
---

# Task: Verify guided workout execution state

## Context
Read `AGENTS.md`, `Workout-Execution-Spec.md`, `Superset-Execution-Spec.md`, and the current
guided-mode tests.

## Goal
Cover guided index initialization, skipped/missing exercises, completion advance, activity cards,
superset blocks, pause/resume, and returning to a prior exercise without losing logged state.

## Acceptance criteria
- Verify the guided cursor is derived from source rows and never skips an unlogged required item.
- Cover empty, completed, mixed strength/activity, and malformed execution lists.
- Verify route reload/pause preserves the correct exercise and set history.
- Run all required gates from the task template.

## On success
Commit with message `P4: verify guided workout execution state` and append gate results to
`PROGRESS.md`.

---
2026-08-18T19:00:03Z | completed by codex-a @ 868d7c22e
