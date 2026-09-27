---
tier: codex
attempts: 0
commit_paths:
  - app/src/ui/widgets/WeeklyTargetWidget.test.tsx
  - app/src/ui/widgets/WeeklyTargetWidget.tsx
  - PROGRESS.md
---

# Task: Test weekly target widget states and finite percentages

## Context
Read `AGENTS.md`, `app/src/ui/widgets/WeeklyTargetWidget.tsx`, `app/src/ui/hooks.ts`, `app/src/engines/targets.ts`, and the weekly-target spec.

## Goal
Add component coverage for loading, scope labelling, completion summaries, canonical muscle names, and the top/attention lists. If a valid target row can be zero and produces a non-finite percentage, make the smallest consistent guard.

## Constraints
- Use the project `spec-driven-build`, `feature-build`, and `usage-efficient-loop` skills.
- Mock only `useWeeklyTargets`; use realistic canonical target rows and avoid snapshot tests.
- Do not change target calculations or ranking rules. A source fix is allowed only when the test demonstrates an actual `NaN`/`Infinity` display or class.
- Modify only the declared paths.

## Acceptance criteria
- Tests cover unresolved/loading data, all-workouts and active-program labels, summary counts, and representative top/attention rows.
- Rendered percentages and classes remain finite for all valid fixture rows.
- The focused test and all required gates pass.

## Required gates (must all pass before commit)
```
npm --prefix app run lint
npm --prefix app run test
npm --prefix app run build
git diff --check
```

## On success
Commit with message `P4: test weekly target widget` and append a dated entry to `PROGRESS.md` describing what changed and which gates passed.

---
2026-08-12T13:35:46Z | completed by codex-a @ 48fc62f2e
