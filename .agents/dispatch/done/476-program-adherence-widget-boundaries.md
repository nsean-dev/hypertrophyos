---
tier: local
attempts: 0
commit_paths:
  - app/src/ui/widgets/ProgramAdherenceWidget.tsx
  - app/src/ui/widgets/ProgramAdherenceWidget.test.tsx
  - PROGRESS.md
---

# Task: Verify program adherence at its reporting boundaries

## Context
Read `AGENTS.md` first. Read the existing tests for these files before adding any - the per-file
coverage sweep is finished, so every module here is thinly covered rather than uncovered. The work
is to find what the current tests do NOT pin, not to restate them. If the honest answer is that a
guarantee already holds elsewhere, say so and pin only what is genuinely unpinned.

## Why this exists
164 source lines against 4 tests. Adherence is a judgement the app makes about the user,
so an off-by-one week or a divide-by-zero shown as 0% is worse than showing nothing.

## Goal
Cover the boundaries: no scheduled workouts at all, a week not yet finished, more sessions
completed than scheduled, and the difference between 0% adherence and adherence that
cannot be computed yet.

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
- A period with nothing scheduled never renders as 0% adherence.
- Completing more than scheduled does not produce a nonsensical percentage.
- An in-progress week is not judged as though it were over.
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
Commit with message `P4: verify program adherence boundaries` and append a dated entry to `PROGRESS.md` describing what
changed and which gates passed.
