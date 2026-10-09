# Workout Schedule Surface — Workout Home

## Purpose

The Plan and Program records already store selected training days and session duration. Workout
Home should make that context visible before a user starts a session, while keeping the schedule a
derived display rather than a new source record.

## Source contract

- When an active `Program` exists, its `scheduleDays` and `sessionDurationMin` describe the current
  program context and take precedence for this surface.
- Otherwise, `PlanConfig.scheduleDays` and `PlanConfig.sessionDurationMin` describe the user's
  general plan context.
- `scheduleDays` uses the existing Sunday-through-Saturday `0..6` convention and local browser
  calendar time. No UTC conversion or persisted "today" state is allowed.

## Workout Home behavior

- Show a compact status chip for the current local day:
  - `Training day · {N} min` when today is selected;
  - `Rest day · next {Weekday}` when today is not selected and a next day exists;
  - `Rest day · no days set` when the schedule has no valid days.
- Recalculate the chip when local midnight passes and when the app returns to the foreground, so
  it always describes the current local day without persisted “today” state.
- Show a 44px `Edit schedule` link to Plan beside the status.
- The paired `My plan` shortcut beside `Start blank` has a minimum 44px height on touch devices.
- The surface is informational. It does not create workouts, mark days complete, send reminders,
  or mutate `Workout`, `WorkoutExercise`, `ExerciseSet`, `PlanConfig`, or `Program` records.
- Program adherence remains the detailed source for completed-program history; this chip only
  communicates the current schedule context.

## Persistence and compatibility

This is a pure projection over existing Plan/Program fields. It adds no table, field, Dexie
migration, backup-version change, or new derived source of truth. Notification/reminder scheduling
is intentionally deferred to a later browser/platform slice.

## Verification

Pure helper tests cover scheduled days, rest days, next-day wraparound, invalid/empty schedules,
and local weekday labels. Workout Home coverage proves the status is visible and links to Plan; an
active program-context fixture proves program schedule precedence.
