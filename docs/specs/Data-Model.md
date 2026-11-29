# Data Model / Schema

*Original schema design for the open-source workout app. Aligned with the real shape of `exercises.json` (the source dataset) and the `WorkoutExport.csv` field set (so import/export round-trips cleanly). This is storage-agnostic — it maps to SQLite/Core Data on-device or Postgres on a server. Types are described generically.*

---

## Design principles

- **Offline-first.** Everything works on one device with no account. Sync is additive later.
- **Set-level granularity.** The atomic rest-period unit is a logged `ExerciseSet`. Advanced
  drop/myo work may add ordered `SetSegment` child bouts without pretending that one logical set
  was several ordinary working sets.
- **Canonical muscle taxonomy.** All muscle references use the 14-group taxonomy (see `Dataset-Profile.md`), not the raw dataset labels. A lookup table maps raw → canonical at import.
- **Derived data is derived.** Recovery state, strength scores, 1RM, volume, and target progress are *computed* from logged sets, not hand-stored (cache them for speed, but the log is the source of truth).
- **Metric internally.** Store weight in **kg** (as the export does); convert to lb at the display layer per user preference.

---

## Entity overview

```
MuscleGroup (14 fixed rows)
Exercise ──< ExerciseMuscle >── MuscleGroup
Exercise ──< ExerciseImage
Exercise ──< ExerciseFeedback
CustomExercise (local source records; same content shape as Exercise)
PlanConfig (singleton per user; inline equipment labels)
GymProfile ──< GymEquipment >── equipment labels
Program ──< WorkoutTemplate ──< TemplateExercise
Program ──< ProgramCycleOverride >── TemplateExercise
Workout ──< WorkoutExercise ──< ExerciseSet ──< SetSegment
ProgressPhoto
MuscleRecoveryState (1 per MuscleGroup, derived on demand, not stored)
WeeklyTarget ──< MuscleTargetProgress (derived on demand, not stored)
StrengthScore (per Exercise & per MuscleGroup, derived on demand time-series, not stored)
```

---

## Reference / content entities

### MuscleGroup
The 14 canonical groups. Fixed seed data.

| Field | Type | Notes |
|---|---|---|
| id | int PK | |
| name | text | e.g. "Quadriceps" |
| region | enum | push / pull / legs / core — for split logic & UI grouping |
| display_order | int | |

### Exercise
One row per bundled exercise, imported from `exercises.json`. User-created exercises use the
same normalized shape in the local `customExercises` source table and carry `is_custom = true`
and `source = "user"`.

| Field | Type | Notes |
|---|---|---|
| id | text PK | bundled dataset id or generated `custom_...` id |
| name | text | |
| force | text? | normalized dataset label such as push / pull / static; nullable; new source labels may be added |
| level | enum | beginner / intermediate / expert |
| mechanic | enum? | compound / isolation (nullable — 10% missing) |
| equipment | text? | normalized equipment label stored directly; nullable in the source — 77 source-null rows receive curated runtime backfills |
| category | text | dataset category label such as strength / stretching / plyometrics / cardio; new source labels may be added |
| instructions | text[] | ordered steps |
| note | text? | custom-only exercise-level cue; distinct from logged-set notes |
| aliases | text[]? | custom-only alternate names used by Library search and CSV name matching |
| bodyweight_load_fraction | float? | custom-only override for bodyweight proxy work, `0..1.25`; absent/null uses the shared exercise or generic fallback |
| tracking_metric | enum? | custom strength-only primary logger cue: `reps` / `weight`; absent defaults to `reps`, and both set fields remain available |
| laterality | enum? | custom strength-only logging mode: `bilateral` / `unilateral`; absent defaults to `bilateral` |
| is_custom | bool | true for user-created exercises |
| source | text | "free-exercise-db" / "hypertrophyos" / "user" / "wger" (license tracking) |

### CustomExercise (local source table)

Custom rows reuse the normalized `Exercise` fields above so all existing workout slots and pure
engines can resolve them synchronously after app startup hydration. Custom records may use the
strength, cardio, or stretching categories; strength records are generator candidates while
custom activity records are manually selected and use the existing duration-based logger. Each
record has one primary canonical muscle link (weight 1.0), optional secondary links (weight 0.5),
editable metadata/instructions, and no images. Deletion is blocked while any workout/template
slot, current-cycle replacement, Plan or program focus intent, or Plan/GymProfile machine-station
mapping references the id; editing leaves logged sets untouched and derived
analytics use the current content mapping. Strength custom rows may provide an optional
`bodyweight_load_fraction`; recovery, volume, and strength use it only for bodyweight/unloaded
rows, while absent/null values preserve the shared fallback. Optional aliases are normalized
alternate names only; they never replace the canonical `Exercise.id` used by source records.
An optional custom `note` is a display cue and does not become a per-set note or derived input.
An optional custom strength `tracking_metric` chooses whether the active logger emphasizes reps or
weight first; it does not remove either field from `ExerciseSet` or change derived calculations.
An optional custom strength `laterality` chooses whether the active logger requires a left/right
side for each newly logged row. It is a logging cue only: `bilateral` (or an absent value on a
legacy row) leaves `ExerciseSet.side` null, while `unilateral` records one `left` or `right` side
per atomic row. Left and right rows are intentionally separate source records until a future
grouped-segment model is needed; laterality does not change derived calculations.

### ExerciseMuscle (join)
Replaces the raw `primaryMuscles`/`secondaryMuscles` arrays with canonical, weighted links.

| Field | Type | Notes |
|---|---|---|
| exercise_id | FK | |
| muscle_group_id | FK | canonical 14-group |
| role | enum | primary / secondary |
| weight | float | **primary = 1.0, secondary = 0.5** — drives recovery & target math |

### ExerciseImage
| Field | Type | Notes |
|---|---|---|
| exercise_id | FK | |
| position | int | 0 = start, 1 = end |
| path | text | relative path; resolve to bundled/remote URL. **No video field — out of scope.** |

### Equipment labels
Equipment is a logical vocabulary of normalized dataset labels, not a stored entity: labels have no
separate ids or bodyweight flag. `Exercise.equipment`, `PlanConfig.equipment`, and
`GymEquipment.equipment` store the labels directly as strings; there is no standalone Dexie
`Equipment` table. Examples include `barbell`, `dumbbell`, `cable`, `machine`, and `body only`.

---

## Configuration entities

### PlanConfig (one per user)
Drives the workout generator. Mirrors the "My Plan" screen.

| Field | Type | Notes |
|---|---|---|
| workouts_per_week | int | |
| schedule_days | int[] | Sunday = 0 through Saturday = 6 |
| session_duration_min | int | 10–180 minutes; generator time-budget target, not a guaranteed elapsed workout duration |
| experience | enum | beginner / intermediate / advanced |
| training_split | enum | full_body / push_pull_legs / upper_lower; one-off Pick Muscles sessions are transient and do not persist a custom split |
| exercise_variability | enum | consistent ↔ varied |
| focus_exercises_enabled | bool | |
| warmup_sets_enabled | bool | |
| circuits_supersets_enabled | bool | |
| timed_intervals_enabled | bool | |
| cardio_enabled / stretching_enabled | bool | |
| active_gym_profile_id | FK? | selected `GymProfile`; generator still reads the copied plan fields below |
| goal | enum | build_muscle / strength / endurance / general |
| fitness_discipline | enum | general_fitness / bodybuilding / powerlifting / olympic_weightlifting; specializes movement selection while `goal` retains rep-range meaning |
| focus_muscle_targets | array | canonical muscle id + point count; total points capped at 5 |
| focus_exercise_ids | string[] | ordered unique normalized strength exercise ids, including hydrated custom rows; max 3; empty preserves generator fallback |
| deprioritized_muscle_group_ids | int[] | canonical muscle ids; capped at 5 and mutually exclusive with focus |
| limitation_tags | enum[] | conservative movement-family filters; known tags only, ordered and unique; see `Movement-Limitations-Spec.md` |
| limitation_notes | text? | local injuries/limitations planning note |
| loading_increment_kg | float | generic kg step used by generator/progression; copied from the active `GymProfile` or edited directly |
| available_weights_kg | float[] | optional fallback exact load inventory for equipment-constrained progression; copied from the active `GymProfile` or edited directly |
| dumbbell_weights_kg | float[] | optional exact dumbbell load inventory |
| kettlebell_weights_kg | float[] | optional exact kettlebell load inventory |
| cable_weights_kg | float[] | optional exact cable-stack load inventory |
| machine_weights_kg | float[] | optional exact machine load inventory |
| band_resistance_kg | float[] | optional estimated resistance checkpoints for banded movements; bands vary by stretch and angle |
| machine_station_profiles | array? | optional named machine stations; each maps bundled or hydrated custom machine exercise ids to exact stack checkpoints and an optional station increment; see `Machine-Inventory-Spec.md` |
| bar_weight_kg | float | bar used by the plate calculator; copied from the active `GymProfile` or edited directly |
| available_plates_kg | float[] | plate denominations available per side for barbell loading; copied from the active `GymProfile` or edited directly; also derives barbell progression/generator load steps when no exact load list overrides it |

**Standard barbell presets.** `lib/plates.ts` `standardBarbellEquipmentKg(units)` defines two
presets that set `bar_weight_kg`, `available_plates_kg`, and `loading_increment_kg` together: kg
(20 kg bar; 25/20/15/10/5/2.5/1.25 kg plates; 2.5 kg step, identical to the long-standing defaults)
and lb (45 lb bar; 45/35/25/10/5/2.5 lb plates; 5 lb step), stored in kg rounded to three decimals.
First-run setup that picks pounds applies the lb preset only when the plan still holds the untouched
kg defaults, so a restored or edited setup is never overwritten. The Plan screen offers both presets
and edits the bar and plates in the lifter's display unit while storing kg. The plate calculator fits
plates with a 0.01 display-unit tolerance so three-decimal kg storage of lb plates cannot leave an
exact 5 lb step one 2.5 lb pair short.

### Settings (one per local install)
Device-local app preferences and launch state. These are user-owned records included in full JSON backups.

| Field | Type | Notes |
|---|---|---|
| id | singleton PK | |
| units | enum | kg / lb display preference; fresh installs default to lb, saved preferences remain unchanged, and this is the only home of the field (it is not on `PlanConfig`) |
| default_rest_seconds | int | default rest timer duration |
| bodyweight_kg | float | kg internally; latest body metric may update it |
| onboarding_completed_at | datetime? | null means show first-run setup; final confirmation writes the plan and settings together in one transaction, so a failed save leaves setup incomplete and neither record partially updated |

### GymProfile + GymEquipment
Named local equipment environments (e.g. "Home", "Commercial Gym"). A profile is a source record
included in full JSON backup/restore. Applying a profile copies its equipment/loading fields into
`PlanConfig` so the current generator/progression paths keep one read contract.
Any operation that applies, summarizes, or uses a named profile captures its `GymProfile` parent and
`GymEquipment` children in one transaction; saving a profile also reads the source `PlanConfig` in
the same write boundary, so profile metadata and equipment cannot be mixed across concurrent edits.
Deleting a profile clears its optional links from `PlanConfig` and every `Program` in the same
transaction, preserving copied equipment settings, program prescriptions, and logged history.
Every program-creation and duplication path validates a non-null gym link inside its write
transaction shared with gym deletion; a missing profile rejects the entire program graph.

### GymProfile
| Field | Type | Notes |
|---|---|---|
| id | uuid PK | |
| name | text | user-visible profile name |
| bodyweight_only | bool | when true, generator restricts to body-only exercises |
| loading_increment_kg | float | generic kg step for progression/generator rounding |
| available_weights_kg | float[] | optional fallback exact load inventory for equipment-constrained progression |
| dumbbell_weights_kg | float[] | optional exact dumbbell load inventory |
| kettlebell_weights_kg | float[] | optional exact kettlebell load inventory |
| cable_weights_kg | float[] | optional exact cable-stack load inventory |
| machine_weights_kg | float[] | optional exact machine load inventory |
| band_resistance_kg | float[] | optional estimated resistance checkpoints for banded movements; bands vary by stretch and angle |
| machine_station_profiles | array? | optional named station records copied into `PlanConfig`; each maps machine exercise ids to exact stack checkpoints and an optional station increment |
| bar_weight_kg | float | bar used by the plate calculator |
| available_plates_kg | float[] | available plate denominations per side for barbell loading; used for plate breakdowns and barbell loading-step rounding |
| created_at / updated_at | datetime | |

### GymEquipment
| Field | Type | Notes |
|---|---|---|
| id | uuid PK | |
| gym_profile_id | FK | |
| equipment | text | dataset equipment label such as `barbell`, `dumbbell`, `machine` |

`MachineStationProfile` is an additive nested value used by both `PlanConfig` and `GymProfile`:

| Field | Type | Notes |
|---|---|---|
| id | string | local nested-record identity |
| name | text | user-facing station name |
| exercise_ids | string[] | normalized machine exercise ids served by the station; one exercise maps to at most one station after normalization |
| available_weights_kg | float[] | optional exact stack checkpoints; falls back to generic machine/fallback inventories when empty |
| loading_increment_kg | float? | optional station-specific kg step; null uses the plan step |

### BodyMetric
Local body-composition snapshot. These records power the Body tab's weight/body-fat/measurement trends and can later sync with Apple Health / Android Health Connect. They are user-owned local data, exportable and deletable.

| Field | Type | Notes |
|---|---|---|
| id | uuid PK | |
| logged_at | datetime | snapshot date; current composition views and bodyweight-setting sync use only rows at or before the evaluation time |
| bodyweight_kg | float? | kg internally; latest non-null value may update `Settings.bodyweightKg` for recovery/strength calculations |
| body_fat_pct | float? | 0-100 |
| chest_cm | float? | optional measurement |
| waist_cm | float? | optional measurement |
| hips_cm | float? | optional measurement |
| arm_cm | float? | optional measurement |
| thigh_cm | float? | optional measurement |

Measurements are stored in centimeters. Like weight (stored kg, shown in the user's unit), they are displayed and entered in inches when `Settings.units` is `lb` (1 in = 2.54 cm) and in centimeters for `kg`.
| note | text? | optional local note |

Body composition is evaluated as history, not as a forecast: future-dated imported or manually entered
snapshots remain local source data and exportable, but do not become the latest snapshot, trend point,
or synced bodyweight until their `logged_at` timestamp arrives. Exact-boundary snapshots remain visible.
Creating, updating, or deleting a body-metric row and synchronizing the latest usable bodyweight into
`Settings.bodyweightKg` share one read-write transaction over both tables, so the value consumed by
recovery and strength cannot be left half-updated by a failed or concurrent write. A newly created
metric uses an add-only write, so a generated-id collision cannot replace an existing snapshot.

### ProgressPhoto
Local progress photo record. Photos are private on-device source data for the Body tab; they do not
feed recovery, strength, volume, targets, or other derived analytics. Full JSON backups include the
image data so a local restore can recreate the gallery without cloud storage.

| Field | Type | Notes |
|---|---|---|
| id | uuid PK | |
| taken_at | datetime | photo date; current gallery and before/after comparisons use only rows at or before the evaluation time |
| pose | enum | front / side / back / other |
| image_data_url | text | PNG/JPEG/WebP/GIF data URL stored locally |
| note | text? | optional local note |
| created_at | datetime | insertion timestamp |

Progress-photo history is evaluated by `taken_at`, not insertion order: future-dated imported or
manually entered photos remain private local source data and exportable, but do not become the latest
gallery item or comparison image until their photo date arrives. Exact-boundary photos remain visible.
Newly created photos use an add-only write, so a generated-id collision cannot replace an existing
gallery source row.

### ExerciseFeedback
One current, user-owned preference record for an exercise. This is source data for recommendation
selection, not a derived score and not a replacement for logged sets. See `Exercise-Feedback-Spec.md`.

| Field | Type | Notes |
|---|---|---|
| id | text PK | deterministic local key for the exercise |
| exercise_id | FK/text | normalized exercise id; preserved if content is unavailable |
| rating | int? | 1–5 quality/usefulness rating |
| recommendation | enum? | more / less / exclude; null means no preference |
| rest_seconds | int? | preferred 0–3600 second rest target when no explicit slot prescription exists |
| created_at / updated_at | datetime | local timestamps |

---

## Logging entities (the core)

### Workout
A single session (planned or completed).

| Field | Type | Notes |
|---|---|---|
| id | uuid PK | |
| name | text | "Pull Day", "Push Day", custom |
| started_at / completed_at | datetime? | |
| status | enum | planned / in_progress / completed; `planned` is also the paused local-session state |
| source | enum | generated / manual / template / program / import |
| program_id | FK? | program provenance for program-derived workouts |
| program_template_id | FK? | template day used to create the workout |
| program_cycle_index | int? | cycle when the program workout was started |
| generation_reasons | text[] | deterministic user-facing reasons captured by the live generator; empty for non-generated plans |

Program provenance is source-scoped: a workout with `source = program` carries both
`program_id` and `program_template_id`, while non-program sources keep the program provenance
fields null. `program_cycle_index` remains nullable for legacy compatibility, although current
program starts write it together with the two links.

Workout schedule context is a derived projection from `PlanConfig.schedule_days` or the active
`Program.schedule_days`, using local browser calendar time; the app does not persist a
`scheduled_for`/"today" field. `Program.gym_profile_id` remains program source context, while
switching a gym profile changes only future plan/generator inputs and does not add a profile
snapshot to existing workouts. Calories and volume are derived from the logged `ExerciseSet`
rows and are not persisted on `Workout`. Achievement totals, weekly progress, and streaks count
completed sessions only through the evaluation time; future-dated completed rows remain local
source data but do not represent completed history yet.
The current dashboard analytics loader applies the same as-of-now boundary to logged sets:
future-dated rows remain local source data but are excluded from current weekly target history,
Volume Mix, Top Exercises, Recent PRs, and Cycle Comparison until their `logged_at` time arrives.
Each asynchronous derived-data pipeline captures one finite evaluation timestamp before its reads
and threads that same value through range selection, future-row filtering, calculation, and any
relative date label. Mounted analytics refresh on a shared one-minute foreground clock and on
focus, visibility, or page restoration; eligible future rows and calendar rollovers therefore update
without a source write. Hydrating edited custom exercise definitions also invalidates their derived
analytics, including edits from another tab. Local weekly-history query windows subtract calendar
weeks rather than fixed elapsed milliseconds so the oldest week stays complete across DST.
A dashboard-wide frozen clock is deliberately not persisted: each Dexie live
query may refresh independently when its source rows change, while paired values within one card
(for example current Strength plus its trend, or recovery plus the controlled-top-set prompt) share
one snapshot boundary. Next Workout and On-demand Workout are deliberate exceptions because they
render authored plan/catalog state rather than timestamped history; their numeric cursors and inputs
are still normalized before display or generation.
The Log history query also refreshes at the nearest future workout start/completion or set-log
timestamp and when the app returns to the foreground, so future-dated workouts and sets enter history
at their boundary without requiring another database write.
Workout Home's recent-workout query follows future completed-workout start/completion timestamps and
also refreshes when the app returns to the foreground, so eligible sessions appear without another
database write.
The active workout's set query applies the current-time boundary to set rows and grouped child bouts,
and refreshes at the nearest future timestamp or when the app returns to the foreground. This keeps
future-dated source rows out of live set lists, counts, and totals until they occur.
Historical workout reports use the selected report's completion time as their boundary for both
the selected session rows and the derived report sections; live or legacy incomplete rows use the
current evaluation time. Exact-boundary logged sets remain eligible.
CSV-imported workouts start at the session's earliest source time and complete at the latest
retained matched set, so the historical cutoff includes the whole imported performance without
extending completion to unmatched rows. Individual set timestamps remain unchanged.
History-facing workout lists, exercise-history sessions, and last-workout summaries apply the same
boundary to workout timestamps and logged set rows.
Exercise History reads its related workouts, slots, sets, and grouped child bouts in one read-only
snapshot. A mounted history view refreshes at its next future source-row boundary and when the app
regains focus or visibility, so time-filtered rows and its 1RM trend can update without another
database write.
Program-adherence summaries apply the same inclusive boundary to completed program workouts,
including their latest-workout summary; future-dated completed or started rows remain local source
data but do not represent completed adherence history yet.
Saved-template starts using `latest_logged` or `current_recommendation`, and program starts using
current progression, apply the same evaluation-time boundary to `ExerciseSet.logged_at`; future rows
remain local source data but cannot change a newly instantiated prescription early. Both saved-
template adaptation modes and program progression snapshot the relevant `WorkoutExercise`
prescriptions and `ExerciseSet` performance rows in one read-only transaction, so a concurrent atomic
edit is wholly before or after adaptation rather than mixing an old slot with new logged performance
(or vice versa).

### WorkoutExercise
An exercise slot within a workout, in order.

New manual slots verify that their owning workout still exists inside the same read-write
transaction that inserts the slot. The transaction includes both `workouts` and
`workoutExercises`, so a stale library selection after workout deletion rejects without
creating an orphan slot or making the full backup unrestorable.

Library frequency is a derived view, not a field on this slot or the Exercise record. It counts
distinct `Workout.id` values with `status = completed` for each `exercise_id` when a linked
`WorkoutExercise` owns at least one non-warm-up `ExerciseSet` with positive reps, duration, or
distance. Workout and set timestamps must be visible at the evaluation time. Repeated slots or
sets for the same exercise in one workout count once; planned/in-progress workouts and empty
slots do not count. The Library recomputes the ranking from source rows after logging, deletion,
import, or restore.

| Field | Type | Notes |
|---|---|---|
| id | uuid PK | |
| workout_id | FK | |
| exercise_id | FK | |
| order_index | int | stable position within the workout; removals may leave gaps so remaining program provenance stays aligned; new manual slots append after the current maximum |
| is_focus | bool | the highlighted "Focus Exercise" |
| superset_group | int? | same value = grouped as a superset/circuit |
| target_sets / target_reps / target_weight_kg | num? | prescription from generator |
| min_reps / max_reps | int? | optional paired progression bounds for rep-based slots; `min_reps >= 1`, `max_reps >= min_reps`; null for timed/activity slots |
| progression_mode | enum? | optional `reps_first` / `weight_first` strategy for this rep-based slot; absent uses the active plan goal default; null for timed/activity slots |
| set_type | enum? | optional default for rep-based working sets: `normal`, `backoff`, `amrap`, `drop`, or `myo`; absent/null means Normal; a `drop`/`myo` default seeds one empty follow-on bout on a fresh workout; actual logged `ExerciseSet.setType` (and its `SetSegment` children) remains authoritative; null for timed/activity slots |
| tempo_notes | text? | optional concise execution cue for rep-based work (for example, `3-1-1`); trimmed on write and null for timed/activity slots |
| target_rir | int? | optional desired reps in reserve for each non-warm-up working set; 0–10; actual `ExerciseSet.rir` remains authoritative |
| target_duration_s | float? | optional starting target for generated strength timed intervals or authored timed activity presets; null when no starting duration is prescribed |
| round_durations_s | float[]? | optional exact per-round timed targets; when present, length matches `target_sets` and values are positive seconds |
| round_rest_seconds | int[]? | optional exact per-round rest targets; when present, length matches `target_sets` and values are non-negative seconds |
| warmup_sets | WarmupSetPrescription[]? | optional generated or authored ramp-up plan; up to four entries with positive reps and optional non-negative kg; null for timed/activity and legacy rows |
| rest_seconds | int? | for the rest timer |
| progression_action | enum? | add_reps / increase_weight / hold / deload / blocked; nullable when no recommendation was applied |
| progression_reasons | text[] | explain why generated or program-start reps/weight changed |
| selection_reasons | text[] | explain why the generator selected this exercise; empty for manual/template/program slots |

### ExerciseSet (atomic record — mirrors WorkoutExport.csv)
| Field | Type | CSV column | Notes |
|---|---|---|---|
| id | uuid PK | | |
| workout_exercise_id | FK | | |
| set_index | int | | order within the exercise |
| reps | int? | Reps | |
| weight_kg | float? | Weight(kg) | |
| duration_s | float? | Duration(s) | cardio / timed |
| distance_m | float? | Distance(m) | cardio |
| incline | float? | Incline | machine/treadmill |
| resistance | float? | Resistance | machine |
| set_type | enum? | setType | additive logged-set label: `normal`, `warmup`, `backoff`, `timed`, `amrap`, `drop`, or `myo`; absent on legacy rows |
| side | enum? | side | additive per-row side for unilateral custom strength logging: `left` / `right`; null/absent for bilateral or legacy rows; one side is one atomic logged record |
| is_warmup | bool | isWarmup | **excluded from strength/PR/volume math** |
| note | text? | Note | |
| multiplier | float | multiplier | per-side loading (e.g. dumbbells = 2.0) |
| partial_reps | int? | partialReps | optional count of additional partial reps completed after the full `reps` count; non-negative; each contributes 0.5 load-rep credit to volume/recovery only |
| rir | int? | | reps in reserve, 0–10; optional effort signal for progression |
| hit_failure | bool | | true when the set reached failure / no more reps |
| logged_at | datetime | Date | |

Every new `ExerciseSet` must reference a currently existing `WorkoutExercise` and its owning
`Workout`. Both `logSet` and `logGroupedSet` read that relationship inside the same read-write
transaction that inserts the set; the transaction includes both parent tables, so stale logger
submissions and removal are serialized. A removed parent rejects without writing set or child rows.
When no `logged_at` is supplied, new sets in a completed workout use its completion timestamp;
live workouts and legacy completed workouts without a timestamp use the current time. Explicit
timestamps retain their existing validation, and grouped child bouts inherit the parent timestamp
unless separately authored. Backfilled/correction rows therefore belong to the selected session's
report and calendar period without rewriting existing logs or changing historical report cutoffs.

> There is no stored `is_pr` flag. Personal records are derived on demand (`findPRSetIds` in
> `engines/strength.ts`) as a running all-time best est-1RM per exercise over working sets, so
> editing or deleting a logged set can never leave a stale PR marker behind.

> For load-based volume and recovery, **effective rep credit** = `full_reps + (partial_reps × 0.5)`;
> effective load = effective rep credit × `weight_kg × multiplier` (working sets only), plus the
> same calculation for each ordered `SetSegment` child.
> `partial_reps` remains an actual logging detail, not a full-rep count. Weekly target progress is
> set-based, and strength/PR/progression math continues to use full reps only.
> `set_type` is descriptive for plain rows: `normal`, `backoff`, and `amrap` remain working sets;
> `warmup` is synchronized to `is_warmup = true`; and `timed` remains governed by the existing
> duration/activity rules. `drop` and `myo` identify a parent set that may carry child bouts under
> the contract below. Legacy rows without `set_type` infer `warmup` from `is_warmup`, `timed` from
> a positive duration, and `normal` otherwise.
> `side` is descriptive logging metadata only. A unilateral exercise records each side as its own
> atomic row; bilateral and legacy rows leave it null/absent. It does not multiply, pair, or otherwise
> alter volume, recovery, strength, target, or progression math.

### SetSegment (advanced drop/myo bouts)

A drop set or myo-rep/rest-pause set is one logical `ExerciseSet` performed between ordinary rest
periods, with additional ordered bouts at changed or repeated load. The parent keeps the top set
(drop) or activation set (myo) in its existing `reps`, `weight_kg`, `partial_reps`, `rir`, and
`hit_failure` fields. Each later bout is a normalized child record. This preserves existing
straight-set semantics and avoids inflating set indexes, rest-timer events, or weekly set counts.

| Field | Type | Notes |
|---|---|---|
| id | uuid PK | |
| exercise_set_id | FK | parent `ExerciseSet`; cascade-delete with the parent |
| segment_index | int | 0-based, gap-free order after the parent bout |
| reps | int | required positive full-rep count |
| weight_kg | float? | kg internally; descending for drops and normally equal to the parent for myo, but those coaching conventions are not storage constraints |
| partial_reps | int? | optional non-negative partial-rep count; each receives the shared 0.5 load/recovery credit |
| rir | int? | optional effort at the end of this bout, 0–10 |
| hit_failure | bool | whether this bout reached failure |
| rest_seconds | int? | non-negative intra-set rest before this bout; myo is commonly about 10–20 seconds |
| logged_at | datetime | defaults to the parent timestamp; remains independently exportable source data |

Derived-math contract:

- **Volume and recovery:** sum the parent bout and every valid child bout. Each child uses its own
  rep/load fields and the parent multiplier, exercise identity, bodyweight proxy, muscle links, and
  analytics scope.
- **Strength, est-1RM, and PRs:** parent only. Fatigued drop/mini-set bouts are not independent
  max-strength signals.
- **Weekly targets, calorie set counts, and ordinary set counts:** parent only, so one grouped set
  still counts as one working set.
- **Progression:** parent only for the current straight-set recommendation rules. Child effort may
  become additional context in a future explicitly specified progression model.

Validation rules: children require a non-warm-up, non-timed parent whose `set_type` is `drop` or
`myo`; a typed parent with zero children is valid while entry is in progress; child ids and sibling
indexes are unique, and sibling indexes normalize to contiguous 0-based order. Orphans, children
under another set type, and children under warm-up/timed rows are invalid. Changing a parent away
from `drop`/`myo` is rejected while children exist rather than silently deleting source data.

Active entry follows `Grouped-Set-Logging-Spec.md`: a newly authored group validates and commits
one parent plus at least one child atomically, then starts ordinary rest once. Existing typed parents
may temporarily have zero children while being corrected. Child CRUD never creates another logical
set or rest-timer event, and the active logger never enforces coaching conventions such as descending
drop-set load as storage constraints.

The normalized table is intentionally the canonical shape. An inline `segments[]` property on
`ExerciseSet` would make child mutation and indexing ambiguous and would duplicate source records
inside the parent. Full-fidelity portability therefore lives in JSON backup format v9. The legacy
workout CSV remains one row per parent `ExerciseSet`; it preserves a `drop`/`myo` parent label but
does not flatten child bouts, because the CSV has no stable parent identity with which to rebuild
mixed grouped and ordinary sets. A CSV re-import consequently restores the parent only; users need
the full JSON backup for lossless app restoration.

The dashboard's current-week **Volume Mix** is an additional derived view, not a persisted field or
replacement for the existing total-volume calculation. Loaded movements contribute external-load
volume using the effective-load formula. Bodyweight movements split added load into external-load
volume and a per-exercise bodyweight-proxy volume using the same conservative proxy table used by
the recovery and strength engines; warm-ups and timed rows are excluded.

The dashboard's current-week **Top Exercises** list is another derived view over the selected
analytics scope. It groups logged working sets by normalized exercise, ranks up to three exercises
by the same total volume (including bodyweight-proxy volume), and displays working-set/full-rep
counts. It excludes warm-ups, timed rows, and exercise links that cannot be resolved; it is not a
persisted field or replacement for the source log or existing engine math. Dashboard exercise names
wrap within narrow cards so volume and estimated-1RM values remain visible.

For an active structured program, the dashboard's **Cycle Comparison** is a derived view over the
latest two cycle indexes that contain logged rep-based working sets. It reports distinct logged
sessions, working sets, full reps, and total volume for each cycle, using the captured
`Workout.programCycleIndex` rather than the program's current pointer. In-progress logged rows are
included; warm-ups, timed rows, unresolved exercise links, and cycles without working sets are
excluded. The dashboard evaluates linked workout timestamps and `ExerciseSet.logged_at` through
the widget's current timestamp, so future-dated source rows remain local but cannot change the
comparison before they occur; exact-boundary rows remain eligible. No cycle summary is persisted.

Exercise History's detail metrics are another derived view over all logged sets for the selected
exercise. A valid history set is non-warmup with positive full `reps`; timed rows, zero/negative-rep
rows, and warm-ups are excluded. Total volume and best-set volume use the existing per-set volume
mix total in kg-reps (external load plus the exercise-specific bodyweight proxy); heaviest weight
uses the maximum non-negative external `weightKg × multiplier`. Total reps, best-set reps, and total
sets use full reps only. These metrics are presentation-only and are not persisted.

`WarmupSetPrescription` is a planned, non-logged ramp-up entry with `reps` and optional `weight_kg`.
It is copied with the workout slot and template prescription, but becomes an `ExerciseSet` only
when the user actually logs the warm-up. This keeps the logged-set source-of-truth invariant
intact.

---

## Template entities (P4 — Saved Workouts)

A **template is a plan, never a log**: it stores exercise *prescriptions* only, no `ExerciseSet`
rows, so the logged set stays the single source of truth. A template is the atomic reusable unit a
future structured `Program` (ordered templates + schedule + progression rules) will compose from.
See `Saved-Workouts-Spec.md`.

### WorkoutTemplate
| Field | Type | Notes |
|---|---|---|
| id | text PK | prefix `wt` |
| name | text | |
| notes | text? | |
| source | enum | manual / from_workout / generated |
| source_workout_id | text? | provenance back-link (null for manual/generated origin) |
| program_id | text? | forward-compat: owning Program (null = standalone saved workout) |
| program_order_index | int? | forward-compat: position within its Program |
| program_revision | int? | owning Program source-plan revision; null for standalone rows; legacy program rows default to 0 |
| is_rest_day | bool? | program-only explicit rest slot; standalone saved workouts and legacy rows default to false; rest slots have no `TemplateExercise` rows |
| created_at / updated_at | datetime | |

### TemplateExercise
Mirrors `WorkoutExercise`'s prescription fields so save-from-workout / instantiate-into-workout are
pure field copies.

| Field | Type | Notes |
|---|---|---|
| id | text PK | prefix `te` |
| template_id | FK | |
| exercise_id | FK | preserved verbatim even if the dataset later drops the id |
| order_index | int | contiguous within the template |
| is_focus | bool | |
| superset_group | int? | |
| target_sets / target_reps / target_weight_kg | num? | kg internally |
| min_reps / max_reps | int? | optional paired progression bounds for rep-based slots; both are required when present and `max_reps >= min_reps` |
| progression_mode | enum? | optional `reps_first` / `weight_first` strategy for this rep-based slot; absent uses the owning plan goal default; null for timed/activity slots |
| set_type | enum? | optional default for rep-based working sets: `normal`, `backoff`, `amrap`, `drop`, or `myo`; absent/null means Normal; copied into future workout slots; null for timed/activity slots |
| tempo_notes | text? | optional concise execution cue for rep-based work; copied into a workout slot and null for timed/activity slots |
| target_rir | int? | optional desired reps in reserve for each non-warm-up working set; copied into a workout slot; null for timed/activity slots |
| target_duration_s | float? | optional starting target for generated strength timed intervals or authored timed activity presets; copied into a workout slot when a template is instantiated |
| round_durations_s | float[]? | optional exact per-round timed targets; copied into a workout slot when a template is instantiated |
| round_rest_seconds | int[]? | optional exact per-round rest targets; copied into a workout slot when a template is instantiated |
| warmup_sets | WarmupSetPrescription[]? | optional generated or authored up-to-four-entry ramp-up plan copied into a workout slot when a template is instantiated |
| rest_seconds | int? | |

## Program entities (P4 - Structured Programs)

A **program is a plan, never a log**. It owns an ordered set of `WorkoutTemplate` days via
`WorkoutTemplate.program_id` and `program_order_index`. Starting a program day creates a fresh
workout; the logged sets from that workout remain the only performance source of truth. See
`Programs-Spec.md`.

### Program
| Field | Type | Notes |
|---|---|---|
| id | text PK | prefix `prog` |
| name | text | |
| notes | text? | |
| status | enum | active / library / completed / archived |
| source | enum | manual / generated / imported |
| revision | int | current source-plan revision; legacy rows default to 0; increments when regeneration or deletion of a used day preserves prior program-owned source rows |
| cycle_count | int | 1-52 |
| current_cycle_index | int | zero-based pointer |
| current_template_index | int | zero-based pointer into ordered program templates |
| workouts_per_week | int | copied from plan at creation/import time |
| schedule_days | int[] | Sunday = 0 through Saturday = 6 |
| session_duration_min | int | 10–180 minutes; generator time-budget target copied from PlanConfig and editable on the program |
| training_split | enum | mirrors `PlanConfig.training_split` |
| goal | enum | mirrors `PlanConfig.goal` |
| focus_muscle_targets | array? | optional editable program-generation intent using canonical ids and a five-point total cap; legacy rows default to empty |
| deprioritized_muscle_group_ids | int[]? | editable program-generation intent capped at five and mutually exclusive with focus targets; legacy rows default to empty |
| focus_exercise_ids | string[]? | optional ordered program-generation focus-lift intent; normalized unique strength-exercise ids, including hydrated custom rows, capped at three; legacy rows default to empty |
| gym_profile_id | FK? | optional selected gym profile |
| deload_mode | enum | none / first_cycle / last_cycle; applies a one-set, 10% load reduction to rep-based slots in the selected boundary cycle |
| equipment_preference | enum? | PlanConfig: free_weights / machines; absent = no preference. Ranking lean only, within allowed equipment |
| rir_ramp | bool? | absent/false = off. When true, rep-based slots without their own RIR target get RIR 3 in the first cycle down to RIR 1 in the last (RIR 4 on a scheduled deload cycle) |
| rep_scheme | enum? | static / linear / reverse_linear / undulating; absent = static. Moves each rep-based slot's target through its rep range across cycles (linear, reverse_linear) or training days (undulating) |
| created_at / updated_at | datetime | |

Program-owned `WorkoutTemplate` rows are the day plans. Standalone saved workouts keep
`program_id = null` and `program_revision = null`. A program's current day block is the rows whose
`program_revision` equals `Program.revision`; legacy program rows without the additive field are
treated as revision 0.

During build-from-scratch authoring, a program may temporarily own zero days and a day may
temporarily own zero `TemplateExercise` rows. These are source-plan editing states, not runnable
workouts: the program UI keeps an empty shell in the library, and workout creation rejects a
program with no days or a selected day with no exercises. Adding the first exercise creates the
same prescription shape used by other program paths, with standard starter sets/reps and the
device's default rest setting. Reordering changes only contiguous `order_index`; removing a slot
also removes only its future cycle overlays. No workout or logged-set row is created or rewritten by
authoring.

An explicit program rest day is an additive `WorkoutTemplate` flag (`is_rest_day = true`) with zero
`TemplateExercise` rows. It is a runnable program slot only in the sense that the active pointer may
land on it: starting it is rejected, and the user advances the pointer with the rest-day skip
operation. Marking a day as rest requires an empty day; unmarking it returns an empty training-day
authoring shell. Skipping or editing a rest slot never creates or rewrites a `Workout` or
`ExerciseSet`, and legacy rows without the flag normalize to a training day.

The program owns one shared ordered template block across its cycles; prescription edits mutate
those source templates, not individual cycle instances. The program editor can update one selected
slot, the current cycle through a `ProgramCycleOverride`, or every program-owned slot with the same
exercise id. A current-cycle overlay may also carry a replacement `exercise_id` for that slot while
leaving the shared source exercise and other cycles unchanged. Existing workouts and logged sets
remain historical source rows and are never rewritten by any scope.

Program cadence fields (`cycle_count`, `workouts_per_week`, `schedule_days`, and
`session_duration_min`) are editable source metadata after creation. Split and goal are also
editable snapshots; changing the goal can change the default progression mode used when a future
program workout starts, while explicit per-slot progression modes remain authoritative. Cadence
edits do not create or reorder `WorkoutTemplate` rows, and editing a completed program does not
implicitly restart it.

The optional program emphasis snapshot records the focus/deprioritized muscle intent used when a
generated program block was created and can be edited in program settings afterward. It is source
metadata for explainability and portability, not a replacement for the editable template
prescriptions or any logged set. Older local rows and backups may omit it and normalize to empty
arrays. Updating the global `PlanConfig` or the stored program intent does not rebuild the stable
program template block automatically.

An explicit `regenerateGeneratedProgram` operation rebuilds a generated, non-archived, non-completed
program from the stored cadence, split, goal, gym, emphasis, and focus-lift intent over the current
generator context. The stored goal becomes effective before weekly-target deficits and detailed
progression context are derived. A non-null stored gym id rehydrates equipment and loading fields from
that `GymProfile`; a missing profile rejects regeneration, while null keeps the current inline plan
equipment without attaching a named profile. With no program workout and no current-revision overlay
it replaces the unstarted block in place. Otherwise it increments `Program.revision`, retains the
prior program-owned templates
and slots so historical `Workout.program_template_id` links remain valid, creates a new current block,
and resets the pointer to cycle/day zero. Current-revision future edits are superseded but retained with
their old slots for full-backup fidelity; portable program export includes only the current revision.
No workout or logged set is created or rewritten. Manual/starter/imported, archived, and completed
programs remain ineligible.

Regeneration uses optimistic source-content validation, not timestamp equality alone: a read-only
transaction captures the target program, current-revision templates/slots/overlays, and existence of
any program workout. The replacement transaction rechecks that snapshot before writing, rejecting
concurrent changes with a reload/retry error even when timestamps collide. Property order is not a
change; unrelated programs and older source revisions are outside the guard. Generator computation
and live context loading occur outside the source transactions. This adds no persisted field or schema
version, and never locks or rewrites logged history for the duration of generation.

Program lifecycle is source metadata, not workout history: completing a program leaves its prior
workouts, logged sets, and source revisions intact. An explicit restart may reset a completed program's
cycle/day pointer and make it active again without changing the program id, templates, or historical
rows; duplicate the program when an independent history should be tracked. Deleting a program with any
workout provenance is rejected so its historical program and template links cannot become orphaned;
archive is the non-destructive alternative.

Program duplication captures the `Program` plus its current-revision `WorkoutTemplate`,
`TemplateExercise`, and `ProgramCycleOverride` rows in one read-only transaction before building the
fresh copy. The new program/source rows are then written in one read-write transaction, so a
concurrent source-plan edit is wholly before or after the snapshot rather than mixing program
metadata, day prescriptions, and overlays. Duplication never rewrites the source program or any
historical workout/log rows.

Creating a program from standalone saved workouts uses the same parent/child boundary: selected
`WorkoutTemplate` and `TemplateExercise` rows are captured in one read-only transaction before the
program-day records are built. The new program writes are atomic and the standalone sources remain
unchanged, so a concurrent saved-workout edit cannot split the copied day name from its prescriptions.

Deleting a single day referenced by any workout preserves the entire current source block and its
overlays as an older revision. A new revision contains fresh copies of only the surviving days,
slots, and cycle overlays, with remapped ids and unchanged prescriptions/provenance. Status and cycle
progress remain unchanged; the next-day pointer follows the surviving day identity, or the following
day (last remaining day when deleting the tail). Historical workouts, sets, and child bouts are never
rewritten. An unused day is removed in place along with its slots/overlays, without changing surviving
ids or the revision. Final-day and stale/foreign-day deletion is rejected. The provenance check and
plan writes share one transaction including `workouts`; full backup includes retained revisions and
portable program export includes only the current revision. See `Programs-Spec.md`.

### ProgramCycleOverride

An additive future-prescription overlay for one program-owned template slot in one zero-based
cycle. It stores the editable prescription fields plus an optional cycle-only replacement exercise
id. Authored or generated warm-up advice may be carried by the overlay so a current-cycle edit
does not silently fall back to the shared source plan.

| Field | Type | Notes |
|---|---|---|
| id | text PK | prefix `pco` |
| program_id | FK | owning `Program` |
| cycle_index | int | `0 <= cycle_index < Program.cycle_count` |
| template_exercise_id | FK | program-owned `TemplateExercise` slot |
| exercise_id | text? | cycle-only replacement exercise; null keeps the source template exercise |
| target_sets / target_reps / target_weight_kg | num? | effective cycle prescription |
| set_type | enum? | normal / backoff / amrap / drop / myo; timed and warmup are excluded |
| min_reps / max_reps | int? | paired rep bounds |
| progression_mode | enum? | reps_first / weight_first |
| tempo_notes | text? | execution cue |
| target_rir | int? | 0-10 desired RIR |
| target_duration_s | int? | positive timed target; clears rep-only fields |
| round_durations_s / round_rest_seconds | int[]? | optional timed round schedules |
| warmup_sets | WarmupSetPrescription[]? | optional up-to-four-entry ramp plan; absent inherits the source slot for legacy overlays, while explicit null clears it |
| rest_seconds | int? | future rest target |
| created_at / updated_at | datetime | overlay lifecycle |

The effective program slot is the cycle overlay when one exists, otherwise the shared template
slot. Editing `this_day` or `all_program` changes the shared source block and does not remove an
overlay. A replacement or deletion of the source slot removes its overlays. Redundant overlays that
equal the base prescription are not persisted. Current-cycle overlays are included in backup and
portable program export, and are never copied into historical workouts until a new workout is
instantiated.

---

## Derived / computed entities

These are **computed on demand** from the source rows (`ExerciseSet`, its `SetSegment` children,
`Workout`, `PlanConfig`, `Settings`, and exercise content) by the pure engines. None of them is a
Dexie table or a backup field; the tables below describe the shape each engine returns, not stored
records. Nothing needs rebuilding after an import, restore, edit, or delete: the next read derives
the current view. Adding a persisted cache later is a deliberate schema decision, not the default.

For generated workouts, the app captures `PlanConfig`, `Settings`, lookback-bounded `ExerciseSet`
rows, their referenced `WorkoutExercise` rows, and matching `SetSegment` children in one read-only
IndexedDB transaction. This keeps historical inputs mutually consistent if another tab edits or
deletes logged rows while generation is starting; no derived result is written. `ExerciseFeedback`
is read after that snapshot, and a named gym profile plus its equipment are resolved in their own
read-only snapshot, so those independent preference records are not part of the history transaction.

### MuscleRecoveryState (1 per muscle group)
The recovery model's output — powers the body map and the generator.

| Field | Type | Notes |
|---|---|---|
| muscle_group_id | FK | |
| fatigue | float 0–1 | accumulated from recent weighted volume, decays over time |
| last_trained_at | datetime? | |
| recovered_pct | float | 1 − fatigue, shown on the body map |

Each working set (and grouped child bout) adds fatigue to its muscles proportional to
`effective_load × exercise_muscle.weight`, decaying exponentially with a per-muscle half-life. The
implemented model, constants, and worked examples live in `Recovery-Model-Spec.md`.

### StrengthScore (time-series)
| Field | Type | Notes |
|---|---|---|
| scope | enum | exercise / muscle_group / overall |
| ref_id | FK | exercise or muscle id (null for overall) |
| value | float | est-1RM (exercise) or aggregate "strength score" (muscle/overall) |
| computed_for_date | date | one point per day with activity, computed when a chart asks for the series |

The current strength engine uses the configured estimator (Epley by default; Brzycki is an alternative) documented in `Strength-Scoring-Spec.md` for exercise values and derives the muscle/overall scores from those values. Exercise History derives projected 3RM and 10RM loads by inverting the same selected formula; these presentation metrics are not persisted as additional source records.

### WeeklyTarget + MuscleTargetProgress
| Field | Type | Notes |
|---|---|---|
| week_start | date | |
| muscle_group_id | FK | |
| target_sets | float | goal (e.g. 12) |
| completed_sets | float | Σ of exercise_muscle.weight for in-week working sets with positive full reps (primary 1 / secondary 0.5); excludes warm-ups, typed or legacy timed/activity rows, and non-positive reps. A grouped parent credits once; child bouts do not add target sets. |

Overall weekly % = Σ completed / Σ target across groups.

### Aggregates for the Log tab
Workout count, current streak (consecutive weeks meeting `workouts_per_week`), milestones/badges, and the calendar (per-day session duration) are all queries/derived counters over `Workout` — no separate schema needed beyond optional cached counters.

---

## Import & export

- **Import:** `exercises.json` → `Exercise` (including normalized `force`, `equipment`, and `category` labels) + `ExerciseMuscle` (apply raw→canonical map, set weights 1.0/0.5) + `ExerciseImage`. Equipment labels are stored directly on `Exercise`; Equipment is a logical vocabulary, not a stored table. Backfill pass fills missing values from app-authored, reviewed tables (`app/src/db/contentBackfill.ts`); no third-party data is merged in.
- **Workout CSV import:** each import is additive and mints fresh `Workout`/`WorkoutExercise`/`ExerciseSet` ids. Rows matching a set already in history (same exercise, logged second, reps, weight to the gram, duration, effective set type, and normalized side) are skipped and counted as `duplicateSetsSkipped`, so re-importing an export or the same file adds nothing rather than double-counting derived recovery, targets, and records (issue #46). Duplicate matches use row counts: each existing set suppresses one imported match, and any additional identical rows remain separate logged sets. Left and right rows stay distinct; absent legacy sides match null bilateral sides. Export writes numeric fields rounded to six decimals. All three tables are written add-only in one transaction: a generated-id collision rejects the entire import without overwriting any existing logged row.
- **External workout CSV import:** Strong, StrongLifts, Hevy, Fitbod, and FitNotes iOS/Android headers are detected and parsed locally. Preview shows valid sets, unmatched exercise names, and malformed entries before confirmation. Unknown source names can be explicitly matched to a library exercise during preview; that selected id is used for the logged sets and duplicate guard without creating a permanent alias. Strong unlabeled weights use a user-selected kg/lb unit; StrongLifts unpacks numbered set columns and reads kg/lb from their headers; Hevy and FitNotes use explicit column or row units; Fitbod already labels weight in kg and distance in metres. Strong, StrongLifts, and Hevy preserve separate same-day workouts and source titles. Fitbod and FitNotes form one dated workout per day because their CSVs lack a session identifier. All six reuse the same additive three-table transaction and set duplicate guard. Only automatically or explicitly matched sets are added; see `External-Workout-Import-Spec.md` for supported columns, limits, and loss boundaries.
- **Export:** `ExerciseSet` joined up to exercise name → the current `WorkoutExport.csv` columns, including optional `partialReps`, `setType`, and trailing `side`; the parser continues to accept the older 11-column, 12-column, and 13-column exports for compatibility with data already created by the app. CSV export reads logged sets, their referenced `WorkoutExercise` rows, and referenced custom-exercise names in one read-only IndexedDB transaction, so concurrent edits or deletes of those persisted rows cannot mix versions in the exported file. Bundled exercise names come from the static catalog. Grouped child bouts are intentionally JSON-only; CSV export carries the parent row and its `drop`/`myo` label but cannot losslessly restore `SetSegment` children.
**Full JSON backup (format v9):** `Settings`, `PlanConfig`, `GymProfile`, `GymEquipment`, `Program`, `Workout`, `WorkoutExercise`, `ExerciseSet`, `SetSegment`, `BodyMetric`, `ProgressPhoto`, `ExerciseFeedback`, `CustomExercise`, `WorkoutTemplate`, `TemplateExercise`, and `ProgramCycleOverride` source records export together as an `HypertrophyOS` backup file. Optional per-round timed schedule arrays, `progressionMode`, `setType`, `tempoNotes`, `targetRir`, `warmupSets`, `machineStationProfiles`, `programRevision`, `isRestDay`, and cycle-only `exerciseId` are additive fields on the existing plan/profile/workout/template/program/override records, `ProgramCycleOverride` and `SetSegment` are additive tables/arrays, `partialReps`, logged `setType`, and logged `side` are additive fields on `ExerciseSet` records, `ExerciseFeedback.restSeconds` is an additive field on the existing feedback record, and custom exercise `note`, `aliases`, `bodyweightLoadFraction`, strength-only `trackingMetric`, and strength-only `laterality` are additive content fields; old backups default missing planned `setType`, `warmupSets`, `machineStationProfiles`, `programRevision`, `isRestDay`, and cycle-only `exerciseId` values to empty/zero/false/null, infer missing logged `setType` from their existing warm-up and duration fields, treat missing custom laterality or logged side as bilateral/null, and restore v1–v8 files with an empty segment array, while legacy custom rows default the tracking cue to reps. Restore replaces local user-owned records on the device; normalization rejects duplicate source-record primary ids, orphaned/mistyped segment children, and mismatched workout program/template ownership before transactional replacement; recovery, strength, targets, PRs, calories, and achievements rebuild from the restored source records while persisted generator explanations are restored with their workout records. **Restore accepts every shipped version** (v1–v9 and applies each field's nullable/empty default when newer fields are absent); export always writes the current version.
- **Backup table-array validation:** restore accepts every shipped version (v1–v9), defaulting
  additive fields and tables only when absent before their introduction. Once a table is part of a
  backup version, its key must be present as an array (empty when it has no rows); otherwise the
  backup is rejected before the replace transaction so malformed input cannot silently erase
  local records.
- **Full-backup snapshot consistency:** all 16 source tables are read in one read-only IndexedDB
  transaction. A concurrent multi-table save/delete is wholly before or after that snapshot, never
  split between parent and child arrays. Export does not create, update, or delete source records;
  missing Settings/PlanConfig singletons use the normal reader defaults in memory without seeding
  the database. Existing singleton normalization and deterministic export ordering are preserved.
  Serialization happens after the read transaction completes, and a failed table read rejects the
  export instead of returning a partial file. This changes neither Dexie schema v11 nor JSON format
  v9; v1–v9 restore compatibility remains unchanged. Regression coverage includes an empty database,
  legacy singletons, grouped-set insert/delete from a second connection, failed reads, and a full
  grouped-log export/restore round trip.
- **Same-device erasure:** after explicit user confirmation, wait for the one-time legacy migration,
  clear the local rest-timer key, delete the old `workout-app` database before the current
  `hypertrophyos` database, then reload into first-run onboarding. Deleting whole databases includes all
  current and future user-owned source tables without changing Dexie schema v11 or backup v9.
  If deleting the legacy database fails, do not delete the current database: an old copy must not
  reappear after a nominal wipe. Exported files and public app/photo caches are separate.
- **Workout template JSON (format v1):** one `WorkoutTemplate` plus its `TemplateExercise` slots can
  be exported as a portable `kind: "workout_template"` HypertrophyOS JSON file. Import is additive:
  it mints fresh local ids, clears stale source/program links from the exporting device, and leaves
  existing workouts/templates untouched. The optional `data.customExercises` array carries every
  referenced user exercise definition; imported custom rows receive fresh ids and all slot references
  are rewritten to those local ids.
- **Program JSON (format v1):** one `Program` plus its ordered `WorkoutTemplate` day plans,
  `TemplateExercise` slots, and optional `ProgramCycleOverride` rows can be exported as a portable
  `kind: "program"` file. The optional `data.customExercises` array carries every referenced user
  exercise from focus intent, template slots, or cycle-only replacements. Import is additive and
  rewrites all program/template/slot/override/custom ids locally; older files without the optional
  arrays remain valid, while a `custom_*` reference without its definition is rejected.
- **Portable-export snapshot consistency:** template JSON reads `WorkoutTemplate`, its slots, and
  referenced `CustomExercise` definitions in one read-only transaction over those three tables.
  Program JSON reads `Program`, its current-revision days/slots, cycle overlays, and all referenced
  custom definitions in one read-only transaction over those five tables. A concurrent atomic edit
  is wholly before or after the file's source snapshot, never mixed across its parent/child/content
  reads. Focus-only and cycle-replacement definitions come from persisted source within that same
  boundary, not a tab's hydrated content cache. Existing normalization, deterministic ordering,
  missing-source errors, and portable v1 shapes remain unchanged; JSON serialization occurs after
  the snapshot completes. Failed reads reject instead of returning partial files. Export writes no
  source/default rows and does not change the hydrated catalog, schema, or backup versions.
- **Template-instantiation snapshot consistency:** starting a saved workout reads its
  `WorkoutTemplate` and `TemplateExercise` rows in one read-only transaction before applying any
  optional logged-history progression adaptation. The subsequent workout/slot writes remain one
  read-write transaction, so a concurrent prescription edit is wholly before or after the source
  snapshot rather than producing a mixed parent/slot session. The template is never mutated and no
  logged set is created by instantiation; generator-based regeneration keeps its existing live
  context path after the template-existence check.
- **Template-save snapshot consistency:** saving a workout as a reusable template reads its
  `Workout` and ordered `WorkoutExercise` rows in one read-only transaction before building the
  template records. The subsequent template/slot writes remain one read-write transaction, so a
  concurrent source edit is wholly before or after the snapshot rather than producing a template
  with mixed workout metadata and prescriptions. The source workout and its logged sets are never
  mutated, and an empty source workout is rejected before any template row is written.
- **Template-duplication snapshot consistency:** duplicating a saved workout reads its
  `WorkoutTemplate` and ordered `TemplateExercise` rows in one read-only transaction before
  building the fresh copy. The subsequent template/slot writes remain one read-write transaction,
  so a concurrent edit is wholly before or after the snapshot rather than producing a copy with
  mixed saved-workout metadata and prescriptions; the source template remains unchanged.

---

## Implemented engine contracts
The original Phase 2/3 intelligence placeholders are now implemented as pure, unit-tested
functions over the logged-set source of truth:

1. **Recovery model math** — fatigue accumulation, muscle-specific decay, and capacity are
   defined in `Recovery-Model-Spec.md` and implemented in `app/src/engines/recovery.ts`.
2. **Est. 1RM and rep-max projections** — working-set values from the configured estimator (Epley
   default) and the derived 3RM/10RM
   projections are defined in `Strength-Scoring-Spec.md` and implemented in the strength engine
   and Exercise History helpers.
3. **Muscle strength scores** — per-exercise values roll up through the canonical 14-group
   involvement weights into per-muscle and overall scores as defined in
   `Strength-Scoring-Spec.md`.
4. **Workout generator** — plan, recovery, weekly-target, variability, selection, prescription,
   and assembly stages are defined in `Workout-Generator-Spec.md` and implemented in
   `app/src/engines/generator.ts`.

The formulas and tunable values remain deliberately adjustable as real logged data accumulates;
that is calibration work, not an unimplemented engine or a missing source schema.
