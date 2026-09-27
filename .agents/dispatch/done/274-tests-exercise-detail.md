---
tier: codex
attempts: 0
commit_paths:
  - app/src/features/library/ExerciseDetail.test.tsx
---

# Task: Add focused tests for ExerciseDetail

## Context

Read CLAUDE.md, app/src/features/library/ExerciseDetail.tsx, the ExerciseImage and
MuscleTags components, and existing router/component test patterns. Add
app/src/features/library/ExerciseDetail.test.tsx.

## Goal

Mock router hooks and the content/operation collaborators, then cover:

- an unknown exercise renders Exercise not found.;
- a real exercise renders metadata, muscle tags, both image alts, and ordered instructions;
- View History navigates to the exercise history route;
- Add to Workout is absent without a pick query parameter;
- with pick=<workout id>, Add to Workout calls addExerciseToWorkout and navigates to the
  workout after the promise resolves.

Keep the assertions against current visible behavior and actual exercise data shape.

## Constraints

- Modify only app/src/features/library/ExerciseDetail.test.tsx.
- Do not edit ExerciseDetail.tsx or other source files.
- Do not add dependencies.

## Required gate

    npm --prefix app run test -- ExerciseDetail.test.tsx --run

Commit as: Tests: cover exercise detail flows

---
2026-08-02T05:54:14Z | completed by codex-b, committed on behalf @ a48cb572f
