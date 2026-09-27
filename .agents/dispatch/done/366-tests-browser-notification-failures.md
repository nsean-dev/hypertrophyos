---
tier: local
attempts: 0
commit_paths:
  - app/src/lib/browserNotifications.test.ts
  - PROGRESS.md
---

# Task: Cover browser-notification failure fallbacks

## Context
Read `AGENTS.md`, `Free-First-Launch-Plan.md`, `app/src/lib/browserNotifications.ts`, and existing notification tests.

## Goal
Add deterministic tests for permission-request rejection, service-worker `showNotification` failure falling back to a page notification, and page-constructor failure returning false.

## Constraints
- Use the project skills named in the task template.
- Test-only; do not request permission during module import or mutate real browser state.
- Stub globals per test and restore them fully.
- Modify only the declared paths.

## Acceptance criteria
- Best-effort notification behavior and failure results are explicit; all required gates pass.

## Required gates
```
npm --prefix app run lint
npm --prefix app run test
npm --prefix app run build
git diff --check
```

## On success
Commit with message `P4: test notification fallbacks` and append a dated entry to `PROGRESS.md` with the gates passed.

---
2026-08-15T04:58:44Z | completed by codex-a @ 5d611d9fb
