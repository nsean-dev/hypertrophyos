---
tier: local
attempts: 0
commit_paths:
  - app/src/db/operations.ts
  - app/src/db/operations.test.ts
  - PROGRESS.md
---

# Task: Cover the program revision helpers and createProgram

## Why this exists
The other three of the seven untested exports found by the scan in task 508:

| function | line |
| --- | --- |
| `normalizeProgramRevision` | 990 |
| `programRevisionOf` | 996 |
| `createProgram` | 3736 |

A revision number decides whether a program's generated workouts are still current, so a normalizer
that silently accepts junk - or a revision that fails to move when it should - lets stale sessions
be handed to the lifter as though they were freshly planned.

## Goal
Cover `normalizeProgramRevision` against the inputs a stored row can actually carry (missing,
non-numeric, negative, fractional, huge) and `programRevisionOf` against a program that has never
been revised. Establish first whether `createProgram` is reachable from the UI or is a lower-level
helper behind `createGeneratedProgram`; cover it accordingly and say which it is.

## Acceptance criteria
- Every branch of `normalizeProgramRevision` is exercised, with the boundary asserted from both
  sides rather than one example in the middle.
- A program with no revision yields a defined, documented value rather than `undefined` leaking to
  callers.
- The commit states whether `createProgram` is user-reachable.

## Context
Read `AGENTS.md` first. Read the existing tests and find what they do NOT pin. Closing a task by reporting its premise was already satisfied is a good outcome.

## Constraints
- Do not violate the Core invariants in `AGENTS.md`. Weights are stored in kg; blank input means
  `null`, never 0.
- Modify only the declared `commit_paths`. If the right fix reaches beyond them, revert it and queue
  a follow-up declaring the files it needs (tasks 484 -> 487).
- Do not add defensive code for an input the app cannot produce - verify reachability first.
- **Break each new guard and confirm it fails.** If a mutation reddens nothing, suspect the test
  first: can the FIXTURE express the difference, and did you mutate the copy the behaviour actually
  comes from? (Task 504 lost a mutation to a duplicated function; task 507 to a fixture whose value
  matched the literal being tested.)
- A new top-level `describe` does NOT inherit the outer `beforeEach`.
- `npm run test` does not typecheck; `tsc -b` has caught seven real errors in this series.

## Required gates (must all pass before commit)
```
npm --prefix app run lint
npm --prefix app run test
npm --prefix app run build
git diff --check
```

## On success
Commit with message `P4: verify program revision helpers` and append a dated entry to `PROGRESS.md`.
