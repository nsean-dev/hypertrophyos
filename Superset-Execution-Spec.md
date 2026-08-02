# Superset Execution Spec

*P4 local-first execution behavior for generated superset groups.*

## Purpose

The generator already stores a `supersetGroup` on paired `WorkoutExercise` rows and
shortens their prescribed rest. The active workout must make that relationship actionable
instead of presenting two unrelated cards with an `S1` badge.

## Execution contract

- A valid generated group contains two non-competing exercises. Its members are contiguous in
  generated order and retain their relative order within the pair.
- Standard active-workout mode renders a group as one labeled execution block containing both
  exercise cards. The block tells the user to alternate one set of each exercise before repeating
  the block.
- Guided mode flattens the same execution sections, so the next/previous controls move through
  the two members consecutively.
- Persisted workouts are handled defensively: if a legacy or manually edited workout has members
  of the same group separated by another exercise, the active-workout view brings the valid group
  members together while preserving the first-seen section order. A group with only one member is
  treated as a normal exercise.
- Existing `WorkoutExercise` fields remain the source of truth. No database, backup, or analytics
  schema change is needed; the current per-exercise `restSeconds` values continue to drive the
  rest timer.

## Non-goals

- Manual group creation, unbundling, or drag-and-drop reordering.
- Variable-length circuits or common-load normalization.
- Changing the logged-set source of truth or rest-timer persistence.
