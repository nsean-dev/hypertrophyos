---
tier: codex
attempts: 1
---

# Task: Unit-test `app/src/ui/hooks.ts` (test-only)

## Context
Read `CLAUDE.md` first. This is a TEST-ONLY task - the safest kind of change.
Target (read it, do NOT change it): `app/src/ui/hooks.ts`.
Test file: `app/src/ui/hooks.test.ts` - create it if it does not exist, otherwise ADD cases to it.

This is a pure module, not a component: test the exported functions directly in the default
`node` environment. No jsdom directive is needed unless the module touches the DOM. Mock any
Dexie/db import at the module boundary with `vi.mock(...)`; never open a real database.

## Goal
Cover this behavior:
- each exported hook's return shape and state transitions (use renderHook); guard/loading branches

Assert what a USER observes: rendered text, roles, enabled/disabled state, and which callbacks
fire with which arguments. Prefer `getByRole` / `getByText` over test ids.
Cover the branches the existing tests do NOT already exercise. If you genuinely cannot find new
behavior to cover, write fewer cases rather than restating what is already tested.

## Constraints (READ CAREFULLY - this is the whole point of the task)
- **Create/modify ONLY `app/src/ui/hooks.test.ts`.** Do NOT edit `app/src/ui/hooks.ts` or ANY other source file.
  When you finish, `git diff --name-only` must list exactly one file: `app/src/ui/hooks.test.ts`.
- Every test asserts the CURRENT behavior. If a test fails, the source is right and your
  expectation is wrong - fix your TEST, never the source.
- If the target genuinely cannot be exercised without editing source, STOP and write what blocked
  you into this task file instead of changing the source.
- Add no new dependencies. A handful of meaningful cases beats twenty shallow ones.

## Acceptance criteria
- New passing `it(...)` cases in `app/src/ui/hooks.test.ts`.
- `git diff --name-only` shows exactly `app/src/ui/hooks.test.ts` and nothing else.

## Required gate (must pass before you finish)
```
npm --prefix app run test -- hooks.test.ts --run
```
(The dispatcher runs the full test + build gate and commits your work - `npm run lint` is
environmentally unavailable here; do not block on it.)

## On success
Commit as `Tests: cover hooks (ui-hooks)` (the dispatcher will commit on your behalf if the sandbox blocks it).

---
2026-07-29T04:00:46Z | completed by codex-a, committed on behalf @ 187f885ea
