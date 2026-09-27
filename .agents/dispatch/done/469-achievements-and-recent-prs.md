---
tier: local
attempts: 0
commit_paths:
  - app/src/lib/recentPRs.ts
  - app/src/lib/recentPRs.test.ts
  - PROGRESS.md
---

# Task: Verify personal-record detection boundaries

## Context
Read `AGENTS.md` first. Relevant specs: `Strength-Scoring-Spec.md`, `Data-Model.md` section Logging entities. Read the existing tests for these files before
adding any - several of these modules are thinly covered rather than uncovered, so the work is to
find what the current tests do NOT pin, not to restate them.

## Scope note
Achievement/streak badges are deliberately NOT in scope here: they are covered by 447-tests-achievement-streak-boundaries. This task is PR detection only.

## Why this file
These tell a lifter they hit a personal record. A false positive is a lie about their training; a false negative silently withholds the thing the feature exists for.

## Goal
Cover the exact boundary of each badge and PR rule: equalling versus exceeding a previous best, warm-ups excluded, future-dated rows excluded, and ties resolved deterministically.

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
- Equalling a previous best is classified deterministically and documented either way.
- Warm-ups and future-dated sets never produce a PR.
- Every badge threshold is asserted at its value and one step either side.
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
Commit with message `P4: verify PR detection boundaries` and append a dated entry to `PROGRESS.md`
describing what changed and which gates passed.
