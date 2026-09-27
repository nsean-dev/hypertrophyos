---
tier: local
attempts: 2
commit_paths:
  - app/src/lib/activity.ts
  - app/src/lib/activity.test.ts
  - PROGRESS.md
---

# Task: Deepen activity logging input coverage

## Context
Read `AGENTS.md`, `Activity-Logging-Spec.md`, and the activity helper/tests.

## Goal
Cover exact timer-cap boundaries, fractional and non-finite durations, large/negative display values,
strength/cardio/stretching routing precedence, and the distinction between absent and usable generated
duration targets.

## Acceptance criteria
- Invalid or non-positive timer input remains null and valid input is integer, bounded, and deterministic.
- Formatting never emits NaN, Infinity, negative time, or malformed minute/second padding.
- Explicit exercise category routing wins over generated strength duration routing.
- Run all required gates from the task template.

## On success
Commit with message `P4: deepen activity input boundary coverage` and append exact gate results to `PROGRESS.md`.

---
2026-09-11T02:32:56Z | failed x2 (ollama; log: failed/440-tests-activity-input-boundaries.md.log)

## Reviewed recovery — 2026-09-14

The stopped worker's proposal and original `.bak` are preserved byte-for-byte in
`.agents/review/activity-recovery-2026-09-14/`. Review rejected its timer-cap truncation of
stored/imported history. Commit `9a5b42e0fb1cd4c1db3e804f414501339b2c304f` instead preserves elapsed
duration in decimal minute/second form, including very large finite values, and completes exact
input-boundary/routing tests without changing timer-entry limits or source data.

Verification on the final file hashes: 412 focused tests in seven files; lint; 1,805 tests in
128/128 files (unhandled=0); TypeScript and production/public build (1,806 files / 1,746 exercise
images); diff checks. The two new formatting regressions failed against the archived proposal
before passing with the reviewed fix. This task moves to done only after the verified commit;
the failure log remains in place as historical evidence. Intake stays paused.
