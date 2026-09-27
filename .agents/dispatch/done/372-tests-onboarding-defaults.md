---
tier: local
attempts: 0
commit_paths:
  - app/src/features/onboarding/Onboarding.test.tsx
  - PROGRESS.md
---

# Task: Cover onboarding default and validation states

## Context
Read `AGENTS.md`, `Feature-Inventory.md`, `Free-First-Launch-Plan.md`, `app/src/features/onboarding/Onboarding.tsx`, and existing tests.

## Goal
Add non-duplicative UI coverage for initial defaults, a completion attempt with required choices missing, and preservation of selected schedule/goal/experience fields in the completion payload.

## Constraints
- Use the project skills named in the task template.
- Test-only; keep all operation mocks local and do not write IndexedDB.
- Do not change onboarding copy or plan defaults.
- Modify only the declared paths.

## Acceptance criteria
- Onboarding cannot complete with invalid required state and emits a complete valid plan when selections are made; all required gates pass.

## Required gates
```
npm --prefix app run lint
npm --prefix app run test
npm --prefix app run build
git diff --check
```

## On success
Commit with message `P4: test onboarding defaults` and append a dated entry to `PROGRESS.md` with the gates passed.

---
2026-08-15T06:32:47Z | completed by codex-a @ 7b3e0d749
