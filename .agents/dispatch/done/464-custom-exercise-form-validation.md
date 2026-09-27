---
tier: local
attempts: 0
commit_paths:
  - app/src/features/library/CustomExerciseForm.tsx
  - app/src/features/library/CustomExerciseForm.test.tsx
  - PROGRESS.md
---

# Task: Verify custom exercise creation validation and its failure copy

## Context
Read `AGENTS.md` first. Relevant specs: `Custom-Exercise-Spec.md`, `Data-Model.md` section Exercise. Read the existing tests for these files before
adding any - several of these modules are thinly covered rather than uncovered, so the work is to
find what the current tests do NOT pin, not to restate them.

## Why this file
384 source lines against 7 tests. It is the only place a user writes into the exercise catalog, so weak validation contaminates the generator's input set.

## Goal
Cover each validation rule at its boundary: name length and uniqueness against both bundled and custom exercises, required muscle selection, weight ranges, and that a rejected submission neither saves a partial row nor discards what the user typed.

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
- A rejected submission saves nothing and preserves the entered values.
- A name colliding with a bundled exercise is rejected with actionable copy.
- No validation message exposes an exception or an internal field name.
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
Commit with message `P4: verify custom exercise validation` and append a dated entry to `PROGRESS.md`
describing what changed and which gates passed.
