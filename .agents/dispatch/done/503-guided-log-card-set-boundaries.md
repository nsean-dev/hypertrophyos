---
tier: local
attempts: 0
commit_paths:
  - app/src/features/workout/GuidedExerciseLogCard.tsx
  - app/src/features/workout/GuidedExerciseLogCard.test.tsx
  - PROGRESS.md
---

# Task: Verify per-set logging boundaries in the guided log card

## Why this exists
922 source lines against 25 tests. Task 491 touched only this card's weight unit and its accessible
name, and deliberately left the per-set logging boundaries alone.

This is where sets are actually recorded during a session, so a value accepted wrongly here is the
lifter's own history being written incorrectly - and every est-1RM, PR and volume figure downstream
is derived from it.

## Goal
Cover the edges of logging and editing a set: zero and blank reps, a blank weight (bodyweight work),
partial reps, the multiplier, RIR bounds, and deleting a set. Confirm a rejected edit neither saves
nor discards what was typed, and that blank means null rather than zero - the distinction pinned in
`Body.tsx` on 2026-09-07.

## Acceptance criteria
- A blank weight is stored as null, not 0, and a blank rep count does not save a zero-rep set.
- A rejected edit keeps the entered values and says it failed.
- Deleting a set removes that set and no other.

## Context
Read `AGENTS.md` first. Read the existing tests and find what they do NOT pin. If a guarantee belongs to an engine or producer and is covered there, say so and cover only what this file decides.

## Constraints
- Do not violate the Core invariants in `AGENTS.md`. Weights are stored in kg: displayed weights are
  CONVERTED, never relabelled; an `aria-label` REPLACES a visible label so it must carry the unit;
  blank input means `null`, never 0.
- Modify only the declared `commit_paths`. If the right fix reaches beyond them, revert it and queue
  a follow-up declaring the files it needs (tasks 484 -> 487).
- Do not add defensive code for an input the app cannot produce - verify reachability first.
- **Break each new guard and confirm it fails.** If a mutation reddens nothing, suspect the test
  first: can the FIXTURE express the difference, did you mutate the line the behaviour comes from,
  and is the test reaching the element by a path the mutation does not touch?
- A new top-level `describe` does not inherit the outer `beforeEach`; reset any mock you assert was
  not called.
- `npm run test` does not typecheck; `tsc -b` has caught six real errors in this series.
- Large test files are slow: run mutations two at a time or the command times out.

## Required gates (must all pass before commit)
```
npm --prefix app run lint
npm --prefix app run test
npm --prefix app run build
git diff --check
```

## On success
Commit with message `P4: verify guided per-set logging boundaries` and append a dated entry to `PROGRESS.md`.
