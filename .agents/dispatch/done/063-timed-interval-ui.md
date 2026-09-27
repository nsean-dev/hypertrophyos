---
tier: codex
attempts: 0
---

# Task: Timed-interval set UI (active-workout logging)

## Context
Read `CLAUDE.md` first. Specs: `Data-Model.md`, `MacroFactor-Internals-and-Local-Build-Research.md`, `Design-Language-Spec.md`. Depends on the "Timed-interval set data layer" task (`039-timed-interval-sets.md` / committed as `P4: Timed-interval set data layer`) already having landed — check `git log`/`types.ts`/`db/operations.ts` for the timed-interval set type before starting. If it hasn't landed yet, STOP and requeue this task for later rather than guessing at the data shape.

## Goal
Add active-workout UI for logging a timed-interval set (duration-based, e.g. planks/carries/isometric holds): a duration input/timer control alongside the existing weight x reps logging UI, following the same active-workout interaction patterns already used for rest timers and guided mode.

## Constraints
- Do not violate the Core invariants in CLAUDE.md.
- Reuse the existing timed-interval data layer/operations exactly as implemented; do not add parallel persistence.
- Follow `Design-Language-Spec.md` tokens/typography.
- Small, focused change. If the data layer's actual shape differs from what this task assumes, STOP and write findings into this file instead of diverging.

## Acceptance criteria
- User can log a timed-interval set end-to-end (start/stop or manual duration entry) and see it reflected in the session/history.
- Existing weight x reps logging is unaffected.
- New/changed UI logic has tests where practical (e.g. duration formatting/validation helpers).

## Required gates (must all pass before commit)
```
npm --prefix app run lint
npm --prefix app run test
npm --prefix app run build
git diff --check
```

## On success
Commit with message `P4: Timed-interval set logging UI` and append a dated entry to `PROGRESS.md`
describing what changed and which gates passed.

---
2026-07-04T23:33:59Z | completed by codex-a, committed on behalf @ 19862c776
