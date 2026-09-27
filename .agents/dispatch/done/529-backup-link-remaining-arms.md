---
tier: codex
attempts: 0
commit_paths:
  - app/src/db/operations.test.ts
  - app/src/db/operations.ts
  - PROGRESS.md
---

# Task: Cover the remaining backup graph link arms (ensureBackupLinks)

## Context
Read `AGENTS.md`. This gap comes from a fresh V8 coverage run on 2026-09-24 (2,125/2,125 tests; 84.3% branch arms overall). Line numbers may drift slightly; locate code by the quoted condition. Regenerate with `npm --prefix app run test:coverage` (reporting only, not a gate; never commit `app/coverage`).

## Goal
`ensureBackupLinks` still misses 14 of 28 partially-covered arms after task 518. Through `normalizeHypertrophyOSBackup`: a template with `sourceWorkoutId` null vs set; a workout whose `programTemplateId` points at a missing template; a timed (duration > 0) parent set that owns segments; duplicate `ExerciseFeedback` rows for one exercise; the custom-exercise id-prefix, blank-name, duplicate-name and blank/duplicate alias checks inside the backup path; `focusExerciseIds` and `machineStationProfiles` absent (the `?? []` arms) on plan config, programs, and gym profiles; and a program whose referenced template belongs to another program. Valid graphs must still pass.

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
Commit with message `P4: cover remaining backup link arms` and append a dated `PROGRESS.md` entry with exact gate results and the before/after coverage count.

---
2026-09-24T17:36:07Z | completed by codex-a @ 185b5fcb8
