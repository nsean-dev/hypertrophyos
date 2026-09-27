---
tier: local
attempts: 0
---

# Task: Unit-test `app/src/features/workout/WorkoutTemplateSaveAction.tsx` (test-only)

## Context
Read `CLAUDE.md` first. This is a TEST-ONLY task - the safest kind of change.
Target component (read it, do NOT change it): `app/src/features/workout/WorkoutTemplateSaveAction.tsx`.
Test file: `app/src/features/workout/WorkoutTemplateSaveAction.test.tsx` - create it if it does not exist, otherwise ADD cases to it.

Follow the house pattern for component tests exactly. `app/src/features/body/BodyDeleteButton.test.tsx`
is a worked example:
- The FIRST line of the file must be `// @vitest-environment jsdom` (the project default is `node`,
  so without this the test cannot render).
- Import `'@testing-library/jest-dom/vitest'`, then `@testing-library/react` and
  `@testing-library/user-event`.
- Mock collaborators with `vi.mock(...)`. Never touch Dexie/IndexedDB from a component test.
- If the component uses a `<dialog>`, stub `HTMLDialogElement.prototype.showModal` and `.close`.
- Use fake timers for anything time-based.

## Goal
Cover this behavior:
- renders the save control; invokes its callback once on click; disabled state

Assert what a USER observes: rendered text, roles, enabled/disabled state, and which callbacks
fire with which arguments. Prefer `getByRole` / `getByText` over test ids.

## This component reads Dexie directly - mock it (do not fight it)
`WorkoutTemplateSaveAction` calls `useLiveQuery` from `dexie-react-hooks` and/or imports `db`/`db/operations`.
Do NOT try to stand up a real database, and do NOT edit the component to make it testable.
Mock at the module boundary, exactly like the existing suites do
(`app/src/features/body/BodySourceForms.test.tsx`,
`app/src/features/dashboard/BodyMetricsWidget.test.tsx`):

```ts
vi.mock('dexie-react-hooks', () => ({ useLiveQuery: vi.fn() }))
// then, per test, drive the component by what the query returns:
vi.mocked(useLiveQuery).mockReturnValue(<the rows this test needs>)

// mock only the operations this component actually calls:
vi.mock('../../db/operations', () => ({ someOperation: vi.fn() }))
```
`useLiveQuery` returns `undefined` on first render in real use - cover that loading state too,
since it is a real branch users hit.

## Constraints (READ CAREFULLY - this is the whole point of the task)
- **Create/modify ONLY `app/src/features/workout/WorkoutTemplateSaveAction.test.tsx`.** Do NOT edit `app/src/features/workout/WorkoutTemplateSaveAction.tsx` or ANY other source file.
  When you finish, `git diff --name-only` must list exactly one file: `app/src/features/workout/WorkoutTemplateSaveAction.test.tsx`.
- Every test asserts the CURRENT behavior. If a test fails, the component is right and your
  expectation is wrong - fix your TEST, never the source.
- If the component genuinely cannot be rendered in isolation without editing source, STOP and
  write what blocked you into this task file instead of changing the component.
- Add no new dependencies. A handful of meaningful cases beats twenty shallow ones.

## Acceptance criteria
- New passing `it(...)` cases in `app/src/features/workout/WorkoutTemplateSaveAction.test.tsx`.
- `git diff --name-only` shows exactly `app/src/features/workout/WorkoutTemplateSaveAction.test.tsx` and nothing else.

## Required gate (must pass before you finish)
```
npm --prefix app run test -- WorkoutTemplateSaveAction.test.tsx --run
```
(The dispatcher runs the full test + build gate and commits your work - `npm run lint` is
environmentally unavailable here; do not block on it.)

## On success
Commit as `Tests: cover WorkoutTemplateSaveAction (workout-template-save-action)` (the dispatcher will commit on your behalf if the
sandbox blocks it).

---
2026-07-28T22:00:34Z | completed by codex-a, committed on behalf @ d4bf8240e
