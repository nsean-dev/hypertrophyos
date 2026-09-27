---
tier: local
attempts: 0
commit_paths:
  - app/src/features/workout/ExerciseLogCard.tsx
  - app/src/features/workout/ExerciseLogCard.test.tsx
  - app/src/db/operations.ts
  - app/src/db/operations.test.ts
  - PROGRESS.md
---

# Task: Verify exercise logging validation and prefill boundaries

## Context
Read `AGENTS.md`, `Workout-Execution-Spec.md`, `Set-Notes-Spec.md`, `Progression-Rules-Spec.md`, and
the existing ExerciseLogCard/operations tests.

## Goal
Cover invalid, blank, zero, negative, decimal, unilateral, warmup, backoff, AMRAP, timed, and
custom tracking inputs. A failed save must not create a partial set or alter prior performance.

## Acceptance criteria
- Verify kg-internal storage and display-unit conversion at kg/lb boundaries.
- Cover custom reps-vs-weight tracking, left/right laterality, RIR, partial reps, notes, and set type.
- Verify prefill uses the correct prior working set and never future-dated history.
- Verify replacement and future-program-update prompts remain explicit and preserve logged history.
- Add targeted regression tests for any demonstrated production defect; do not loosen existing tests.
- Run all required gates from the task template.

## On success
Commit with message `P4: verify exercise logging validation boundaries` and append the gate results
to `PROGRESS.md`.
