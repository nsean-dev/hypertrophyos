---
tier: codex
attempts: 0
---

# Task: Expand unit tests for `app/src/lib/date.ts` (test-only)

## Context
Read `CLAUDE.md` first. This is a TEST-ONLY coverage task — the safest kind of change.
Target source (read it, do not change it): `app/src/lib/date.ts`.
Existing tests to extend: `app/src/lib/date.test.ts`.

## Goal
Add new `it(...)` unit-test cases to `app/src/lib/date.test.ts` that cover currently-untested
behavior of the EXPORTED functions in `app/src/lib/date.ts`. Focus areas:
- dayKeyYMD: zero-pads single-digit month (0-based input -> 1-based output) and day; December (month 11 -> "12"); a two-digit day stays two digits.
- localDayKey: since it depends on the local timezone, do NOT hardcode a date. Instead assert that for a given ms, localDayKey(ms) equals dayKeyYMD(d.getFullYear(), d.getMonth(), d.getDate()) where d = new Date(ms), and that the output matches the /^\d{4}-\d{2}-\d{2}$/ format.

## Constraints (READ CAREFULLY — this is the whole point of the task)
- **Modify ONLY `app/src/lib/date.test.ts`.** Do NOT edit `app/src/lib/date.ts` or ANY other source
  file. When you finish, `git diff --name-only` must list exactly one file: `app/src/lib/date.test.ts`.
- Every test asserts the CURRENT behavior of the code. If a test you write fails, the code is
  correct and your expectation is wrong — fix your TEST, never the source.
- Match the existing test file's imports and style. Add no new dependencies. Test only exported
  functions, not private internals.

## Acceptance criteria
- Several new passing `it(...)` cases in `app/src/lib/date.test.ts`.
- `git diff --name-only` shows exactly `app/src/lib/date.test.ts` and nothing else.

## Required gate (must pass before you finish)
```
npm --prefix app run test -- date.ts --run
```
(The dispatcher runs the full test + build gate and commits your work — `npm run lint` is
environmentally unavailable here; do not block on it.)

## On success
Commit as `Tests: expand coverage for lib/date.ts` (the dispatcher will handle the commit if
the sandbox blocks it).

---
2026-07-04T19:32:21Z | no new commit produced x2 (ollama; log: failed/064-tests-date.md.log)

---
2026-07-04T23:37:32Z | completed by codex-a, committed on behalf @ 85311793f
