---
tier: codex
attempts: 0
commit_paths:
  - app/src/db/operations.test.ts
  - app/src/db/operations.ts
  - PROGRESS.md
---

# Task: Cover custom-exercise backup and portable-import validation

## Context
Read `AGENTS.md`. This gap comes from a fresh V8 coverage run on 2026-09-24 (2,125/2,125 tests; 84.3% branch arms overall). Line numbers may drift slightly; locate code by the quoted condition. Regenerate with `npm --prefix app run test:coverage` (reporting only, not a gate; never commit `app/coverage`).

## Goal
`normalizeBackupCustomExercise` (8 of 16 missed) and `ensurePortableCustomExerciseDefinitions` (8 of 16). Through `normalizeHypertrophyOSBackup` and the portable template/program import entry points, add rejecting fixtures for: `isCustom` false or `source` not `user`; non-empty `images`; a missing or empty muscle list; a muscle weight that is not the expected 1.0/0.5; two primaries and zero primaries; an id without the `custom_` prefix; a blank name; a name or alias colliding with a bundled exercise; duplicate names; an alias duplicating another custom name or alias; a blank alias being skipped; and `customExercises` present but not an array. Also cover the null `laterality`/`mechanic` default arms on the accepting path. Assert each error message names the problem and that nothing is written.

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
Commit with message `P4: cover custom exercise import validation` and append a dated `PROGRESS.md` entry with exact gate results and the before/after coverage count.

---
2026-09-24T16:10:03Z | completed by codex-a @ 395950497
