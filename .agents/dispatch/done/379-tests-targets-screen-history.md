---
tier: local
attempts: 0
commit_paths:
  - app/src/features/targets/Targets.test.tsx
  - PROGRESS.md
---

# Task: Extend Targets screen history and empty-state coverage

## Context
Read `AGENTS.md`, `Feature-Inventory.md`, `app/src/features/targets/Targets.tsx`, `app/src/engines/targets.ts`, and existing tests.

## Goal
Add a focused case for unresolved target data, an empty historical week, and a bounded above-target display that never exposes a negative remaining count.

## Constraints
- Use the project skills named in the task template.
- Test-only; preserve target math, scope labels, and canonical muscle names.
- Avoid duplicating the current overview and percentage-clamp assertions.
- Modify only the declared paths.

## Acceptance criteria
- Target loading/history/over-complete branches are explicit and accessible; all required gates pass.

## Required gates
```
npm --prefix app run lint
npm --prefix app run test
npm --prefix app run build
git diff --check
```

## On success
Commit with message `P4: test targets screen history edges` and append a dated entry to `PROGRESS.md` with the gates passed.

---
2026-08-15T07:37:23Z | completed by codex-a @ 577ed658a
