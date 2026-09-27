---
tier: codex
attempts: 0
---

# Task: Expand unit tests for `app/src/engines/injury.ts` (test-only)

## Context
Read `CLAUDE.md` first. This is a TEST-ONLY coverage task — the safest kind of change.
Target source (read it, do not change it): `app/src/engines/injury.ts`.
Existing tests to extend: `app/src/engines/injury.test.ts`.

## Goal
Add new `it(...)` unit-test cases to `app/src/engines/injury.test.ts` covering currently-untested behavior of the
EXPORTED functions in `app/src/engines/injury.ts`. Focus areas:
- contraindicated-exercise exclusion per injury
-  safe-substitute selection
-  multiple simultaneous injuries
-  empty/no-injury passthrough
Focus on branches the existing test file does NOT already exercise. If you genuinely cannot find
new behavior to cover, add fewer cases rather than duplicating existing ones.

## Constraints (READ CAREFULLY — this is the whole point of the task)
- **Modify ONLY `app/src/engines/injury.test.ts`.** Do NOT edit `app/src/engines/injury.ts` or ANY other source file.
  When you finish, `git diff --name-only` must list exactly one file: `app/src/engines/injury.test.ts`.
- Every test asserts the CURRENT behavior of the code. If a test you write fails, the code is
  correct and your expectation is wrong — fix your TEST, never the source.
- Match the existing test file's imports and style. Add no new dependencies. Test only exported
  functions, not private internals. Do NOT use fake-IndexedDB or touch Dexie; test pure exports only.

## Acceptance criteria
- Several new passing `it(...)` cases in `app/src/engines/injury.test.ts`.
- `git diff --name-only` shows exactly `app/src/engines/injury.test.ts` and nothing else.

## Required gate (must pass before you finish)
```
npm --prefix app run test -- injury.test.ts --run
```
(The dispatcher runs the full test + build gate and commits your work — `npm run lint` is
environmentally unavailable here; do not block on it.)

## On success
Commit as `Tests: expand coverage for engines/injury.ts` (the dispatcher will handle the commit if the
sandbox blocks it).

---
2026-07-27T12:12:59Z | commit-on-behalf failed x2 (log: failed/119-tests-injury.md.log)

---
2026-07-28T01:04:58Z | completed by codex-a @ b9be360e3
