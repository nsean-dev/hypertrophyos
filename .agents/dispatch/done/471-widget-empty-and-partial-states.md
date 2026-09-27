---
tier: local
attempts: 0
commit_paths:
  - app/src/ui/widgets/VolumeMixWidget.tsx
  - app/src/ui/widgets/VolumeMixWidget.test.tsx
  - app/src/ui/widgets/TopExercisesWidget.tsx
  - app/src/ui/widgets/TopExercisesWidget.test.tsx
  - app/src/ui/widgets/RecentPRsWidget.tsx
  - app/src/ui/widgets/RecentPRsWidget.test.tsx
  - PROGRESS.md
---

# Task: Verify dashboard widget empty, partial and unresolved states

## Context
Read `AGENTS.md` first. Relevant specs: `Technical-Design-Document.md` section 2, `Data-Model.md`. Read the existing tests for these files before
adding any - several of these modules are thinly covered rather than uncovered, so the work is to
find what the current tests do NOT pin, not to restate them.

## Why this file
Three widgets with 2-3 tests each, all rendering on the first screen a user sees. On a new install every one of them is in its empty state, which makes that the most-seen rendering in the app and the least tested.

## Goal
Cover unresolved, empty, single-row and truncated-list states for each widget, and prove an empty state is distinguishable from a loading state rather than both rendering as blank.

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
- Loading, empty and populated are three distinguishable renderings, not two.
- A truncated list says it is truncated rather than silently dropping rows.
- No widget throws on a row whose exercise metadata is missing.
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
Commit with message `P4: verify widget empty and partial states` and append a dated entry to `PROGRESS.md`
describing what changed and which gates passed.

---
2026-09-23T06:14:59Z | completed by codex-a @ 0ad879d23
