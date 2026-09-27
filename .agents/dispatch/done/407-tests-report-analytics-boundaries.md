---
tier: local
attempts: 0
commit_paths:
  - Workout-Reports-Spec.md
  - app/src/lib/workoutReport.ts
  - app/src/lib/workoutReport.test.ts
  - app/src/lib/enhancedWorkoutReport.ts
  - app/src/lib/enhancedWorkoutReport.test.ts
  - app/src/lib/workoutSections.ts
  - app/src/lib/workoutSections.test.ts
  - app/src/lib/workoutCard.ts
  - app/src/lib/workoutCard.test.ts
  - app/src/features/history/WorkoutDetail.tsx
  - app/src/features/history/WorkoutDetail.test.tsx
  - PROGRESS.md
---

# Task: Verify workout report and analytics aggregation boundaries

## Context
Read `AGENTS.md`, `Workout-Reports-Spec.md`, `Data-Model.md` §Aggregates for the Log tab, and the
current report/section tests.

## Goal
Cover empty, partial, warmup-only, mixed activity, duplicate, future-dated, and malformed source
rows across report sections, volume, duration, PR, muscle, and completion summaries.

## Acceptance criteria
- Verify warmups are excluded or included exactly where the spec says, and timed/cardio rows do not
  become fake rep/load records.
- Verify reports remain stable with missing exercise metadata and zero/negative/invalid values.
- Verify section ordering, labels, and totals are deterministic.
- Fix only reproduced aggregation defects; preserve logged-set source-of-truth behavior.
- Run all required gates from the task template.

## On success
Commit with message `P4: verify report aggregation boundaries` and append the gate results to
`PROGRESS.md`.

## Resolution

Completed 2026-08-29T14:12:31Z in commit `799000b` (`P4: verify report aggregation boundaries`).
Report PR candidates now qualify against indexed same-exercise history through the selected report
time; warm-up/timed rows remain visible but cannot become rep/load records; text and card completion
counts agree; malformed metrics, indexes, and group ids normalize deterministically; and empty
recovery remains finite. Updated `Workout-Reports-Spec.md`; no schema or backup version change.
Mutation checks killed removed PR history, timed-row admission, and malformed-group acceptance.
Gates: focused report/card/UI 70/70; lint 0; full 1339/1339 across 124 files with no unhandled errors;
production build and public artifact check green (1808 files, 1746 exercise images); diff check green.
