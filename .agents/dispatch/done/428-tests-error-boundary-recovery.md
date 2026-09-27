---
tier: local
attempts: 0
commit_paths:
  - app/src/ui/AppErrorBoundary.tsx
  - app/src/ui/AppErrorBoundary.test.tsx
  - app/src/ui/AppStatus.tsx
  - app/src/ui/AppStatus.test.tsx
  - app/src/ui/errors.ts
  - app/src/ui/errors.test.ts
  - app/src/ui/ErrorToast.tsx
  - app/src/ui/ErrorToast.test.tsx
  - PROGRESS.md
---

# Task: Verify app-level error recovery and retry behavior

## Context
Read `AGENTS.md`, `Technical-Design-Document.md` §2, and all existing shared error-surface tests.

## Goal
Cover render failures, recover/reload actions, retryable versus terminal errors, dismiss behavior,
unknown reasons, and preservation of the last confirmed local-data message.

## Acceptance criteria
- No raw stack, class name, or unbounded exception text reaches the user.
- Recovery controls have stable accessible names and do not silently mutate data.
- A failed render/error state recovers deterministically in tests.
- Run all required gates from the task template.

## On success
Commit with message `P4: verify app error recovery` and append gate results to `PROGRESS.md`.
