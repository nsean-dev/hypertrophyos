---
tier: local
attempts: 0
commit_paths:
  - app/src/lib/date.ts
  - app/src/lib/date.test.ts
  - app/src/lib/customExercise.ts
  - app/src/lib/customExercise.test.ts
  - PROGRESS.md
---

# Task: Cover dayKeyYMD and isCustomExerciseCategory

## Why this exists
The last two exports the name scan found with no test mention at all.

`dayKeyYMD` builds a calendar-day key, and this app is full of local-midnight boundary rules that
several tasks in this series have had to reason about. A day key that is computed in UTC while the
rest of the app works in local time puts a late-evening workout on tomorrow.

`isCustomExerciseCategory` is the type guard `buildCustomExerciseRecord` uses to reject an invalid
category (task 464 traced that path).

## Goal
Cover `dayKeyYMD` across a local-midnight boundary and either side of a daylight-saving change, and
`isCustomExerciseCategory` for each accepted value plus the inputs a stored or imported row can
actually carry.

## Acceptance criteria
- The day key is asserted against local time, not UTC, with a case that would differ between them.
- Each accepted category is asserted individually, so adding one without a test is visible.
- If either is already covered indirectly by a caller's tests, say so and pin only what is not.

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
Commit with message `P4: verify the date and category helpers` and append a dated entry to `PROGRESS.md`.

---
2026-09-23T08:15:15Z | completed by codex-a @ b7e9a0cc4
