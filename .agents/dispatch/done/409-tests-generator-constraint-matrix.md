---
tier: codex
attempts: 0
commit_paths:
  - app/src/engines/generator.ts
  - app/src/engines/generator.test.ts
  - app/src/engines/customExerciseGenerator.test.ts
  - PROGRESS.md
---

# Task: Exercise the workout-generator constraint matrix

## Context
Read `AGENTS.md`, `Workout-Generator-Spec.md` in full, `Recovery-Model-Spec.md`, `Progression-Rules-Spec.md`,
and the existing generator tests.

## Goal
Add worked-example and boundary coverage for duration/set budget, split, goal, experience,
equipment, limitations, recovery, focus/deprioritized muscles, exercise feedback, variability, and
history-aware selection.

## Acceptance criteria
- Cover shortest/longest supported durations, no eligible equipment, all muscles recovered/fatigued,
  focus-point caps, and duplicate-exercise prevention.
- Verify generated prescriptions obey rep/set/weight and kg-internal contracts.
- Verify deterministic output under a seeded/randomness boundary already used by the engine.
- Do not tune behavior merely to satisfy a new fixture; document any spec mismatch first.
- Run all required gates from the task template.

## On success
Commit with message `P4: verify generator constraint matrix` and append the gate results to
`PROGRESS.md`.

---
2026-08-18T16:29:43Z | completed by codex-a @ 665f28153
