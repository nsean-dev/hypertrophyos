# Progression Rules - Specification

*A transparent, local-first progression engine for set and weight targets. This is
separate from the workout generator: the generator chooses exercises and set
budgets, while this engine explains how the next prescription should move after
real logged performance.*

## Goal

Given a previous prescription, recent working sets, and available loading
constraints, return the next target reps/weight plus a user-facing explanation.
The engine must stay pure and rebuildable from the logged set history.

## Inputs

- Previous prescription:
  - `sets`
  - `reps`
  - `weight_kg` (nullable for unloaded bodyweight work)
  - `rep_range` as `[min, max]`
- Recent performance:
  - working sets only; warm-ups are ignored
  - duration-based/timed rows are excluded before adaptation, including legacy rows that still
    carry stale reps or load; the pure engine receives only rep-based performance and warm-ups
  - reps, weight_kg, and optional effort fields (`rir`, `hit_failure`)
  - `weight_kg` is the actual load recorded for that working set, not the workout slot's target
  - grouped `drop`/`myo` records contribute the parent top/activation set only; child
    `SetSegment` bouts remain fatigue/volume evidence, not straight-set progression inputs
- Progression mode:
  - `reps_first`: add reps inside the rep range before increasing load
  - `weight_first`: increase load once the lower bound is solid
- Loading constraints:
  - default kg increment
  - optional explicit available weights, selected by the caller from the active
    equipment-specific inventory for dumbbells, kettlebells, cables, machines,
    band-resistance checkpoints, or the fallback exact load list; mapped machine stations
    take precedence over the generic machine inventory and may provide their own increment;
    an empty list means no exact inventory was supplied, so the configured increment applies
  - barbell calls may pass an increment derived from the configured plate
    denominations when no explicit exact load list is supplied

## Output

- `target_sets`
- `target_reps`
- `target_weight_kg`
- action: `add_reps`, `increase_weight`, `hold`, `deload`, or `blocked`
- reason strings suitable for the UI or a workout report

## Rules

1. Warm-up sets and null-rep sets do not count.
2. If there is no usable recent performance, keep the prior target and explain
   that more data is needed.
3. If the user misses the minimum rep target badly, deload by a configurable
   percentage and keep reps at the lower bound.
4. If the user misses the lower bound only slightly, hold the current target.
5. In `reps_first` mode:
   - if every working set reaches the top of the rep range, increase weight and
     reset reps to the lower bound.
   - otherwise, add one target rep when every working set reaches the current
     target.
6. In `weight_first` mode:
   - if every working set reaches the lower bound, increase weight.
   - otherwise hold or deload based on the miss severity.
7. Load-matched evidence protects progression:
   - when the prescription has a positive target load, every working set with a recorded
     `weight_kg` must match it within `PROGRESSION_CONFIG.weightMatchToleranceKg` (default 0.05 kg).
     This tolerance absorbs display-unit rounding while comparing kg values internally.
   - if any recorded load is null or differs beyond that tolerance, hold the prescription instead
     of adding reps, increasing weight, or deloading from performance at a different load.
   - callers that omit `weight_kg` entirely are treated as legacy/unknown and keep the prior
     reps-only behavior. A null field from a current logged set is known data, not an omitted field.
8. RIR/failure signals protect effort and fatigue management:
   - if any working set reports `rir >= highRirThreshold`, hold the current target. High
     reported spare reps are not evidence of a productive close-to-failure set and must not
     earn either an `add_reps` or `increase_weight` recommendation.
   - `highRirThreshold` is currently a single conservative ceiling of 3 because this pure
     engine does not receive training experience or exercise mechanic. The app's current
     `experience` and compound/isolation metadata are therefore not yet used to personalize
     this rule; the shared ceiling avoids rewarding an unverified effort estimate while that
     context remains outside the engine contract.
   - failure or zero RIR does not unlock an aggressive increase. With no mechanic input, the
     generic engine applies the same failure signal to compound and isolation work; a future
     context-aware rule can permit last-set isolation failure while being stricter for compounds.
9. Weight changes must round to available loading:
   - if a nonempty explicit weights list is supplied, choose the next loadable weight in the
     requested direction.
   - if the list is omitted or empty, round to the configured increment. For barbells, the
     generator derives this from the smallest configured paired plates.
   - if no heavier load exists when an increase is earned, return `blocked`
     with an equipment explanation.

## Data model impact

The first engine pass ran from existing `ExerciseSet` records and optional
in-memory effort fields. The P4 logging pass now persists `rir` and
`hit_failure` on `ExerciseSet` after updating `Data-Model.md`, so progression can
use actual logged effort signals while keeping the logged set as the source of
truth. `SetSegment` children are also source records, but the current prediction rule deliberately
ignores their fatigued follow-on reps/RIR/failure values. Any future segment-aware progression rule
must be separately specified and must not reinterpret those bouts as ordinary working sets.

## Generator integration

Generated workouts can pass the latest per-exercise progression history into the
workout generator. The generator still owns exercise selection and set budgets,
but it uses the progression recommendation for target reps/weight when detailed
history exists. If history is too sparse for this engine, the generator falls
back to its conservative last-weight step.

Saved workout templates can use the same engine at start time through an explicit
`current_recommendation` adaptation mode. The operation selects the latest logged session for each
template exercise as of one evaluation timestamp. Rows with `logged_at` after that timestamp remain
local source data and are excluded until their time arrives; an exact-boundary row remains eligible.
The operation keeps the saved template unchanged and copies the recommendation into the new
workout's exercise slots. Exercises without usable recent working-set history keep their saved
prescriptions. Program-derived workout starts use this same adaptation path automatically, using the
program's goal to select a default reps-first or weight-first mode, unless the slot carries an
explicit progression mode override. Duration-based activity slots are left
unchanged because their logger is time/distance-based rather than rep/weight-based.

For repeated `current_recommendation` starts, the prior rep and load targets come from the selected
session's `WorkoutExercise.targetReps` and `targetWeightKg` when those fields are present; otherwise,
each field falls back to the currently effective template prescription (then the highest usable
logged load for weight). This makes each new recommendation build on the last one without mutating
the saved template. The current effective slot continues to own `targetSets`, its rep range, and its
progression mode; in particular, a prior scheduled deload's reduced set count is not carried forward
as the normal set prescription. An explicit current-cycle program override supplies the target
baseline for that slot, while eligible logged performance still informs the recommendation.

When a template slot carries both optional `minReps` and `maxReps`, the caller passes that paired
range to the engine for the slot instead of the active plan goal's default range. `targetReps`
remains the current target inside the range; the recommendation may add reps up to `maxReps` or
reset to `minReps` after a load increase. Timed/activity slots clear or ignore the bounds. Legacy
templates without the pair continue to use the plan goal range.

Rep-based template slots may optionally carry `progressionMode`: `reps_first` or `weight_first`.
This overrides the plan goal's default mode for that slot and is copied into the fresh workout
slot. Timed/activity slots clear or ignore the mode, and legacy templates without it continue to
use the goal-based default.

Program boundary deloads are applied after this normal recommendation. The scheduled program
deload reduces working sets by one (minimum one) and lowers positive load targets by the configured
10% deload amount, rounded down through the active loading constraints. It keeps the recommended
rep target, reports the override in `progression_reasons`, and holds the load with an explanation
when the equipment inventory has no lighter option. Slots without a rep target and timed activity
slots are skipped; when there is no recent history, the saved template prescription is the base for
the scheduled deload.

## Tests

Cover at least:

- legacy timed rows retaining stale reps/load are excluded from generator and saved-template
  progression history and cannot alter latest eligible-session selection
- reps-first rep additions
- top-of-range weight increases
- hold behavior when logged loads differ from the positive target, including display-rounding tolerance
- explicit equipment inventory blocking
- deload after a severe miss
- scheduled first/last-cycle deloads, including set reduction, load rounding, blocked inventory,
  no-history, and timed-slot behavior
- high-RIR hold behavior, including a top-of-range set that previously earned the larger load step
- starting-prescription selection for original template, latest logged, and
  current recommendation modes
