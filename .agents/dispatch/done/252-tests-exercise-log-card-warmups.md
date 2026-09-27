---
tier: codex
attempts: 0
---

# Task: Deepen unit tests for `app/src/features/workout/ExerciseLogCard.tsx` (test-only)

## Context
Read `CLAUDE.md` first. This is a TEST-ONLY task - the safest kind of change.
Target (read it, do NOT change it): `app/src/features/workout/ExerciseLogCard.tsx`.
Test file: `app/src/features/workout/ExerciseLogCard.test.tsx` - ADD new cases to the existing file.

Follow the house pattern for component tests exactly (`app/src/features/body/BodyDeleteButton.test.tsx`
is a worked example):
- The FIRST line of the file must be `// @vitest-environment jsdom` (project default is `node`).
- Import `'@testing-library/jest-dom/vitest'`, then `@testing-library/react` and
  `@testing-library/user-event`.
- Mock collaborators with `vi.mock(...)`. Never touch Dexie/IndexedDB from a component test.
  If the component reads Dexie via `useLiveQuery`:
  `vi.mock('dexie-react-hooks', () => ({ useLiveQuery: vi.fn() }))`, then drive each test with
  `vi.mocked(useLiveQuery).mockReturnValue(...)`. Cover the `undefined` first-render branch.
- If it uses a `<dialog>`, stub `HTMLDialogElement.prototype.showModal` and `.close`.
- Use fake timers for anything time-based.
- NOTE: do not rely on the ambient `localStorage` being jsdom's - on Node 25 a hollow native global
  shadows it. See `Dashboard.test.tsx`'s `ensureUsableLocalStorage()` if you need storage.

## Goal
Coverage is thin relative to this module's size. Add cases covering:
- generated warm-up rows: display, marking them non-working, and excluding them from working-set counts

**Before writing anything, read the existing test file (if any) and list what is already covered.**
Add only cases that exercise NEW behavior. Assert what a USER observes: rendered text, roles,
enabled/disabled state, and which callbacks fire with which arguments. Prefer `getByRole` /
`getByText` over test ids. If you genuinely cannot find uncovered behavior in the area above, write
fewer cases rather than restating existing ones - and say so at the end of your summary.

## Constraints (READ CAREFULLY - this is the whole point of the task)
- **Create/modify ONLY `app/src/features/workout/ExerciseLogCard.test.tsx`.** Do NOT edit `app/src/features/workout/ExerciseLogCard.tsx` or ANY other source file.
  When you finish, `git diff --name-only` must list exactly one file: `app/src/features/workout/ExerciseLogCard.test.tsx`.
- Every test asserts the CURRENT behavior. If a test fails, the source is right and your
  expectation is wrong - fix your TEST, never the source.
- If the target genuinely cannot be exercised without editing source, STOP and write what blocked
  you into this task file instead of changing the source.
- Add no new dependencies. A handful of meaningful cases beats twenty shallow ones.

## Acceptance criteria
- New passing `it(...)` cases in `app/src/features/workout/ExerciseLogCard.test.tsx`.
- `git diff --name-only` shows exactly `app/src/features/workout/ExerciseLogCard.test.tsx` and nothing else.

## Required gate (must pass before you finish)
```
npm --prefix app run test -- ExerciseLogCard.test.tsx --run
```
(The dispatcher runs the full test + build gate and commits your work - `npm run lint` is
environmentally unavailable here; do not block on it.)

## On success
Commit as `Tests: deepen coverage for ExerciseLogCard (exercise-log-card-warmups)` (the dispatcher will commit on your behalf if the sandbox blocks it).

---
2026-08-02T00:07:42Z | completed by codex-b, committed on behalf @ 9f0379b51
