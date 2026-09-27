---
tier: codex
attempts: 0
---

# Task: Deepen unit tests for `app/src/db/db.ts` (test-only)

## Context
Read `CLAUDE.md` first. This is a TEST-ONLY task - the safest kind of change.
Target (read it, do NOT change it): `app/src/db/db.ts`.
Test file: `app/src/db/db.test.ts` - ADD new cases to the existing file.

This is a pure module, not a component: test the exported functions directly in the default
`node` environment (no jsdom directive unless it touches the DOM). Mock any Dexie/db import at the
module boundary with `vi.mock(...)`; never open a real database. For a hook, use
`renderHook` from `@testing-library/react` with the `// @vitest-environment jsdom` directive.

## Goal
Coverage is thin relative to this module's size. Add cases covering:
- the early version upgrades: a row written at an older shape is readable after the documented upgrade

**Before writing anything, read the existing test file (if any) and list what is already covered.**
Add only cases that exercise NEW behavior. Assert what a USER observes: rendered text, roles,
enabled/disabled state, and which callbacks fire with which arguments. Prefer `getByRole` /
`getByText` over test ids. If you genuinely cannot find uncovered behavior in the area above, write
fewer cases rather than restating existing ones - and say so at the end of your summary.

## Constraints (READ CAREFULLY - this is the whole point of the task)
- **Create/modify ONLY `app/src/db/db.test.ts`.** Do NOT edit `app/src/db/db.ts` or ANY other source file.
  When you finish, `git diff --name-only` must list exactly one file: `app/src/db/db.test.ts`.
- Every test asserts the CURRENT behavior. If a test fails, the source is right and your
  expectation is wrong - fix your TEST, never the source.
- If the target genuinely cannot be exercised without editing source, STOP and write what blocked
  you into this task file instead of changing the source.
- Add no new dependencies. A handful of meaningful cases beats twenty shallow ones.

## Acceptance criteria
- New passing `it(...)` cases in `app/src/db/db.test.ts`.
- `git diff --name-only` shows exactly `app/src/db/db.test.ts` and nothing else.

## Required gate (must pass before you finish)
```
npm --prefix app run test -- db.test.ts --run
```
(The dispatcher runs the full test + build gate and commits your work - `npm run lint` is
environmentally unavailable here; do not block on it.)

## On success
Commit as `Tests: deepen coverage for db (db-migrations-early)` (the dispatcher will commit on your behalf if the sandbox blocks it).

---
2026-08-01T22:00:31Z | completed by codex-b, committed on behalf @ 856b67675
