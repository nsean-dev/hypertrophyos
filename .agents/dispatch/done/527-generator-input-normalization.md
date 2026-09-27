---
tier: codex
attempts: 0
commit_paths:
  - app/src/db/operations.test.ts
  - app/src/db/operations.ts
  - PROGRESS.md
---

# Task: Cover generator request normalization (normalizeGenerateWorkoutOptions, getCurrentGeneratorInput)

## Context
Read `AGENTS.md`. This gap comes from a fresh V8 coverage run on 2026-09-24 (2,125/2,125 tests; 84.3% branch arms overall). Line numbers may drift slightly; locate code by the quoted condition. Regenerate with `npm --prefix app run test:coverage` (reporting only, not a gate; never commit `app/coverage`).

## Goal
`db/operations.ts` `normalizeGenerateWorkoutOptions` (11 of 22 arms missed) and `getCurrentGeneratorInput` (11 of 22). Reach them through the exported generate/create-workout entry points. Uncovered: a string `optionsOrDay` shorthand; a null/undefined options object; an unsupported split `day` rejecting ("Unsupported workout split day.") and a supported one passing; supplying both `day` and `muscleGroupIds` (the conflict guard); `sessionEquipment` that is not an array; a blank or non-string equipment label; a label not in the available set; duplicate labels being de-duplicated; an empty resulting equipment list; and a workout-exercise lookup that returns a missing row. Every rejection must happen before any history read or write (assert no writes).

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
Commit with message `P4: cover generator request normalization` and append a dated `PROGRESS.md` entry with exact gate results and the before/after coverage count.

---
2026-09-24T14:44:53Z | completed by codex-a @ 5601c0e30
