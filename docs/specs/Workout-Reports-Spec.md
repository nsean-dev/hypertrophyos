# Workout Reports Spec

## Purpose

The workout detail route is the local-first report/share surface. A completed session gets a rich
post-workout report, while a planned or in-progress session gets a lightweight prescription
summary. Completed metrics remain derived from the source-of-truth `Workout`, `WorkoutExercise`,
and `ExerciseSet` rows; planned sharing reads only the stored `WorkoutExercise` prescriptions.

## Report contract

For a completed workout, the report presents:

- duration, completed exercise count, working-set volume, and estimated calories;
- personal records detected by the existing strength engine;
- personal-record exercise names wrap on narrow phone cards so the record values stay visible;
- weekly muscle-target progress from all logged sets in the workout's calendar week through the
  report's completion time, using the canonical 14-group, primary/secondary weighted target
  calculation;
- recovery impact for the session from all prior and session logged sets through completion,
  including overall recovery and the most fatigued/fresh muscles;
- next-session hints produced from the existing report helper.

The completed exercise count is the number of distinct workout slots with at least one logged
non-warm-up row. A timed/cardio row therefore counts as completed work, while an empty slot or a
warm-up-only slot does not. Those partial and warm-up-only slots remain visible in the detailed
source rows even when they do not increase the completed count.

Calories are a resistance-only estimate, not measured total energy expenditure. The estimate needs
a valid bodyweight and rep-based working sets; if a workout contains timed/activity rows, its
calorie value is unavailable rather than applying the resistance-training MET to the entire mixed
session. Activity-only and mixed workouts therefore omit calories until an activity-specific
estimate has appropriate inputs. This keeps the report from presenting a partial or mismatched
estimate as the session total.
When timed/activity rows are present, the report shows an unavailable marker with a short
explanation; exported cards and text omit the unavailable calorie value.

The existing exercise/set detail remains available below the report so users can inspect the exact
logged rows, including optional partial-rep counts on rep-based sets. Warm-ups remain visible there
but are not included in PR, volume, or target math. When a slot carries persisted progression
metadata, workout detail also shows its advisory action and reason text alongside the exercise
rows; this explanation does not drive report calculations or replace the logged sets.

Report PR values use the strength engine's canonical est-1RM calculation, including bodyweight
proxy loads and the configured rep cap.
The mounted completed report subscribes to the source reads used by its full calculation, including
selected sets, grouped bouts, and prior history. Editing an existing row refreshes derived sections
without requiring a new row or navigation. Copy/share calculates a fresh report at invocation.
Shared activity details carry the actual logged duration as minutes:seconds and optional distance,
incline, and resistance, including warm-up activity rows; rep-based text retains its usual format.

For a planned or in-progress workout, the share summary contains the workout status, exercise order,
target sets/reps or duration, optional rep bounds, target load, rest, target RIR, set-type default,
and tempo cue. It does not claim completed volume, calories, PRs, recovery, or target progress. An
in-progress session's partial logged rows remain visible in the local detail but do not replace its
prescription summary.

## Sharing

“Share Report” generates the enhanced plain-text report for a completed workout and the
prescription-only plain-text summary for a planned or in-progress workout. It uses the browser Web
Share API when available and falls back to the clipboard on browsers that do not expose it. In the
Capacitor iOS app, it opens the native share sheet with the report text; dismissing the sheet is
reported as cancellation. “Copy Report” writes to the system clipboard with Capacitor on iOS and
uses the browser Clipboard API on the web. Both actions remain explicit user requests, and both
payloads contain workout/report information only; they do not include body metrics, plan settings,
or backup data.

### Workout card export

“Export Card” builds a self-contained `image/svg+xml` card from the same derived completed-report
inputs and downloads it locally with a safe workout-based filename. “Export PNG” rasterizes that
same bounded SVG through the browser's canvas APIs and downloads an `image/png` copy for local
sharing. Both cards contain the workout name/date, duration when known, exercise count, volume,
calories when available, and a compact exercise/set summary. They include report data only; no body
metrics, plan settings, backup data, remote images, or external requests are introduced. Card export
is available after completion; planned/in-progress sessions use text sharing so they cannot present
zero or partial logged metrics as a finished card. SVG remains available when PNG rasterization is
unsupported or fails. Card generation is best-effort: a download failure leaves the workout and
report state untouched.

Sharing is best-effort and non-blocking: cancellation or unavailable browser APIs leave the local
workout untouched and surface a short status message.

## Local backup reminder

- A completed-workout report shows a local-data reminder because the app remains local-first and
  has no required account sync. The reminder explains that the log is tied to the current browser
  and device, links to Settings, and offers a one-click **Export full backup** action.
- The **Backup settings** link in that reminder has a minimum 44px touch height on phones.
- The action reuses `exportHypertrophyOSBackup`, downloads the complete JSON payload with a dated
  filename, and keeps backup data separate from report text, share cards, and any external request.
  It is guarded while exporting, reports success or failure inline, and never mutates the workout
  or any logged row.

## Persistence and invariants

- No new table, Dexie version, or backup version is needed. The additive `ExerciseSet.partialReps`
  field is preserved in JSON/CSV source data and does not change report-derived metrics.
- Completed reports are rebuilt from logged sets and current derived engines whenever the completed
  workout detail is opened. Planned/in-progress summaries are rebuilt from the stored prescription
  rows and do not require the enhanced report engine.
- Session-local metrics and the PR candidates shown use only the selected workout. A candidate is
  qualified against indexed same-exercise history through that workout's completion time, so the
  first set in a session is not automatically mislabeled as a personal record and later sets cannot
  rewrite an older report. Weekly targets and recovery use the complete logged history available up
  to that workout's completion time, with the corresponding `WorkoutExercise` rows resolving
  exercise muscle involvement.
- A report failure must not hide the basic workout detail or prevent local history access.

## Tests

- Render a completed report with PR, target, recovery, and next-session sections.
- Generate and copy the enhanced text report.
- Generate and copy a planned/in-progress prescription summary without invoking completed-report
  derivations, including target bounds, rest, RIR, set type, tempo, and timed prescriptions.
- Build an escaped, bounded SVG card and download it from the completed report.
- Rasterize and download the same completed-report card as PNG without external requests, while
  retaining SVG download when browser canvas/image APIs are unavailable.
- Use Web Share in browsers when available, with clipboard fallback; use the Capacitor share sheet
  for native iOS and retain explicit share-cancellation status. Copy reports through the native
  clipboard plugin on iOS and through the browser Clipboard API on the web.
- Offer the completed-report full-backup action, including dated download, success/failure status,
  retryability, and the Settings link.
- Keep loading, missing, empty, and report-failure states usable.

## Non-goals

Cloud sharing, public links, and aggregate/year-in-review reports remain later additive work.
