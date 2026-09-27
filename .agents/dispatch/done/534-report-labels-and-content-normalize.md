---
tier: codex
attempts: 0
commit_paths:
  - app/src/lib/workoutReport.test.ts
  - app/src/lib/workoutReport.ts
  - app/src/db/content.test.ts
  - app/src/db/content.ts
  - PROGRESS.md
---

# Task: Cover planned-prescription labels and exercise content normalization

## Context
Read `AGENTS.md`. This gap comes from a fresh V8 coverage run on 2026-09-24 (2,125/2,125 tests; 84.3% branch arms overall). Line numbers may drift slightly; locate code by the quoted condition. Regenerate with `npm --prefix app run test:coverage` (reporting only, not a gate; never commit `app/coverage`).

## Goal
`lib/workoutReport.ts` `plannedPrescriptionLabel` (6 of 12 missed): a timed target with no rounds ("30s timed"), with one round and with several rounds (singular vs plural), open sets ("Open sets"), a rep range where min equals max, a target reps value inside vs equal to a bound, and a target-reps-only slot. `db/content.ts` `normalize` (5 of 11 missed): an unknown `level` falling back, empty or absent instructions, equipment coming from the backfill map vs from neither source, absent images, and the cached instructions promise being reused on a second call.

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
Commit with message `P4: cover report labels and content normalization` and append a dated `PROGRESS.md` entry with exact gate results and the before/after coverage count.
