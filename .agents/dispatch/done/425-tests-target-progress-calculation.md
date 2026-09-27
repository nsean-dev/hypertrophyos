---
tier: local
attempts: 0
commit_paths:
  - app/src/features/targets/Targets.tsx
  - app/src/features/targets/Targets.test.tsx
  - app/src/engines/targets.ts
  - app/src/engines/targets.test.ts
  - app/src/db/operations.ts
  - app/src/db/operations.test.ts
  - PROGRESS.md
---

# Task: Verify target progress calculation and display contracts

## Context
Read `AGENTS.md`, `Data-Model.md` §WeeklyTarget, and the existing Targets tests.

## Goal
Cover target creation/editing, weekly windows, over-completion, no target, missing history, future
rows, 14-muscle ordering, and progress display rounding.

## Acceptance criteria
- Engine math and UI labels agree at zero, exact, over-target, and malformed boundaries.
- Target edits do not rewrite logged sets or prior history.
- Unknown/duplicate muscle IDs normalize safely without changing canonical names.
- Run all required gates from the task template.

## On success
Commit with message `P4: verify target progress contracts` and append gate results to `PROGRESS.md`.
