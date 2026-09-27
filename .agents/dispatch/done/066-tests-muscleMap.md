---
tier: codex
attempts: 0
---

# Task: Expand unit tests for `app/src/lib/muscleMap.ts` (test-only)

## Context
Read `CLAUDE.md` first. This is a TEST-ONLY coverage task — the safest kind of change.
Target source (read it, do not change it): `app/src/lib/muscleMap.ts`.
Existing tests to extend: `app/src/lib/muscleMap.test.ts`.

## Goal
Add new `it(...)` unit-test cases to `app/src/lib/muscleMap.test.ts` that cover currently-untested
behavior of the EXPORTED functions in `app/src/lib/muscleMap.ts`. Focus areas:
- canonicalMuscleId for EVERY raw label the dataset uses: chest, shoulders, triceps, biceps, lats, middle back, lower back, traps, neck, forearms, quadriceps, hamstrings, glutes, calves, adductors, abductors, abdominals -> each returns the correct group id.
- An unknown label returns null; matching is case-insensitive and trims surrounding whitespace.
- muscleGroupById: a valid id returns the group; an out-of-range id returns undefined. muscleName: known id returns the name; unknown id returns "Unknown".

## Constraints (READ CAREFULLY — this is the whole point of the task)
- **Modify ONLY `app/src/lib/muscleMap.test.ts`.** Do NOT edit `app/src/lib/muscleMap.ts` or ANY other source
  file. When you finish, `git diff --name-only` must list exactly one file: `app/src/lib/muscleMap.test.ts`.
- Every test asserts the CURRENT behavior of the code. If a test you write fails, the code is
  correct and your expectation is wrong — fix your TEST, never the source.
- Match the existing test file's imports and style. Add no new dependencies. Test only exported
  functions, not private internals.

## Acceptance criteria
- Several new passing `it(...)` cases in `app/src/lib/muscleMap.test.ts`.
- `git diff --name-only` shows exactly `app/src/lib/muscleMap.test.ts` and nothing else.

## Required gate (must pass before you finish)
```
npm --prefix app run test -- muscleMap.ts --run
```
(The dispatcher runs the full test + build gate and commits your work — `npm run lint` is
environmentally unavailable here; do not block on it.)

## On success
Commit as `Tests: expand coverage for lib/muscleMap.ts` (the dispatcher will handle the commit if
the sandbox blocks it).

---
2026-07-04T23:39:57Z | completed by codex-a, committed on behalf @ eea29f1b9
