---
tier: local
attempts: 0
commit_paths:
  - app/src/lib/csv.ts
  - app/src/lib/csv.test.ts
  - PROGRESS.md
---

# Task: Cover the CSV formula-injection guard and its inverse

## Why this exists
`unguardCsvField` has no test that even names it, yet it runs on **every imported exercise name and
note** (`csv.ts` lines 178 and 186). It is the inverse of the guard that stops a spreadsheet
executing an exported field beginning `=`, `+`, `-` or `@`.

Its own docstring records that the encoding **is not injective**: a literal `'=1+1` and a guarded
`=1+1` both serialize to `'=1+1`, so no inverse can be perfect, and it resolves that in favour of
the realistic case. That is a deliberate, documented trade-off with nothing pinning it.

## Goal
Pin the round trip - guard then unguard returns the original - for ordinary names, for each guarded
prefix, and for a field that merely contains (but does not start with) one. Then pin the documented
lossy case explicitly, so the trade-off is a decision on the record rather than an accident.

## Acceptance criteria
- Every character that triggers guarding is covered, asserted individually.
- A name that legitimately starts with an apostrophe survives an export/import round trip, or the
  commit states precisely how it does not and why that is the chosen resolution.
- The lossy case is asserted, not glossed over.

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
Commit with message `P4: verify the CSV guard round-trip` and append a dated entry to `PROGRESS.md`.
