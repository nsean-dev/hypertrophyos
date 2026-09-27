---
tier: codex
attempts: 0
commit_paths:
  - app/src/features
  - app/src/ui
  - PROGRESS.md
---

# Task: Empty and loading states are written per-screen with no shared pattern

## Context
Read `CLAUDE.md`. Presentation and copy only.

## The problem

Every screen invents its own way of saying "there is nothing here yet" and "this is still loading",
and the results are inconsistent in both structure and usefulness. Grounded examples:

- `RecoveryStatusWidget` rendered `Loading recovery data...` — a bare sentence with an ellipsis and
  a spinner-ish circle.
- The same widget, before it was fixed on 2026-08-14, rendered the *same muscle twice* on a fresh
  install because its "no history" case was never designed — it just fell out of the general path.
  That is the failure mode this task exists to prevent: an unconsidered empty state is not neutral,
  it actively shows something wrong.
- `Body.tsx` used a bare `-` for empty metric values (fixed 2026-08-13, but the pattern that
  produced it is untouched).
- `WorkoutHome` shows `No workouts yet` and `No active program`.

None of these tell the user what to do next, and none share a visual shape.

## Goal

Define one empty-state pattern and one loading-state pattern, then apply them.

An empty state should carry: what is missing, why it is empty (when non-obvious), and the single
action that fills it — ideally as a real control, not prose. "No workouts yet" is a statement;
"No workouts yet — generate one to get started" plus the existing button is an affordance.

For loading states, decide deliberately between a skeleton and a message, and be consistent:
- a skeleton is right where the shape of the content is known and stable (a widget, a list row);
- a message is right where loading is rare or the shape is unpredictable.
Do not mix both for the same kind of content.

**A first-run pass is required.** Clear site data, complete onboarding, and walk every screen with
no logged workouts. That is the exact path that produced the duplicate-muscle bug, and it is the
first experience every new user has. List each screen and what its empty state currently says.

## Constraints
- No engine or data changes. If a screen's empty state is wrong because the engine returns something
  odd, report it rather than papering over it in the view.
- Keep accessible names and `data-testid`s stable, or update the querying tests in the same change.
- If a shared component is introduced, put it in `app/src/ui/` with its own test.

## Acceptance criteria
- The two patterns are written down in `PROGRESS.md` (or a linked doc) before being applied.
- A table of every screen walked in the first-run pass and its empty-state copy, before and after.
- No empty state that only states absence — each names a next action or explains why none exists.
- Full suite green.

## Required gate
```
npm --prefix app run test -- --run
```

## On success
Commit as `UX: one consistent empty and loading state pattern` and append a dated entry to
`PROGRESS.md`.

---
2026-08-14T20:38:27Z | completed by codex-a @ bb6796866
