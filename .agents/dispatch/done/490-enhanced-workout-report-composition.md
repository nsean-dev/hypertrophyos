---
tier: local
attempts: 0
commit_paths:
  - app/src/lib/enhancedWorkoutReport.ts
  - app/src/lib/enhancedWorkoutReport.test.ts
  - PROGRESS.md
---

# Task: Verify how the enhanced workout report is assembled

## Context
Read `AGENTS.md` first. Read the existing tests before adding any. Find what they do NOT pin. If a
guarantee belongs to an engine or a producer and is already covered there, say so and cover only
what this file decides - several tasks in this series were correctly closed that way, and that is a
good outcome rather than a failure.

**Do not rank targets by test count alone.** `contentBackfill.test.ts` looks thin at 6 tests but
those 6 loop over all 199 shipped rules; it is densely covered. Read before judging.

## Why this exists
754 source lines against 13 tests. It composes the numbers the post-workout screen renders -
and `WorkoutReportSections` was already shown to need care about zero versus absent, so the
layer feeding it deserves the same scrutiny.

## Goal
Cover a workout with only warm-ups, one with a single set, sets missing a weight or reps, and
the difference between a total that is genuinely zero and one that could not be computed.

## Constraints
- Do not violate the Core invariants in `AGENTS.md`. Weights are stored in kg: a displayed weight
  must be CONVERTED, never relabelled, and if an `aria-label` replaces a visible label it must carry
  the unit too. Both were live bugs found on 2026-09-07.
- Modify only the declared `commit_paths`. If the right fix reaches beyond them, do what task 484
  did: revert it, and queue a follow-up task that declares the files it needs.
- Do not add defensive code for an input the app cannot produce - verify reachability first.
- **Break each new guard and confirm it fails.** If a mutation reddens nothing, diagnose which layer
  actually holds before rewriting the test.
- `npm run test` does not typecheck. The build gate runs `tsc -b` and has caught four real errors in
  this series that vitest passed.
- Logic hidden inside a `useLiveQuery` callback is invisible to tests that mock the hook's return
  value. If that is where the behaviour lives, drive the callback directly (see `Log.test.tsx`).

## Acceptance criteria
- A value that cannot be computed is not reported as zero.
- Warm-up sets are treated consistently with the rest of the app.
- Totals agree with the sets they are derived from.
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
Commit with message `P4: verify enhanced workout report composition` and append a dated entry to `PROGRESS.md`.
