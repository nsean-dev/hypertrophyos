---
tier: local
attempts: 0
commit_paths:
  - app/src/features/history/ExerciseHistory.test.tsx
  - app/src/lib/workoutCard.test.ts
  - app/src/ui/widgets/MaxEffortPromptWidget.test.tsx
  - PROGRESS.md
---

# Task: Exercise the pounds path where only kilograms has ever been tested

## Why this exists
A VERIFIED, recurring class - not a hunch. Three separate files were found on 2026-09-07 whose tests
ran only in kilograms, so the pounds branch of a weight display had never rendered:
`BodyCompositionWidget` (a real bug: the delta subtracted kg and labelled it lb, understating every
change 2.2x), `Settings`, and `WorkoutDetail`. In two of them a fixture typed `units: 'kg' as const`
made the pounds path impossible to reach at all until the type was widened.

Measured with:
```
grep -rln "units: 'kg'" app/src --include=*.test.tsx --include=*.test.ts   # files with a units fixture
# then, for each, check it never mentions 'lb', and that its SOURCE calls formatWeight/kgToDisplay
```
Seven files never exercise pounds. Three of them display real weights and are declared above:

| file | weight conversions in source |
| --- | --- |
| `ExerciseHistory.tsx` | 6 |
| `workoutCard.ts` | 3 |
| `MaxEffortPromptWidget.tsx` | 2 |

`App.tsx` renders no weights. `Log.tsx` (task 485), `ActiveWorkout.tsx` and
`enhancedWorkoutReport.ts` (task 490) were worked on the same day and are left to avoid churn - note
in `PROGRESS.md` that they remain kg-only if you agree they are worth a later pass.

## Goal
For each declared file, render or generate in pounds and assert the displayed weights are CONVERTED,
not relabelled. Where a fixture is typed `as const` and blocks it, widen the type and say so.

## Constraints
- Do not violate the Core invariants in `AGENTS.md`. This task is about display only - the stored
  value must stay kg and no source conversion should need changing unless you find a real bug.
- Modify only the declared `commit_paths`. **If you find an actual conversion bug**, the fix belongs
  to the source file, which is NOT declared here: revert it and queue a follow-up, as task 484 did.
- **Break each new guard and confirm it fails** by relabelling instead of converting - each new test
  must go red.
- Report whether each file was already correct or actually broken. "Already correct, now pinned" is
  the expected outcome for most of them; say so plainly.

## Acceptance criteria
- Each declared file has at least one test that renders in pounds and asserts a converted value.
- A mutation that relabels rather than converts reddens a test in every one of them.
- Any real conversion bug found is reported and queued rather than silently fixed out of scope.

## Required gates (must all pass before commit)
```
npm --prefix app run lint
npm --prefix app run test
npm --prefix app run build
git diff --check
```

## On success
Commit with message `P4: exercise the pounds path` and append a dated entry to `PROGRESS.md`.
