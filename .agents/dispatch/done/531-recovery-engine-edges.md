---
tier: codex
attempts: 0
commit_paths:
  - app/src/engines/recovery.test.ts
  - app/src/engines/recovery.ts
  - PROGRESS.md
---

# Task: Cover recovery engine edge arms

## Context
Read `AGENTS.md`. This gap comes from a fresh V8 coverage run on 2026-09-24 (2,125/2,125 tests; 84.3% branch arms overall). Line numbers may drift slightly; locate code by the quoted condition. Regenerate with `npm --prefix app run test:coverage` (reporting only, not a gate; never commit `app/coverage`).

## Goal
`engines/recovery.ts` misses 10 of 73 arms. Uncovered: a missing/0 `multiplier` falling back to 1 for ordinary and grouped parent sets; zero or absent weight; reps <= 0 contributing no fatigue; a segment with non-finite or zero weight; `baseCapacity`, `experienceMult` and `halfLifeHours` config misses using their defaults (1500, 1, 36); warm-up sets being skipped; and zero capacity yielding ratio 0. Use `Recovery-Model-Spec.md` worked examples where they apply, and keep assertions numeric.

## Constraints
- Use the project `spec-driven-build` skill. Test observable behavior through public entry points or the rendered component; do not export private helpers just to test them.
- Change production code only if a test exposes a real defect; if so, fix it minimally, update the relevant spec, and say so in `PROGRESS.md`.
- Mutation-check: temporarily break each newly covered arm and confirm at least one new test fails, then restore. Report which arms you checked.
- Do not duplicate cases an existing test already asserts; extend an existing describe block where one fits.

## Acceptance criteria
- Every listed arm is exercised by a test that asserts its outcome, not just executes it.
- Re-run coverage and state the before/after branch-arm count for the named function(s).

## Required gates (must all pass before commit)
```
npm --prefix app run lint
npm --prefix app run test -- --run --maxWorkers=2
npm --prefix app run build
git diff --check
```

## On success
Commit with message `P4: cover recovery engine edges` and append a dated `PROGRESS.md` entry with exact gate results and the before/after coverage count.

---
2026-09-24T19:55:16Z | completed by codex-a @ 89673f267
