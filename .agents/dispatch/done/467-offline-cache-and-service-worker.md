---
tier: local
attempts: 0
commit_paths:
  - app/src/ui/serviceWorker.ts
  - app/src/ui/serviceWorker.test.ts
  - app/src/lib/offlineImages.ts
  - app/src/lib/offlineImages.test.ts
  - PROGRESS.md
---

# Task: Verify offline caching behaviour and its failure paths

## Context
Read `AGENTS.md` first. Relevant specs: `Free-First-Launch-Plan.md` section Phase A, `Technical-Design-Document.md` section 2. Read the existing tests for these files before
adding any - several of these modules are thinly covered rather than uncovered, so the work is to
find what the current tests do NOT pin, not to restate them.

## Why this file
The app promises offline use. These modules decide what is available with no network, and a silent caching failure is discovered in a gym with no signal.

## Goal
Cover registration and update flow, a partial cache write, a rejected quota, and an unsupported browser - each producing a distinguishable outcome rather than a generic failure. Prove no caching path can delete or overwrite local source data.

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
- Partial, rejected and unsupported outcomes are distinguishable from success.
- No caching failure touches IndexedDB source rows.
- Browser APIs are treated as optional throughout.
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
Commit with message `P4: verify offline caching behaviour` and append a dated entry to `PROGRESS.md`
describing what changed and which gates passed.
