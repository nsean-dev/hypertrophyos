---
tier: local
attempts: 0
commit_paths:
  - app/src/ui/widgets/ProgramCycleComparisonWidget.tsx
  - app/src/ui/widgets/ProgramCycleComparisonWidget.test.tsx
  - PROGRESS.md
---

# Task: Verify the program cycle comparison widget

## Context
Read `AGENTS.md` first. Read the existing tests before adding any. The per-file coverage sweep is
finished - everything left is thinly covered rather than uncovered, so the work is to find what the
current tests do NOT pin. If the arithmetic belongs to an engine and is already pinned there, say so
and cover only what this file itself decides. Several tasks in this series were correctly closed by
reporting that their stated premise was already satisfied; that is a good outcome, not a failure.

## Why this exists
107 source lines against 4 tests. It puts two training cycles side by side, and the reader
takes the difference as evidence a program is or is not working.

The no-previous-cycle case is already handled explicitly (checked 2026-09-07). Cover the
cases around it, not that one.

## Goal
Cover a partially logged latest cycle compared against a complete previous one, cycles of
unequal length, and a program with no logged workouts at all. Make sure the labels say which
cycle is which, so the comparison cannot be read backwards.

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
- An incomplete cycle is not compared as though it were finished.
- Each side is labelled unambiguously as latest or previous.
- No comparison is drawn from a cycle with nothing logged in it.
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
Commit with message `P4: verify cycle comparison widget` and append a dated entry to `PROGRESS.md`.
