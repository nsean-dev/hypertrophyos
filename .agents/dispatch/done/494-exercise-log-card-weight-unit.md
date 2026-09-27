---
tier: local
attempts: 0
commit_paths:
  - app/src/features/workout/ExerciseLogCard.tsx
  - app/src/features/workout/ExerciseLogCard.test.tsx
  - PROGRESS.md
---

# Task: Check the exercise log card's per-set weight input and its unit

## Why this exists
The third and last instance of a pattern found on 2026-09-07. `ExerciseLogCard.tsx:674` carries
`aria-label={`Weight for set ${index + 1}`}`, stating no unit. An `aria-label` REPLACES the visible
label in the accessible name rather than adding to it, so whatever the label beside it says, a
screen-reader user does not hear the unit.

The other two instances were fixed and they needed DIFFERENT fixes, which is why this one is a task
rather than a rename:

- `TemplatePrescriptionForm` (task 487) is kilograms unconditionally, so its accessible name says
  "kilograms" flatly;
- `GuidedExerciseLogCard` (task 491) follows the lifter's display units, so its accessible name
  follows them: "Weight for set N in kilograms/pounds".

**Work out which this one is before touching it.** Read where its draft value is seeded and where it
is written back: if it is `kgToDisplay` in and `displayToKg` out, it is the second kind.

## Goal
Make the accessible name state the unit that this input actually expects, then confirm the
conversion is right in both directions and pin the round trip.

## Constraints
- Do not violate the Core invariants in `AGENTS.md`.
- Modify only the declared `commit_paths`. Check first whether other test files query this control by
  name - in task 484 that ripple forced a revert. `grep -rn "Weight for set" app/src --include=*.test.tsx`.
- **Break the guard and confirm it fails.** Removing the unit must redden a test, and if the unit is
  dynamic, hardcoding one of the two must also redden.
- If the conclusion is that no change is needed, say why rather than changing it anyway.

## Acceptance criteria
- The unit this input expects is unambiguous to a screen-reader user.
- A weight typed in the displayed unit is stored as the correct kg value and redisplays unchanged.
- The commit states which of the two kinds this field turned out to be, and why.

## Required gates (must all pass before commit)
```
npm --prefix app run lint
npm --prefix app run test
npm --prefix app run build
git diff --check
```

## On success
Commit with message `P4: name the log card weight unit accessibly` and append a dated entry to
`PROGRESS.md`.
