# Superset Execution Spec

*P4 local-first execution behavior for generated superset and circuit groups.*

## Purpose

The generator stores a `supersetGroup` on non-competing `WorkoutExercise` rows and shortens
their prescribed rest. The active workout must make that relationship actionable instead of
presenting grouped cards as unrelated exercises with an `S1` badge. A generated group may be a
two-member superset or a three-member circuit; both use the existing field and execution path.

## Execution contract

- A valid generated group contains two or three non-competing strength exercises. Its members are
  contiguous in generated order and retain their relative order within the group.
- The generator's `maxCircuitMembers` configuration defaults to `3`; a group never exceeds that
  bound and is never created with fewer than two members.
- A candidate may join a group only when it is not the focus exercise, is in a strength-family
  category, shares no canonical muscle link with any existing member, and has no primary muscle
  region in common with any existing member. Cardio and timed activities are never group members.
- Standard active-workout mode renders a group as one labeled execution block. A two-member block
  tells the user to alternate one set of each exercise; a three-or-more-member block tells the
  user to complete one round in order before repeating the block.
- Guided mode flattens the same execution sections, so the next/previous controls move through
  every group member consecutively.
- Persisted workouts are handled defensively: if a legacy or manually edited workout has members
  of the same group separated by another exercise, the active-workout view brings the valid group
  members together while preserving the first-seen section order. A group with only one member is
  treated as a normal exercise.
- Standard active-workout mode exposes an optional local editor for manual groups. The user can
  select two or more currently ungrouped strength slots; the operation validates that every slot
  belongs to the current workout, assigns a fresh group id, and moves the selected slots together
  at the first selected position while compacting `orderIndex`. Exercise names in its selection
  cards wrap on narrow phones while keeping the selection state visible.
- Existing groups can be ungrouped from the same editor. Grouping and ungrouping change only
  `WorkoutExercise` metadata/order; they never create, rewrite, or delete `ExerciseSet` rows.
- Grouping and ungrouping are single-flight operations: acquire a synchronous in-flight guard before
  persistence, release it on success or failure, and do not rely only on a rendered disabled state
  to prevent rapid duplicate requests.
- Manual grouping does not rewrite target reps, target weight, or rest prescriptions. Cardio and
  timed/stretching slots are not offered as manual superset selections.
- Existing `WorkoutExercise` fields remain the source of truth. No database, backup, or analytics
  schema change is needed; the current per-exercise `restSeconds` values continue to drive the
  rest timer.

## Non-goals

- Drag-and-drop reordering beyond the selected-group compaction described above.
- Common-load normalization.
- Changing the logged-set source of truth or rest-timer persistence.

## Verification

- Pure generator coverage proves deterministic two/three-member grouping, compatibility guards,
  contiguity, focus/activity exclusion, and the configured group-size bound.
- Execution-section coverage proves variable-length groups render as one block, while the active
  workout surface uses superset copy for pairs and circuit copy for three-or-more-member groups.
