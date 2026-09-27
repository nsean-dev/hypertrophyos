---
tier: local
attempts: 0
commit_paths:
  - app/src/ui/storagePersistence.test.ts
  - PROGRESS.md
---

# Task: Extend storage-persistence edge coverage

## Context
Read `AGENTS.md`, `Free-First-Launch-Plan.md`, `app/src/ui/storagePersistence.ts`, and existing tests.

## Goal
Add non-duplicative tests for idempotent persistence requests, missing optional manager methods, and boundary usage/quota estimates.

## Constraints
- Use the project skills named in the task template.
- Test-only; preserve advisory/no-throw behavior and the explicit 80% warning constant.
- Do not access real browser storage.
- Modify only the declared paths.

## Acceptance criteria
- Persistence and quota status results remain stable for missing, malformed, zero, and over-quota inputs; all required gates pass.

## Required gates
```
npm --prefix app run lint
npm --prefix app run test
npm --prefix app run build
git diff --check
```

## On success
Commit with message `P4: test storage persistence edges` and append a dated entry to `PROGRESS.md` with the gates passed.

---
2026-08-15T05:45:41Z | completed by codex-a @ 84636c58e
