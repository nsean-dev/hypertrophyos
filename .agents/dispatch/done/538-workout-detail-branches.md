---
tier: codex
attempts: 0
commit_paths:
  - app/src/features/history/WorkoutDetail.test.tsx
  - PROGRESS.md
---

# Task: Cover WorkoutDetail branch gaps

## Context
Read `AGENTS.md`. This gap comes from a fresh V8 coverage run on 2026-09-24 (2,125/2,125 tests; 84.3% branch arms overall). Line numbers may drift slightly; locate code by the quoted condition. Regenerate with `npm --prefix app run test:coverage` (reporting only, not a gate; never commit `app/coverage`).

## Goal
`features/history/WorkoutDetail.tsx` misses 53 of 192 arms, concentrated in two row-rendering callbacks near lines 494 and 524. Regenerate coverage to list the exact arms, then cover them through the rendered report: timed/activity rows, rows with partial reps, notes, non-normal set types, grouped drop/myo parents with child bouts, pound display, and a workout with no report sections. See `Workout-Reports-Spec.md`.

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
Commit with message `P4: cover workout detail branches` and append a dated `PROGRESS.md` entry with exact gate results and the before/after coverage count.

---
2026-09-25T04:37:17Z | completed by codex-a @ 92d87d9d2
