---
tier: codex
attempts: 0
commit_paths:
  - app/src/lib/workoutSchedule.ts
  - app/src/lib/workoutSchedule.test.ts
  - PROGRESS.md
---

# Task: Deepen workout-schedule boundary coverage

## Context
Read `AGENTS.md`, `Data-Model.md` schedule fields, and the schedule helper/tests.

## Goal
Add deterministic tests for Sunday/Monday and Saturday/Sunday wrapping, explicit timezone offsets,
duplicate/out-of-range schedule days, zero or negative session duration, and empty schedules.

## Acceptance criteria
- Local-day selection changes only at the documented boundary and next-day lookup wraps correctly.
- Invalid schedule data is ignored without duplicate days or NaN duration output.
- The helper remains pure and does not mutate the plan schedule array.
- Run all required gates from the task template.

## On success
Commit with message `P4: deepen workout schedule boundary coverage` and append exact gate results to `PROGRESS.md`.

---
2026-09-17T03:08:16Z | failed x2 (ollama; log: failed/442-tests-workout-schedule-boundaries.md.log)

---
2026-09-23T16:47:48Z | completed by codex-a @ 09fe95967
