---
tier: local
attempts: 0
commit_paths:
  - app/src/features/workout/ActivityLogCard.tsx
  - app/src/features/workout/ActivityLogCard.test.tsx
  - PROGRESS.md
---

# Task: Announce and pin the activity log card failure paths

## Context
Read `AGENTS.md` first. Read the existing tests for these files before adding any - the per-file
coverage sweep is finished, so every module here is thinly covered rather than uncovered. The work
is to find what the current tests do NOT pin, not to restate them. If the honest answer is that a
guarantee already holds elsewhere, say so and pin only what is genuinely unpinned.

## Why this exists
VERIFIED GAP, not a guess: this is the only error surface left in the app that renders a
failure message WITHOUT `role="alert"`. Every other one announces. The same gap was found
and fixed in `Onboarding.tsx` on 2026-09-07 - a message that is drawn but not announced
reads as success to anyone not looking straight at it.

Checked with: for each tsx rendering `text-danger` and an `{error}` binding, grep for
`role="alert"`. ActivityLogCard was the single hit.

## Goal
Add `role="alert"` to the failure message, then pin the card's failure behaviour: the
message is announced, the entered values survive, and the control returns to a usable
state so the entry can be retried rather than lost.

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
- The failure message is announced, not merely rendered.
- A rejected save keeps what the user entered and does not report success.
- The card is usable again after a failure - no permanently disabled control.
- Dropping `role="alert"` again must redden a test.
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
Commit with message `P4: announce activity log card failures` and append a dated entry to `PROGRESS.md` describing what
changed and which gates passed.
