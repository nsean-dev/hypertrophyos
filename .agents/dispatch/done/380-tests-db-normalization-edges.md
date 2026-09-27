---
tier: local
attempts: 0
commit_paths:
  - app/src/db/db.test.ts
  - PROGRESS.md
---

# Task: Extend local database default and migration coverage

## Context
Read `AGENTS.md`, `Data-Model.md`, `app/src/db/db.ts`, and existing database tests.

## Goal
Add deterministic tests for idempotent legacy migration, malformed optional plan arrays, default singleton preservation, and bounded focus selections.

## Constraints
- Use the project skills named in the task template.
- Test-only; use the existing fake/in-memory database setup and do not bump schema versions.
- Preserve old-row compatibility and the local-first source-of-truth contract.
- Modify only the declared paths.

## Acceptance criteria
- Legacy/default database behavior is explicit and repeatable; all required gates pass.

## Required gates
```
npm --prefix app run lint
npm --prefix app run test
npm --prefix app run build
git diff --check
```

## On success
Commit with message `P4: test database normalization edges` and append a dated entry to `PROGRESS.md` with the gates passed.

---
2026-08-15T07:58:14Z | completed by codex-a @ c143a8f5f
