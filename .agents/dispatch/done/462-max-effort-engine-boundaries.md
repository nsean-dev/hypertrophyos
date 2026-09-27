---
tier: local
attempts: 0
commit_paths:
  - app/src/engines/maxEffort.ts
  - app/src/engines/maxEffort.test.ts
  - PROGRESS.md
---

# Task: Verify max-effort detection and prompting boundaries

## Context
Read `AGENTS.md` first. Relevant specs: `Strength-Scoring-Spec.md`, `Progression-Rules-Spec.md`. Read the existing tests for these files before
adding any - several of these modules are thinly covered rather than uncovered, so the work is to
find what the current tests do NOT pin, not to restate them.

## Why this file
238 source lines against 5 tests. This decides when the app asks a lifter to attempt a max, which is a request to load a bar heavily - calling it wrongly has physical consequences.

## Goal
Cover the exact thresholds that raise and suppress a prompt, expressed through the engine config rather than literals: recency of the last max attempt, required training history, and any readiness or deload condition that must suppress it.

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
- Every threshold is asserted at its value and one step either side.
- A prompt is never raised during a deload, nor without the required history.
- Boundaries derive from the engine config, so retuning moves the tests with it.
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
Commit with message `P4: verify max effort boundaries` and append a dated entry to `PROGRESS.md`
describing what changed and which gates passed.
