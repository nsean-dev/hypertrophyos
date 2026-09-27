---
tier: local
attempts: 0
commit_paths:
  - app/src/ui/TemplatePrescriptionForm.tsx
  - app/src/ui/TemplatePrescriptionForm.test.tsx
  - app/src/features/plan/PlanScreen.tsx
  - app/src/features/plan/PlanScreen.test.tsx
  - app/src/features/workout/WorkoutHome.test.tsx
  - app/src/db/operations.ts
  - app/src/db/operations.test.ts
  - app/src/db/replaceWorkoutExercise.test.ts
  - PROGRESS.md
---

# Task: Deepen saved-workout template contracts

## Context
Read `AGENTS.md`, `Data-Model.md` §Template entities, `Saved-Workouts-Spec.md`, and the existing
template and plan tests.

## Goal
Verify template creation, editing, prescription normalization, ordering, copy/save-from-workout,
import/export, and empty-template behavior without mutating the source workout or logged sets.

## Acceptance criteria
- Cover blank names, duplicate names, empty templates, invalid reps/loads/rest, timed fields, RIR,
  warmups, and optional round schedules.
- Verify template edits affect future use only and preserve existing workout history.
- Verify failed save/import leaves the prior template unchanged and shows an actionable error.
- Run all required gates from the task template.

## On success
Commit with message `P4: deepen saved workout template contracts` and append gate results to
`PROGRESS.md`.
