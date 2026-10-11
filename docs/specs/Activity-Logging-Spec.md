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
at most one eligible bundled cardio slot and one eligible bundled stretching slot when those
toggles are enabled; the logger then captures the user's actual duration and optional cardio
metrics. Custom cardio and stretching rows can still be added through the library/manual workout
flow and route through the same activity card. When
`timedIntervalsEnabled` is on, the generator also converts at most one non-focus strength-family
slot into a timed interval: it prefers a body-only exercise, otherwise keeps the first eligible
non-focus strength slot in generated order. The converted slot has `targetSets` from the
centralized generator config (default 1), `targetReps = null`, `targetWeightKg = null`, and a
finite `targetDurationS` from that config; the user still logs the actual duration through
`ExerciseSet.durationS`. Authored on-demand cardio or stretching presets may use the same optional
`targetDurationS` field as a starting timer value and a `targetSets` value greater than one for
fixed repeated rounds; they likewise record only the user's actual duration in
`ExerciseSet.durationS` per round. The activity card shows logged-versus-planned rounds and carries
a valid target duration forward after a successful round so the user can start the next countdown
without retyping it. Circuit scheduling
uses the existing `supersetGroup` execution contract, and converted timed slots stay outside
superset/circuit groups.

Saved-workout and program-day prescription editors may author the same fixed timed contract over
any eligible slot: a positive `targetDurationS` switches the slot to the duration logger, uses
positive `targetSets` as the round count, and clears rep/load advice. Blank duration keeps the slot
rep-based. An authored timed slot may additionally provide comma-separated `roundDurationsS` and
`roundRestSeconds` schedules; each supplied schedule must contain exactly one value per planned
round. The active logger uses the next schedule entry after each successful round and falls back to
the base target/rest value when that schedule is blank.

## Source-of-truth contract

Activity submission locks immediately and disables entry controls until persistence settles, so
rapid repeat taps create one source row and one rest event. Failed writes preserve the draft and
unlock retry. Duration drafts follow the next round's actual duration prescription and round count,
not unrelated slot-object refreshes such as grouping another exercise.

Saved activity fields use labeled columns that fit narrow touch screens; the delete control keeps
its own 44px target and names both the activity and set number for VoiceOver. An unchanged
duration blur preserves valid imported source values above the entry/timer limit, while authored
duration changes keep the normal entry validation.

New activity-entry fields include the exercise name in their accessible names while retaining the
short visible labels used by the compact card.

Saved activity-row fields include both the activity name and set number in their accessible names,
while their visible labels remain short enough for the compact card.

Removing an activity slot with logged entries requires confirmation that states how many entries
will be deleted. Cancel preserves the slot and its entries; an empty slot can be removed directly.

No new activity-specific entity, table, Dexie version, or backup version is needed. The optional schedule fields live
on existing workout/template source records and old exports default them to null. `logSet` writes activity rows with
`reps = null` and `weightKg = null`, preserving the existing `durationS`, `distanceM`, `incline`,
and `resistance` fields. Fresh manual/past workout shells and newly logged parent rows use add-only
writes, so a generated-id collision rejects without replacing source history. Existing sanitization
rejects negative/non-finite values. Warm-up rows remain flagged and excluded from strength/volume
math; non-warm-up activity rows still count as logged work for the rest timer and workout completion.
Like rep-based logging, `logSet` verifies its referenced `WorkoutExercise` inside the same read-write
transaction that inserts the activity row. A stale submission after slot removal rejects without
creating an orphaned `ExerciseSet`.

Activity rows expose the same edit/delete behavior as rep rows. Updating an activity field uses
`updateSet`, and deleting a row uses `deleteSet`; no derived history is written.

The normalized `SetSegment` table is strength-only: timed/activity and warm-up parents cannot own
drop/myo children. Its addition does not change this activity row shape or make an activity
round a segment.

The optional activity countdown is anchored to a wall-clock deadline, so a throttled or background
tab catches up to the correct remaining duration on its next available callback. Delivery after page
termination and scheduled reminders remain outside this local UI contract.

## Duration input and display boundaries

Timer entry and elapsed-time display have different responsibilities. Positive finite timer input
is floored to whole seconds, with a minimum of one second and a maximum from
`ACTIVITY_CONFIG.maxTimerSeconds` (24 hours); absent, non-finite, zero, or negative input is invalid.
That entry limit must not truncate the display of an existing/imported `ExerciseSet.durationS`.
Formatting floors finite elapsed seconds and shows total minutes plus a two-digit seconds remainder,
including durations above the timer cap. Very large finite values remain decimal minute/second
text, not scientific notation; non-finite and negative display inputs become `0:00`. Formatting
never rewrites a source row. Explicit cardio/stretching category routing takes precedence over any
generated duration target; other categories use timed mode only for a positive finite target.

## UI routing

The standard and guided active-workout surfaces route cardio/stretching slots to the activity card.
Guided navigation remains available through optional Previous/Next controls, while the existing
quick rep card remains unchanged for strength exercises. The activity card shows the exercise
link with its full name, which wraps at narrow phone widths. The card also shows the category,
current rows, a transient Hide warm-ups/Show warm-ups toggle when completed
warm-up rows exist, Copy Last, timer controls, warm-up toggle, and a clear empty/error state for
invalid activity entries. Hiding affects only row rendering; the underlying activity rows remain
editable, deletable, and included in the existing source-of-truth flow when shown again.

## Generator activity selection

Activity selection is a pure extension of the generator's exercise-selection stage:

- `cardioEnabled` selects one `category = cardio` exercise when an eligible candidate exists.
- `stretchingEnabled` selects one `category = stretching` exercise when an eligible candidate exists.
- Automated activity candidates exclude `isCustom` rows. Custom cardio and stretching records
  remain available for manual library selection and use the same activity logging contract.
- Candidates respect experience, bodyweight-only mode, equipment restrictions, recent-use
  variability, and durable exercise feedback. Excluded candidates are used only when no preferred
  candidate remains, matching strength selection behavior.
- Activity slots are appended after strength exercises, are never focus exercises or superset
  members, and use a positive `targetSets` round count, `targetReps = null`, and
  `targetWeightKg = null`. Generator-selected activity slots remain one round; authored on-demand
  presets may use a fixed multi-round count. Their `restSeconds` uses the experience default so
  the existing rest timer remains usable.
- Each selected activity reserves one unit from the strength set budget. If no eligible candidate
  exists, the generator records a human-readable note and does not reserve that unit.
- No target duration is invented: the user enters the actual duration in the activity card.
- Strength timed intervals are different from activity slots: their generated prescription carries
  `targetDurationS` as a starting timer value, but logging still writes only the actual
  `ExerciseSet.durationS`. They reserve the existing selected strength slot rather than adding a
  second workout-exercise row.

## Non-goals

This slice does not add calorie model changes, heart-rate capture, new custom activity
categories, or video/how-to media. It does not add a new logged-set field, Dexie table, or backup
version; `targetDurationS` is an optional prescription field with a null default for legacy rows
and old template/program exports.

## Verification

- Pure classifier and duration-format tests cover cardio, stretching, strength, and timer edge cases.
- Activity-card tests cover cardio fields, timed logging, per-round target/rest carry-forward, timer countdown, validation, editing, and
  guided navigation props.
- Generator tests prove toggle-driven activity selection, eligibility, budget reservation, and
  fallback notes. Generator tests also prove deterministic strength timed-interval conversion,
  body-only preference, focus exclusion, and non-grouping. Active-workout tests prove cardio,
  stretching, and generated strength-timed slots route to the activity card without changing the
  existing strength guided/standard toggle.
