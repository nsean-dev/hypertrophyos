---
tier: local
attempts: 0
commit_paths:
  - app/src/features/workout/ActivityLogCard.test.tsx
  - PROGRESS.md
---

# Task: Cover ActivityLogCard branch gaps

## Context
Read `AGENTS.md`. This gap comes from a fresh V8 coverage run on 2026-09-24 (2,125/2,125 tests; 84.3% branch arms overall). Line numbers may drift slightly; locate code by the quoted condition. Regenerate with `npm --prefix app run test:coverage` (reporting only, not a gate; never commit `app/coverage`).

## Goal
`features/workout/ActivityLogCard.tsx` component body (15 of 30 missed) and `prefillFromLast` (6 of 12). Use a focused V8 coverage run for this component to confirm the exact remaining arms, then cover them through the rendered card: cardio vs stretching field sets, Copy Last with missing duration, distance, incline or resistance, timed rounds with and without a round schedule, and the countdown finished vs still running. See `Activity-Logging-Spec.md`.

## Constraints
- Use the project `spec-driven-build` skill. Test observable behavior through public entry points or the rendered component; do not export private helpers just to test them.
- This is a local, test-only task. Do not edit `ActivityLogCard.tsx`. If a test exposes a real defect, leave production unchanged and record the failing behavior in `PROGRESS.md` for Codex review.
- Do not mutate production code for mutation testing: only the test and progress paths are authorized. Instead, make every case assert the rendered value/state that distinguishes the branch and report that source mutation checks were intentionally omitted for this local task.
- Do not duplicate cases an existing test already asserts; extend an existing describe block where one fits.

## Acceptance criteria
- Every listed case is exercised by a rendered test that asserts the expected visible value/state, not just executes the branch.
- Run focused coverage for `ActivityLogCard.tsx` and `prefillFromLast`; state the before/after branch-arm count. Do not run the whole-project coverage suite from the local worker.

## Required gates (must all pass before commit)
```
npm --prefix app run lint
npm --prefix app run test -- --run --maxWorkers=2
npm --prefix app run build
git diff --check
```

## On success
Commit with message `P4: cover activity log card branches` and append a dated `PROGRESS.md` entry with focused-test and before/after coverage results. Do not claim lint/full-suite/build gates; the dispatcher runs those after the worker exits.
