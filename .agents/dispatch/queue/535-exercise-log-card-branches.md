---
tier: local
attempts: 0
commit_paths:
  - app/src/features/workout/ExerciseLogCard.test.tsx
  - PROGRESS.md
---

# Task: Cover ExerciseLogCard branch gaps

## Context
Read `AGENTS.md`. This gap comes from a fresh V8 coverage run on 2026-09-24 (2,125/2,125 tests; 84.3% branch arms overall). Line numbers may drift slightly; locate code by the quoted condition. Regenerate with `npm --prefix app run test:coverage` (reporting only, not a gate; never commit `app/coverage`).

## Goal
`features/workout/ExerciseLogCard.tsx` component body (18 of 34 missed) and `prefillFromLast` (8 of 16). Use a focused V8 coverage run for this component to confirm the exact remaining arms, then cover them through the rendered card: Copy Last from rows missing reps, weight, note, multiplier or RIR; from a unilateral vs bilateral exercise; and from a warm-up-only history; a prescription with and without target RIR; and the saving/disabled states. Do not duplicate `GroupedSetLogging.test.tsx`, which owns grouped drop/myo entry.

## Constraints
- Use the project `spec-driven-build` skill. Test observable behavior through public entry points or the rendered component; do not export private helpers just to test them.
- This is a local, test-only task. Do not edit `ExerciseLogCard.tsx`. If a test exposes a real defect, leave production unchanged and record the failing behavior in `PROGRESS.md` for Codex review.
- Do not mutate production code for mutation testing: only the test and progress paths are authorized. Instead, make every case assert the rendered value/state that distinguishes the branch and report that source mutation checks were intentionally omitted for this local task.
- Do not duplicate cases an existing test already asserts; extend an existing describe block where one fits.

## Acceptance criteria
- Every listed case is exercised by a rendered test that asserts the expected visible value/state, not just executes the branch.
- Run focused coverage for `ExerciseLogCard.tsx` and `prefillFromLast`; state the before/after branch-arm count. Do not run the whole-project coverage suite from the local worker.

## Required gates (must all pass before commit)
```
npm --prefix app run lint
npm --prefix app run test -- --run --maxWorkers=2
npm --prefix app run build
git diff --check
```

## On success
Commit with message `P4: cover exercise log card branches` and append a dated `PROGRESS.md` entry with focused-test and before/after coverage results. Do not claim lint/full-suite/build gates; the dispatcher runs those after the worker exits.
