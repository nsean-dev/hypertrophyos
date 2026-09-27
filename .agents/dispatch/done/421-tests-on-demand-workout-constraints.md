---
tier: local
attempts: 0
commit_paths:
  - On-Demand-Workouts-Spec.md
  - Workout-Generator-Spec.md
  - app/src/db/operations.ts
  - app/src/db/operations.test.ts
  - app/src/lib/onDemandWorkouts.ts
  - app/src/lib/onDemandWorkouts.test.ts
  - app/src/ui/widgets/OnDemandWorkoutSection.tsx
  - app/src/ui/widgets/OnDemandWorkoutSection.test.tsx
  - app/src/features/workout/WorkoutHome.tsx
  - app/src/features/workout/WorkoutHome.test.tsx
  - PROGRESS.md
---

# Task: Verify on-demand workout constraints and first-run behavior

## Context
Read `AGENTS.md`, `On-Demand-Workouts-Spec.md`, `Workout-Generator-Spec.md`, and existing on-demand
and WorkoutHome tests.

## Goal
Cover muscle selection, duration/equipment overrides, bodyweight mode, empty selections, recovery,
generated naming, save/start behavior, and rejection of invalid requests.

## Acceptance criteria
- Overrides affect only the requested session and do not rewrite the saved plan.
- Cover no selected muscles, all muscles, unsupported duration, missing equipment, and generator
  failure without a phantom workout.
- Verify the widget's loading/empty/error states and accessible controls.
- Run all required gates from the task template.

## On success
Commit with message `P4: verify on demand workout constraints` and append gate results to
`PROGRESS.md`.
