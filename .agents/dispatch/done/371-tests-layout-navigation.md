---
tier: codex
attempts: 0
commit_paths:
  - app/src/ui/Layout.test.tsx
  - PROGRESS.md
---

# Task: Complete layout navigation coverage

## Context
Read `AGENTS.md`, `Feature-Inventory.md`, `app/src/ui/Layout.tsx`, and existing layout tests.

## Goal
Add focused cases for Library and Settings active-tab state, route labels, and preservation of the active-workout return affordance.

## Constraints
- Use the project skills named in the task template.
- Test-only; follow existing mocked-router patterns and avoid full snapshots.
- Do not change navigation structure, responsive spacing, or route contracts.
- Modify only the declared paths.

## Acceptance criteria
- Remaining primary navigation destinations are covered with accessible labels and active styling; all required gates pass.

## Required gates
```
npm --prefix app run lint
npm --prefix app run test
npm --prefix app run build
git diff --check
```

## On success
Commit with message `P4: complete layout navigation coverage` and append a dated entry to `PROGRESS.md` with the gates passed.

---
2026-08-14T02:52:27Z | completed by codex-a @ 9d953878b
