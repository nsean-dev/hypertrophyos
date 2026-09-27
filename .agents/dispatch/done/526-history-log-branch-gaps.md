---
tier: codex
attempts: 0
commit_paths:
  - app/src/features/history/Log.test.tsx
  - app/src/features/history/Log.tsx
  - PROGRESS.md
---

# Task: Cover the remaining history Log branch gaps (Log.tsx)

## Context
Read `AGENTS.md` and the 2026-09-23 "V8 coverage and branch-gap report" entry in `PROGRESS.md`,
which ranked this gap P2: `features/history/Log.tsx:56-113,247-271` at **32/45** branch arms. Every
other gap in that report now has a landed commit. Regenerate numbers with
`npm --prefix app run test:coverage` (reporting only, not a gate; do not commit `app/coverage`).
Task 485 already covers Log's single empty state; do not duplicate it.

## Goal
Exercise the uncovered arms through the rendered `Log` screen: missing calendar/day map buckets,
the past-workout duplicate-save guard (a second submit while the first is pending must not create
a second workout), empty history, and the capped-list, date, and calorie display alternatives.

## Constraints
- Use the project `spec-driven-build` skill. Test observable behavior through the rendered screen;
  do not export private helpers just to test them.
- Change production code only if a test exposes a real defect; if so, fix it minimally, update the
  relevant spec, and say so in `PROGRESS.md`.
- Mutation-check: temporarily break each newly covered arm and confirm at least one new test fails,
  then restore. Report which arms you checked.

## Acceptance criteria
- Every listed arm is exercised by a test that asserts its outcome, not just executes it.
- Re-run coverage and state the before/after branch-arm count for `Log.tsx`.

## Required gates (must all pass before commit)
```
npm --prefix app run lint
npm --prefix app run test -- --run --maxWorkers=2
npm --prefix app run build
git diff --check
```

## On success
Commit with message `P4: cover history log branch gaps` and append a dated `PROGRESS.md` entry with
exact gate results and the before/after coverage count.

---
2026-09-24T13:31:42Z | completed by codex-a @ 5bf63cd9c
