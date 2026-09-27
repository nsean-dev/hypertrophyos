---
tier: local
attempts: 0
commit_paths:
  - app/src/features/history/WorkoutReportSections.tsx
  - app/src/features/history/WorkoutReportSections.test.tsx
  - PROGRESS.md
---

# Task: Verify how the workout report composes its sections

## Context
Read `AGENTS.md` first. Read the existing tests for these files before adding any - the per-file
coverage sweep is finished, so every module here is thinly covered rather than uncovered. The work
is to find what the current tests do NOT pin, not to restate them. If the honest answer is that a
guarantee already holds elsewhere, say so and pin only what is genuinely unpinned.

## Why this exists
175 source lines against 6 tests. This is what a lifter reads after a session, so a
section that renders the wrong number is believed rather than noticed.

## Goal
Cover what happens at the edges of each section: a workout with no sets, one with only
warm-ups, one where a section has data and its neighbour has none, and totals that must
agree with the sets they summarise rather than being computed twice.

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
- A section with nothing to show is absent or explicitly empty, never a zero presented as a
  result.
- Totals shown agree with the sets they are drawn from.
- Warm-up sets are treated consistently with the rest of the app.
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
Commit with message `P4: verify workout report section composition` and append a dated entry to `PROGRESS.md` describing what
changed and which gates passed.
