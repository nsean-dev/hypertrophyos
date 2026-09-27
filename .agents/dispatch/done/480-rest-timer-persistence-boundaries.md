---
tier: local
attempts: 0
commit_paths:
  - app/src/lib/restTimerPersistence.ts
  - app/src/lib/restTimerPersistence.test.ts
  - PROGRESS.md
---

# Task: Verify rest timer persistence across a reload

## Context
Read `AGENTS.md` first. Read the existing tests before adding any - the per-file coverage sweep is
finished, so every module here is thinly covered rather than uncovered. Find what the current tests
do NOT pin. If a guarantee already holds in a producer or engine, say so and pin only what is
genuinely unpinned - do not manufacture redundancy to justify the task.

## Why this exists
143 source lines against 8 tests. This is what survives the phone locking mid-set. A timer
that resumes wrong is worse than one that does not resume: the lifter trusts it and rests the
wrong amount.

## Goal
Cover the clock boundaries: a timer whose deadline passed while the app was closed, a stored
record from a previous session that should not resume, corrupt or partially written storage,
and a system clock that moved backwards.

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
- An expired timer resumes as finished, never as a fresh full rest.
- Unreadable or partial stored state is discarded rather than half-trusted.
- A backwards clock jump cannot produce a longer rest than was set.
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
Commit with message `P4: verify rest timer persistence boundaries` and append a dated entry to `PROGRESS.md`.
