---
tier: codex
attempts: 0
commit_paths:
  - app/src/db/operations.test.ts
  - app/src/db/operations.ts
  - PROGRESS.md
---

# Task: Cover backup set normalization (normalizeBackupSet)

## Context
Read `AGENTS.md` and the 2026-09-23 "V8 coverage and branch-gap report" entry in `PROGRESS.md`, which ranked this gap. Regenerate numbers with `npm --prefix app run test:coverage` (reporting only, not a gate; do not commit `app/coverage`).

## Goal
Branch gap: `normalizeBackupSet` (5/10 arms). Through `normalizeHypertrophyOSBackup`, cover timed/activity set rows (duration set, reps/weight/partial/RIR cleared), a missing or null multiplier defaulting to 1, and absent optional fields (note, side, partialReps, rir, hitFailure) receiving their documented defaults, alongside the existing strength-row case.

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
Commit with message `P4: cover backup set normalization` and append a dated `PROGRESS.md` entry with exact gate results and the before/after coverage count.

---
2026-09-23 | reconciled from primary commit 9214c2b after verified focused/full gates.
