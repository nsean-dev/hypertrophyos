# Movement Limitations Spec

*A conservative, local-first planning guard for users who need to avoid movement families. This is not medical advice and does not diagnose, treat, or clear an injury.*

## Contract

`PlanConfig.limitation_tags` is an ordered, unique array of zero or more stable tags:

| Tag | User-facing label | Movement family guarded |
|---|---|---|
| `avoid_overhead` | Overhead work | Overhead presses, behind-the-neck work, jerks, snatches, and other explicitly overhead movements |
| `avoid_horizontal_press` | Horizontal pressing | Bench/chest/floor presses, push-ups, dips, flyes, and pec-deck movements |
| `avoid_knee_dominant` | Knee-dominant work | Squats, lunges, leg presses/extensions, step-ups, and wall/sissy-squat movements |
| `avoid_hip_hinge` | Hip hinging | Deadlifts, Romanian/stiff-legged deadlifts, good mornings, swings, hip thrusts/bridges, back extensions, and pull-throughs |
| `avoid_spinal_flexion_rotation` | Spinal flexion / rotation | Crunches, sit-ups, rollouts, leg/knee raises, wood chops, twists, side bends, and explicit torso-rotation work |
| `avoid_impact` | High impact | Plyometric exercises and explicitly named jumps, hops, bounds, sprints, running, burpees, skaters, or skips |

The existing `PlanConfig.limitation_notes` remains an advisory free-form note. It is displayed and
backed up but is never parsed as a safety rule.

## Matching policy

The shared text classifier uses the normalized exercise name, category, and text instructions. A
tag blocks an exercise only when a strong explicit movement marker matches the family above; it
must not infer a limitation from a muscle group alone. This avoids silently blocking every exercise
that happens to involve a body area and keeps the rule explainable against the current dataset.

Unknown or incomplete metadata does not bypass an explicit marker, but it also does not invent a
movement classification. Custom exercises use the same name/instruction matcher; users can still
exclude an ambiguous custom exercise through the existing exercise-feedback control.

Bundled instructions load on demand while generation and replacement remain synchronous. The
content split therefore precomputes a compact positive-tag index from the full bundled catalog using
the same text classifier. `exerciseMatchesLimitation(exercise, tag)` reads that index for bundled
rows, so every classification is identical before and after instruction hydration; catalog tests
enforce the invariant against all exercises and tags. Custom-exercise instructions are already in
memory and continue through the live text classifier.

## Where the guard applies

- Workout generation filters strength, cardio, and stretching candidates before ranking.
- Session-level replacement filters candidates before ranking.
- Existing workouts, saved templates, programs, and logged `ExerciseSet` rows are never rewritten.
- If a limitation removes every eligible candidate for a muscle or activity, the generator returns
  the reduced session and records the normal no-eligible-candidate note; it never violates the
  selected limitation merely to fill the time budget.
- Generated-workout explanations include the active limitation labels so the user can see that the
  guard was applied.

## Persistence and compatibility

`limitation_tags` is a source-of-truth plan preference. It is included in the existing JSON backup
shape without a backup-version bump because old backups omit the field and restore it as `[]`.
Live rows are normalized to the known tag set, deduplicated, and kept in the documented option
order. No Dexie table or schema migration is required.

Pregnancy mode, medical assessment, automatic diagnosis, and automatic exercise modification are
out of scope for this slice.
