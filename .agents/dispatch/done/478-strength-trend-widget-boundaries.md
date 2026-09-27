---
tier: local
attempts: 0
commit_paths:
  - app/src/ui/widgets/StrengthTrendWidget.tsx
  - app/src/ui/widgets/StrengthTrendWidget.test.tsx
  - PROGRESS.md
---

# Task: Verify the strength trend widget at its data boundaries

## Context
Read `AGENTS.md` first. Read the existing tests before adding any - the per-file coverage sweep is
finished, so every module here is thinly covered rather than uncovered. Find what the current tests
do NOT pin. If a guarantee already holds in a producer or engine, say so and pin only what is
genuinely unpinned - do not manufacture redundancy to justify the task.

## Why this exists
120 source lines against 3 tests - the thinnest coverage left in the app. It draws a trend,
and a trend line is read as a claim about whether the lifter is progressing.

## Goal
Cover a single data point (too little to trend), a flat series, a series that only declines,
and the difference between no data and zero. Confirm what the widget claims in words matches
the direction of the series it drew.

## Constraints
- Do not violate the Core invariants in `AGENTS.md`.
- Modify only the declared `commit_paths`.
- Prefer asserting a property over restating an example. Do not add defensive code for an input the
  app cannot actually produce - verify reachability before guarding it.
- **Break each new guard and confirm it fails.** If a mutation reddens nothing, diagnose which layer
  actually holds before rewriting the test. Where two layers are redundant, say so in the test file
  and verify that removing BOTH reddens it.
- `npm run test` does not typecheck. The build gate runs `tsc -b` and catches what vitest cannot.
- A parallel agent works in this repo. If the shared tree is red from THEIR uncommitted edits, run
  the gates in a clean worktree at HEAD carrying only your change, and say so in the commit.

## Acceptance criteria
- One data point is never presented as a trend.
- A decline is not described as progress.
- No data and zero are distinguishable on screen.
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
Commit with message `P4: verify strength trend widget boundaries` and append a dated entry to `PROGRESS.md`.
