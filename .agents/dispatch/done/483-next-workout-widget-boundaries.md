---
tier: local
attempts: 0
commit_paths:
  - app/src/ui/widgets/NextWorkoutWidget.tsx
  - app/src/ui/widgets/NextWorkoutWidget.test.tsx
  - PROGRESS.md
---

# Task: Verify what the next workout widget promises

## Context
Read `AGENTS.md` first. Read the existing tests before adding any. The per-file coverage sweep is
finished - everything left is thinly covered rather than uncovered, so the work is to find what the
current tests do NOT pin. If the arithmetic belongs to an engine and is already pinned there, say so
and cover only what this file itself decides. Several tasks in this series were correctly closed by
reporting that their stated premise was already satisfied; that is a good outcome, not a failure.

## Why this exists
128 source lines against 9 tests - the best-covered of what is left, so expect to find less
than the others and say so rather than padding. It is the widget the lifter acts on first.

## Goal
Find the gaps in the existing 9 tests. Likely candidates: a scheduled day with no program, a
workout already completed today, and a rest day versus an unscheduled day - but verify
against the tests rather than assuming.

## Constraints
- Do not violate the Core invariants in `AGENTS.md`.
- Modify only the declared `commit_paths`.
- Prefer asserting a property over restating an example. Do not add defensive code for an input the
  app cannot produce - verify reachability first.
- **Break each new guard and confirm it fails.** If a mutation reddens nothing, diagnose which layer
  actually holds before rewriting the test. Where two layers are redundant, verify that removing
  BOTH reddens it and say so in the test file.
- `npm run test` does not typecheck. The build gate runs `tsc -b` and has caught real errors in this
  series that vitest passed.
- A parallel agent works in this repo. If the shared tree is red from THEIR uncommitted edits, gate
  in a clean worktree at HEAD carrying only your change and say so in the commit.

## Acceptance criteria
- A day with nothing scheduled is distinguishable from a day whose workout is done.
- The widget never invites the lifter to start a session that does not exist.
- If the existing tests already cover a case, say so instead of restating it.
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
Commit with message `P4: verify next workout widget` and append a dated entry to `PROGRESS.md`.
