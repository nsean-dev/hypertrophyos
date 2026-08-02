# Workout Reports Spec

## Purpose

The completed-workout detail route is the local-first post-workout report. It should make the
logged session useful immediately while keeping every value derived from the source-of-truth
`Workout`, `WorkoutExercise`, and `ExerciseSet` rows.

## Report contract

For a completed workout, the report presents:

- duration, completed exercise count, working-set volume, and estimated calories;
- personal records detected by the existing strength engine;
- weekly muscle-target progress using the canonical 14-group, primary/secondary weighted target
  calculation;
- recovery impact for the session, including overall recovery and the most fatigued/fresh muscles;
- next-session hints produced from the existing report helper.

The existing exercise/set detail remains available below the report so users can inspect the exact
logged rows. Warm-ups remain visible there but are not included in PR, volume, or target math.

## Sharing

“Share Report” generates the existing enhanced plain-text report. It uses the browser Web Share API
when available and falls back to the clipboard on browsers that do not expose it. “Copy Report”
remains available as an explicit clipboard action. The payload contains workout/report information
only; it does not include body metrics, plan settings, or backup data.

Sharing is best-effort and non-blocking: cancellation or unavailable browser APIs leave the local
workout untouched and surface a short status message.

## Persistence and invariants

- No new table, field, Dexie version, or backup version is needed.
- Reports are rebuilt from logged sets and current derived engines whenever the completed workout
  detail is opened.
- A report failure must not hide the basic workout detail or prevent local history access.

## Tests

- Render a completed report with PR, target, recovery, and next-session sections.
- Generate and copy the enhanced text report.
- Use Web Share when available and retain clipboard fallback behavior.
- Keep loading, missing, empty, and report-failure states usable.

## Non-goals

Image/card rendering, cloud sharing, public links, and aggregate/year-in-review reports are later
additive work. The first pass is text-first and browser-native.
