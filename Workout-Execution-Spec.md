# Workout Execution — Pause and Resume

## Purpose

Paused local workouts must remain reachable after the user leaves the active session. A pause is
an execution-state transition, not a deletion or a completed workout: every `WorkoutExercise` and
logged `ExerciseSet` stays intact and the user can resume from the Workout tab.

## Status contract

- `in_progress` means the workout is the current active session and is shown as **In progress**.
- `planned` is also the persisted paused state for a local session. Pausing keeps `startedAt`,
  exercise order, prescriptions, and logged sets, while clearing `completedAt`.
- `completed` is terminal for the active-session flow and is shown in history.
- Resuming is valid only for a `planned` workout. It changes only `status` to `in_progress` and
  keeps every other workout field unchanged.

## Workout-tab behavior

- The Workout tab keeps its existing single current `in_progress` affordance.
- It also lists all `planned` workouts newest-first under **Paused workouts**.
- Each paused row has an explicit **Resume** action. The action is guarded against double taps and
  does not create a second workout or any logged sets.
- Starting a new session remains possible while paused sessions exist; if another workout is already
  `in_progress`, paused rows remain visible but cannot be resumed until that session is left.

## Persistence and compatibility

This slice reuses the existing `Workout.status` enum. It adds no table, field, Dexie migration, or
backup-version change. Existing backups already preserve `planned` status and all child records.

## Verification

Pure lifecycle coverage proves that only a paused (`planned`) workout can be resumed and that its
source fields are preserved. Workout Home coverage proves paused rows are visible, newest-first, and
resume through the operation before navigation.
