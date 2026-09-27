---
tier: local
attempts: 0
commit_paths:
  - app/src/engines/progression.ts
  - app/src/engines/progression.test.ts
  - app/src/engines/maxEffort.ts
  - app/src/engines/maxEffort.test.ts
  - app/src/engines/programDeload.ts
  - app/src/engines/programDeload.test.ts
  - PROGRESS.md
---

# Task: Verify progression, max-effort, and deload safety boundaries

## Context
Read `AGENTS.md`, `Progression-Rules-Spec.md`, `Max-Effort-Prompt-Spec.md`, and the current engine
tests.

## Goal
Cover rep/load ranges, RIR, partial reps, tracking metrics, stalled history, invalid inputs, mode
switches, deload modes, and max-effort thresholds without introducing inline magic numbers.

## Acceptance criteria
- Verify add-reps, increase-weight, hold, deload, and blocked decisions at exact boundaries.
- Verify custom reps-vs-weight exercises and missing prior performance are safe and deterministic.
- Verify first/last-cycle deload behavior and empty/invalid programs.
- Keep all tunable values in the existing engine config and document any spec conflict.
- Run all required gates from the task template.

## On success
Commit with message `P4: verify progression safety boundaries` and append the gate results to
`PROGRESS.md`.
