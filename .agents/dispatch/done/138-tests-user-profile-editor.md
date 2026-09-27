---
tier: local
attempts: 0
---

# Task: Unit-test `app/src/features/community/UserProfileEditor.tsx` (test-only)

## Context
Read `CLAUDE.md` first. This is a TEST-ONLY task - the safest kind of change.
Target component (read it, do NOT change it): `app/src/features/community/UserProfileEditor.tsx`.
Test file: `app/src/features/community/UserProfileEditor.test.tsx` - create it if it does not exist, otherwise ADD cases to it.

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
- renders its placeholder/disabled state; no persistence side effects

Assert what a USER observes: rendered text, roles, enabled/disabled state, and which callbacks
fire with which arguments. Prefer `getByRole` / `getByText` over test ids.

## Constraints (READ CAREFULLY - this is the whole point of the task)
- **Create/modify ONLY `app/src/features/community/UserProfileEditor.test.tsx`.** Do NOT edit `app/src/features/community/UserProfileEditor.tsx` or ANY other source file.
  When you finish, `git diff --name-only` must list exactly one file: `app/src/features/community/UserProfileEditor.test.tsx`.
- Every test asserts the CURRENT behavior. If a test fails, the component is right and your
  expectation is wrong - fix your TEST, never the source.
- If the component genuinely cannot be rendered in isolation without editing source, STOP and
  write what blocked you into this task file instead of changing the component.
- Add no new dependencies. A handful of meaningful cases beats twenty shallow ones.

## Acceptance criteria
- New passing `it(...)` cases in `app/src/features/community/UserProfileEditor.test.tsx`.
- `git diff --name-only` shows exactly `app/src/features/community/UserProfileEditor.test.tsx` and nothing else.

## Required gate (must pass before you finish)
```
npm --prefix app run test -- UserProfileEditor.test.tsx --run
```
(The dispatcher runs the full test + build gate and commits your work - `npm run lint` is
environmentally unavailable here; do not block on it.)

## On success
Commit as `Tests: cover UserProfileEditor (user-profile-editor)` (the dispatcher will commit on your behalf if the
sandbox blocks it).

---
2026-07-28T21:19:39Z | completed by codex-a, committed on behalf @ c376f52df
