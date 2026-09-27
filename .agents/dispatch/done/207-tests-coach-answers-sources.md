---
tier: codex
attempts: 0
---

# Task: Deepen unit tests for `app/src/features/coach/coachAnswers.ts` (test-only)

## Context
Read `CLAUDE.md` first. This is a TEST-ONLY task - the safest kind of change.
Target (read it, do NOT change it): `app/src/features/coach/coachAnswers.ts`.
Test file: `app/src/features/coach/coachAnswers.test.ts` - ADD new cases to the existing file.

This is a pure module, not a component: test the exported functions directly in the default
`node` environment. No jsdom directive is needed unless the module touches the DOM. Mock any
Dexie/db import at the module boundary with `vi.mock(...)`; never open a real database.

## Goal
Existing coverage is thin for the size of this module. Add cases covering:
- each answer path reads real recovery/target/strength/history sources and degrades honestly when a source is missing

Assert what a USER observes: rendered text, roles, enabled/disabled state, and which callbacks
fire with which arguments. Prefer `getByRole` / `getByText` over test ids.
Cover the branches the existing tests do NOT already exercise. If you genuinely cannot find new
behavior to cover, write fewer cases rather than restating what is already tested.

## Constraints (READ CAREFULLY - this is the whole point of the task)
- **Create/modify ONLY `app/src/features/coach/coachAnswers.test.ts`.** Do NOT edit `app/src/features/coach/coachAnswers.ts` or ANY other source file.
  When you finish, `git diff --name-only` must list exactly one file: `app/src/features/coach/coachAnswers.test.ts`.
- Every test asserts the CURRENT behavior. If a test fails, the source is right and your
  expectation is wrong - fix your TEST, never the source.
- If the target genuinely cannot be exercised without editing source, STOP and write what blocked
  you into this task file instead of changing the source.
- Add no new dependencies. A handful of meaningful cases beats twenty shallow ones.

## Acceptance criteria
- New passing `it(...)` cases in `app/src/features/coach/coachAnswers.test.ts`.
- `git diff --name-only` shows exactly `app/src/features/coach/coachAnswers.test.ts` and nothing else.

## Required gate (must pass before you finish)
```
npm --prefix app run test -- coachAnswers.test.ts --run
```
(The dispatcher runs the full test + build gate and commits your work - `npm run lint` is
environmentally unavailable here; do not block on it.)

## On success
Commit as `Tests: deepen coverage for coachAnswers (coach-answers-sources)` (the dispatcher will commit on your behalf if the sandbox blocks it).
