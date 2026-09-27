---
tier: codex
attempts: 0
commit_paths:
  - app/src/db/operations.test.ts
  - app/src/db/operations.ts
  - PROGRESS.md
---

# Task: Cover program-flow operation arms (replacement, next-day start, day duplication, record building)

## Context
Read `AGENTS.md`. This gap comes from a fresh V8 coverage run on 2026-09-24 (2,125/2,125 tests; 84.3% branch arms overall). Line numbers may drift slightly; locate code by the quoted condition. Regenerate with `npm --prefix app run test:coverage` (reporting only, not a gate; never commit `app/coverage`).

## Goal
`db/operations.ts` program-flow functions that the 2026-09-24 run ranked with missed arms: `applyProgramReplacementFromWorkout` (8 of 16 in its transaction callback), `createWorkoutFromProgramNextDay` (6 of 12), `duplicateProgramDay` (5 of 10), and `buildProgramRecordsFromTemplates` (6 of 12). Regenerate coverage first and list the exact partially-covered branch points in these functions in your PROGRESS entry before writing tests. Cover them through the exported functions: rest-day pointers, cycle wrap, programs without a current template, duplicated days that carry overlays or warm-up plans, and replacement when the session slot no longer maps to a source slot. Assert source rows, overlays, and history before and after.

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
Commit with message `P4: cover program flow operation arms` and append a dated `PROGRESS.md` entry with exact gate results and the before/after coverage count.

---
2026-09-25T11:00:19Z | completed by codex-a @ b1dc20118
