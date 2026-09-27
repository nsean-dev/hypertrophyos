---
tier: local
attempts: 0
commit_paths:
  - app/src/features/workout/ActiveWorkout.tsx
  - app/src/features/workout/ActiveWorkout.test.tsx
  - app/src/db/operations.ts
  - app/src/db/operations.test.ts
  - PROGRESS.md
---

# Task: Harden active-workout lifecycle and failure recovery

## Context
Read `AGENTS.md`, `Workout-Execution-Spec.md`, `Superset-Execution-Spec.md`, `Set-Notes-Spec.md`,
and the current ActiveWorkout tests.

## Goal
Cover pause, resume, finish, discard, template save, guided-mode navigation, superset grouping,
and unresolved/missing-workout states without losing logged source records.

## Acceptance criteria
- Cover finish with zero sets, warmups only, mixed activity/strength sets, and already-completed
  workouts.
- Verify discard asks for confirmation and never deletes a completed workout or its logged sets.
- Verify finish/save failures leave the active session recoverable and surface an actionable error.
- Cover guided index changes after logging, superset group/ungroup boundaries, and missing live data.
- Keep navigation and accessible controls stable; fix only reproduced defects.
- Run all required gates from the task template.

## On success
Commit with message `P4: harden active workout lifecycle recovery` and append the gate results to
`PROGRESS.md`.

---
2026-08-21T17:39:15Z | completed by codex-a @ 33e9d23fa
