---
tier: codex
attempts: 0
---

# Task: Deepen unit tests for `app/src/features/workout/ActiveWorkout.tsx` (test-only)

## Context
Read `CLAUDE.md` first. This is a TEST-ONLY task - the safest kind of change.
Target (read it, do NOT change it): `app/src/features/workout/ActiveWorkout.tsx`.
Test file: `app/src/features/workout/ActiveWorkout.test.tsx` - ADD new cases to the existing file.

Follow the house pattern for component tests exactly (`app/src/features/body/BodyDeleteButton.test.tsx`
is a worked example):
- The FIRST line of the file must be `// @vitest-environment jsdom` (the project default is `node`,
  so without it the component cannot render).
- Import `'@testing-library/jest-dom/vitest'`, then `@testing-library/react` and
  `@testing-library/user-event`.
- Mock collaborators with `vi.mock(...)`. Never touch Dexie/IndexedDB from a component test.
- If the component uses a `<dialog>`, stub `HTMLDialogElement.prototype.showModal` and `.close`.
- Use fake timers for anything time-based.
- If the component reads Dexie via `useLiveQuery`, mock the module boundary:
  `vi.mock('dexie-react-hooks', () => ({ useLiveQuery: vi.fn() }))` and drive each test with
  `vi.mocked(useLiveQuery).mockReturnValue(...)`. Cover the `undefined` first-render loading branch.

## Goal
Existing coverage is thin for the size of this module. Add cases covering:
- superset/circuit grouping display and interval controls within a session

Assert what a USER observes: rendered text, roles, enabled/disabled state, and which callbacks
fire with which arguments. Prefer `getByRole` / `getByText` over test ids.
Cover the branches the existing tests do NOT already exercise. If you genuinely cannot find new
behavior to cover, write fewer cases rather than restating what is already tested.

## Constraints (READ CAREFULLY - this is the whole point of the task)
- **Create/modify ONLY `app/src/features/workout/ActiveWorkout.test.tsx`.** Do NOT edit `app/src/features/workout/ActiveWorkout.tsx` or ANY other source file.
  When you finish, `git diff --name-only` must list exactly one file: `app/src/features/workout/ActiveWorkout.test.tsx`.
- Every test asserts the CURRENT behavior. If a test fails, the source is right and your
  expectation is wrong - fix your TEST, never the source.
- If the target genuinely cannot be exercised without editing source, STOP and write what blocked
  you into this task file instead of changing the source.
- Add no new dependencies. A handful of meaningful cases beats twenty shallow ones.

## Acceptance criteria
- New passing `it(...)` cases in `app/src/features/workout/ActiveWorkout.test.tsx`.
- `git diff --name-only` shows exactly `app/src/features/workout/ActiveWorkout.test.tsx` and nothing else.

## Required gate (must pass before you finish)
```
npm --prefix app run test -- ActiveWorkout.test.tsx --run
```
(The dispatcher runs the full test + build gate and commits your work - `npm run lint` is
environmentally unavailable here; do not block on it.)

## On success
Commit as `Tests: deepen coverage for ActiveWorkout (active-workout-supersets)` (the dispatcher will commit on your behalf if the sandbox blocks it).

---
2026-07-29T09:34:59Z | failed x2 (log: failed/202-tests-active-workout-supersets.md.log)

---
2026-07-29T13:55:16Z | completed by codex-a, committed on behalf @ e1cb6bb61
