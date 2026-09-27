---
tier: local
attempts: 0
commit_paths:
  - app/src/ui/hooks.ts
  - app/src/ui/hooks.test.ts
  - PROGRESS.md
---

# Task: Verify the shared data hooks every screen reads through

## Context
Read `AGENTS.md` first. Relevant specs: `Data-Model.md`, `Technical-Design-Document.md` section 2. Read the existing tests for these files before
adding any - several of these modules are thinly covered rather than uncovered, so the work is to
find what the current tests do NOT pin, not to restate them.

## Why this file
276 source lines against 3 tests. Every screen reads its data through these hooks, so an undefined-versus-empty confusion here surfaces as a wrong empty state on several screens at once.

## Goal
Cover the three states each hook can be in - unresolved, resolved-empty, resolved-with-rows - and prove they are distinguishable, since undefined (still loading) and [] (nothing there) drive different UI. Cover the as-of/time-window arguments and that no hook returns rows dated after its as-of instant.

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
- Unresolved is distinguishable from resolved-empty for every exported hook.
- No hook returns a future-dated row for a given as-of.
- A dependency change re-runs the query rather than serving a stale result.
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
Commit with message `P4: verify shared data hook contracts` and append a dated entry to `PROGRESS.md`
describing what changed and which gates passed.

---
2026-09-23T04:58:16Z | completed by codex-a @ 50b3b71f4
