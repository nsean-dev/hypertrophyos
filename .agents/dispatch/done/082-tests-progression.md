---
tier: codex
attempts: 0
---

# Task: Expand unit tests for `app/src/engines/progression.ts` (test-only)

## Context
Read `CLAUDE.md` first. This is a TEST-ONLY coverage task — the safest kind of change.
Target source (read it, do not change it): `app/src/engines/progression.ts`.
Existing tests to extend: `app/src/engines/progression.test.ts`.

## Goal
Add new `it(...)` unit-test cases to `app/src/engines/progression.test.ts` covering currently-untested behavior of the
EXPORTED functions in `app/src/engines/progression.ts`. Focus areas:
- RIR-target rule: adjusting reps/weight when logged RIR is above vs below target, and equipment-rounding of the next prescription.
- No-op / stable output when data is insufficient.
Focus on branches the existing test file does NOT already exercise. If you genuinely cannot find
new behavior to cover, add fewer cases rather than duplicating existing ones.

## Constraints (READ CAREFULLY — this is the whole point of the task)
- **Modify ONLY `app/src/engines/progression.test.ts`.** Do NOT edit `app/src/engines/progression.ts` or ANY other source file.
  When you finish, `git diff --name-only` must list exactly one file: `app/src/engines/progression.test.ts`.
- Every test asserts the CURRENT behavior of the code. If a test you write fails, the code is
  correct and your expectation is wrong — fix your TEST, never the source.
- Match the existing test file's imports and style. Add no new dependencies. Test only exported
  functions, not private internals. Do NOT use fake-IndexedDB or touch Dexie; test pure exports only.

## Acceptance criteria
- Several new passing `it(...)` cases in `app/src/engines/progression.test.ts`.
- `git diff --name-only` shows exactly `app/src/engines/progression.test.ts` and nothing else.

## Required gate (must pass before you finish)
```
npm --prefix app run test -- progression.ts --run
```
(The dispatcher runs the full test + build gate and commits your work — `npm run lint` is
environmentally unavailable here; do not block on it.)

## On success
Commit as `Tests: expand coverage for engines/progression.ts` (the dispatcher will handle the commit if the
sandbox blocks it).

---
2026-07-05T04:31:12Z | completed by codex-a, committed on behalf @ e90a8c6d7
