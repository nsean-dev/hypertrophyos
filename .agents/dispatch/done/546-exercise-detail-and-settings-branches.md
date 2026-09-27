---
tier: codex
attempts: 0
commit_paths:
  - app/src/features/library/ExerciseDetail.test.tsx
  - app/src/features/settings/Settings.test.tsx
  - PROGRESS.md
---

# Task: Cover ExerciseDetail and Settings branch gaps

## Context
Read `AGENTS.md`. This gap comes from a fresh V8 coverage run on 2026-09-24 (2,125/2,125 tests; 84.3% branch arms overall). Line numbers may drift slightly; locate code by the quoted condition. Regenerate with `npm --prefix app run test:coverage` (reporting only, not a gate; never commit `app/coverage`).

## Goal
`features/library/ExerciseDetail.tsx` misses 19 of 67 arms (component body 7 of 14) and `features/settings/Settings.tsx` misses 18 of 89. Regenerate coverage first and list the exact partially-covered branch points in these functions in your PROGRESS entry before writing tests. ExerciseDetail: custom vs bundled exercise, missing images, missing instructions, feedback saved vs failing, and rest-default saved vs cleared. Settings: unit switch, rest default validation, backup/restore/import failure paths, and storage-estimate unsupported/error states. See `Storage-Management-Spec.md` and `Exercise-Feedback-Spec.md`.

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
Commit with message `P4: cover exercise detail and settings branches` and append a dated `PROGRESS.md` entry with exact gate results and the before/after coverage count.

---
2026-09-25 22:13 -07:00 | independently verified at primary HEAD f5cfd25137e4e1a7c382b04af42a2a2707f3dcb6: lint passed; full tests passed (2,300/2,300 across 141 files, unhandled=0); build and public-build check passed (1,804 files, 1,746 exercise images); `git diff --check` passed. No live dispatcher worker remained.
