---
tier: local
attempts: 0
commit_paths:
  - app/src/db/operations.ts
  - app/src/db/operations.test.ts
  - app/src/types.ts
  - PROGRESS.md
---

# Task: Build a backup-version compatibility matrix

## Context
Read `AGENTS.md`, `Data-Model.md` §Import & export, `Free-First-Launch-Plan.md` §Phase A, and the
backup normalization/restore implementation and tests.

## Goal
Test every shipped backup version declared by the app, including missing additive fields, nullable
arrays, singleton defaults, duplicate IDs, mismatched ownership, and current-version round trips.

## Acceptance criteria
- The matrix names each supported version and the expected default/normalization behavior.
- Valid older backups restore without losing required source records.
- Malformed, duplicate, or ownership-mismatched backups are rejected transactionally.
- Exported current backups contain the documented version and stable field shapes.
- Do not accept an unsupported version silently; preserve actionable errors.
- Run all required gates from the task template.

## On success
Commit with message `P4: verify backup version compatibility` and append the gate results to
`PROGRESS.md`.
