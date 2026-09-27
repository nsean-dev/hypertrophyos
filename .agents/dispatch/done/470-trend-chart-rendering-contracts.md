---
tier: local
attempts: 0
commit_paths:
  - app/src/ui/TrendChart.tsx
  - app/src/ui/TrendChart.test.tsx
  - app/src/ui/Sparkline.tsx
  - app/src/ui/Sparkline.test.tsx
  - PROGRESS.md
---

# Task: Verify chart rendering with degenerate series

## Context
Read `AGENTS.md` first. Relevant specs: `Technical-Design-Document.md` section 2. Read the existing tests for these files before
adding any - several of these modules are thinly covered rather than uncovered, so the work is to
find what the current tests do NOT pin, not to restate them.

## Why this file
Charts are drawn from user data, so they meet whatever the data does: a single point, a flat line, one large outlier, or nothing at all. A divide-by-zero in a range calculation renders as an invisible or NaN-pathed chart rather than as an error.

## Goal
Cover an empty series, a single point, an all-equal series (zero range), a series containing negative values, and a large outlier - asserting the emitted geometry stays finite and inside the viewBox in every case.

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
- No emitted path coordinate is NaN or Infinity for any series shape.
- A zero-range series renders a flat line rather than dividing by zero.
- An empty series renders an explicit empty state, not an empty chart frame.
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
Commit with message `P4: verify chart rendering contracts` and append a dated entry to `PROGRESS.md`
describing what changed and which gates passed.
