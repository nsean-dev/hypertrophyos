# Activity Logging Spec

## Purpose

The active workout logger must handle the non-rep exercise records already defined by the
local-first data model. Cardio and stretching exercises are explicit library exercises, not
free-form notes, so their working sets need first-class entry, editing, and history display while
remaining rebuildable from `ExerciseSet` rows.

## Activity modes

`activityModeForExercise(exercise)` is a pure classifier:

- `category = cardio` -> `cardio` mode;
- `category = stretching` -> `timed` mode;
- all other categories -> the existing reps/weight logger.

Cardio mode captures duration (seconds), distance (meters), incline, and resistance. Timed mode
captures duration (seconds). The active card provides a countdown timer that starts, pauses, and
resets against the entered duration; logging still writes the value through the normal mutation
operation so a finished timer cannot silently create a record.

The plan's cardio/stretching/timed toggles remain generator-selection controls. This slice makes
explicitly selected cardio/stretching exercises loggable; it does not claim that the generator now
creates those blocks. Timed intervals for strength/bodyweight exercises and circuit scheduling are
separate follow-ups.

## Source-of-truth contract

No new entity, field, Dexie version, or backup format is needed. `logSet` writes activity rows with
`reps = null` and `weightKg = null`, preserving the existing `durationS`, `distanceM`, `incline`,
and `resistance` fields. Existing sanitization rejects negative/non-finite values. Warm-up rows
remain flagged and excluded from strength/volume math; non-warm-up activity rows still count as
logged work for the rest timer and workout completion.

Activity rows expose the same edit/delete behavior as rep rows. Updating an activity field uses
`updateSet`, and deleting a row uses `deleteSet`; no derived history is written.

## UI routing

The standard and guided active-workout surfaces route cardio/stretching slots to the activity card.
Guided navigation remains available through optional Previous/Next controls, while the existing
quick rep card remains unchanged for strength exercises. The activity card shows the exercise
link, category, current rows, Copy Last, timer controls, warm-up toggle, and a clear empty/error
state for invalid activity entries.

## Non-goals

This slice does not add generator cardio/stretching selection, strength timed-interval conversion,
calorie model changes, heart-rate capture, custom activity types, or video/how-to media.

## Verification

- Pure classifier and duration-format tests cover cardio, stretching, strength, and timer edge cases.
- Activity-card tests cover cardio fields, timed logging, timer countdown, validation, editing, and
  guided navigation props.
- Active-workout tests prove cardio/stretching slots route to the activity card without changing
  the existing strength guided/standard toggle.
