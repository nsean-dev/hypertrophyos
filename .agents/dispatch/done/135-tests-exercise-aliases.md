---
tier: codex
attempts: 1
---

# Task: Add unit tests for `app/src/db/exerciseAliases.ts` (new test file, test-only)

## Context
Read `CLAUDE.md` first. This is a TEST-ONLY task — the safest kind of change.
Target source (read it, do not change it): `app/src/db/exerciseAliases.ts`.
There is currently NO test file for this module. You will CREATE `app/src/db/exerciseAliases.test.ts`.

## Goal
Create `app/src/db/exerciseAliases.test.ts` with unit tests covering the EXPORTED members of `app/src/db/exerciseAliases.ts`. Focus areas:
- EXERCISE_ALIASES data integrity: every value is a non-empty canonical name and every key is unique
- keys/values are normalized consistently (no stray whitespace, no self-referential alias where key === value)
- no alias value points at another alias key (single-hop resolution)
- spot-check a few known alias pairs resolve as expected

## Constraints (READ CAREFULLY — this is the whole point of the task)
- **Create/modify ONLY `app/src/db/exerciseAliases.test.ts`.** Do NOT edit `app/src/db/exerciseAliases.ts` or ANY other source file.
  When you finish, `git status --porcelain` must show exactly one new file: `app/src/db/exerciseAliases.test.ts`.
- Every test asserts the CURRENT behavior of the code. If a test you write fails, the code is
  correct and your expectation is wrong — fix your TEST, never the source.
- Match the import/style conventions of a nearby pure test file (e.g. `app/src/ui/interfaceModes.test.ts`).
  Add no new dependencies. Test only exported members, not private internals. Do NOT use
  fake-IndexedDB or touch Dexie; test pure exports only.

## Acceptance criteria
- A new `app/src/db/exerciseAliases.test.ts` with several passing `it(...)` cases.
- `git status --porcelain` shows exactly `app/src/db/exerciseAliases.test.ts` and nothing else.

## Required gate (must pass before you finish)
```
npm --prefix app run test -- exerciseAliases.test.ts --run
```
(The dispatcher runs the full test + build gate and commits your work — `npm run lint` is
environmentally unavailable here; do not block on it.)

## On success
Commit as `Tests: add coverage for db/exerciseAliases.ts` (the dispatcher will handle the commit if the
sandbox blocks it).

---
2026-07-28T13:09:16Z | completed by codex-b @ 3a25cb9b3
