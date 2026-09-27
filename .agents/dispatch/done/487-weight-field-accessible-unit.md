---
tier: local
attempts: 0
commit_paths:
  - app/src/ui/TemplatePrescriptionForm.tsx
  - app/src/ui/TemplatePrescriptionForm.test.tsx
  - app/src/features/plan/PlanScreen.test.tsx
  - app/src/features/workout/GuidedExerciseLogCard.test.tsx
  - app/src/features/workout/WorkoutHome.test.tsx
  - PROGRESS.md
---

# Task: Put the unit in the prescription weight field's accessible name

## Why this exists
Found while doing task 484 and reverted there, because the fix touches test files outside that
task's `commit_paths` - the same reason task 472 was split out of 469.

In `TemplatePrescriptionForm`, the weight input's visible label reads **"Weight (kilograms)"**, but
it also carries `aria-label={`Weight for ${exerciseName}`}`. An `aria-label` REPLACES the visible
label in the accessible name, so a screen-reader user hears only "Weight for Bench Press" and never
the unit.

The field is kilograms unconditionally, whatever display units the lifter has chosen elsewhere.
Someone working in pounds who enters 225 meaning pounds prescribes **225 kg** - about 496 lb. The
sighted user is told; the screen-reader user is not.

Verified: this is the only aria-label in the form that drops a unit its visible label states.

## Goal
Include the unit in the accessible name (for example "Weight in kilograms for Bench Press"), keeping
the exercise name so slots stay distinguishable when several are on screen. Update the queries in
the four test files that look the control up by its old name.

## Constraints
- Do not violate the Core invariants in `AGENTS.md`.
- Modify only the declared `commit_paths` - the three extra test files are declared here precisely
  because the rename ripples into them.
- Do not change the visible label or the stored value; this is about the accessible name only.
- **Break the guard and confirm it fails.** Reverting the aria-label must redden a test.

## Acceptance criteria
- The accessible name states the unit and still names the exercise.
- All four test files query the control by its new name and pass.
- A test asserts the unit is in the accessible name, so removing it again turns the suite red.

## Required gates (must all pass before commit)
```
npm --prefix app run lint
npm --prefix app run test
npm --prefix app run build
git diff --check
```

## On success
Commit with message `P4: name the prescription weight unit accessibly` and append a dated entry to
`PROGRESS.md`.
