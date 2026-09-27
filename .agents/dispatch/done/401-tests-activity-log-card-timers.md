---
tier: local
attempts: 4
commit_paths:
  - app/src/features/workout/ActivityLogCard.tsx
  - app/src/features/workout/ActivityLogCard.test.tsx
  - app/src/lib/activity.ts
  - app/src/lib/activity.test.ts
  - PROGRESS.md
---

# Task: Verify timed and cardio activity logging at timer boundaries

## Context
Read `AGENTS.md`, `Activity-Logging-Spec.md`, `Workout-Execution-Spec.md`, and the existing activity
classification/card tests.

## Goal
Exercise timer start/pause/resume/reset, wall-clock deadline catch-up, scheduled round durations,
round rest, cardio metadata, timed strength intervals, and repeated-round completion.

## Acceptance criteria
- Use fake timers and restored browser globals; no real waiting or browser notifications.
- Cover elapsed timer callbacks, tab-throttling-style jumps, zero/negative/blank inputs, and final
  round auto-advance behavior.
- Verify logged duration is actual user duration while target duration remains prescription metadata.
- Verify failed activity saves leave the current round and previous rows intact.
- Run all required gates from the task template.

## On success
Commit with message `P4: verify activity timer boundaries` and append the gate results to
`PROGRESS.md`.

---
2026-08-24T00:39:04Z | no new commit produced x2 (ollama; log: failed/401-tests-activity-log-card-timers.md.log)

---
2026-08-24T04:07:45Z | failed x3 (ollama; log: failed/401-tests-activity-log-card-timers.md.log)

---
2026-08-27T08:22:17Z | no new commit produced x4 (ollama; log: failed/401-tests-activity-log-card-timers.md.log)

---
2026-08-27T11:35:36Z | reconciled as done after false auth requeue: commit 8431fcc is in master; current master passed 1,221/1,221 tests across 124/124 files with integrity accounting, lint, build, public-build, and diff checks
