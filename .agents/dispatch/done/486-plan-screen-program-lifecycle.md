---
tier: local
attempts: 0
commit_paths:
  - app/src/features/plan/PlanScreen.tsx
  - app/src/features/plan/PlanScreen.test.tsx
  - PROGRESS.md
---

# Task: Verify the program lifecycle actions on the plan screen

## Context
Read `AGENTS.md` first. Read the existing tests before adding any - these files are thinly covered
rather than uncovered. Find what the current tests do NOT pin. If a guarantee already holds in an
engine or a producer, say so and cover only what this file decides. Several tasks in this series
were correctly closed by reporting their premise was already satisfied; that is a good outcome.

## Why this exists
2888 source lines against 34 tests - by far the largest file in the app.

**Scope this task to the program LIFECYCLE actions only**: `activateProgram`,
`archiveProgramUi`, `restoreProgramUi`, `removeProgram`, `copyProgram`, `renameProgramUi`
and `restartProgramUi`. Leave the machine-station editor, emphasis fields and prescription
settings alone - they deserve their own tasks and mixing them in makes this unreviewable.

## Goal
Cover what each lifecycle action does when it is refused or fails, and what it must never do:
activating one program while another is active, removing or archiving the active program,
and any action whose failure could leave the lifter with no active program without saying so.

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
- At most one program is active after any sequence of these actions.
- A destructive action on the active program is either refused or clearly announced.
- A failed action leaves the previous state intact and says it failed.
- Only the lifecycle actions are touched; say so in the commit.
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
Commit with message `P4: verify program lifecycle actions` and append a dated entry to `PROGRESS.md`.
