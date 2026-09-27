---
tier: codex
attempts: 0
commit_paths:
  - app/src/db/operations.ts
  - app/src/db/operations.test.ts
  - app/src/db/db.ts
  - app/src/db/db.test.ts
  - PROGRESS.md
---

# Task: Verify database mutation atomicity and source-of-truth preservation

## Context
Read `AGENTS.md`, `Data-Model.md` §Logging entities and §Import & export, `Technical-Design-Document.md`
§3, and the current Dexie operation tests.

## Goal
Audit the highest-risk multi-table mutations and add failure-injection coverage proving that a
failed transaction does not leave orphaned workouts, slots, sets, templates, programs, or derived
rows.

## Acceptance criteria
- Cover create/log/finish, delete/restore, template save, program edits, and backup restore at the
  transaction boundary that actually owns each mutation.
- Assert logged `ExerciseSet` rows remain the source of truth and derived values can be rebuilt.
- Use deterministic mocked failures; do not rely on timing or a real browser IndexedDB quota.
- Fix only a reproduced atomicity defect and document the failure sequence if one is found.
- Run all required gates from the task template.

## On success
Commit with message `P4: verify database mutation atomicity` and append the gate results to
`PROGRESS.md`.

---
2026-08-18T15:55:55Z | completed by codex-a @ 64d23f887
