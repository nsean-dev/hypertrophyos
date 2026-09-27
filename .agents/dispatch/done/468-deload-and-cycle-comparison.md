---
tier: local
attempts: 0
commit_paths:
  - app/src/engines/programDeload.ts
  - app/src/engines/programDeload.test.ts
  - app/src/lib/programCycleComparison.ts
  - app/src/lib/programCycleComparison.test.ts
  - PROGRESS.md
---

# Task: Verify deload scheduling and cycle-over-cycle comparison

## Context
Read `AGENTS.md` first. Relevant specs: `Programs-Spec.md`, `Progression-Rules-Spec.md`. Read the existing tests for these files before
adding any - several of these modules are thinly covered rather than uncovered, so the work is to
find what the current tests do NOT pin, not to restate them.

## Why this file
Deload decides when the app tells a lifter to back off; the comparison is what they use to judge whether a training block worked. Both are pinned by examples rather than boundaries.

## Goal
Cover the deload trigger at, one before and one after its threshold, expressed through config; and cycle comparison with unequal cycle lengths, a missing prior cycle, and an in-progress current cycle.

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
- Deload boundaries derive from config, not literals.
- A missing prior cycle yields an explicit no-comparison state, never a zero.
- An in-progress cycle is never compared as though it were complete.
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
Commit with message `P4: verify deload and cycle comparison` and append a dated entry to `PROGRESS.md`
describing what changed and which gates passed.
