---
tier: local
attempts: 0
commit_paths:
  - app/src/ui/TemplatePrescriptionForm.tsx
  - app/src/ui/TemplatePrescriptionForm.test.tsx
  - PROGRESS.md
---

# Task: Verify template prescription entry and its refusals

## Context
Read `AGENTS.md` first. Read the existing tests before adding any - these files are thinly covered
rather than uncovered. Find what the current tests do NOT pin. If a guarantee already holds in an
engine or a producer, say so and cover only what this file decides. Several tasks in this series
were correctly closed by reporting their premise was already satisfied; that is a good outcome.

## Why this exists
533 source lines against 10 tests. A prescription written here becomes the sets, reps and
target weight the lifter is told to perform, so a value accepted wrongly is acted on under a
loaded bar.

## Goal
Cover each field at its boundary: rep ranges where the minimum exceeds the maximum, zero or
negative sets, a target weight in the displayed unit converting to storage kg, and RIR
outside its range. Confirm a refused prescription saves nothing and keeps what was typed.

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
- Every refusal states what is wrong and that nothing was saved.
- An inverted rep range is refused rather than silently reordered.
- A target weight is stored as kg regardless of the unit it was entered in.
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
Commit with message `P4: verify template prescription entry` and append a dated entry to `PROGRESS.md`.
