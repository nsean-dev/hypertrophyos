---
tier: codex
attempts: 0
commit_paths:
  - app/src/ui/widgets/RecoveryStatusWidget.test.tsx
  - app/src/ui/widgets/RecoveryStatusWidget.tsx
  - PROGRESS.md
---

# Task: Test and correct recovery widget muscle labels

## Context
Read `AGENTS.md`, `app/src/ui/widgets/RecoveryStatusWidget.tsx`, `app/src/ui/hooks.ts`, `app/src/lib/muscleMap.ts`, and the recovery engine/spec.

## Goal
Add component regression coverage for loading, summary percentages, recovery colors, and canonical muscle labels. If the existing small-label expression is confirmed to render blank or numeric labels, make the minimal fix.

## Constraints
- Use the project `spec-driven-build`, `feature-build`, and `usage-efficient-loop` skills.
- Mock only `useRecovery` and use canonical muscle ids in fixtures.
- Do not redesign the widget, change recovery math, or alter the 14-group taxonomy.
- Any production change must be the smallest test-proven label correction; otherwise leave the component unchanged.
- Modify only the declared paths.

## Acceptance criteria
- Tests cover the loading state, overall/most-fatigued/most-recovered summaries, and visible names for representative chart columns.
- No valid recovery row renders an empty label or raw numeric id.
- The focused test and all required gates pass.

## Required gates (must all pass before commit)
```
npm --prefix app run lint
npm --prefix app run test
npm --prefix app run build
git diff --check
```

## On success
Commit with message `P4: test recovery status widget` and append a dated entry to `PROGRESS.md` describing what changed and which gates passed.

---
2026-08-12T13:04:41Z | completed by codex-b @ e4f5fd0e0
