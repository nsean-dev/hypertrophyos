---
tier: codex
attempts: 0
commit_paths:
  - app/src/ui/ErrorToast.test.tsx
  - PROGRESS.md
---

# Task: Add regression coverage for the error toast

## Context
Read `AGENTS.md`, `app/src/ui/ErrorToast.tsx`, and `app/src/ui/errors.ts`. Follow the existing jsdom Testing Library patterns in `app/src/ui/*.test.tsx`.

## Goal
Test the user-visible error toast from report through dismissal and timeout.

## Constraints
- Use the project `spec-driven-build`, `feature-build`, and `usage-efficient-loop` skills.
- Use fake timers only where needed and restore them after every test.
- Cover the initial hidden state, a surfaced contextual error, the dismiss button, automatic expiry, and subscription cleanup on unmount.
- Mock console output from `reportError`; do not test implementation-private state.
- Modify only the declared paths.

## Acceptance criteria
- The tests prove an error is rendered with an accessible alert surface, can be dismissed, and does not remain subscribed after unmount.
- The focused test and all required gates pass.

## Required gates (must all pass before commit)
```
npm --prefix app run lint
npm --prefix app run test
npm --prefix app run build
git diff --check
```

## On success
Commit with message `P4: test error toast lifecycle` and append a dated entry to `PROGRESS.md` describing what changed and which gates passed.

---
2026-08-12T12:11:28Z | stale failure marker reconciled: implementation already landed in e0d9de1 and PROGRESS.md records passing gates.
