---
tier: codex
attempts: 0
commit_paths:
  - app/src/App.test.tsx
  - PROGRESS.md
---

# Task: Add app bootstrap state coverage

## Context
Read `AGENTS.md`, `Technical-Design-Document.md`, `Data-Model.md`, `app/src/App.tsx`, and existing React test conventions.

## Goal
Add isolated jsdom tests for the app shell's loading fallback, incomplete-onboarding branch, and completed-settings router branch.

## Constraints
- Use the project skills named in the task template.
- Test-only; mock Dexie/live-query, lazy route components, and router plumbing rather than opening a real database or browser history.
- Assert custom-exercise hydration/migration is invoked in the loader contract without asserting implementation-private router internals.
- Modify only the declared paths.

## Acceptance criteria
- The three bootstrap branches are covered deterministically without network, IndexedDB, or real navigation; all required gates pass.

## Required gates
```
npm --prefix app run lint
npm --prefix app run test
npm --prefix app run build
git diff --check
```

## On success
Commit with message `P4: test app bootstrap states` and append a dated entry to `PROGRESS.md` with the gates passed.

---
2026-08-14T02:34:49Z | completed by codex-b @ 76424d480
