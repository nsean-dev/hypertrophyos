---
tier: local
attempts: 0
commit_paths:
  - app/src/ui/widgets/BodyCompositionWidget.tsx
  - app/src/ui/widgets/BodyCompositionWidget.test.tsx
  - PROGRESS.md
---

# Task: Verify the body composition widget at its data boundaries

## Context
Read `AGENTS.md` first. Read the existing tests before adding any. The per-file coverage sweep is
finished - everything left is thinly covered rather than uncovered, so the work is to find what the
current tests do NOT pin. If the arithmetic belongs to an engine and is already pinned there, say so
and cover only what this file itself decides. Several tasks in this series were correctly closed by
reporting that their stated premise was already satisfied; that is a good outcome, not a failure.

## Why this exists
116 source lines against 4 tests. It reports bodyweight and body fat, which feed every
bodyweight-loaded est-1RM in the app - a number here is not just displayed, it is used.

Its `trend.series.length >= 2` guard is already correct (checked 2026-09-07 while fixing the
same class in `StrengthTrendWidget`), so do NOT report that as a defect. Cover what happens
around it.

## Goal
Cover a single measurement, measurements logged out of order, a body-fat reading absent while
weight is present, and unit switching. Confirm what is shown matches the stored canonical kg
rather than reinterpreting the number.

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
- A single measurement is never presented as a change.
- A missing body-fat reading does not blank or zero the weight beside it.
- Switching units converts rather than relabels.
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
Commit with message `P4: verify body composition widget boundaries` and append a dated entry to `PROGRESS.md`.
