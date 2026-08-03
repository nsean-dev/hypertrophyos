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
- Applying a profile uses the existing operation that copies equipment and loading fields into
  `PlanConfig`, because the generator and progression paths read those copied plan fields.

## Workout-tab behavior

- When profile summaries are available, Workout Home shows the active profile name, its equipment
  count, configured machine-station count, loading step, and a link to the full Plan editor.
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
