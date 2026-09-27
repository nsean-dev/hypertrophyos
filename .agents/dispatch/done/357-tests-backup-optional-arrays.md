---
tier: codex
attempts: 0
commit_paths:
  - app/src/db/operations.test.ts
  - PROGRESS.md
---

# Task: Add a legacy backup optional-array regression test

## Context
Read `AGENTS.md`, `Data-Model.md`, the backup/restore sections of `app/src/db/operations.ts`, and the existing JSON-backup tests in `app/src/db/operations.test.ts`.

## Goal
Add one focused regression case showing an older valid backup with omitted optional arrays normalizes to documented empty defaults without throwing or creating broken parent links.

## Constraints
- Use the project `spec-driven-build`, `feature-build`, and `usage-efficient-loop` skills.
- Reuse the existing backup fixture helpers and match the accepted-version compatibility contract; do not broaden accepted versions or redesign restore.
- Assert source fixture immutability where practical and keep the case distinct from existing field-sanitization tests.
- Modify only the declared paths.

## Acceptance criteria
- The test documents the omitted-array compatibility behavior and fails if normalization regresses to `undefined` or malformed relationships.
- The focused test and all required gates pass.

## Required gates (must all pass before commit)
```
npm --prefix app run lint
npm --prefix app run test
npm --prefix app run build
git diff --check
```

## On success
Commit with message `P4: test legacy backup defaults` and append a dated entry to `PROGRESS.md` describing what changed and which gates passed.

---
2026-08-12T14:03:33Z | completed by codex-b @ bc323f684
