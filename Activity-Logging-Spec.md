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

The plan's cardio/stretching/timed toggles are generator-selection controls. The generator creates
at most one eligible cardio slot and one eligible stretching slot when those toggles are enabled;
the logger then captures the user's actual duration and optional cardio metrics. Timed intervals
for strength/bodyweight exercises remain a separate follow-up; circuit scheduling uses the
existing `supersetGroup` execution contract.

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

## Generator activity selection

Activity selection is a pure extension of the generator's exercise-selection stage:

- `cardioEnabled` selects one `category = cardio` exercise when an eligible candidate exists.
- `stretchingEnabled` selects one `category = stretching` exercise when an eligible candidate exists.
- Candidates respect experience, bodyweight-only mode, equipment restrictions, recent-use
  variability, and durable exercise feedback. Excluded candidates are used only when no preferred
  candidate remains, matching strength selection behavior.
- Activity slots are appended after strength exercises, are never focus exercises or superset
  members, and use `targetSets = 1`, `targetReps = null`, and `targetWeightKg = null`. Their
  `restSeconds` uses the experience default so the existing rest timer remains usable.
- Each selected activity reserves one unit from the strength set budget. If no eligible candidate
  exists, the generator records a human-readable note and does not reserve that unit.
- No target duration is invented: the user enters the actual duration in the activity card.

## Non-goals

This slice does not add strength timed-interval conversion, calorie model changes, heart-rate
capture, custom activity types, or video/how-to media.

## Verification

- Pure classifier and duration-format tests cover cardio, stretching, strength, and timer edge cases.
- Activity-card tests cover cardio fields, timed logging, timer countdown, validation, editing, and
  guided navigation props.
- Generator tests prove toggle-driven activity selection, eligibility, budget reservation, and
  fallback notes. Active-workout tests prove cardio/stretching slots route to the activity card
  without changing the existing strength guided/standard toggle.
