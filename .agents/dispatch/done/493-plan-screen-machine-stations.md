---
tier: local
attempts: 0
commit_paths:
  - app/src/features/plan/PlanScreen.tsx
  - app/src/features/plan/PlanScreen.test.tsx
  - PROGRESS.md
---

# Task: Verify the machine station editor on the plan screen

## Context
Read `AGENTS.md` first. Read the existing tests before adding any and find what they do NOT pin. If
a guarantee belongs to an engine or a producer and is covered there, say so and cover only what this
file decides. Closing a task by reporting its premise was already satisfied is a good outcome.

**Do not rank targets by test count alone** - `contentBackfill.test.ts` looks thin at 6 tests but
those loop over all 199 shipped rules.

## Why this exists
The `MachineStationEditor` and the weight/plate list parsing beside it (`parseWeightList`,
`parsePlateList`) are a distinct area of this 2888-line file that task 486 deliberately left
alone after scoping itself to the program lifecycle.

## Goal
Cover the weight and plate list parsing at its edges - empty input, duplicates, out-of-order
values, non-numeric junk, negative and zero entries - and what the editor does with a list it
cannot parse.

## Constraints
- Do not violate the Core invariants in `AGENTS.md`. Weights are stored in kg: a displayed weight
  must be CONVERTED, never relabelled, and an `aria-label` REPLACES the visible label, so it must
  carry the unit too. Both were live bugs found on 2026-09-07.
- Modify only the declared `commit_paths`. If the right fix reaches beyond them, do what task 484
  did: revert it and queue a follow-up declaring the files it needs.
- Do not add defensive code for an input the app cannot produce - verify reachability first.
- **Break each new guard and confirm it fails.** If a mutation reddens nothing, the test is usually
  at fault: check whether the FIXTURE can even express the difference (an empty default object made
  a merge-precedence test unfailable in task 489).
- A new top-level `describe` does not inherit the outer `beforeEach`; reset any mock you assert was
  not called, or the assertion runs on leftovers.
- `npm run test` does not typecheck. `tsc -b` in the build gate has caught four real errors here.

## Acceptance criteria
- An unparseable entry is refused or dropped explicitly, never silently coerced to zero.
- Duplicate and out-of-order values resolve to one predictable list.
- The stored list is in kg, whatever the lifter's display units.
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
Commit with message `P4: verify machine station editing` and append a dated entry to `PROGRESS.md`.
