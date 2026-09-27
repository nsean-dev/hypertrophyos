---
tier: codex
attempts: 0
---

# Task: Expand unit tests for `app/src/engines/calories.ts` (test-only)

## Context
Read `CLAUDE.md` first. This is a TEST-ONLY coverage task — the safest kind of change.
Target source (read it, do not change it): `app/src/engines/calories.ts`.
Existing tests to extend: `app/src/engines/calories.test.ts`.

## Goal
Add new `it(...)` unit-test cases to `app/src/engines/calories.test.ts` that cover currently-untested
behavior of the EXPORTED functions in `app/src/engines/calories.ts`. Focus areas:
- estimateDurationMin and estimateCalories for a strength session vs a cardio one, and for zero sets.
- A worked value using the constants in CALORIES_CONFIG.

## Constraints (READ CAREFULLY — this is the whole point of the task)
- **Modify ONLY `app/src/engines/calories.test.ts`.** Do NOT edit `app/src/engines/calories.ts` or ANY other source
  file. When you finish, `git diff --name-only` must list exactly one file: `app/src/engines/calories.test.ts`.
- Every test asserts the CURRENT behavior of the code. If a test you write fails, the code is
  correct and your expectation is wrong — fix your TEST, never the source.
- Match the existing test file's imports and style. Add no new dependencies. Test only exported
  functions, not private internals.

## Acceptance criteria
- Several new passing `it(...)` cases in `app/src/engines/calories.test.ts`.
- `git diff --name-only` shows exactly `app/src/engines/calories.test.ts` and nothing else.

## Required gate (must pass before you finish)
```
npm --prefix app run test -- calories.ts --run
```
(The dispatcher runs the full test + build gate and commits your work — `npm run lint` is
environmentally unavailable here; do not block on it.)

## On success
Commit as `Tests: expand coverage for engines/calories.ts` (the dispatcher will handle the commit if
the sandbox blocks it).

---
2026-07-05T03:48:45Z | completed by codex-a, committed on behalf @ 4fada853f
