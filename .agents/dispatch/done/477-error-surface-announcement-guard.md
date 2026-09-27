---
tier: local
attempts: 0
commit_paths:
  - app/src/ui/errors.ts
  - app/src/ui/errors.test.ts
  - PROGRESS.md
---

# Task: Lock in the rule that every error surface announces itself

## Context
Read `AGENTS.md` first. Read the existing tests before adding any - the per-file coverage sweep is
finished, so every module here is thinly covered rather than uncovered. Find what the current tests
do NOT pin. If a guarantee already holds in a producer or engine, say so and pin only what is
genuinely unpinned - do not manufacture redundancy to justify the task.

## Why this exists
This exact defect was found and fixed TWICE on 2026-09-07 - `Onboarding.tsx` and
`ActivityLogCard.tsx` each drew a failure message with no `role="alert"`, so a press that
did nothing was indistinguishable from one that worked. Both are fixed and the app is now
clean, but nothing stops the third one.

Verified clean with: for every `.tsx` that renders `text-danger` alongside an `{error}`
binding, grep for `role="alert"` or `role="status"`. Zero hits remain.

## Goal
Turn that one-off scan into a guard that runs in CI. Read the component sources from the
repo and assert the invariant directly, the way `LiveProfileFilterTests` asserts against
shipped config rather than a fixture. Keep it narrow enough that it cannot produce false
alarms on unrelated markup, and document precisely what shape it recognises - a guard that
cries wolf gets deleted by the next person.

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
- Adding a component that renders an error without an announcement role turns the suite red.
- The guard states what it recognises, and does not fire on markup that is not an error
  surface.
- Verify the guard bites by introducing such a component temporarily and watching it fail.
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
Commit with message `P4: guard that error surfaces announce` and append a dated entry to `PROGRESS.md`.
