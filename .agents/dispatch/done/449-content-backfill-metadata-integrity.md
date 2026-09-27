---
tier: local
attempts: 0
commit_paths:
  - app/src/db/contentBackfill.ts
  - app/src/db/contentBackfill.test.ts
  - PROGRESS.md
---

# Task: Prove the exercise metadata backfill is complete and canonical

## Context
Read `AGENTS.md` first. Relevant specs: `Data-Model.md` section Exercise, `Dataset-Profile.md`. Read the existing tests for these files before
adding any - several of these modules are thinly covered rather than uncovered, so the work is to
find what the current tests do NOT pin, not to restate them.

## Why this file
528 source lines against 3 tests and 167 test lines - the largest coverage gap in the repo. It rewrites muscle/force/mechanic metadata for the shipped catalog, so a wrong entry silently changes which exercises the generator is allowed to pick.

## Goal
Cover every backfill rule against the real shipped catalog: each curated id still resolves to a bundled exercise, each override actually changes something (a rule that has become a no-op is dead weight and should be reported), no rule introduces a non-canonical muscle id, and no rule produces a duplicate or contradictory muscle role for one exercise.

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
- Every curated id maps to an exercise that exists in the shipped catalog.
- No backfill rule emits a muscle id outside the 14-group taxonomy.
- Rules that no longer change anything are reported in the commit message, not silently kept.
- Muscle weights and roles stay inside their documented ranges.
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
Commit with message `P4: prove content backfill integrity` and append a dated entry to `PROGRESS.md`
describing what changed and which gates passed.
