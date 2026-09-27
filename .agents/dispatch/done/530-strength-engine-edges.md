---
tier: codex
attempts: 0
commit_paths:
  - app/src/engines/strength.test.ts
  - app/src/engines/strength.ts
  - PROGRESS.md
---

# Task: Cover strength engine edge arms (computeStrength and helpers)

## Context
Read `AGENTS.md`. This gap comes from a fresh V8 coverage run on 2026-09-24 (2,125/2,125 tests; 84.3% branch arms overall). Line numbers may drift slightly; locate code by the quoted condition. Regenerate with `npm --prefix app run test:coverage` (reporting only, not a gate; never commit `app/coverage`).

## Goal
`engines/strength.ts` misses 15 of 103 arms. Uncovered: non-positive `halfLifeDays` returning 0; non-finite or non-positive est-1RM or reps returning 0; a missing/0 `multiplier` falling back to 1 (two sites); sets whose exercise id is unresolved; zero est-1RM being skipped; bodyweight 0 vs positive; an exercise lookup miss; `refRatio` and `regionWeight` config misses using their defaults (1 and 0.5); a series window where `hi <= lo`; a null/zero series value being omitted; per-muscle and per-exercise series lookups that return no score; and the equal-id tie-break in set sorting. Use `Strength-Scoring-Spec.md` worked examples as fixtures where they apply.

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
Commit with message `P4: cover strength engine edges` and append a dated `PROGRESS.md` entry with exact gate results and the before/after coverage count.

---
2026-09-24T18:48:51Z | completed by codex-a @ 5c1335188
