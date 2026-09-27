---
tier: local
attempts: 0
commit_paths:
  - app/src/lib/customExercise.ts
  - app/src/lib/customExercise.test.ts
  - PROGRESS.md
---

# Task: Deepen custom-exercise validation coverage

## Context
Read `AGENTS.md`, `Data-Model.md` Exercise, `Exercise-Dataset-Assessment.md`, and the custom-exercise helper/tests.

## Goal
Add focused tests for trimmed/empty optional text, invalid level/mechanic/category/tracking/laterality
combinations, alias casing and whitespace, secondary ordering/caps, bodyweight-fraction boundaries,
and omission of non-applicable fields.

## Acceptance criteria
- Invalid user content is rejected or normalized according to the existing contract, never persisted as
  unsafe numeric or cross-category metadata.
- Primary and secondary muscle links remain canonical, unique, weighted, and bounded.
- Returned records are independent values with no mutation of caller arrays.
- Run all required gates from the task template.

## On success
Commit with message `P4: deepen custom exercise validation coverage` and append exact gate results to `PROGRESS.md`.

---
2026-09-23T03:19:18Z | completed by codex-a @ 4d3c10df9
