---
tier: local
attempts: 0
commit_paths:
  - app/src/lib/workoutSchedule.ts
  - app/src/lib/workoutSchedule.test.ts
  - app/src/lib/programAdherence.ts
  - app/src/lib/programAdherence.test.ts
  - PROGRESS.md
---

# Task: Verify schedule and adherence date boundaries

## Context
Read `AGENTS.md`, `Data-Model.md` §Program entities, `Programs-Spec.md`, and the current schedule and
adherence tests.

## Goal
Exercise local-day boundaries, schedule rotation, rest days, skipped days, completed days, future
rows, cycle transitions, and empty programs without timezone drift.

## Acceptance criteria
- Use explicit timestamps around local midnight and UTC offsets; no dependence on the machine clock.
- Verify inclusive/exclusive boundaries are documented and match the spec.
- Cover missing schedule days, duplicate day indexes, invalid cadence, and completed/rest-day states.
- Fix only demonstrated date or adherence defects and add focused regression tests.
- Run all required gates from the task template.

## On success
Commit with message `P4: verify schedule and adherence boundaries` and append the gate results to
`PROGRESS.md`.

## Resolution

Completed 2026-08-29T13:39:40Z in commit `7b22d88` (`P4: verify schedule and adherence boundaries`).
Missing schedules and non-finite schedule/cadence values now normalize safely; focused tests pin local
midnight, inclusive four-week/as-of edges, future exclusion, offset-change dates, skipped/rest/upcoming
days, completion state, cycle transitions, streaks, duplicates, malformed cadence, and empty history.
Gates: focused 17/17; mutation guards proven; lint 0; full 1324/1324 across 124 files with no unhandled
errors; production build and public artifact check green (1808 files, 1746 exercise images); diff check
green.
