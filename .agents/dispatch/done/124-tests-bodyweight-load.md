---
tier: codex
attempts: 0
---

# Task: Expand unit tests for `app/src/lib/bodyweightLoad.ts` (test-only)

## Context
Read `CLAUDE.md` first. This is a TEST-ONLY coverage task — the safest kind of change.
Target source (read it, do not change it): `app/src/lib/bodyweightLoad.ts`.
Existing tests to extend: `app/src/lib/bodyweightLoad.test.ts`.

## Goal
Add new `it(...)` unit-test cases to `app/src/lib/bodyweightLoad.test.ts` covering currently-untested behavior of the
EXPORTED functions in `app/src/lib/bodyweightLoad.ts`. Focus areas:
- bodyweight-load fraction for unilateral vs bilateral
-  assisted (negative added) loads
-  weighted-bodyweight additions
-  zero/edge bodyweight
Focus on branches the existing test file does NOT already exercise. If you genuinely cannot find
new behavior to cover, add fewer cases rather than duplicating existing ones.

## Constraints (READ CAREFULLY — this is the whole point of the task)
- **Modify ONLY `app/src/lib/bodyweightLoad.test.ts`.** Do NOT edit `app/src/lib/bodyweightLoad.ts` or ANY other source file.
  When you finish, `git diff --name-only` must list exactly one file: `app/src/lib/bodyweightLoad.test.ts`.
- Every test asserts the CURRENT behavior of the code. If a test you write fails, the code is
  correct and your expectation is wrong — fix your TEST, never the source.
- Match the existing test file's imports and style. Add no new dependencies. Test only exported
  functions, not private internals. Do NOT use fake-IndexedDB or touch Dexie; test pure exports only.

## Acceptance criteria
- Several new passing `it(...)` cases in `app/src/lib/bodyweightLoad.test.ts`.
- `git diff --name-only` shows exactly `app/src/lib/bodyweightLoad.test.ts` and nothing else.

## Required gate (must pass before you finish)
```
npm --prefix app run test -- bodyweightLoad.test.ts --run
```
(The dispatcher runs the full test + build gate and commits your work — `npm run lint` is
environmentally unavailable here; do not block on it.)

## On success
Commit as `Tests: expand coverage for lib/bodyweightLoad.ts` (the dispatcher will handle the commit if the
sandbox blocks it).

## Completion
Satisfied by commit `55acd63e`.
