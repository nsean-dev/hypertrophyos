---
tier: codex
attempts: 0
---

# Task: Expand unit tests for `app/src/engines/achievements.ts` (test-only)

## Context
Read `CLAUDE.md` first. This is a TEST-ONLY coverage task — the safest kind of change.
Target source (read it, do not change it): `app/src/engines/achievements.ts`.
Existing tests to extend: `app/src/engines/achievements.test.ts`.

## Goal
Add new `it(...)` unit-test cases to `app/src/engines/achievements.test.ts` that cover currently-untested
behavior of the EXPORTED functions in `app/src/engines/achievements.ts`. Focus areas:
- computeAchievements with empty input yields no achievements.
- Inputs crafted to trigger each achievement, and a boundary case just below vs exactly at a threshold. Read the file for the exact thresholds in the config.

## Constraints (READ CAREFULLY — this is the whole point of the task)
- **Modify ONLY `app/src/engines/achievements.test.ts`.** Do NOT edit `app/src/engines/achievements.ts` or ANY other source
  file. When you finish, `git diff --name-only` must list exactly one file: `app/src/engines/achievements.test.ts`.
- Every test asserts the CURRENT behavior of the code. If a test you write fails, the code is
  correct and your expectation is wrong — fix your TEST, never the source.
- Match the existing test file's imports and style. Add no new dependencies. Test only exported
  functions, not private internals.

## Acceptance criteria
- Several new passing `it(...)` cases in `app/src/engines/achievements.test.ts`.
- `git diff --name-only` shows exactly `app/src/engines/achievements.test.ts` and nothing else.

## Required gate (must pass before you finish)
```
npm --prefix app run test -- achievements.ts --run
```
(The dispatcher runs the full test + build gate and commits your work — `npm run lint` is
environmentally unavailable here; do not block on it.)

## On success
Commit as `Tests: expand coverage for engines/achievements.ts` (the dispatcher will handle the commit if
the sandbox blocks it).

---
2026-07-05T03:45:52Z | completed by codex-a, committed on behalf @ bd00f5abc
