# Per-Machine Inventory — Gym Profiles

## Purpose

Gym profiles already capture equipment categories and generic load inventories. This contract adds a
small, local-first refinement for selectorized and plate-loaded machine stations whose stacks do not
share one useful load list.

## Source contract

`PlanConfig.machineStationProfiles` is the runtime copy read by the generator and progression paths.
`GymProfile.machineStationProfiles` is the saved-profile source copy. Saving a plan as a profile and
applying a profile copy the station records just like the existing equipment and loading fields.

Each `MachineStationProfile` contains:

- `id` — local nested-record identity;
- `name` — a user-facing station name such as `Leg press` or `Cable row station`;
- `exerciseIds` — one or more normalized bundled or hydrated custom machine exercise ids served by
  that station;
- `availableWeightsKg` — optional exact stack checkpoints, in kg;
- `loadingIncrementKg` — optional station-specific kg step, or `null` to use the plan step.

The Plan editor can map a machine exercise to at most one station. Normalization keeps the first
station's mapping when a backup or edited payload repeats an exercise id. Empty or malformed station
records are discarded, and all numeric values are clamped through the existing kg inventory rules.

## Loading precedence

For a machine exercise:

1. use the first mapped station's non-empty `availableWeightsKg`, when present;
2. otherwise use the generic machine inventory;
3. otherwise use the plan fallback exact-load list;
4. otherwise round through the applicable increment.

The station `loadingIncrementKg` overrides the generic plan increment when present. Barbell plate
rounding and all non-machine equipment rules are unchanged. A station is a loading constraint, not a
new exercise-eligibility rule: equipment availability still comes from the plan/profile equipment
categories.

## UI and persistence

My Plan exposes optional named machine stations, machine-exercise mapping, exact stack checkpoints,
and a station increment. Exercise mapping is a searchable, touch-friendly checklist capped at 20
exercises per station; an exercise can belong to one station, and selecting it in another station
moves the mapping there. Moving a station's last mapped exercise confirms before removing that
station and its stack settings.
The machine selector includes the current bundled and hydrated custom content library, so a custom
machine exercise created or restored after the screen module loads is available on the next render.
The Workout tab reports the count of configured stations in the active profile context. Editing
inline plan station data clears the active profile link, matching other direct equipment edits;
switching profiles changes only `PlanConfig`.

Station metadata is additive nested source data on the existing `PlanConfig` and `GymProfile` rows.
There is no new Dexie table, migration, backup version, CSV field, logged-set field, or derived
cache. Older IndexedDB rows and v1-v7 JSON backups default to an empty station list. Existing
`Workout`, `WorkoutExercise`, and `ExerciseSet` rows are never rewritten by station edits or profile
switches.

## Verification

Cover normalization and duplicate mapping, station loading precedence and progression rounding,
Plan editing, profile save/apply, full-backup round trips, and the unchanged generic fallback path.
