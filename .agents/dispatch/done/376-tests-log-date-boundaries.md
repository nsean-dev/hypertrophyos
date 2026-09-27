---
tier: local
attempts: 0
commit_paths:
  - app/src/features/history/Log.test.tsx
  - PROGRESS.md
---

# Task: Extend past-workout log date boundary coverage

## Context
Read `AGENTS.md`, `Activity-Logging-Spec.md`, `app/src/features/history/Log.tsx`, and existing Log tests.

## Goal
Add a deterministic case for the valid calendar-date boundary, trimmed workout naming, and a rejected create operation that leaves the user on a recoverable surface.

## Constraints
- Use the project skills named in the task template.
- Test-only; mock time and database operations without writing real data.
- Preserve the positive-date validation contract and source-of-truth logging rules.
- Modify only the declared paths.

## Acceptance criteria
- Valid, invalid, and failed date-entry outcomes are explicit; all required gates pass.

## Required gates
```
npm --prefix app run lint
npm --prefix app run test
npm --prefix app run build
git diff --check
```

## On success
Commit with message `P4: test log date boundaries` and append a dated entry to `PROGRESS.md` with the gates passed.

---
2026-08-15T06:52:39Z | completed by codex-a @ 3bae54d50
