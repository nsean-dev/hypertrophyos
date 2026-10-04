# Exercise Replacement Spec

## Purpose

Exercise replacement is a session-level action for choosing a comparable movement when the planned exercise is unavailable, uncomfortable, or a poor fit for the current equipment. It is a local-first convenience over the existing workout plan; it does not create a second exercise history or relabel completed work.

## Contract

`listReplacementCandidates(current, input)` is a pure ranking function. It returns deterministic candidates from the current normalized exercise library — bundled rows plus hydrated local custom rows — and never writes user data. Custom rows use the same eligibility and ranking rules as bundled rows; they are available once custom-content hydration has completed. Candidates must:

- exclude the current exercise;
- stay in the same strength category family (`strength`, `powerlifting`, `olympic weightlifting`, or `strongman`), or the exact non-strength category;
- respect the active experience level, equipment allow-list, and bodyweight-only setting; when an
  equipment allow-list is active, missing equipment metadata is not enough to establish eligibility
  and the candidate is excluded;
- not match any selected `PlanConfig.limitation_tags` movement family; see `Movement-Limitations-Spec.md`;
- share at least one canonical muscle group with the current exercise, preferring primary-to-primary overlap;
- use the current `ExerciseFeedback` records when available, including `exclude` as a ranking penalty rather than an absolute dead end when every alternative is excluded.

Ranking is transparent and stable. The configured weights prefer primary-muscle overlap, then supporting-muscle overlap, matching mechanics and equipment, the plan's consistent/balanced/varied preference, and durable feedback. Staple lifts from `lib/stapleExercises.ts` earn `stapleBonus` (40: above one extra shared supporting muscle, matching mechanic, or matching equipment, and half of a shared primary muscle, so a squat is offered Front Squat and lunges rather than Box Squat with Chains), minus a tiny per-position step so the more canonical staple leads; *recommend less* removes it and *recommend more* grants it to any lift, and staple candidates carry the reason "Widely used staple lift". Without it, the many exact ties resolved alphabetically and a bench press was offered "Neck Press" first. Remaining ties resolve by exercise id. Each result carries short reasons suitable for the replacement picker.

The variability signal uses the generator's rolling recent-exercise window (14 days by default):
any non-warmup logged set counts, including bodyweight and timed work; warm-ups and older rows do
not count, and future-dated rows become eligible only when their timestamp arrives. While history
is unavailable, the ranker omits variability adjustments and reasons rather than treating every
exercise as novel. A loaded empty map means the user has no recorded exercise use in the window and
is eligible for the normal varied preference. The ranker
retains exercise timestamps and evaluates them against the window at picker render time, so old
history expires and future-dated entries become eligible without a database write or periodic poll.

## Mutation guard

`replaceWorkoutExercise(workoutExerciseId, replacementExerciseId)` runs in a read/write Dexie transaction. It verifies that the slot exists, the replacement is a known normalized library exercise (bundled or hydrated custom) and differs from the current exercise, and that the slot has no `ExerciseSet` rows. If any set exists, the operation rejects without changing the slot. This prevents a completed history from being silently attributed to another movement.

On success, the same slot id, workout link, `orderIndex`, focus flag, superset group, target
sets/reps, rep bounds, progression mode, working-set type default, target RIR, and rest duration are
preserved. `targetWeightKg`, `targetDurationS`, `roundDurationsS`, `roundRestSeconds`, `warmupSets`,
`tempoNotes`, `progressionAction`, `progressionReasons`, and `selectionReasons` are cleared because
those values describe the exercise that was replaced and must not be transferred as if they were
load, timing, execution, progression, or selection advice for the new movement.

For a program-derived workout, the session replacement remains session-only by default. After the
unlogged slot is replaced, the active card may offer an explicit opt-in to update future sessions
from the owning program day. `applyProgramReplacementFromWorkout(workoutExerciseId,
originalExerciseId)` verifies the program provenance, source template link, no-set guard, and the
original exercise/order match before copying the current replacement to the template. Exactly one
source slot must match; absent or duplicate matches reject rather than updating an arbitrary row.
The source template and owning program timestamps update atomically; the current workout and all
logged-set rows remain unchanged.

## UI scope

The standard active-workout card exposes `Replace` while the slot is unlogged. The picker shows ranked alternatives and reasons, reports an empty candidate pool honestly, and routes mutation failures through the existing error surface. Once a set is logged, the control is disabled with an explanation. Guided mode keeps its existing quick-log surface and can use the standard card when a user needs replacement controls.

Structured program source replacement is also a separate plan-editing surface defined in
`Programs-Spec.md`. It uses the same ranker from the program-day editor and changes future program
sessions only. The active-workout surface can opt into the same source update after a session
replacement, but it never relabels an already-created workout or logged set.

## Non-goals

This session-level slice does not define custom-exercise CRUD; it consumes already-hydrated custom
rows through the same ranker. It does not mutate standalone saved templates from the active-workout
surface, infer a movement-pattern taxonomy beyond the existing dataset fields, or migrate/relabel
logged history. Its optional structured-program update is limited to the exact
unlogged source slot for the current program day; broader scoped edits remain deferred. Standalone
saved-template replacement and structured program-source replacement are separate plan-editing contracts in
`Saved-Workouts-Spec.md` and `Programs-Spec.md`; both reuse this ranker without changing the
logged-set guard.

## Verification

- Pure ranking tests cover bundled and hydrated-custom candidates, muscle/category/equipment/experience/bodyweight/limitation filters, feedback and variability scoring (including unavailable versus known-empty history), exclusion fallback, reasons, and deterministic ties.
- Operation tests cover preservation/clearing behavior, unknown and same-exercise rejection, and the logged-set guard.
- Card tests cover candidate display, successful replacement, session-only program scope, explicit
  future-program approval, and the disabled state after a set is logged.
