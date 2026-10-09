# On-Demand Workouts Spec

## Purpose

On-demand workouts are a small, local catalog of ready-to-start sessions for users who want a
workout without configuring the generator or first saving a template. They are a convenience
surface on top of the existing workout logger, not a second logging model.

## Invariants

- The catalog is bundled with the app and works offline. It never fetches a workout or exercise
  plan from a service.
- Each entry has a stable slug, a display name, a short description, an approximate duration, and
  ordered exercise prescriptions. Rep-based prescriptions use positive `targetSets`,
  `targetReps`, and rest seconds. Timed activity prescriptions use a positive `targetSets` round
  count, `targetReps = null`, a positive `targetDurationS`, and rest seconds.
- Timed activity prescriptions reference cardio or stretching exercises and use the existing
  duration logger. `targetDurationS` is only a starting value; the logged `ExerciseSet.durationS`
  remains the source of truth for the user's actual activity.
- Entries reference exercises by their bundled display name and resolve to the normalized exercise
  id at runtime. If a future content build removes an exercise, that entry is hidden rather than
  creating a broken workout slot.
- Starting an entry creates a normal `Workout` plus `WorkoutExercise` prescription rows and zero
  `ExerciseSet` rows. The logged set remains the source of truth.
- Catalog workouts use the existing `template` workout source because they are fixed plans, but
  do not create a persisted `WorkoutTemplate` row. The user can use the existing “Save as
  template” action after starting one.
- Starting an on-demand workout does not mutate `PlanConfig`, recovery state, active programs, or
  the catalog. It is a “today only” choice.
- The start action is disabled while another workout is in progress or another workout-start
  mutation is running.

## Bundled catalog

The bundled catalog is intentionally equipment-light and currently includes:

- Bodyweight Foundation
- Quick Bodyweight Strength
- Minimal Upper Body
- Lower Body + Core
- Dumbbell Foundation
- Full-Body Dumbbell
- Resistance Band Basics
- Barbell Basics
- Pull + Arms
- Kettlebell Conditioning
- Cable Push + Triceps
- Barbell Lower Body
- Dumbbell Lower + Pull
- Bodyweight Core + Conditioning
- Steady Cardio Starter
- Cardio Interval Rounds
- Mobility Reset

The catalog can grow through additional authored entries as long as each entry remains fully
resolvable from the bundled library and keeps the same fixed-prescription contract. Entries are
not personalized recommendations; the recovery-aware generator remains the transparent
personalized path.

The entries are authored data, not claims that the app is prescribing a medical or individualized
training plan.

## UI

Workout Home shows an “On-demand workouts” section after the lifter's saved and recent workouts.
The top of the screen has a 44px “Jump to ready workouts” link that scrolls directly to this
section, keeping ready-to-start options reachable without moving the catalog ahead of the lifter's
own workouts and history.
The section provides a local search over workout names, descriptions, exercise names, and the
approximate duration shown on each card, so the catalog remains easy to browse as authored entries
grow. Duration matches the displayed `N minutes` text as well as its numeric value. Each matching
card exposes the duration, description, ordered exercise prescriptions (sets and reps or timed
rounds, with rest targets), and a single start action. Users can review the actual starting targets
before choosing a workout. After starting, the user enters the existing active-workout flow and can
save the session as a reusable template.
Start controls have workout-specific accessible names, and the section exposes the active start as
a busy status. If no bundled entry resolves, the section explains that no on-demand workout is
available in that build. If a search has no matches, the section explains that and offers a
clear-search action. A failed start leaves the controls usable, reports an inline error, and does
not create a workout shell.

## Tests

- Every shipped entry resolves all of its exercise references and has valid positive prescriptions;
  timed entries additionally preserve the activity target contract.
- Unknown slugs fail clearly; unavailable content does not produce partial sessions.
- The pure record builder creates a template-sourced workout with ordered prescription rows and no
  sets.
- The UI calls the start callback with the stable slug, guards duplicate starts, and exposes its
  empty, busy, and error states accessibly.

## Non-goals

The catalog does not add a new database table, backup version, program type, network catalog, or
social/template marketplace. A timed entry may be a fixed multi-round activity preset over the
existing logger. Users can now author fixed timed rounds through the existing saved-workout and
program-day prescription editors, including exact per-round duration/rest schedules; the bundled
catalog remains fixed content rather than a user-authored interval marketplace.
