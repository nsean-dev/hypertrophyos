---
tier: local
attempts: 0
commit_paths:
  - app/src/lib/workoutReport.ts
  - app/src/lib/workoutReport.test.ts
  - PROGRESS.md
---

# Task: Verify workout report composition and its empty states

## Context
Read `AGENTS.md` first. Relevant specs: `Workout-Reports-Spec.md`. Read the existing tests for these files before
adding any - several of these modules are thinly covered rather than uncovered, so the work is to
find what the current tests do NOT pin, not to restate them.

## Why this file
211 source lines against 5 tests. The report is the artefact a lifter shares, so a wrong total is a publicly wrong total.

## Goal
Cover totals against hand-computed fixtures, warm-up exclusion, timed and unilateral rows, a workout with no sets at all, and a workout whose exercise metadata is missing.

## Constraints
- Do not violate the Core invariants in `AGENTS.md` (kg storage, logged set = source of truth,
  14-muscle taxonomy, pure engines, no inline magic numbers).
- Modify only the declared `commit_paths`.
- Prefer asserting a property over restating an example. Where a guarantee is provided by a
  producer, pin the producer's guarantee rather than adding defensive code for an input the app
  cannot actually produce.
- **Break each new guard and confirm it fails.** A test that cannot go red advertises protection
  that is not there. If a mutation reddens nothing, the test is wrong, not the mutation.

## Acceptance criteria
- Reported totals equal hand-computed values for a mixed workout.
- Warm-ups are excluded from working totals but still shown where the spec says so.
- A report for an empty or metadata-less workout renders rather than throwing.
- Every new test names the behaviour it pins, not the function it calls.
- Report the mutation used for each guard and which test caught it.

## Required gates (must all pass before commit)
```
npm --prefix app run lint
npm --prefix app run test
npm --prefix app run build
git diff --check
```

## On success
Commit with message `P4: verify workout report composition` and append a dated entry to `PROGRESS.md`
describing what changed and which gates passed.
