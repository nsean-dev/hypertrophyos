---
tier: codex
attempts: 0
commit_paths:
  - app/src/features/workout/RestTimer.test.tsx
---

# Task: Add focused tests for RestTimer

## Context

Read CLAUDE.md and app/src/features/workout/RestTimer.tsx. Add
app/src/features/workout/RestTimer.test.tsx.

## Goal

Use fake timers and a minimal AudioContext stub to cover:

- startToken 0 renders nothing;
- a nonzero startToken starts the countdown from seconds;
- advancing the timer to zero renders Rest complete! and invokes the audio path without
  making the test depend on real browser audio;
- Skip hides the running timer;
- Restart starts a completed timer again;
- a zero or non-finite seconds input does not produce a negative countdown.

Test the visible text and button behavior. Clean up fake timers and any global audio stubs.

## Constraints

- Modify only app/src/features/workout/RestTimer.test.tsx.
- Do not edit RestTimer.tsx or add dependencies.

## Required gate

    npm --prefix app run test -- RestTimer.test.tsx --run

Commit as: Tests: cover rest timer lifecycle

---
2026-08-02T05:39:02Z | completed by codex-b, committed on behalf @ 25f4da994
