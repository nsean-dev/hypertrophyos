---
tier: codex
attempts: 0
commit_paths:
  - app/src/features/history/Calendar.test.tsx
---

# Task: Add focused tests for the history Calendar

## Context

Read CLAUDE.md, app/src/features/history/Calendar.tsx, and the existing date tests first.
Add app/src/features/history/Calendar.test.tsx.

## Goal

Using a fixed local system date and fake timers, cover:

- the current month label and calendar day rendering;
- a workout day from workoutDays receives its marker/highlight;
- today receives the current-day ring;
- Previous month and Next month cross a January/December boundary and update the label.

Keep assertions user-visible: button labels, month text, day text, and classes/markers that
the current component actually renders. Avoid depending on the machine's real date or locale
outside the fixed test setup.

## Constraints

- Modify only app/src/features/history/Calendar.test.tsx.
- Do not edit Calendar.tsx or other source files.
- Do not add dependencies.

## Required gate

    npm --prefix app run test -- Calendar.test.tsx --run

Commit as: Tests: cover history calendar navigation

---
2026-08-02T05:32:19Z | completed by codex-a, committed on behalf @ 28656d65f
