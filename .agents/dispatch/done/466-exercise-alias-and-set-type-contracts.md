---
tier: local
attempts: 0
commit_paths:
  - app/src/db/exerciseAliases.ts
  - app/src/db/exerciseAliases.test.ts
  - PROGRESS.md
---

# Task: Verify exercise alias resolution against the shipped catalog

## Context
Read `AGENTS.md` first. Relevant specs: `Data-Model.md` section Exercise, `Workout-Execution-Spec.md`. Read the existing tests for these files before
adding any - several of these modules are thinly covered rather than uncovered, so the work is to
find what the current tests do NOT pin, not to restate them.

## Scope note
Set-type resolution is deliberately NOT in scope here: it is covered by 434-tests-set-type-boundaries. This task is aliases only.

## Why this file
Two small modules with 3 tests each. Aliases drive catalog search hits and set types drive how a logged set is counted; both are lookup tables where a wrong entry is invisible.

## Goal
Cover alias resolution against the real catalog - every alias points at a real exercise and no alias shadows a different exercise's canonical name - and set-type resolution for every declared type including the legacy/absent case.

## Constraints
- Do not violate the Core invariants in `AGENTS.md` (kg storage, logged set = source of truth,
  14-muscle taxonomy, pure engines, no inline magic numbers).
- Modify only the declared `commit_paths`.
- Prefer asserting a property over restating an example. Where a guarantee is provided by a
  producer, pin the producer's guarantee rather than adding defensive code for an input the app
  cannot actually produce.
- **Break each new guard and confirm it fails.** A test that cannot go red advertises protection
  that is not there. If a mutation reddens nothing, the test is wrong, not the mutation.

## Acceptance criteria
- Every alias resolves to exactly one catalog exercise.
- No alias shadows a different exercise's canonical name.
- Every set type has a defined label and counting rule, including legacy rows.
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
Commit with message `P4: verify alias resolution` and append a dated entry to `PROGRESS.md`
describing what changed and which gates passed.

---
2026-09-23T05:32:14Z | completed by codex-a @ 86fb58b31
