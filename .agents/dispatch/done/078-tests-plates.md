---
tier: codex
attempts: 0
---

# Task: Expand unit tests for `app/src/lib/plates.ts` (test-only)

## Context
Read `CLAUDE.md` first. This is a TEST-ONLY coverage task — the safest kind of change.
Target source (read it, do not change it): `app/src/lib/plates.ts`.
Existing tests to extend: `app/src/lib/plates.test.ts`.

## Goal
Add new `it(...)` unit-test cases to `app/src/lib/plates.test.ts` covering currently-untested behavior of the
EXPORTED functions in `app/src/lib/plates.ts`. Focus areas:
- Closest loadable weight for a given bar + plate inventory, and the per-side plate breakdown.
- Rounding direction and weights below the empty bar / not loadable with the given plates.
Focus on branches the existing test file does NOT already exercise. If you genuinely cannot find
new behavior to cover, add fewer cases rather than duplicating existing ones.

## Constraints (READ CAREFULLY — this is the whole point of the task)
- **Modify ONLY `app/src/lib/plates.test.ts`.** Do NOT edit `app/src/lib/plates.ts` or ANY other source file.
  When you finish, `git diff --name-only` must list exactly one file: `app/src/lib/plates.test.ts`.
- Every test asserts the CURRENT behavior of the code. If a test you write fails, the code is
  correct and your expectation is wrong — fix your TEST, never the source.
- Match the existing test file's imports and style. Add no new dependencies. Test only exported
  functions, not private internals. Do NOT use fake-IndexedDB or touch Dexie; test pure exports only.

## Acceptance criteria
- Several new passing `it(...)` cases in `app/src/lib/plates.test.ts`.
- `git diff --name-only` shows exactly `app/src/lib/plates.test.ts` and nothing else.

## Required gate (must pass before you finish)
```
npm --prefix app run test -- plates.ts --run
```
(The dispatcher runs the full test + build gate and commits your work — `npm run lint` is
environmentally unavailable here; do not block on it.)

## On success
Commit as `Tests: expand coverage for lib/plates.ts` (the dispatcher will handle the commit if the
sandbox blocks it).

---
2026-07-05T04:15:55Z | completed by codex-a, committed on behalf @ 01a174548
