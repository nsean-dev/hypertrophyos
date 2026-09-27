---
tier: local
attempts: 0
commit_paths:
  - app/src/features/body/Body.tsx
  - app/src/features/body/Body.test.tsx
  - PROGRESS.md
---

# Task: Verify body snapshot entry and its refusals

## Context
Read `AGENTS.md` first. Read the existing tests before adding any and find what they do NOT pin. If
a guarantee belongs to an engine or a producer and is covered there, say so and cover only what this
file decides. Closing a task by reporting its premise was already satisfied is a good outcome.

**Do not rank targets by test count alone** - `contentBackfill.test.ts` looks thin at 6 tests but
those loop over all 199 shipped rules.

## Why this exists
891 source lines against 20 tests. Bodyweight entered here feeds every bodyweight-loaded
est-1RM in the app, so a value stored in the wrong unit silently rescales the lifter's whole
strength history.

Two things were already checked on 2026-09-07 and are NOT defects - do not report them as
such: `MetricStat` compares two already-converted display values, and a latest-null with a
non-null previous is unreachable because `latestPair` reads both from one filtered array.

## Goal
Cover entry and refusal: a snapshot with no values at all, partial snapshots (weight only,
measurement only), unit switching between entry and display, and what a rejected save leaves
on screen.

## Constraints
- Do not violate the Core invariants in `AGENTS.md`. Weights are stored in kg: a displayed weight
  must be CONVERTED, never relabelled, and an `aria-label` REPLACES the visible label, so it must
  carry the unit too. Both were live bugs found on 2026-09-07.
- Modify only the declared `commit_paths`. If the right fix reaches beyond them, do what task 484
  did: revert it and queue a follow-up declaring the files it needs.
- Do not add defensive code for an input the app cannot produce - verify reachability first.
- **Break each new guard and confirm it fails.** If a mutation reddens nothing, the test is usually
  at fault: check whether the FIXTURE can even express the difference (an empty default object made
  a merge-precedence test unfailable in task 489).
- A new top-level `describe` does not inherit the outer `beforeEach`; reset any mock you assert was
  not called, or the assertion runs on leftovers.
- `npm run test` does not typecheck. `tsc -b` in the build gate has caught four real errors here.

## Acceptance criteria
- A snapshot with nothing in it is refused and says so.
- A partial snapshot saves exactly the fields provided and no zeroes for the rest.
- A weight entered in pounds is stored as kg.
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
Commit with message `P4: verify body snapshot entry` and append a dated entry to `PROGRESS.md`.
