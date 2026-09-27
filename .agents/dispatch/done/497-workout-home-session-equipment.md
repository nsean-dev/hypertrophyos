---
tier: local
attempts: 0
commit_paths:
  - app/src/features/workout/WorkoutHome.tsx
  - app/src/features/workout/WorkoutHome.test.tsx
  - PROGRESS.md
---

# Task: Verify the gym profile and session equipment controls

## Context
Read `AGENTS.md` first. Read the existing tests and find what they do NOT pin. If a guarantee
belongs to an engine, a producer or a shared helper and is covered there, say so and cover only what
this file decides. Closing a task by reporting its premise was already satisfied is a good outcome -
many in this series ended that way.

## Why this exists
Explicitly deferred by task 495, which scoped itself to the seven workout start paths and
left `switchGymProfile`, `chooseSessionEquipmentMode`, `toggleSessionEquipment` and
`toggleMuscle` alone. These decide what equipment the generator may use, so a stale or
half-applied selection produces a session the lifter cannot actually perform.

## Goal
Cover switching profiles (including a failed switch), the equipment mode transitions, and
whether a transient session selection survives or is discarded when the mode changes or a
generation fails.

## Constraints
- Do not violate the Core invariants in `AGENTS.md`. Weights are stored in kg: displayed weights are
  CONVERTED, never relabelled; an `aria-label` REPLACES a visible label so it must carry the unit;
  blank input means `null`, never 0.
- Modify only the declared `commit_paths`. If the right fix reaches beyond them, revert it and queue
  a follow-up declaring the files it needs (tasks 484 -> 487).
- Do not add defensive code for an input the app cannot produce - verify reachability first.
- **Break each new guard and confirm it fails.** If a mutation reddens nothing, suspect the test
  first: check the fixture can express the difference, that you mutated the line the behaviour comes
  from, and that the test is not reaching the element by a path the mutation does not touch (a
  visible label rather than the accessible name, for instance).
- A new top-level `describe` does not inherit the outer `beforeEach`; reset any mock you assert was
  not called.
- `npm run test` does not typecheck; `tsc -b` in the build gate has caught five real errors here.
- Large test files are slow: run mutations two at a time, not six, or the command times out.

## Acceptance criteria
- A failed profile switch leaves the previous profile active and says so.
- Session equipment selections do not leak into the next generation after being cleared.
- Bodyweight-only mode cannot be combined with an equipment selection.
- Every new test names the behaviour it pins, not the function it calls.
- Report the mutation used for each guard and which test caught it.

## Required gates (must all pass before commit)
```
npm --prefix app run lint
npm --prefix app run test
npm --prefix app run build
git diff --check
```

## On success
Commit with message `P4: verify session equipment controls` and append a dated entry to `PROGRESS.md`.
