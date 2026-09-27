---
tier: local
attempts: 1
commit_paths:
  - app/src/features/plan/PlanScreen.tsx
  - app/src/features/plan/PlanScreen.test.tsx
  - app/src/db/operations.ts
  - app/src/db/operations.test.ts
  - PROGRESS.md
---

# Task: Verify structured-program lifecycle boundaries

## Context
Read `AGENTS.md`, `Data-Model.md` §Program entities, `Programs-Spec.md`, and the current plan,
restart, archive, and activation tests.

## Goal
Test activation, restart, copy, rename, archive, restore, completion, and deletion across active,
library, completed, and archived program states. Keep the one-active-program rule and preserve
history provenance.

## Acceptance criteria
- Cover duplicate/blank names, missing days, completed programs with no remaining days, and
  activation of a library program.
- Verify archive/restore does not mutate workouts or logged sets.
- Verify restart creates the documented revision/provenance and does not rewrite prior history.
- Verify failed lifecycle operations leave the original program and active selection intact.
- Do not invent new lifecycle rules; stop and document any spec contradiction.
- Run all required gates from the task template.

## On success
Commit with message `P4: verify program lifecycle boundaries` and append the gate results to
`PROGRESS.md`.
