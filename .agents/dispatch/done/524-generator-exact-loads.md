---
tier: codex
attempts: 0
commit_paths:
  - app/src/engines/generator.test.ts
  - app/src/engines/generator.ts
  - PROGRESS.md
---

# Task: Cover generator exact-load inventories (exactLoadsForExercise)

## Context
Read `AGENTS.md` and the 2026-09-23 "V8 coverage and branch-gap report" entry in `PROGRESS.md`, which ranked this gap. Regenerate numbers with `npm --prefix app run test:coverage` (reporting only, not a gate; do not commit `app/coverage`).

## Goal
Branch gap: `engines/generator.ts` `exactLoadsForExercise` (4/8 arms). Cover kettlebell, cable, and machine inventories plus the empty-inventory fallback, asserting the loads the generator may prescribe. Read `Machine-Inventory-Spec.md` for station precedence.

## Constraints
- Use the project `spec-driven-build` skill. Test observable behavior through the public entry point named above; do not export private helpers just to test them.
- Change production code only if a test exposes a real defect; if so, fix it minimally, update the relevant spec, and say so in `PROGRESS.md`.
- Mutation-check: temporarily break each newly covered arm and confirm at least one new test fails, then restore. Report which arms you checked.

## Acceptance criteria
- Every listed arm is exercised by a test that asserts its outcome, not just executes it.
- Re-run coverage and state the before/after branch-arm count for the named function.

## Required gates (must all pass before commit)
```
npm --prefix app run lint
npm --prefix app run test -- --run --maxWorkers=2
npm --prefix app run build
git diff --check
```

## On success
Commit with message `P4: cover generator exact-load inventories` and append a dated `PROGRESS.md` entry with exact gate results and the before/after coverage count.

---
2026-09-23 | reconciled from primary commit 458a4a0 after verified focused/full gates.
