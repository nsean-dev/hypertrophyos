---
tier: local
attempts: 0
commit_paths:
  - app/src/ui/errors.test.ts
  - PROGRESS.md
---

# Task: Test the app-wide error surface helpers

## Context
Read `AGENTS.md` and `app/src/ui/errors.ts`.

## Goal
Add compact unit tests for error formatting, listener lifecycle, and promise rejection surfacing.

## Constraints
- Use the project `spec-driven-build`, `feature-build`, and `usage-efficient-loop` skills.
- Keep tests isolated: unsubscribe every listener and restore console spies.
- Cover `Error` and non-Error values, optional context, listener removal, and `surface` resolving without rethrowing after reporting.
- Do not change production behavior unless a test exposes a clearly accidental local bug; if so, make only the smallest fix and explain it in `PROGRESS.md`.
- Modify only the declared paths.

## Acceptance criteria
- `app/src/ui/errors.test.ts` gives deterministic coverage of all three exported helpers.
- The focused test and all required gates pass.

## Required gates (must all pass before commit)
```
npm --prefix app run lint
npm --prefix app run test
npm --prefix app run build
git diff --check
```

## On success
Commit with message `P4: test error surface helpers` and append a dated entry to `PROGRESS.md` describing what changed and which gates passed.

---
2026-08-12T15:28:54Z | completed by codex-a @ 516fe2fab
