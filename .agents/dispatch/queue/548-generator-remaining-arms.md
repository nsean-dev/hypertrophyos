---
tier: codex
attempts: 0
commit_paths:
  - app/src/engines/generator.test.ts
  - app/src/engines/generator.ts
  - PROGRESS.md
---

# Task: Cover the largest remaining generator branch gaps

## Context
Read `AGENTS.md`. This gap comes from a fresh V8 coverage run on 2026-09-24 (2,125/2,125 tests; 84.3% branch arms overall). Line numbers may drift slightly; locate code by the quoted condition. Regenerate with `npm --prefix app run test:coverage` (reporting only, not a gate; never commit `app/coverage`).

## Goal
`engines/generator.ts` misses 74 of 631 arms; tasks 524 and 532 covered `exactLoadsForExercise` and `selectionReasonsFor`. Regenerate coverage first and list the exact partially-covered branch points in these functions in your PROGRESS entry before writing tests. Pick the three or four other functions with the most missed arms and cover them through `generateWorkout` and its exported helpers, asserting generated sessions against `Workout-Generator-Spec.md`. State which functions you chose. Keep it to one reviewable commit.

## Constraints
- Use the project `spec-driven-build` skill. Test observable behavior through public entry points or the rendered component; do not export private helpers just to test them.
- Change production code only if a test exposes a real defect; if so, fix it minimally, update the relevant spec, and say so in `PROGRESS.md`.
- Mutation-check: temporarily break each newly covered arm and confirm at least one new test fails, then restore. Report which arms you checked.
- Do not duplicate cases an existing test already asserts; extend an existing describe block where one fits.

## Acceptance criteria
- Every listed arm is exercised by a test that asserts its outcome, not just executes it.
- Re-run coverage and state the before/after branch-arm count for the named function(s).

## Required gates (must all pass before commit)
```
npm --prefix app run lint
npm --prefix app run test -- --run --maxWorkers=2
npm --prefix app run build
git diff --check
```

## On success
Commit with message `P4: cover remaining generator branch gaps` and append a dated `PROGRESS.md` entry with exact gate results and the before/after coverage count.
