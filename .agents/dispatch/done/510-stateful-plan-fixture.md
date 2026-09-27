---
tier: local
attempts: 0
commit_paths:
  - app/src/features/plan/PlanScreen.test.tsx
  - PROGRESS.md
---

# Task: Make the PlanScreen plan fixture stateful so accumulating edits can be tested

## Why this exists
A gap found and deliberately left open by task 507, recorded in `PlanScreen.test.tsx`.

The global plan editor's focus-point budget cannot be guarded. Its state comes from the mocked
`plan`, which never updates between clicks, so every press writes 1 point instead of accumulating
and the budget is never reached. A test asserting that observed "1" would pass whatever the limit
said - a guard that cannot go red, which is worse than none. Task 507 therefore fixed the global
editor's hardcoded literals **without being able to guard them**.

## Goal
Make `updatePlanConfig` write back into the mocked plan and cause a re-render, so a sequence of
edits accumulates the way it does in the app. Then add the guard 507 could not: with
`PROGRAM_FOCUS_POINT_LIMIT` mocked to a value that is not 5, the global editor must clamp at that
value.

## Constraints
- This is a TEST HARNESS change. `PlanScreen.tsx` is deliberately NOT in `commit_paths` - if the
  new guard exposes a real defect, report it and queue a follow-up rather than fixing it here.
- Every existing test in the file must still pass unchanged. A harness that forces edits to the
  tests it supports is not an improvement; if some genuinely need updating, say which and why.
- **Verify the new guard bites** by reintroducing the literal `5` in the global editor's clamp.

## Acceptance criteria
- Repeated focus-point presses accumulate in the fixture.
- Reintroducing the global editor's literal turns the suite red - the whole point of the task.
- The note in the test file describing this as unguarded is removed or rewritten to match reality.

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
Commit with message `P4: give PlanScreen tests a stateful plan fixture` and append a dated entry to `PROGRESS.md`.

---
2026-09-23T07:10:18Z | completed by codex-a @ 7f6f2aecf
