---
tier: local
attempts: 0
commit_paths:
  - app/src/features/library/ExerciseFeedbackControl.tsx
  - app/src/features/library/ExerciseFeedbackControl.test.tsx
  - PROGRESS.md
---

# Task: Verify the exercise feedback control and what it writes

## Context
Read `AGENTS.md` first. Read the existing tests for these files before adding any - the per-file
coverage sweep is finished, so every module here is thinly covered rather than uncovered. The work
is to find what the current tests do NOT pin, not to restate them. If the honest answer is that a
guarantee already holds elsewhere, say so and pin only what is genuinely unpinned.

## Why this exists
169 source lines against 3 tests. Feedback feeds exercise selection, so a control that
writes the wrong value or writes twice quietly steers future programming.

## Goal
Cover selecting, changing and clearing a rating, that the written value matches what is
shown, that a rejected write neither reports success nor leaves the control claiming a
state it does not have, and that repeated presses do not stack writes.

## Constraints
- Do not violate the Core invariants in `AGENTS.md`.
- Modify only the declared `commit_paths`.
- Prefer asserting a property over restating an example. Where a guarantee is provided by a
  producer, pin the producer's guarantee rather than adding defensive code for an input the app
  cannot actually produce.
- **Break each new guard and confirm it fails.** A test that cannot go red advertises protection
  that is not there. If a mutation reddens nothing, the test is wrong, not the mutation - diagnose
  which layer actually holds before rewriting it.
- A parallel agent works in this repo. If the shared tree is red from THEIR uncommitted edits, run
  the gates in a clean worktree at HEAD carrying only your change, and say so in the commit.

## Acceptance criteria
- The control never displays a rating the store did not accept.
- A failed write is surfaced and the previous state is not silently kept as if saved.
- Repeated or rapid presses do not produce duplicate writes.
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
Commit with message `P4: verify exercise feedback control contracts` and append a dated entry to `PROGRESS.md` describing what
changed and which gates passed.
