---
tier: codex
attempts: 0
commit_paths:
  - app/src/db/db.test.ts
  - app/src/db/db.ts
  - app/src/features/library/Library.test.tsx
  - PROGRESS.md
---

# Task: Cover the remaining db.ts and Library branch gaps

## Context
Read `AGENTS.md`. This gap comes from a fresh V8 coverage run on 2026-09-24 (2,125/2,125 tests; 84.3% branch arms overall). Line numbers may drift slightly; locate code by the quoted condition. Regenerate with `npm --prefix app run test:coverage` (reporting only, not a gate; never commit `app/coverage`).

## Goal
`db/db.ts` misses 12 of 140 arms after task 520 and `features/library/Library.tsx` 11 of 162 after the 2026-09-23 library pass. Regenerate coverage first and list the exact partially-covered branch points in these functions in your PROGRESS entry before writing tests. db.ts: settings/plan clamping of out-of-range and non-finite values, and `createIfMissing` false vs true. Library: each filter combination that empties the list, the custom-exercise entry point, and offline-photo preparation success vs failure.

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
Commit with message `P4: cover remaining db and library arms` and append a dated `PROGRESS.md` entry with exact gate results and the before/after coverage count.
