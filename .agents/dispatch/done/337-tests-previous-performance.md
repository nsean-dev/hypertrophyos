---
tier: codex
attempts: 0
commit_paths:
  - app/src/features/workout/PreviousPerformance.test.tsx
  - PROGRESS.md
---

# Task: Cover previous-workout performance display

## Context

Read `AGENTS.md`, `Workout-Execution-Spec.md` §Previous performance,
`app/src/features/workout/PreviousPerformance.tsx`,
`app/src/lib/previousPerformance.ts`, `app/src/lib/units.ts`, `app/src/lib/volume.ts`,
and current workout component test conventions.

## Goal

Add `app/src/features/workout/PreviousPerformance.test.tsx` for the current component.

## Acceptance criteria

- Null, undefined, and empty-set performance render no section.
- A populated performance renders the workout/date heading, warm-up `W` labels, working
  set numbering that excludes warm-ups, reps and partial-rep text, RIR fallback, and load
  output.
- Weight display is verified for kg and lb using fixed values, while the stored set remains
  kg-based; effective-load tooltip/output covers bodyweight or multiplier metadata.
- Use a fixed local date/time and assert accessible/user-visible output rather than CSS.

## Constraints

- Modify only `app/src/features/workout/PreviousPerformance.test.tsx` and `PROGRESS.md`.
- Do not change previous-performance selection, unit conversion, volume, or component code.

## Required gates

```
npm --prefix app run lint
npm --prefix app run test
npm --prefix app run build
git diff --check
```

## On success

Commit as `Tests: cover previous performance display` and append a dated `PROGRESS.md`
entry listing the gates passed.

---
2026-08-08T14:39:00Z | completed manually on primary; committed as 0fc6914
