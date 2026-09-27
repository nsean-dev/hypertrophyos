---
tier: local
attempts: 0
commit_paths:
  - app/src/features/body/Body.test.tsx
  - PROGRESS.md
---

# Task: Cover Body dashboard empty branches

## Context
Read `AGENTS.md`, `Data-Model.md`, `Strength-Scoring-Spec.md`, `app/src/features/body/Body.tsx`, and existing Body tests.

## Goal
Add non-duplicative tests for unresolved body data, empty composition history, and switching back from recovery/strength detail to the body map.

## Constraints
- Use the project skills named in the task template.
- Test-only; mock hooks/queries with canonical ids and do not alter route contracts.
- Preserve kg-internal values and the existing derived-data empty-state copy.
- Modify only the declared paths.

## Acceptance criteria
- Body loading, empty, and view-navigation branches remain accessible; all required gates pass.

## Required gates
```
npm --prefix app run lint
npm --prefix app run test
npm --prefix app run build
git diff --check
```

## On success
Commit with message `P4: test body dashboard edges` and append a dated entry to `PROGRESS.md` with the gates passed.

---
2026-08-15T07:13:25Z | completed by codex-a @ 32cd1608b
