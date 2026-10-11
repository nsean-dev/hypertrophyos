# Focus Exercise Selection — Specification

## Purpose

The existing `focusExercisesEnabled` plan toggle enables a focus slot, but previously the
generator chose that slot implicitly. This spec makes the user's cornerstone lifts explicit while
keeping the generator recovery-aware and equipment-safe.

## Plan contract

`PlanConfig.focusExerciseIds` is an ordered, unique list of at most three exercise ids. The Plan
screen manages the list from the bundled strength library plus hydrated user-owned custom strength
rows and stores the ids as a local plan preference. An empty list is valid and preserves the
existing fallback behavior. A custom row remains usable only while its local content record is
available; the generator's existing metadata and eligibility guards remain authoritative.

- When `focusExercisesEnabled` is false, the list is ignored for generation but retained for the
  next time the toggle is enabled.
- When the toggle is true, an eligible selected lift receives the configured generator focus bonus
  during exercise ranking. The first selected lift that is actually chosen is marked `isFocus` and
  moved to the front of the workout.
- A selected id does not force an exercise into a workout. Existing strength-category,
  equipment/bodyweight, experience, recovery, scheduled-muscle, feedback, and deduplication
  constraints still apply. An excluded exercise remains excluded when another eligible candidate
  exists.
- If no selected lift is eligible and the toggle is enabled, the generator falls back to the top
  eligible compound for the day's primary muscle, as it did before this feature.

## UI behavior

The Plan screen exposes a searchable, mobile-friendly list of bundled and hydrated custom
strength-family exercises. Exercise names wrap within narrow phone cards so the full name remains
readable beside its selection state. Tapping an exercise toggles it in the preference list and
shows the current selection count; a fourth selection is refused. The selected ids remain local and export through
the existing PlanConfig inside full JSON backups; older backups without the field normalize to an
empty list. The selector reads the current in-memory library so a custom exercise created, restored,
or edited after the screen module loads is available on the next render.

## Persistence and invariants

This is a PlanConfig field, not a new source table, so no Dexie schema migration is required. The
field is normalized to non-empty unique strings and capped at three values. It does not alter
`WorkoutExercise` or `ExerciseSet` source-of-truth semantics; the generated `isFocus` flag remains
workout-slot metadata and all logged sets remain authoritative.

## Verification targets

- Plan persistence clamps duplicates and over-limit ids and restores older backups with `[]`.
- The pure generator prioritizes an eligible selected lift, marks exactly one selected lift as
  focus, and retains fallback behavior when the selection is unavailable.
- Plan UI can search, select, deselect, and enforce the three-lift limit.
