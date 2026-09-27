---
tier: local
attempts: 0
commit_paths:
  - Programs-Spec.md
  - app/src/lib/starterPrograms.ts
  - app/src/lib/starterPrograms.test.ts
  - app/src/lib/programs.ts
  - app/src/lib/programs.test.ts
  - app/src/db/operations.ts
  - app/src/db/operations.test.ts
  - PROGRESS.md
---

# Task: Verify starter-program and program-pack import contracts

## Context
Read `AGENTS.md`, `Programs-Spec.md`, `Data-Model.md` §Program entities, and current starter/program tests.

## Goal
Cover starter catalog lookup, duplicate-safe creation, template references, schedule/focus settings,
program-pack import normalization, and malformed pack rejection.

## Acceptance criteria
- Imported IDs are collision-safe and ownership links are internally consistent.
- Missing optional fields receive documented defaults; unknown fields do not corrupt source rows.
- Invalid packs are rejected transactionally and never create a partial program.
- Run all required gates from the task template.

## On success
Commit with message `P4: verify starter program imports` and append gate results to `PROGRESS.md`.
