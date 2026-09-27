---
tier: local
attempts: 0
commit_paths:
  - app/src/features/history/Log.tsx
  - app/src/features/history/Log.test.tsx
  - PROGRESS.md
---

# Task: Verify the history log list and its empty and partial states

## Context
Read `AGENTS.md` first. Read the existing tests before adding any - these files are thinly covered
rather than uncovered. Find what the current tests do NOT pin. If a guarantee already holds in an
engine or a producer, say so and cover only what this file decides. Several tasks in this series
were correctly closed by reporting their premise was already satisfied; that is a good outcome.

## Why this exists
303 source lines against 5 tests. This is the lifter's record of what they actually did; a
row that is missing, duplicated or misdated undermines every number derived from it.

## Goal
Cover a workout with no sets, one still in progress alongside completed ones, ordering across
a day boundary, and the difference between no history at all and a filter that matched
nothing - those two states must not look the same.

## Constraints
- Do not violate the Core invariants in `AGENTS.md` (kg storage in particular - a displayed weight
  must be converted, never relabelled; that was a live bug in `BodyCompositionWidget` on
  2026-09-07).
- Modify only the declared `commit_paths`.
- Do not add defensive code for an input the app cannot produce - verify reachability first.
- **Break each new guard and confirm it fails.** If a mutation reddens nothing, diagnose which layer
  actually holds before rewriting the test. Where two layers are redundant, verify that removing
  BOTH reddens it and say so in the test file.
- `npm run test` does not typecheck. The build gate runs `tsc -b` and has caught three real errors
  in this series that vitest passed.
- A parallel agent works in this repo. If the shared tree is red from THEIR uncommitted edits, gate
  in a clean worktree at HEAD carrying only your change and say so in the commit.

## Acceptance criteria
- An empty filter result is distinguishable from an empty history.
- An in-progress workout is not presented as a completed record.
- Ordering is asserted directly, not implied by a fixture that happens to be sorted.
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
Commit with message `P4: verify history log boundaries` and append a dated entry to `PROGRESS.md`.
