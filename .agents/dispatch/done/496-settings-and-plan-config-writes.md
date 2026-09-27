---
tier: local
attempts: 0
commit_paths:
  - app/src/db/db.ts
  - app/src/db/db.test.ts
  - PROGRESS.md
---

# Task: Verify the settings and plan config read/write paths

## Context
Read `AGENTS.md` first. Read the existing tests before adding any and find what they do NOT pin. If
a guarantee belongs to an engine, a producer or a shared helper and is covered there, say so and
cover only what this file decides. Closing a task by reporting its premise was already satisfied is
a good outcome - several in this series ended that way.

**Do not rank by test count alone.** `contentBackfill.test.ts` looks thin at 6 tests but they loop
over all 199 shipped rules. `types.ts` has 462 lines and no tests because it is type declarations.

## Why this exists
577 source lines against 13 tests. `getSettings`, `updateSettings`, `getPlanConfig` and
`updatePlanConfig` are the singleton rows every screen reads through - task 489 pinned that
the HOOKS force the singleton id, but not what the WRITERS do with a patch.

## Goal
Cover partial patches (a patch must not blank fields it does not mention), the singleton id
on write, what happens when the row does not exist yet, and any defaulting that happens on
read rather than write.

## Constraints
- Do not violate the Core invariants in `AGENTS.md`. Weights are stored in kg: displayed weights are
  CONVERTED, never relabelled, and an `aria-label` REPLACES a visible label so it must carry the
  unit. Blank input means `null`, never 0 - a zero is a real measurement.
- Modify only the declared `commit_paths`. If the right fix reaches beyond them, revert it and queue
  a follow-up declaring the files it needs (see tasks 484 -> 487).
- Do not add defensive code for an input the app cannot produce - verify reachability first.
- **Break each new guard and confirm it fails.** If a mutation reddens nothing, suspect the test or
  the mutation before concluding the code is unguardable: check that the FIXTURE can express the
  difference, and that you mutated the line the behaviour actually comes from.
- A new top-level `describe` does not inherit the outer `beforeEach`; reset any mock you assert was
  not called.
- `npm run test` does not typecheck. `tsc -b` in the build gate has caught four real errors here.

## Acceptance criteria
- A partial patch leaves unmentioned fields untouched.
- Writing cannot create a second settings or plan row under a different id.
- Reading a missing row yields usable defaults rather than throwing.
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
Commit with message `P4: verify settings and plan config writes` and append a dated entry to `PROGRESS.md`.
