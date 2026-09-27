---
tier: codex
attempts: 0
commit_paths:
  - app/src/features/targets/Targets.tsx
  - app/src/features/targets/Targets.test.tsx
---

# Task: Harden and test the Targets view

## Context

Read CLAUDE.md, app/src/features/targets/Targets.tsx, the target-engine tests, and the
current hook return types. Add app/src/features/targets/Targets.test.tsx and make the
small display-clamping fix required by the goal.

## Goal

Mock useWeeklyTargets and useWeeklyTargetHistory with deterministic data and cover:

- empty muscle targets render the zero-state overview;
- region summaries and muscle cards show completed/target values;
- percentages clamp at 0 and 100 and remaining text never becomes negative;
- recent-week history renders the current-week label and prior week date label;
- the primary/secondary counting note remains visible.

Assert visible text and accessible structure rather than private helper functions.

## Constraints

- Modify only app/src/features/targets/Targets.tsx and app/src/features/targets/Targets.test.tsx.
- Keep the fix limited to the current view's display clamping; do not edit hooks or engines.
- Do not add dependencies.

## Required gate

    npm --prefix app run test -- Targets.test.tsx --run

Commit as: Fix: harden weekly targets view

---
2026-08-02T06:14:31Z | completed by codex-b, committed on behalf @ c2876011a
