---
tier: local
attempts: 0
commit_paths:
  - app/src/types.ts
  - app/src/db/db.ts
  - app/src/db/db.test.ts
  - app/src/db/operations.ts
  - app/src/db/operations.test.ts
  - PROGRESS.md
---

# Task: Verify runtime normalization matches domain type contracts

## Context
Read `AGENTS.md`, `Data-Model.md` in full, `Technical-Design-Document.md` §3, and the current DB normalization tests.

## Goal
Audit nullable/additive fields across workouts, sets, templates, programs, body records, settings,
and feedback. Add runtime tests where TypeScript types cannot protect imported/legacy data.

## Acceptance criteria
- Missing optional fields receive documented defaults; required identifiers and ownership are strict.
- Invalid enum/status/metric values cannot leak into engine or UI paths.
- Normalization is idempotent and does not rewrite valid source records.
- Preserve kg storage, set-source truth, and 14-group IDs.
- Run all required gates from the task template.

## On success
Commit with message `P4: verify runtime type normalization contracts` and append gate results to `PROGRESS.md`.
