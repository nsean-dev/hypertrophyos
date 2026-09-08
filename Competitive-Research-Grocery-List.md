# Competitive Research Grocery List

*Research date: 2026-06-27. Purpose: convert current-market research on MacroFactor Workouts, Fitbod, and popular gym session trackers into a build grocery list for HypertrophyOS.*

This is a product-direction note, not an implementation spec. Before coding any item here, reconcile the relevant design doc and `Data-Model.md`.

## Sources checked

Primary/current-market sources:
- MacroFactor Workouts help collection - https://help.macrofactorapp.com/en/collections/20-macrofactor-workouts
- MacroFactor smart program generation - https://help.macrofactorapp.com/en/articles/285-create-a-new-program-via-smart-generation
- MacroFactor product site - https://macrofactorapp.com/
- MacroFactor deep dive now lives in `MacroFactor-Workouts-Feature-Audit.md`.
- Fitbod parity audit already captured in `Fitbod-Feature-Audit.md`.
- Strong - https://strong.app/
- Hevy - https://www.hevyapp.com/
- Boostcamp - https://www.boostcamp.app/
- Caliber - https://caliberstrong.com/
- Alpha Progression - https://alphaprogression.com/
- JEFIT - https://www.jefit.com/
- StrongLifts - https://stronglifts.com/app/
- JuggernautAI - https://www.juggernautai.app/
- Train Fitness - https://trainfitness.ai/

## Clean-room framing

HypertrophyOS should compete on function and clarity, not copied product design. Do not copy competitor UI, copy, proprietary scoring names, icons, media, screenshots, paid features, or black-box algorithms.

The strategic target is:

> A free, local-first, transparent alternative to Fitbod plus MacroFactor Workouts: fast logging, structured programs, rule-based progression, recovery-aware recommendations, and exportable user-owned data.

## Market read

### MacroFactor Workouts signal

MacroFactor Workouts raises the bar from "generate today's workout" to "own the whole program." The important pieces for HypertrophyOS are:
- Structured programs with weeks, days, exercises, target sets, rep ranges, and progression behavior.
- Smart generation that can create a program from user constraints instead of only a single session.
- Build-from-scratch and import flows that make programs source records, not just generated recommendations.
- Clear progression rules, including how weights/reps move after logged performance.
- RIR targets and logged RIR as first-class progression signals.
- Cycle-first scheduling that survives missed workouts better than strict calendar plans.
- Scoped program edits: session-only, cycle-only, all cycles for an exercise, or entire program.
- Equipment-aware recommendation constraints, including bars, plates, increments, and gym profiles.
- Rich set types and effort tracking, especially RIR/failure-adjacent inputs.
- Nutrition/bodyweight context as optional signal, not a reason to build a full macro tracker now.

Full detail: `MacroFactor-Workouts-Feature-Audit.md`.

### Fitbod signal

Fitbod remains the best parity target for generated workouts, recovery, body map, plan controls, equipment profiles, exercise replacement, workout reports, wearable/platform surfaces, and user-facing explanations.

The current HypertrophyOS docs already cover most Fitbod deltas in `Fitbod-Feature-Audit.md`; keep using that as the Fitbod-specific source of truth.

### Strong / Hevy / JEFIT signal

The best pure trackers win on speed and trust:
- Fast active-set entry.
- Routines/templates.
- Exercise history at the moment of logging.
- PRs, charts, and volume stats.
- Notes and custom exercises.
- Backup/export.

HypertrophyOS cannot let "smart coaching" make the core logger slower than these apps.

### Boostcamp / Caliber / Alpha Progression / JuggernautAI signal

The coaching/program market expects:
- Multi-week programs, not only one-off workouts.
- Program templates that can be reused, edited, and shared.
- Progression rules tied to goals and experience.
- Adherence and completion tracking.
- Guidance without forcing a social feed or paid coach.

The open-source opportunity is a local template ecosystem: program JSON files that users can import, export, edit, and self-host.

### Automatic tracking apps signal

Automatic workout detection and wearable capture are interesting, but they are not PWA-first. Treat Train Fitness-style automatic detection, heart-rate capture, and wearable logging as P5 native/platform experiments after the local workout loop is excellent.

## Attached program-creation screenshot notes

Screenshots received 2026-06-27 show a mobile "Create Program" flow. Treat these as functional observations only; do not copy visual design, icons, copy, or anatomical artwork.

Observed flow patterns:
- Program creation is a wizard with a top progress indicator, back navigation, and a persistent bottom "Next" action.
- Training frequency uses a large numeric stepper with minus/plus controls, shown as "4 times per week" in the screenshot.
- Primary goal is selected from large radio-card options:
  - Muscle Hypertrophy: moderate weights/reps for muscle size.
  - Muscle Strength: heavier weights/fewer reps for maximal strength.
  - Both Strength & Hypertrophy: mixed loading and rep schemes.
- Extra-focus muscles are allocated through a capped point budget rather than a simple on/off list. The screenshot shows "Focus Points" with "1/5 available" and per-muscle minus/plus controls.
- Muscle deprioritization is a separate step from extra focus. It uses a capped multi-select grid; the screenshot shows "0/5 selected."
- Muscle selection is grouped by body region such as Upper, with per-muscle anatomical thumbnails. Visible examples include Chest, Upper Back, Lats, Biceps, Triceps, Front Delts, Side Delts, Rear Delts, Upper Traps, Lower Back, and Obliques.

HypertrophyOS implications:
- Program setup should distinguish **focus muscles** from **deprioritized muscles**. They are not the same preference.
- Focus should support intensity/priority levels, likely through a small budget of points, not only boolean selection.
- Deprioritization should be capped to prevent users from blocking too much of the program.
- Goal choice should map directly into progression defaults, rep ranges, exercise selection, and set targets.
- The wizard should work as a phone-first flow, but the underlying preferences must also be editable later in the plan/program editor.
- The data model should avoid storing UI-only progress state as authoritative program logic.

## Grocery list

### 1. Program layer

Add a true program concept before expanding the generator much further.

Buildable outcome:
- Active program with weeks/cycles.
- Program days with planned workout types.
- Exercise targets with sets, rep ranges, rest, tempo/notes, and optional RIR target.
- Program-derived workouts that can still be edited before and during execution.
- Program import/export as JSON.
- Program creation wizard inputs for frequency, primary goal, focus muscle priorities, and deprioritized muscles.

Design note:
- Update `Data-Model.md` before coding this. Likely new source records: `Program`, `ProgramWeek`, `ProgramDay`, `ProgramExercise`, and possibly `ProgramProgressionRule`.
- Do not store derived analytics as authoritative program state.

### 2. Complete plan editor

Finish the P4 plan controls so the generator has enough input to feel competitive.

Needed controls:
- Goal/discipline.
- Training schedule days.
- Training frequency stepper.
- Session duration.
- Split.
- Experience.
- Equipment profiles.
- Exact equipment weights/increments for dumbbells, kettlebells, bars, plates, and machines.
- Bodyweight-only mode.
- Focus areas and focus exercises.
- Focus-muscle point budget and separate deprioritized-muscle cap.
- Exercise diversity.
- Injuries/limitations.
- Cardio, stretching, circuits/supersets, and timed intervals.

### 3. Progression rules

Add a transparent progression engine that sits beside the workout generator.

Needed behavior:
- Rep-range progression.
- Weight-first and reps-first modes.
- Available-equipment rounding.
- Deload/backoff when performance drops.
- RIR/failure-aware adjustments.
- "Use latest logged weights" versus "use current recommendation" versus "use original template weights."
- Clear explanation when progression is blocked by equipment, recovery, or missed data.

Design note:
- Keep this pure and tested like the recovery/generator/strength engines.
- Put all thresholds in one progression config.

### 4. Guided workout mode

Build a mobile-first active session flow.

Needed behavior:
- One current set/exercise at a time.
- Fast log controls.
- Previous performance visible without leaving the flow.
- Rest timer integrated after each set.
- Warm-up sets, supersets/circuits, timed intervals, and plate calculator in the flow.
- Finish/pause/cancel paths that preserve the log correctly.

### 5. Rich set logging

Expand the atomic `ExerciseSet` model only after updating `Data-Model.md`.

Potential fields:
- RIR.
- Failure/no-more-reps flag.
- Set type: normal, warmup, dropset, backoff, myo-rep, timed, AMRAP.

Current implementation covers the one-row categories `normal`, `warmup`, `backoff`, `timed`, and
`AMRAP` as additive `ExerciseSet.setType` metadata. Program/template slots can additionally store
one working-set default (`normal`, `backoff`, or `amrap`) for future sessions. Drop/myo logging
uses one atomic parent plus normalized child bouts, with one ordinary-rest event after the complete
group. Custom unilateral strength exercises continue to log left/right parents separately; every
child inherits its parent's side instead of duplicating side metadata.
- Partial reps.
- Side-specific fields only if needed; do not complicate the common case.
- Per-set and per-exercise notes.

### 6. Saved workouts and templates

Build saved workouts as a bridge between one-off sessions and structured programs.

Needed behavior:
- Save a completed or planned workout.
- Reuse it unchanged.
- Edit it.
- Regenerate it with current recovery/equipment.
- Choose original weights, latest logged weights, or current recommendations.
- Export/import saved templates.

### 7. Post-workout report and share

The finish flow should make the app feel complete.

Needed report sections:
- Workout duration.
- Completed exercises and sets.
- Volume.
- Calories.
- PRs.
- Muscle target progress.
- Recovery impact.
- Next-session hints.
- Text/image share export without exposing private data by default.

### 8. Explainability

Make the transparent-engine advantage obvious.

Needed explanations:
- Why this workout today.
- Why this muscle is prioritized or avoided.
- Why this exercise was selected.
- Why this weight/reps target was prescribed.
- Why a swap/replacement is suggested.
- Why weekly targets changed.

Do this before any coach-chat feature.

### 9. Dashboard polish

Competing apps make progress obvious at a glance.

Useful widgets:
- Next workout.
- Recovery status.
- Weekly target completion.
- Strength trend.
- Recent PRs.
- Bodyweight/body composition trend.
- Program adherence.
- Backup/export reminder until sync exists.

### 10. Content quality

This remains a deciding factor.

Outstanding work:
- Keep the conservative secondary-muscle review ledger aligned if the source snapshot changes; the current 272 no-secondary rows have either a reviewed link or an explicit primary-only outcome.
- Bundle or cache exercise images for offline use.
- Fill missing instructions.
- Keep the force/mechanic review ledgers aligned if the source snapshot changes; add positive values only when a single movement classification is supported by new evidence.
- Add equipment-weight/increment metadata.
- Keep licenses and attribution current.

## Do not build now

- Full nutrition/macro tracking. MacroFactor owns that category; HypertrophyOS should only use bodyweight/body-composition data as optional training context.
- Mandatory account sync.
- Native rewrite.
- App-store launch before PWA polish.
- Exercise videos.
- Social feed.
- Black-box AI coach.
- Automatic exercise detection.
- Paid subscription infrastructure.

## Recommended next build order

1. Finish plan editor and equipment-weight inventory.
2. Add the program/template data model.
3. Build saved workouts as the smallest reusable-template surface.
4. Add guided workout mode.
5. Add RIR/failure-aware set logging.
6. Add progression rules and explanations.
7. Add post-workout reports/share.
8. Harden public PWA install/offline/backup flows.

## Acceptance test for "competitive enough"

A user should be able to:

1. Open the app without an account.
2. Complete onboarding and equipment setup.
3. Generate or import a multi-week plan.
4. Start today's workout in one tap.
5. Log sets faster than a spreadsheet.
6. See previous performance while logging.
7. Finish the workout and get a useful report.
8. Reopen the app later and see the same data.
9. Export a complete backup.
10. Understand why the app recommended the next workout.
