# Workout Execution — Pause, Resume, Finish, Discard, and Rest Timer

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

## Exercise-slot editing

- Adding an exercise to an existing workout reads the current slots and writes the new slot inside
  one `workoutExercises` read-write transaction using an add-only write for the fresh slot. Its
  `orderIndex` is one greater than the current maximum for that workout, not merely the row count,
  so deleted-slot gaps remain safe and concurrent additions cannot receive the same position.
- Removing a slot remains an atomic cascade over the slot, its logged sets, and grouped child bouts.
  When logged rows exist, the active logger first asks for confirmation and shows how many rows will
  be removed; strength cards also disclose grouped child bouts. Cancel keeps every source row, and a
  failed removal leaves the confirmation available for retry. Empty slots can be removed directly.
  Existing `orderIndex` values are not compacted: stable positions preserve program provenance and
  source matching for the remaining rows; later additions append after the maximum.

## Finish confirmation

- The active **Finish Workout** action first opens a local confirmation surface; it does not complete
  the workout on the first tap.
- The confirmation derives its summary from the current `ExerciseSet` rows: it counts non-warm-up
  working sets and the distinct exercise slots that contain them. Warm-ups are explicitly excluded.
- A session with no working sets receives a clear empty-session warning, but the user may still
  confirm. Confirming preserves the existing completion operation and opens the completed report;
  **Keep editing** leaves the workout `in_progress` and all rows unchanged.
- The completion action acquires a synchronous in-flight guard before starting persistence, so rapid
  repeated events cannot start duplicate completions before the disabled state renders. A failed
  completion releases the guard, leaves the confirmation open, and keeps the action available for
  retry.

## Discard confirmation

- The active **Discard** action first opens a local destructive confirmation surface; it does not
  delete the workout on the first tap.
- The confirmation derives its warning from the current `ExerciseSet` rows and counts every logged
  row, including warm-ups, because all child rows are removed by the existing `deleteWorkout`
  operation. An empty session receives an explicit empty-session warning.
- **Keep workout** closes the confirmation without changing the `Workout`, `WorkoutExercise`, or
  `ExerciseSet` rows. Confirming permanently removes the local session and its child rows, then
  returns to Workout Home; the user is told to use Pause when they may want to resume later.
- The destructive action acquires a synchronous in-flight guard before starting persistence, so rapid
  repeated events cannot start duplicate deletes before the disabled state renders. A failed delete
  releases the guard, leaves the confirmation open, reports the failure, and keeps the action
  available for retry.

## Other one-shot active-workout actions

- Pause and save-as-template acquire synchronous in-flight guards before starting their operations;
  disabled/loading controls provide feedback but are not the only protection against rapid repeated
  events. Completion or failure releases the guard, and a failed operation remains retryable.

## Rest-timer behavior

- Logging a non-warm-up set starts a local countdown from that exercise's finite, non-negative
  `restSeconds` prescription, falling back to the settings default when the prescription is absent.
- Active Workout exposes an optional transient **Session rest override**. When set, it takes
  precedence over authored exercise/round rest targets for subsequent non-warm-up sets across
  standard, guided, cardio, and timed-interval cards; clearing it restores the normal slot-first,
  settings-fallback resolution. Warm-ups never start the timer, and changing the override does not
  rewrite the current timer or any workout, template, backup, or logged-set row.
- When a generated or newly manually added slot has no explicit saved/program/on-demand rest
  prescription, its exercise-specific `ExerciseFeedback.restSeconds` preference is applied before
  the generated movement profile or Settings fallback. Explicit slot prescriptions remain
  authoritative, and changing the preference never rewrites existing workouts, templates, or logs.
- Generated rep-based strength slots derive their `restSeconds` from the experience base and the
  centralized movement profile: compound `1.25×`, isolation `0.75×`, and other `1×`, rounded to
  15-second increments. Explicit rest values on saved, program, and on-demand slots are preserved;
  an exercise-specific feedback preference may replace this generated default, using the existing
  persisted `WorkoutExercise.restSeconds` field.
- **Pause** stops the countdown without changing the displayed remaining time. **Resume** continues
  from that value; **Restart** resets the timer to the original prescription; and **Skip** dismisses
  the current rest period. Skip has at least a 44px-wide target on touchscreens.
- On narrow phone screens, the timer status and countdown share a dedicated top row, with timer
  actions wrapping beneath them. On wider screens the status, countdown, and actions remain inline.
- While a rest period is running or paused, **Add 15 seconds** and **Remove 15 seconds** adjust the
  transient remaining time. Removal is disabled when 15 seconds or fewer remain so **Skip** stays
  the explicit way to dismiss the period; reaching zero through the countdown still uses the normal
  completion feedback. These adjustments never rewrite the workout slot's `restSeconds` prescription
  or any persisted source record, and **Restart** returns to that original prescription.
- Reaching zero keeps a visible **Rest complete!** state until the user starts or skips the next
  rest period. Completion uses best-effort audio, device vibration, and an optional browser alert
  when the user has explicitly granted browser notification permission. The alert prefers the
  installed service worker's notification surface and falls back to the page notification API;
  permission belongs to the browser and is never copied into app data. The countdown is anchored to
  a wall-clock deadline so a throttled/background tab catches up on its next available callback;
  reliable delivery after the page is terminated or a future scheduled reminder is not promised.
  These signals must never block logging or workout progress.
- On native iOS, a rest alert is scheduled only when OS notification permission is already granted.
  The rest timer never requests permission while logging, starting, or adjusting a rest period;
  the explicit **Enable alerts** action is the only flow that may request it and then schedule the
  current deadline. If permission is denied, the countdown stays usable and the timer explains that
  alerts can be enabled in device Settings. When the user enables permission in Settings and returns
  to the app, the timer refreshes permission and schedules the current rest if it is still running.
- The timer is transient UI state. It does not become a `Workout`, `ExerciseSet`, backup, or
  derived-engine record.

## Haptic feedback

Settings lets the user turn vibration cues on or off. When enabled (the default for older settings
rows and backups), logging a set and completing a rest period may trigger platform haptics. Turning
the preference off suppresses vibration only; rest audio and OS notifications remain separate.
This optional setting adds no database migration or backup-version change.

## Blank fields log the prescription

The working-set draft shows the prescribed reps and load as placeholder text, so tapping **Log
set** with those fields blank logs exactly what is shown: blank reps take `target_reps` and blank
weight takes the exact `target_weight_kg` (not the rounded display value). Typed values always win,
including an explicit `0`. Typed text that is not a non-negative number is refused with an error
instead of being replaced. Warm-ups never inherit the working target, RIR is never assumed, and a
set that would still have neither reps nor weight is refused rather than stored as an empty row.
Guided quick-log buttons keep their explicit values (for example "8 reps (no weight)").
Implemented once in `features/workout/setDraft.ts` and used by both the standard and guided cards.

## Numeric keyboard dismissal

- On iOS, numeric fields expose a visible **Done** control above the number pad because the decimal
  and number keypads do not provide a return key. Tapping it blurs the focused field and dismisses
  the keyboard; it does not submit a new set. Existing logged-row edits still save on blur, and new
  set drafts remain explicit until the lifter taps the logging action.

## Exercise-specific set logging actions

- Exercise-name links on the standard, guided, and activity logger cards open the library detail and
  provide at least a 44px touch target on phones.
- In guided mode, the current position is a polite live status that names the exercise as well as its
  position in the sequence. Manual navigation and automatic advancement after the final prescribed
  set or round therefore announce the next exercise to VoiceOver without moving focus. The current
  exercise card also scrolls into view when the position changes, using reduced-motion-safe scrolling.
- New-set fields, type/effort/warm-up controls, and guided quick-log presets include the exercise
  name in their accessible names. Their visible labels and preset text remain compact and unchanged.
- The primary manual logging action in both standard/guided strength and activity cards includes
  the exercise name in its accessible name (for example, **Log set for Bench Press** or **Log
  Cardio for Treadmill**). This keeps repeated actions distinguishable to VoiceOver while
  preserving the visible button label.
- The **Copy** / **Copy last** action in standard and guided strength cards also includes the
  exercise name (for example, **Copy last set for Bench Press**), so lifters can choose the right
  exercise when navigating repeated actions.
- The standard-card **Replace** and **Remove** actions also include the exercise name (for
  example, **Replace Bench Press** and **Remove Bench Press**) so each per-exercise action is
  identifiable in VoiceOver.
- Saved-set edit, save, cancel, delete, and keep actions include both the exercise name and set
  number. The standard card's compact delete control also has an explicit exercise-specific name.
- Saved strength-row fields include both the exercise name and set number in their accessible
  names; weight fields continue to announce the lifter's selected units. Their visible labels stay
  compact.
- Each offered warm-up ramp in standard and guided cards includes the exercise name, reps, and load
  in its accessible action name, while the visible ramp prescription remains compact.

## Target RIR during logging

- A rep-based workout slot may carry one optional `targetRir` from 0 through 10 for each
  non-warm-up working set. Standard and guided logging initialize the next RIR entry with that
  target, while leaving the field editable and allowing the user to clear or override it.
- The target is a plan cue, not a logged result. Each saved `ExerciseSet.rir` remains the actual
  effort source record used by progression; target RIR never overwrites an entered result and is
  not stored on warm-up or timed/activity records.

## Generator reason disclosures during logging

- Active generated workouts show their persisted `Workout.generationReasons` in a collapsed
  **Why this workout?** disclosure before logging begins.
- Standard strength, guided strength, and activity cards show each slot's persisted
  `WorkoutExercise.selectionReasons` in a collapsed **Why this exercise?** disclosure. Guided
  logging uses the same disclosure so switching execution modes does not hide the generator's
  selection context.
- `progressionReasons` remain a separate visible recommendation because they explain the target
  load/reps decision rather than the exercise-selection decision. These arrays are generated
  context over existing workout rows; this surface adds no source record, derived cache, or
  mutation.

## Previous performance during logging

- The standard and guided strength cards show the latest completed session that contains the same
  exercise, excluding the current workout and any planned/in-progress or empty session.
- Previous performance is evaluated as of the current time: future-dated completed/started
  sessions and future-dated set rows remain local source data but are omitted until their
  timestamps arrive. A set exactly at the evaluation boundary remains eligible.
- The panel is read-only and displays the prior workout name/date plus its exact logged sets,
  including warm-up markers, reps, optional partial reps, display-converted weight, RIR, and
  derived load. It is a convenience view over existing `Workout`, `WorkoutExercise`, and
  `ExerciseSet` rows; it does not create a history cache or mutate source data.
- When no eligible prior session exists, the panel is omitted so a first-time exercise remains
  uncluttered. **Copy Last** remains scoped to the current workout's most recent working set.

## Timestamp visibility in active logging

- Standard, guided, and activity logging show only current-workout set rows whose `loggedAt` is at
  or before the current evaluation time. Future-dated source rows remain stored but do not appear
  in set history, counts, guided progression, or current session totals until their timestamp.
- Grouped child bouts use the same boundary. A future-dated child bout does not appear or
  contribute to the current session total before its own `loggedAt` time.
- The active workout refreshes at the nearest future parent-set or child-bout timestamp and when
  the app returns to the foreground. An exact-boundary row is eligible; no new database write is
  needed for it to become visible.

## Warm-up row visibility during logging

- Standard strength, guided strength, and activity cards show persisted warm-up rows by default.
  Once a card contains at least one logged warm-up, it exposes a **Hide warm-ups** / **Show
  warm-ups** toggle.
- Hiding is transient UI state scoped to that card. It filters only the rendered row list; it does
  not delete, rewrite, or reclassify any `ExerciseSet`, and showing the rows again restores their
  existing rendered presentation and controls where applicable.
- Working-set counts, rest behavior, completion summaries, history, analytics, backup, and
  source-of-truth rules are unchanged. Warm-ups remain excluded from derived strength and volume
  calculations, while non-warm-up activity rows remain the rows that count as logged work.

## Authored warm-up plans

- Saved-workout and program exercise prescriptions may carry up to four ordered warm-up ramps. Each
  ramp has positive reps and an optional non-negative kg load; the active standard and guided cards
  offer each unperformed ramp as an explicit action rather than auto-logging it. A logged warm-up
  with the same reps and load completes one matching ramp, including when a plan repeats a ramp;
  remaining actions stay available until a working set is logged. Rapid taps on a ramp produce at
  most one logged row while its save is pending.
- Logging a ramp creates the existing atomic `ExerciseSet` with `isWarmup = true`, `setType =
  warmup`, and no RIR. Unperformed ramps never become source rows. Warm-up plans are copied into a
  newly started future workout, remain outside derived strength/volume/recovery/target math, and
  can be edited without rewriting any existing workout or logged set.
- A positive timed/activity prescription clears or ignores authored warm-ups. Current-cycle program
  overlays may override the source plan; legacy overlays without the additive field inherit it.

## Guided logged-set correction

- Guided **Previous Sets** rows expose an edit action for reps, partial reps, display weight,
  multiplier, RIR, failure, and notes. Saving parses the same non-negative and bounded values as
  the existing logger and converts display weight back to the internal kg field; warm-up rows
  continue to store `rir: null`.
- Guided rows also expose a local delete confirmation. Keeping the row cancels the action;
  confirming calls the existing `deleteSet` operation. A failed update or delete leaves the row and
  editing/confirmation surface available and reports the failure for retry.
- Correction patches or removes the existing `ExerciseSet` source row. It never creates a
  replacement log or writes a derived record; history, reports, recovery, volume, strength, and
  target progress rebuild from the remaining source rows.

## Partial repetitions during logging

- Rep-based standard and guided logging may record an optional non-negative integer
  `ExerciseSet.partialReps` value for additional partial reps completed after the full `reps`
  count. The full-rep field remains the count of completed full repetitions; a blank partial-rep
  entry is stored as null.
- Partial reps are actual-set source data: they remain editable on the active row and visible in
  history and completed reports. Timed/activity records keep the field null because partial reps
  do not apply to those logging modes.
- JSON backup and the current CSV export preserve the field. CSV import remains backward-compatible
  with the legacy 11-column export by defaulting the missing field to null.
- For load-based volume and recovery, each recorded partial contributes a fixed 0.5 load-rep credit
  when the set also has positive full reps. This is a conservative derived-load rule, not a rewrite
  of the logged full-rep count. Weekly target progress remains set-based; strength, PR, and
  progression calculations continue to use full `reps` only. Timed/activity rows receive no partial
  credit.

## Logged set types

- The atomic `ExerciseSet` carries an additive optional `setType` label: `normal`, `warmup`,
  `backoff`, `timed`, `amrap`, `drop`, or `myo`. The standard and guided strength cards currently
  author the first five categories and keep the common path fast with a working-set type
  selector; the existing warm-up toggle remains the quick warm-up affordance. Activity/timed logging
  records `timed` from its positive duration.
- At the database boundary, `setType` is canonical when present. `warmup` synchronizes to the existing
  `isWarmup` marker and clears logged RIR; `normal`, `backoff`, and `amrap` remain working sets; and
  `timed` does not become a strength/RIR result. `drop` and `myo` are non-warm-up parent rows for
  normalized child bouts. Legacy rows without the additive field infer
  `warmup` from `isWarmup`, `timed` from a positive duration, and `normal` otherwise. Existing
  recovery, volume, strength, target-progress, and progression calculations therefore retain their
  current source-row contracts.
- Standard saved rows and guided **Previous Sets** rows can correct the type in place. Changing a
  row to warm-up updates the compatibility marker and removes RIR; changing it back to a working
  type restores working-set semantics without creating a replacement row. A rep-based
  `WorkoutExercise.setType` may provide a `normal`, `backoff`, or `amrap` default copied from its
  `TemplateExercise`; the logger initializes the selector from that default, but each actual row
  remains authoritative and editable. Timed/activity slots ignore the working-set default, and
  warm-up prescriptions remain separate. Backoff and AMRAP labels remain visible in completed
  workout and exercise history, and in generated text reports.
- JSON backup and the current CSV export preserve the parent field. CSV import remains compatible
  with the legacy 11-column, 12-column, and 13-column exports by inferring the missing value.

## Grouped drop and myo-rep source model

- A `drop` parent records the top bout and a `myo` parent records the activation bout in the normal
  `ExerciseSet` fields. Each later bout is an ordered `SetSegment` child with its own reps, load,
  partial reps, RIR, failure marker, intra-set rest, and timestamp. The parent multiplier, exercise,
  side, and analytics scope apply to every child.
- A grouped set remains one ordinary set/rest-timer event. Weekly targets, calorie set counts, and
  set indexes count the parent once. Volume and recovery sum parent plus children. Strength,
  est-1RM/PR, and current progression rules read the parent only because fatigued mini/drop bouts
  are not independent straight-set strength signals.
- Children require a non-warm-up, non-timed `drop`/`myo` parent. Deleting a parent, exercise slot,
  workout, imported workout, or full restore cascades its children in the same transaction. A typed
  parent may temporarily have no children, but changing its type is rejected while children exist.
- Full JSON backup format v9 round-trips children as a deterministic `exerciseSetSegments` array;
  v1–v8 restore with an empty array. The legacy workout CSV remains one row per parent and therefore
  preserves only the grouped label, not the child bouts. It is a workout interchange format, not a
  replacement for full JSON backup.
- This slice establishes the source model and derived-engine contract. Standard/guided multi-bout
  entry and editing UI is a separate vertical slice so it can be designed without destabilizing the
  common straight-set logger.

## Unilateral custom strength logging

- A custom strength exercise may declare `laterality = unilateral`; absent laterality remains the
  bilateral default. Standard and guided logging then require a `left` or `right` side on each new
  row, including warm-ups, while bilateral and legacy exercises remain side-neutral.
- `ExerciseSet.side` is additive source metadata. Each side is its own atomic parent row, so the
  current logged-set source of truth and all derived volume, recovery, strength, target, and
  progression math remain unchanged. Copy Last and active-row editing carry or correct the side.
- JSON backup and the current CSV export preserve the field as an additive value/trailing column;
  older backup rows and 11/12/13-column CSV rows restore with a null/absent side. All child bouts
  inherit their parent side; paired left/right work remains separate parent rows.

## Workout-tab behavior

- The Workout tab keeps its existing single current `in_progress` affordance.
- The in-progress workout card wraps long workout names on narrow phones while keeping the Resume
  action visible.
- It also lists all `planned` workouts newest-first under **Paused workouts**. Paused workout names
  wrap within narrow phone cards so they remain readable beside the Resume action.
- Each paused row has an explicit **Resume** action. The action is guarded against double taps and
  does not create a second workout or any logged sets.
- Starting a new session remains possible while paused sessions exist; if another workout is already
  `in_progress`, paused rows remain visible but cannot be resumed until that session is left.

## Active-session display

When an in-progress workout is open, the app best-effort requests the platform Screen Wake Lock so
the display stays on while the lifter logs sets and follows the rest timer. It releases the lock
when the session is paused or completed, the workout screen closes, or the app is backgrounded; it
requests a new lock after the app returns to the foreground. Unsupported or denied wake locks leave
the platform's normal screen timeout in effect and never block workout logging. No preference or
persistent record is added.

## Persistence and compatibility

This slice adds only optional planned-slot and logged-set type metadata. It adds no table, Dexie
migration, or backup-version change. Missing planned defaults restore as null and missing logged
types still infer from existing fields. Existing backups already preserve `planned` status and all
child records; discard is an explicit user-requested deletion of those source rows, not a new status
or derived record.

## Backfilling a past workout

History exposes an explicit **Add past workout** action for a workout that was completed outside the
app. The form accepts a local workout name and calendar date, then creates one completed manual
`Workout` with the selected date represented in its `startedAt` and `completedAt` fields. The
operation creates no `WorkoutExercise` or `ExerciseSet` rows; the user adds exercises and logs the
sets through the existing active-workout controls.

The active-workout surface supports a completed edit mode for this flow. It keeps the workout's
completed status and chosen date, allows the existing rename, exercise, set, notes, effort, feedback,
superset, and template actions, and replaces Finish/Pause with a **Done editing** return to the
completed report. It must not call `completeWorkout` or `pauseWorkout` for an already completed
workout. New ordinary, grouped, warm-up, and activity sets default to that workout's completion
timestamp, with implicit child-bout timestamps inherited from the parent. Explicit logged timestamps
remain authored source data; live-session entry still uses the current time. Existing logged sets
remain the source of truth, and the backfill adds no schema, backup,
engine, or derived-state contract.

## History search

The History screen searches completed workouts locally by workout name or any exercise name in the
session, including exercises beyond the three shown in each row preview. Matching is
case-insensitive. Search narrows the existing paged row list and count; the calendar, workout
totals, and badges continue to use the complete history. Matching result counts are announced to
assistive technology. A no-match status offers a clear-search action, and the visible-row limit
resets when the query changes. Workout titles wrap inside narrow history cards so the date remains
visible, and the exercise preview wraps so the up-to-three names remain readable.

## Verification

Pure lifecycle coverage proves that only a paused (`planned`) workout can be resumed and that its
source fields are preserved. Date-helper and operation coverage proves a backfill keeps a local
calendar date, trims/falls back the name, and creates a completed manual shell. History coverage
proves the form rejects invalid dates, creates the shell, and opens the logger; completed logger and
detail coverage prove editing returns to the completed report without calling pause or completion.
Workout Home coverage proves paused rows are visible, newest-first, and resume through the operation
before navigation. Rest-timer coverage proves auto-start, wall-clock catch-up after delayed
callbacks, pause/resume retention, restart/skip semantics, preservation of the current timer when
the incoming rest prescription changes, completion feedback, accessible status, and finite
non-negative countdown formatting.
Active-workout coverage proves finish confirmation, working-set/exercise counts, warm-up exclusion,
empty-session warning, keep-editing behavior, synchronous rapid-event guarding, and retry after a
completion failure. It also proves discard confirmation, all-row counting including warm-ups,
cancellation, synchronous rapid-event guarding, navigation after successful deletion, and retry after
a delete failure. Pause and template-save single-flight behavior are verified the same way.
Guided-card coverage also proves display-unit conversion and persistence of edited effort fields,
notes, partial reps, and multipliers, plus the explicit delete confirmation path.
