---
tier: local
attempts: 0
commit_paths:
  - app/src/features/onboarding/Onboarding.tsx
  - app/src/features/onboarding/Onboarding.test.tsx
  - PROGRESS.md
---

# Task: Verify the onboarding flow step and persistence contracts

## Context
Read `AGENTS.md` first. Relevant specs: `Free-First-Launch-Plan.md` section Phase A, `Data-Model.md` section PlanConfig. Read the existing tests for these files before
adding any - several of these modules are thinly covered rather than uncovered, so the work is to
find what the current tests do NOT pin, not to restate them.

## Why this file
461 source lines against 7 tests. It is the first thing a new user touches and the only writer of the initial PlanConfig, so a wrong default is inherited by every workout the app then generates.

## Goal
Cover step navigation in both directions, that Back preserves entered values, that nothing is persisted before the final step, that switching units converts the bodyweight rather than relabelling it, and that a failed save leaves the user on the flow with their answers intact.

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
- No plan or settings write happens before the final step.
- Switching units converts the entered bodyweight rather than reinterpreting the number.
- A failed save is recoverable without re-entering the whole flow.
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
Commit with message `P4: verify onboarding contracts` and append a dated entry to `PROGRESS.md`
describing what changed and which gates passed.
