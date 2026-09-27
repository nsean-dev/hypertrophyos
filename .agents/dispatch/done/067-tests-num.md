---
tier: codex
attempts: 0
---

# Task: Expand unit tests for `app/src/lib/num.ts` (test-only)

## Context
Read `CLAUDE.md` first. This is a TEST-ONLY coverage task — the safest kind of change.
Target source (read it, do not change it): `app/src/lib/num.ts`.
Existing tests to extend: `app/src/lib/num.test.ts`.

## Goal
Add new `it(...)` unit-test cases to `app/src/lib/num.test.ts` that cover currently-untested
behavior of the EXPORTED functions in `app/src/lib/num.ts`. Focus areas:
- parseFinite / parseNonNegative on: numeric strings, non-numeric strings, null, undefined, Infinity, NaN, and negative numbers.
- sanitizeFinite / sanitizeNonNegative return null for invalid input and the number for valid input.
- sanitizeMultiplier: default/clamp behavior. clamp: value below the min, above the max, exactly at each bound.

## Constraints (READ CAREFULLY — this is the whole point of the task)
- **Modify ONLY `app/src/lib/num.test.ts`.** Do NOT edit `app/src/lib/num.ts` or ANY other source
  file. When you finish, `git diff --name-only` must list exactly one file: `app/src/lib/num.test.ts`.
- Every test asserts the CURRENT behavior of the code. If a test you write fails, the code is
  correct and your expectation is wrong — fix your TEST, never the source.
- Match the existing test file's imports and style. Add no new dependencies. Test only exported
  functions, not private internals.

## Acceptance criteria
- Several new passing `it(...)` cases in `app/src/lib/num.test.ts`.
- `git diff --name-only` shows exactly `app/src/lib/num.test.ts` and nothing else.

## Required gate (must pass before you finish)
```
npm --prefix app run test -- num.ts --run
```
(The dispatcher runs the full test + build gate and commits your work — `npm run lint` is
environmentally unavailable here; do not block on it.)

## On success
Commit as `Tests: expand coverage for lib/num.ts` (the dispatcher will handle the commit if
the sandbox blocks it).

---
2026-07-04T23:42:30Z | completed by codex-a, committed on behalf @ 59e03e626
