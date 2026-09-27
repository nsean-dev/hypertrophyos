---
tier: local
attempts: 0
commit_paths:
  - app/src/features/library/Library.tsx
  - app/src/features/library/Library.test.tsx
  - PROGRESS.md
---

# Task: Verify exercise library search, filtering and their empty states

## Context
Read `AGENTS.md` first. Read the existing tests before adding any. Find what they do NOT pin. If a
guarantee belongs to an engine or a producer and is already covered there, say so and cover only
what this file decides - several tasks in this series were correctly closed that way, and that is a
good outcome rather than a failure.

**Do not rank targets by test count alone.** `contentBackfill.test.ts` looks thin at 6 tests but
those 6 loop over all 199 shipped rules; it is densely covered. Read before judging.

## Why this exists
591 source lines against 12 tests. This is how the lifter finds an exercise to add, so a
filter that silently excludes something makes that exercise effectively not exist.

## Goal
Cover search matching (case, partial words, alias hits), each filter dimension and their
combination, and the two different empty states - nothing matched the search, versus nothing
exists in that category. Those must not look the same, unlike `Log.tsx` which genuinely has
no filter at all.

## Constraints
- Do not violate the Core invariants in `AGENTS.md`. Weights are stored in kg: a displayed weight
  must be CONVERTED, never relabelled, and if an `aria-label` replaces a visible label it must carry
  the unit too. Both were live bugs found on 2026-09-07.
- Modify only the declared `commit_paths`. If the right fix reaches beyond them, do what task 484
  did: revert it, and queue a follow-up task that declares the files it needs.
- Do not add defensive code for an input the app cannot produce - verify reachability first.
- **Break each new guard and confirm it fails.** If a mutation reddens nothing, diagnose which layer
  actually holds before rewriting the test.
- `npm run test` does not typecheck. The build gate runs `tsc -b` and has caught four real errors in
  this series that vitest passed.
- Logic hidden inside a `useLiveQuery` callback is invisible to tests that mock the hook's return
  value. If that is where the behaviour lives, drive the callback directly (see `Log.test.tsx`).

## Acceptance criteria
- A search that matched nothing is distinguishable from an empty category.
- Filters combine rather than override one another.
- Custom exercises are findable by the same means as bundled ones.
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
Commit with message `P4: verify library search and filtering` and append a dated entry to `PROGRESS.md`.
