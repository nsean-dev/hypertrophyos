---
tier: local
attempts: 0
commit_paths:
  - app/src/features/workout/WorkoutHome.tsx
  - app/src/features/workout/WorkoutHome.test.tsx
  - PROGRESS.md
---

# Task: Verify the ways a workout can be started

## Context
Read `AGENTS.md` first. Read the existing tests before adding any and find what they do NOT pin. If
a guarantee belongs to an engine, a producer or a shared helper and is covered there, say so and
cover only what this file decides. Closing a task by reporting its premise was already satisfied is
a good outcome - several in this series ended that way.

**Do not rank by test count alone.** `contentBackfill.test.ts` looks thin at 6 tests but they loop
over all 199 shipped rules. `types.ts` has 462 lines and no tests because it is type declarations.

## Why this exists
1236 source lines against 25 tests, and it owns SEVEN distinct entry points into a workout:
`start`, `generate`, `generateForMuscles`, `resumePausedWorkout`,
`startFromTemplateWithOptions`, `startNextProgramWorkout` and `startOnDemand`.

**Scope to those start paths only.** Leave the gym-profile switch, equipment mode and muscle
selection UI to their own task - mixing them in makes this unreviewable.

## Goal
For each start path, cover what happens when it fails and when it would create a second
active workout. A lifter with two live sessions, or one whose tap silently did nothing, is
the failure that matters here.

## Constraints
- Do not violate the Core invariants in `AGENTS.md`. Weights are stored in kg: displayed weights are
  CONVERTED, never relabelled, and an `aria-label` REPLACES a visible label so it must carry the
  unit. Blank input means `null`, never 0 - a zero is a real measurement.
- Modify only the declared `commit_paths`. If the right fix reaches beyond them, revert it and queue
  a follow-up declaring the files it needs (see tasks 484 -> 487).
- Do not add defensive code for an input the app cannot produce - verify reachability first.
- **Break each new guard and confirm it fails.** If a mutation reddens nothing, suspect the test or
  the mutation before concluding the code is unguardable: check that the FIXTURE can express the
  difference, and that you mutated the line the behaviour actually comes from.
- A new top-level `describe` does not inherit the outer `beforeEach`; reset any mock you assert was
  not called.
- `npm run test` does not typecheck. `tsc -b` in the build gate has caught four real errors here.

## Acceptance criteria
- No start path can leave two workouts active at once.
- A failed start says so and does not navigate away as though it worked.
- Resuming a paused workout resumes THAT workout rather than creating a new one.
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
Commit with message `P4: verify workout start paths` and append a dated entry to `PROGRESS.md`.
