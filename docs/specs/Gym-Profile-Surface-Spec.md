# Gym Profile Surface — Workout Tab

## Purpose

Gym profiles are local equipment environments. The Plan screen remains the full editor, while the
Workout tab should make the equipment context visible at the moment a user starts or generates a
session.

## Source contract

- `PlanConfig.activeGymProfileId` identifies the selected profile.
- `GymProfile` and `GymEquipment` remain the source records for named profiles.
- `GymProfile.machineStationProfiles` carries optional named machine loading metadata; applying a
  profile copies it into `PlanConfig.machineStationProfiles` with the other loading fields.
- Applying a profile uses one transaction over `GymProfile`, `GymEquipment`, and `PlanConfig` to
  copy the parent profile and its equipment/loading fields together, because the generator and
  progression paths read those copied plan fields. A saved profile is built from a plan read inside
  the same profile/equipment/plan transaction; its fresh profile and equipment rows use add-only
  writes so an id collision cannot replace another local profile. Explicit program generation
  captures a selected profile plus its equipment rows in one read-only snapshot.
- Profile summaries also read the parent and child tables in one read-only transaction, so a tab
  cannot display a profile name from one revision with an equipment count from another.

## Plan-editor behavior

Saved gym-profile names in My Plan wrap inside narrow phone cards so the full user-entered name
remains readable beside profile actions.

## Workout-tab behavior

- When profile summaries are available, Workout Home shows a compact active-profile row before
  workout actions: profile name, equipment count, configured machine-station count, and loading
  step in the selected display unit, plus a 44px link to the full Plan editor. Without an active
  profile, the row names the inline Plan settings without a large empty-state card. Long active
  profile names wrap on narrow phones while keeping the Plan link visible.
- Every saved profile is available as a compact switch action. The active profile is marked and
  cannot be re-applied; another profile's action is guarded against double taps and reports storage
  failures without navigating away.
- When no profile is active, the surface says that inline Plan settings are in use. When no profiles
  exist, it offers a link to create one in Plan.
- Switching a profile changes only the plan/equipment context. It does not rewrite an existing
  `Workout`, `WorkoutExercise`, or `ExerciseSet`; an already active session keeps its persisted
  prescriptions and log.

## Persistence and compatibility

This is a read/switch surface over existing `GymProfile`, `GymEquipment`, and `PlanConfig` records.
Machine stations are additive nested fields on those existing records; there is no new table, Dexie
migration, backup-version change, or new derived source of truth.

## Verification

Workout Home coverage proves the active profile context is visible and that a profile switch calls
the existing operation without navigating. Existing profile builders and backup tests continue to
cover record and compatibility behavior.
