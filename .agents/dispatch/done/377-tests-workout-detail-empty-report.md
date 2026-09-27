---
tier: codex
attempts: 0
commit_paths:
  - app/src/features/history/WorkoutDetail.test.tsx
  - PROGRESS.md
---

# Task: Extend Workout Detail empty-report coverage

## Context
Read `AGENTS.md`, `Data-Model.md`, `Workout-Execution-Spec.md`, `app/src/features/history/WorkoutDetail.tsx`, and existing tests.

## Goal
Add focused UI coverage for an unresolved/missing workout id, an empty completed workout with no sets, and a failed report action that preserves the basic detail view.

## Constraints
- Use the project skills named in the task template.
- Test-only; do not duplicate existing share/backup/report-section cases or invoke real browser downloads.
- Preserve the logged-set source-of-truth and current as-of filtering behavior.
- Modify only the declared paths.

## Acceptance criteria
- Empty and error report surfaces remain usable and accessible; all required gates pass.

## Required gates
```
npm --prefix app run lint
npm --prefix app run test
npm --prefix app run build
git diff --check
```

## On success
Commit with message `P4: test workout detail empty reports` and append a dated entry to `PROGRESS.md` with the gates passed.

---
2026-08-14T15:06:36Z | completed by codex-a @ 84749cf0d
