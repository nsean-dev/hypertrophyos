# Generator Explainability — Specification

HypertrophyOS should make its transparent programming choices legible without exposing
proprietary-looking scores or turning explanations into a second source of truth. This slice
keeps the generator pure, captures the context it produced, and shows it in active and completed
workout surfaces.

## Persisted contract

Generated output carries two additive arrays:

- `Workout.generationReasons` — ordered, user-facing reasons for the session's muscle emphasis,
  recovery guards, weekly-target/focus settings, activity decisions, and any skipped work.
- `WorkoutExercise.selectionReasons` — ordered, user-facing reasons for why that exercise was
  selected for its primary muscle or activity slot. `progressionReasons` remains the separate
  explanation for reps/load changes.

Both arrays are metadata derived from the same generator inputs as the workout. They do not drive
recovery, targets, strength scores, reports, or any other analytics, and they never replace the
logged `ExerciseSet` source of truth.

## Reason rules

- A split-generated session explains the selected day and recovery-aware eligible muscles.
- A Pick Muscles session explains the selected canonical muscles instead of pretending the split
  chose them.
- Existing guard notes (for example, a severely fatigued muscle or ineligible activity) are
  preserved in `generationReasons`.
- Every generated session states the selected exercise-rotation preference in
  `generationReasons`: familiar-lift continuity, a balance of familiar and new options, or
  eligible not-recently-used lifts when possible.
- If a focus lift was selected, the session explains whether it came from the user's focus-lift
  list or from the top eligible compound fallback.
- Exercise reasons identify the primary muscle, movement family/coverage, and relevant
  continuity, variety, feedback, focus, or activity context. A single-primary movement uses
  `Primary mover for X.`; a movement with multiple primary muscles lists all of them as
  `Primary movement for X and Y.` (with the canonical order from the exercise record). Reasons
  are deterministic and do not expose internal ranking scores or tunable constants.
- Manual, imported, template, program, and on-demand records receive empty arrays because they do
  not have a live generator-selection context. Their existing progression reasons remain intact.
- Replacing an unlogged exercise clears both exercise-specific progression and selection reasons;
  grouping, logging, and editing sets do not alter explanations.

## UI

- Active workouts expose a compact **Why this workout?** disclosure when generation reasons exist.
- Each standard/activity exercise card exposes **Why this exercise?** reasons when selection metadata
  exists; workout detail exposes those selection reasons plus the persisted progression action and
  reason text when present.
- The active guided-log implementation may show the session disclosure from the shared workout
  shell; guided-card-specific explanation polish remains compatible with its execution surface.

## Backup and compatibility

Full JSON backup advances to format v7 because the exported source-record shape gains arrays.
Restore accepts versions 1 through 7; v1–v6 files and local rows created before this slice
normalize missing `generationReasons` and `selectionReasons` to `[]`. Export also writes explicit
empty arrays for older local rows. No Dexie index or table change is required.

Template/program records intentionally do not copy generator explanations: they remain editable
plans, while each instantiated workout starts with empty explanation arrays unless it is produced
by the live generator.

## Non-goals

- Ranking-score dumps, black-box confidence claims, or chatbot coaching.
- Changing the recovery, target, strength, or progression calculations.
- Adding explanations to native/wearable or cloud-sync surfaces.
