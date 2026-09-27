---
tier: local
attempts: 0
commit_paths:
  - app/src/App.tsx
  - app/src/App.test.tsx
  - PROGRESS.md
---

# Task: Verify the app's routing and shell

## Why this exists
68 source lines against 3 tests, and it is the one file every screen is reached through. A route that
silently renders nothing is indistinguishable from a blank screen.

## Goal
Cover an unknown route, the default landing route, and that each tab reaches its screen. Establish
whether an unknown path falls back to a home route or renders nothing, and pin whichever it is.

## Acceptance criteria
- An unknown route resolves to something the lifter can act on, or the commit states plainly that it
  does not and why that is acceptable.
- Each navigation target is asserted individually.

## Context
Read `AGENTS.md` first. Read the existing tests and find what they do NOT pin. Closing a task by
reporting its premise was already satisfied is a good outcome - several in this series ended that
way, and one ended by deleting a test that could not fail.

## Constraints
- Do not violate the Core invariants in `AGENTS.md`. Weights are stored in kg; blank means `null`,
  never 0.
- Modify only the declared `commit_paths`. If the right fix reaches beyond them, revert it and queue
  a follow-up declaring the files it needs (tasks 484 -> 487).
- Do not add defensive code for an input the app cannot produce - **verify reachability first**. A
  guard against an unreachable state cannot be given a failing test, and a test that cannot go red
  is worse than none (see task 508, where one was written and then deleted for exactly this).
- **Break each new guard and confirm it fails.** If a mutation reddens nothing, suspect the test
  first: can the FIXTURE express the difference, and did you mutate the copy the behaviour comes
  from? Task 504 lost a mutation to a duplicated function, 507 to a fixture matching the literal.
- A new top-level `describe` does NOT inherit the outer `beforeEach` - re-run its resets or rows and
  mocks leak in from earlier tests (hit three times in this series).
- `npm run test` does not typecheck; `tsc -b` has caught seven real errors here.

## Required gates (must all pass before commit)
```
npm --prefix app run lint
npm --prefix app run test
npm --prefix app run build
git diff --check
```

## On success
Commit with message `P4: verify app routing contracts` and append a dated entry to `PROGRESS.md`.

---
2026-09-23T08:51:02Z | completed by codex-a @ 2f2ed71ab
