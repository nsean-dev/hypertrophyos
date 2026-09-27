---
tier: local
attempts: 0
commit_paths:
  - app/src/engines/calories.ts
  - app/src/engines/calories.test.ts
  - PROGRESS.md
---

# Task: Verify calorie-estimation boundary behavior

## Context
Read `AGENTS.md`, `Calories-Spec.md`, and the calories engine/tests.

## Goal
Add tests for zero/negative/non-finite bodyweight and duration inputs, warm-up/timed/repless set
filtering, custom config values, exact rounding, and duration override precedence.

## Acceptance criteria
- Only valid working sets contribute to the estimate and no result is NaN, Infinity, or negative.
- A positive real duration overrides the set-derived estimate; invalid duration falls back safely.
- All tunable values remain in `CALORIES_CONFIG`; do not add inline magic constants.
- Run all required gates from the task template.

## On success
Commit with message `P4: verify calorie estimation boundaries` and append exact gate results to `PROGRESS.md`.

---
2026-09-23T03:47:29Z | completed by codex-a @ d32f81b3b
