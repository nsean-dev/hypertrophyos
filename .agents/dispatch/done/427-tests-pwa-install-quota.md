---
tier: local
attempts: 0
commit_paths:
  - app/src/features/settings/Settings.tsx
  - app/src/features/settings/Settings.test.tsx
  - app/src/ui/pwaInstall.ts
  - app/src/ui/pwaInstall.test.ts
  - app/src/ui/storagePersistence.ts
  - app/src/ui/storagePersistence.test.ts
  - PROGRESS.md
---

# Task: Verify PWA install and local-storage safety boundaries

## Context
Read `AGENTS.md`, `Free-First-Launch-Plan.md` §Phase A, and the existing PWA/storage tests.

## Goal
Cover install-prompt availability/acceptance/rejection, standalone detection, storage persistence
request failures, quota boundaries, and Settings status copy.

## Acceptance criteria
- Browser APIs are optional and failures are best-effort without raw exceptions.
- Exact quota/80%/invalid estimate boundaries match the existing contract.
- No install or storage action can delete local source data.
- Test globals are restored after each test and no real prompt/reload occurs.
- Run all required gates from the task template.

## On success
Commit with message `P4: verify PWA install and quota safety` and append gate results to `PROGRESS.md`.
