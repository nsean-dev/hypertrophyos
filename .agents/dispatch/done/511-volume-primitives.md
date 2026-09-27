---
tier: local
attempts: 0
commit_paths:
  - app/src/lib/volume.ts
  - app/src/lib/volume.test.ts
  - PROGRESS.md
---

# Task: Cover the untested primitives in volume.ts

## Why this exists
Measured: every exported function in `lib`, `engines` and `db` was checked against every test file
for a mention of its name. `volume.ts` holds **three** of the six with none:

| function | why it matters |
| --- | --- |
| `isWorkingSet` | decides whether a set counts at all - `effectiveLoad` and `workingSetCount` both branch on it |
| `segmentsForSet` | selects the drop/myo segments credited to a set |
| `effectiveSegmentRepCredit` | how much a segment contributes |

Task 490 traced this module and found the rule that warm-up load collapses to zero lives three
layers down in `effectiveRepCredit` - these are the neighbouring pieces, and nothing names them.

## Goal
Cover each at its boundaries: a warm-up, a timed row, a zero-rep and a null-weight set for
`isWorkingSet`; segments belonging to another set, and segments logged after the `asOf` moment, for
`segmentsForSet`; and the rep-credit rules for a segment.

## Acceptance criteria
- `isWorkingSet` is asserted for each disqualifying condition separately, not one combined example.
- `segmentsForSet` never credits a segment from a different set, nor one logged after `asOf`.
- The commit states which of these were already implied by higher-level tests and which were
  genuinely unguarded.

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
Commit with message `P4: verify the volume primitives` and append a dated entry to `PROGRESS.md`.

---
2026-09-23T07:40:57Z | completed by codex-a @ b682413a7
