---
tier: codex
attempts: 0
---

# Task: Expand unit tests for `app/src/engines/warmup.ts` (test-only)

## Context
Read `CLAUDE.md` first. This is a TEST-ONLY coverage task — the safest kind of change.
Target source (read it, do not change it): `app/src/engines/warmup.ts`.
Existing tests to extend: `app/src/engines/warmup.test.ts`.

## Goal
Add new `it(...)` unit-test cases to `app/src/engines/warmup.test.ts` that cover currently-untested
behavior of the EXPORTED functions in `app/src/engines/warmup.ts`. Focus areas:
- generateWarmupSets for a moderate working weight: the number of warm-up sets, weights ascending toward the working weight, and rounding to a loadable increment.
- A very light working weight edge case. Use the values in WARMUP_CONFIG; do not hardcode magic numbers the config already defines.

## Constraints (READ CAREFULLY — this is the whole point of the task)
- **Modify ONLY `app/src/engines/warmup.test.ts`.** Do NOT edit `app/src/engines/warmup.ts` or ANY other source
  file. When you finish, `git diff --name-only` must list exactly one file: `app/src/engines/warmup.test.ts`.
- Every test asserts the CURRENT behavior of the code. If a test you write fails, the code is
  correct and your expectation is wrong — fix your TEST, never the source.
- Match the existing test file's imports and style. Add no new dependencies. Test only exported
  functions, not private internals.

## Acceptance criteria
- Several new passing `it(...)` cases in `app/src/engines/warmup.test.ts`.
- `git diff --name-only` shows exactly `app/src/engines/warmup.test.ts` and nothing else.

## Required gate (must pass before you finish)
```
npm --prefix app run test -- warmup.ts --run
```
(The dispatcher runs the full test + build gate and commits your work — `npm run lint` is
environmentally unavailable here; do not block on it.)

## On success
Commit as `Tests: expand coverage for engines/warmup.ts` (the dispatcher will handle the commit if
the sandbox blocks it).

---
2026-07-05T03:55:37Z | completed by codex-a, committed on behalf @ 98af83f8a
