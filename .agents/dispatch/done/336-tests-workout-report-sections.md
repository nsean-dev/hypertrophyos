---
tier: codex
attempts: 0
commit_paths:
  - app/src/features/history/WorkoutReportSections.test.tsx
  - PROGRESS.md
---

# Task: Cover enhanced workout report sections

## Context

Read `AGENTS.md`, `Workout-Execution-Spec.md`, `WorkoutReportSections.tsx`,
`WorkoutDetail.tsx`, `app/src/lib/enhancedWorkoutReport.ts`, and existing report/detail
tests. Build a minimal typed `EnhancedWorkoutReport` fixture rather than opening IndexedDB.

## Goal

Add focused visible-output coverage in
`app/src/features/history/WorkoutReportSections.test.tsx` for the current report sections.

## Acceptance criteria

- Summary metrics render duration, volume, and calories with the report's units and safe
  fallbacks for missing or non-positive duration.
- PR rows render the supported PR labels and display-converted weight values.
- Target-progress bars clamp finite values to 0–100, expose stable accessible values, and
  render behind/met/exceeded states without relying on CSS.
- Recovery rows, most-fatigued/most-fresh summaries, empty/non-empty next-session hints,
  and optional suggestions are covered.
- Tests assert current accessible/user-visible behavior only; do not restore historical UI.

## Constraints

- Modify only `app/src/features/history/WorkoutReportSections.test.tsx` and `PROGRESS.md`.
- Do not edit the report builder, report types, or component implementation.
- Use fixed timestamps and deterministic fixtures; mock only collaborators required by the
  component's existing imports.

## Required gates

```
npm --prefix app run lint
npm --prefix app run test
npm --prefix app run build
git diff --check
```

## On success

Commit as `Tests: cover enhanced workout report sections` and append a dated `PROGRESS.md`
entry listing the gates passed.


---
2026-08-08T14:24:37Z | completed by codex-a, committed on behalf @ 626ec3aaa
