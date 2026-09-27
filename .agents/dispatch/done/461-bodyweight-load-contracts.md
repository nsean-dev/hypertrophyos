---
tier: local
attempts: 0
commit_paths:
  - app/src/lib/bodyweightLoad.ts
  - app/src/lib/bodyweightLoad.test.ts
  - PROGRESS.md
---

# Task: Verify bodyweight load attribution and its effect on volume

## Context
Read `AGENTS.md` first. Relevant specs: `Data-Model.md` section Logging entities, `Strength-Scoring-Spec.md`. Read the existing tests for these files before
adding any - several of these modules are thinly covered rather than uncovered, so the work is to
find what the current tests do NOT pin, not to restate them.

## Why this file
246 source lines against 6 tests totalling only 47 lines - the thinnest ratio in the repo. It decides how much of the lifter's bodyweight counts as load, which feeds volume, estimated 1RM and every strength number downstream.

## Goal
Cover the bodyweight contribution per exercise family, assisted and weighted variants (assistance is negative added load), zero and missing bodyweight, and the boundary between a bodyweight-only and an externally loaded exercise.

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
- Assisted variants reduce effective load and never produce a negative total.
- A missing bodyweight is distinguishable from a zero bodyweight.
- Contribution percentages stay inside their documented range for every catalog exercise.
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
Commit with message `P4: verify bodyweight load contracts` and append a dated entry to `PROGRESS.md`
describing what changed and which gates passed.
