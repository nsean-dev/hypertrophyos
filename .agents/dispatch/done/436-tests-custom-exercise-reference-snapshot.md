---
tier: local
attempts: 0
commit_paths:
  - app/src/lib/customExerciseReferences.ts
  - app/src/lib/customExerciseReferences.test.ts
  - PROGRESS.md
---

# Task: Harden custom-exercise reference protection coverage

## Context
Read `AGENTS.md`, `Data-Model.md` custom exercise references, and the reference snapshot helper/tests.

## Goal
Add boundary tests for every optional reference collection, zero/negative workout-use counts,
undefined versus null plan references, repeated nested station ids, unrelated ids, and source-array
non-mutation. The helper must return true for any real source reference and false for unrelated data.

## Acceptance criteria
- Deletion-protection coverage includes workout slots, templates, cycle overrides, plan focus/stations,
  gym-profile stations, and program focus references.
- Empty, missing, and unrelated references never create false positives.
- No database/history loading or source mutation is introduced.
- Run all required gates from the task template.

## On success
Commit with message `P4: harden custom exercise reference coverage` and append exact gate results to `PROGRESS.md`.

## Reviewed recovery — 2026-09-09

The original worker stopped at its account limit before committing. Its test changes were preserved,
reviewed against the source helper and data model, and committed as `e3141f6` after fresh verification:
14 focused tests; lint; all 1,742 tests in 125 files with two workers; TypeScript, production build,
public-build validation (1,806 files / 1,746 exercise images); and `git diff --check` all passed.
No helper/source change was required. This task is complete; the original worker failure was not
treated as evidence of completion.
