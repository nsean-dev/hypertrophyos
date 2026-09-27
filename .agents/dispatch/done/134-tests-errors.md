---
tier: codex
attempts: 0
---

# Task: Add unit tests for `app/src/ui/errors.ts` (new test file, test-only)

## Context
Read `CLAUDE.md` first. This is a TEST-ONLY task — the safest kind of change.
Target source (read it, do not change it): `app/src/ui/errors.ts`.
There is currently NO test file for this module. You will CREATE `app/src/ui/errors.test.ts`.

## Goal
Create `app/src/ui/errors.test.ts` with unit tests covering the EXPORTED members of `app/src/ui/errors.ts`. Focus areas:
- `reportError` with Error instances, non-Error throwables (string/object/undefined), and optional context
- `subscribeError` listener notification, multiple listeners, and that the returned unsubscribe function stops delivery
- `surface` resolving a fulfilled promise through unchanged and swallowing a rejection while reporting it

## Constraints (READ CAREFULLY — this is the whole point of the task)
- **Create/modify ONLY `app/src/ui/errors.test.ts`.** Do NOT edit `app/src/ui/errors.ts` or ANY other source file.
  When you finish, `git status --porcelain` must show exactly one new file: `app/src/ui/errors.test.ts`.
- Every test asserts the CURRENT behavior of the code. If a test you write fails, the code is
  correct and your expectation is wrong — fix your TEST, never the source.
- Match the import/style conventions of a nearby pure test file (e.g. `app/src/ui/interfaceModes.test.ts`).
  Add no new dependencies. Test only exported members, not private internals. Do NOT use
  fake-IndexedDB or touch Dexie; test pure exports only.

## Acceptance criteria
- A new `app/src/ui/errors.test.ts` with several passing `it(...)` cases.
- `git status --porcelain` shows exactly `app/src/ui/errors.test.ts` and nothing else.

## Required gate (must pass before you finish)
```
npm --prefix app run test -- errors.test.ts --run
```
(The dispatcher runs the full test + build gate and commits your work — `npm run lint` is
environmentally unavailable here; do not block on it.)

## On success
Commit as `Tests: add coverage for ui/errors.ts` (the dispatcher will handle the commit if the
sandbox blocks it).

---
2026-07-28T12:45:41Z | completed by codex-b, committed on behalf @ 3c6dbfe65
