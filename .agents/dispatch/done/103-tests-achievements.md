---
tier: codex
attempts: 1
---

# Task: Expand unit tests for `app/src/engines/achievements.ts` (test-only, deeper coverage)

## Context
Read `CLAUDE.md` first. This is a TEST-ONLY coverage task — the safest kind of change.
Target source (read it, do not change it): `app/src/engines/achievements.ts`.
Existing tests to extend: `app/src/engines/achievements.test.ts`.

## Goal
Add new `it(...)` cases to `app/src/engines/achievements.test.ts` covering behavior NOT already exercised. Focus areas:
- multiple achievements unlocked in one session, streak reset after a gap, and first-vs-repeat handling.
This module already has tests — read them first and cover only branches they miss. If you cannot
find genuinely new behavior, add a couple of edge cases rather than duplicating existing ones.

## Constraints (READ CAREFULLY — this is the whole point of the task)
- **Modify ONLY `app/src/engines/achievements.test.ts`.** Do NOT edit `app/src/engines/achievements.ts` or ANY other source file. When you
  finish, `git diff --name-only` must list exactly one file: `app/src/engines/achievements.test.ts`.
- Every test asserts the CURRENT behavior of the code. If a test you write fails, the code is
  correct and your expectation is wrong — fix your TEST, never the source.
- Match the existing test file's imports and style. Add no new dependencies. Test only exported
  functions, not private internals. Do NOT use fake-IndexedDB or touch Dexie; test pure exports only.

## Acceptance criteria
- Several new passing `it(...)` cases in `app/src/engines/achievements.test.ts`.
- `git diff --name-only` shows exactly `app/src/engines/achievements.test.ts` and nothing else.

## Required gate (must pass before you finish)
```
npm --prefix app run test -- achievements.test.ts --run
```
(The dispatcher runs the full test + build gate and commits your work — `npm run lint` is
environmentally unavailable here; do not block on it.)

## On success
Commit as `Tests: expand coverage for engines/achievements.ts` (the dispatcher will handle the commit if the
sandbox blocks it).

---

---
2026-07-26T11:46:25Z | completed by codex-b, committed on behalf @ db3576be0
