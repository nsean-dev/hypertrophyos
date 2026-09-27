---
tier: local
attempts: 0
commit_paths:
  - app/src/features/plan/PlanScreen.tsx
  - app/src/features/plan/PlanScreen.test.tsx
  - PROGRESS.md
---

# Task: Make the focus-point gate read the limit constant

## Why this exists
Found while writing task 504 and left unfixed there, because that task was scoped to pinning
behaviour rather than changing it.

In `ProgramEmphasisFields` the button gate is:

```ts
const blocked = points === 0 && focusPointsUsed >= 5
```

while the hint one line above renders `${focusPointsUsed}/${PROGRAM_FOCUS_POINT_LIMIT}` and
`setFocusPoints` clamps against `PROGRAM_FOCUS_POINT_LIMIT`. All three agree today because the
constant is 5. Change the constant and only two of the three move: the hint would say `0/6` while
the buttons still locked at 5, and the clamp would allow a sixth point the UI refused to offer.

Check the global plan editor (around line 500) for the same literal - it has a parallel
`setFocusPoints`, and task 504 confirmed the two are separate copies.

## Goal
Replace the literal with the constant in every place that means "the focus point budget", and add a
test that would fail if a hardcoded copy is reintroduced.

## Constraints
- Do not change the limit's VALUE - this is about a single source of truth, not a retune.
- Modify only the declared `commit_paths`.
- **Break the guard and confirm it fails.** A test that merely exercises the current value of 5 is
  worthless here, because the literal and the constant are both 5 today: the guard must be written
  so that pinning the literal back in turns it red. Deriving the expectation from
  `PROGRAM_FOCUS_POINT_LIMIT` is the point - if that is not enough to make a reintroduced literal
  fail, say so plainly rather than shipping a test that cannot bite.

## Acceptance criteria
- No literal budget number remains in the focus-point gating.
- The test derives its expectation from the constant, not from the number 5.
- The commit states whether the guard can actually catch a reintroduced literal, and how that was
  verified.

## Required gates (must all pass before commit)
```
npm --prefix app run lint
npm --prefix app run test
npm --prefix app run build
git diff --check
```

## On success
Commit with message `P4: read the focus point limit from its constant` and append a dated entry to
`PROGRESS.md`.
