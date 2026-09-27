---
tier: local
attempts: 0
commit_paths:
  - app/src/ui/widgets/MaxEffortPromptWidget.tsx
  - app/src/ui/widgets/MaxEffortPromptWidget.test.tsx
  - PROGRESS.md
---

# Task: Verify when the max-effort prompt appears and when it stays quiet

## Context
Read `AGENTS.md` first. Read the existing tests before adding any - the per-file coverage sweep is
finished, so every module here is thinly covered rather than uncovered. Find what the current tests
do NOT pin. If a guarantee already holds in a producer or engine, say so and pin only what is
genuinely unpinned - do not manufacture redundancy to justify the task.

## Why this exists
123 source lines against 4 tests. This widget tells the lifter to attempt a heavy single.
Prompting at the wrong moment - undertrained, mid-deload, or straight after a failed attempt -
is advice with physical consequences, not a cosmetic bug.

## Goal
Cover the threshold in both directions: just below and just at whatever condition triggers
the prompt, and every state where it must stay silent. Assert the boundary directly rather
than through an example that happens to sit far from it.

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
- The prompt appears at its threshold and not one step below it.
- Every suppression condition is covered, and each one is asserted separately.
- A missing or partial history never produces a prompt by default.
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
Commit with message `P4: verify max-effort prompt boundaries` and append a dated entry to `PROGRESS.md`.
