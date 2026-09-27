---
tier: codex
attempts: 0
commit_paths:
  - app/src/ui
  - app/src/features/plan/PlanScreen.tsx
  - app/src/features/plan/PlanScreen.test.tsx
  - app/src/features/settings/Settings.tsx
  - app/src/features/settings/Settings.test.tsx
  - app/src/features/workout/ActiveWorkout.tsx
  - app/src/features/workout/ActiveWorkout.test.tsx
  - PROGRESS.md
---

# Task: Verify keyboard focus and modal return paths

## Context
Read `AGENTS.md`, `Technical-Design-Document.md` §2, the relevant UI components, and existing
accessibility tests. Presentation/interaction only; do not change domain behavior.

## Goal
Audit dialogs, confirmations, file-picker controls, menus, and route transitions in Plan, Settings,
and Active Workout. Keyboard users must be able to enter, complete, cancel, and return from each
interaction without losing focus or getting trapped.

## Acceptance criteria
- Use deterministic Testing Library keyboard interaction tests for every changed surface.
- Verify visible labels, Escape/cancel behavior, focus return to the trigger, and no disabled-control
  dead ends.
- Preserve stable accessible names and test selectors unless the existing contract is wrong.
- Document any manual browser check in `PROGRESS.md` and fix only demonstrated issues.
- Run all required gates from the task template.

## On success
Commit with message `P4: verify keyboard focus return paths` and append the gate results to
`PROGRESS.md`.

---
2026-08-18T17:52:34Z | completed by codex-a @ f2f9c68c2
