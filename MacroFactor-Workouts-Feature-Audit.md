# MacroFactor Workouts Feature Audit

*Research date: 2026-06-27. Purpose: capture MacroFactor Workouts' program, logging, settings, and customization surface so HypertrophyOS can compete cleanly without copying UI, copy, icons, or proprietary logic.*

This document treats "MacroWorkouts" as MacroFactor Workouts, the training app in the MacroFactor ecosystem.

## Sources checked

Primary MacroFactor sources:
- MacroFactor Workouts collection - https://help.macrofactorapp.com/en/collections/20-macrofactor-workouts
- Programs collection - https://help.macrofactorapp.com/en/collections/23-programs
- Create a New Program via Smart Generation - https://help.macrofactorapp.com/en/articles/285-create-a-new-program-via-smart-generation
- Create a New Program via Build From Scratch - https://help.macrofactorapp.com/en/articles/286-create-a-new-program-via-build-from-scratch
- How to Import a Workout or Program - https://help.macrofactorapp.com/en/articles/287-how-to-import-a-workout-or-program
- Starting a New Program - https://help.macrofactorapp.com/en/articles/288-starting-a-new-program
- Set or Swap Active Programs - https://help.macrofactorapp.com/en/articles/289-set-or-swap-active-programs
- Duplicate a Program - https://help.macrofactorapp.com/en/articles/290-duplicate-a-program
- Duplicate a Workout Within a Program - https://help.macrofactorapp.com/en/articles/291-duplicate-a-workout-within-a-program
- Add or Remove Exercises From a Program - https://help.macrofactorapp.com/en/articles/292-add-or-remove-exercises-from-a-program
- Setting RIR for Exercises in a Program - https://help.macrofactorapp.com/en/articles/293-setting-rir-for-exercises-in-a-program
- Change Minimum and Maximum Reps for Exercises in a Program - https://help.macrofactorapp.com/en/articles/294-change-minimum-and-maximum-reps-for-exercises-in-a-program
- Change Sets for Exercises in a Program - https://help.macrofactorapp.com/en/articles/295-change-sets-for-exercises-in-a-program
- Reorder Exercises in a Program - https://help.macrofactorapp.com/en/articles/296-reorder-exercises-in-a-program
- Deload First Cycle or Last Cycle - https://help.macrofactorapp.com/en/articles/297-deload-first-cycle-or-last-cycle
- Set Up Your Gym Profiles - https://help.macrofactorapp.com/en/articles/300-set-up-your-gym-profiles
- Change Program Schedule - https://help.macrofactorapp.com/en/articles/301-change-program-schedule
- Change Number of Cycles in a Program - https://help.macrofactorapp.com/en/articles/302-change-number-of-cycles-in-a-program
- Change Default Rest Timers - https://help.macrofactorapp.com/en/articles/303-change-default-rest-timers
- Configuring Warm-Ups - https://help.macrofactorapp.com/en/articles/304-configuring-warm-ups
- Understanding and Using Smart Progressions - https://help.macrofactorapp.com/en/articles/305-understanding-and-using-smart-progressions
- What Does the Smart Progression Wand Mean? - https://help.macrofactorapp.com/en/articles/391-what-does-the-smart-progression-wand-mean
- What Does the Update Program Toggle Do? - https://help.macrofactorapp.com/en/articles/395-what-does-the-update-program-toggle-do
- What Happens When your Program Ends? - https://help.macrofactorapp.com/en/articles/396-what-happens-when-your-program-ends
- How to Log a Workout - https://help.macrofactorapp.com/en/articles/310-how-to-log-a-workout
- Using the Plate Calculator - https://help.macrofactorapp.com/en/articles/313-using-the-plate-calculator
- Changing RIR During An Active Workout - https://help.macrofactorapp.com/en/articles/314-changing-rir-during-an-active-workout
- Understanding Bodyweight Contribution - https://help.macrofactorapp.com/en/articles/315-understanding-bodyweight-contribution
- Logging Full or Partial Reps - https://help.macrofactorapp.com/en/articles/316-logging-full-or-partial-reps
- Logging Different Types of Sets - https://help.macrofactorapp.com/en/articles/317-logging-different-types-of-sets
- Supersetting Exercises - https://help.macrofactorapp.com/en/articles/321-supersetting-exercises
- How to Create a Custom Exercise - https://help.macrofactorapp.com/en/articles/328-how-to-create-a-custom-exercise
- Editing the Settings of an Exercise - https://help.macrofactorapp.com/en/articles/329-editing-the-settings-of-an-exercise
- How to Prevent Exercises From Being Suggested - https://help.macrofactorapp.com/en/articles/337-how-to-prevent-exercises-from-being-suggested
- Seeing Detailed Stats and Data for Each Exercise - https://help.macrofactorapp.com/en/articles/334-seeing-detailed-stats-and-data-for-each-exercise
- Viewing Sets and Volume Over Time - https://help.macrofactorapp.com/en/articles/343-viewing-sets-and-volume-over-time
- Viewing Exercise Performance Over Time - https://help.macrofactorapp.com/en/articles/344-viewing-exercise-performance-over-time
- Body metrics and photos articles - https://help.macrofactorapp.com/en/collections/20-macrofactor-workouts
- Feature Setting Overview - https://help.macrofactorapp.com/en/articles/352-feature-setting-overview-workouts
- Export Your Data - https://help.macrofactorapp.com/en/articles/356-export-your-data-workouts
- Nutrition integration FAQ - https://help.macrofactorapp.com/en/articles/381-how-does-macrofactor-workouts-integrate-with-macrofactor-nutrition

## Executive summary

MacroFactor Workouts is program-first. It does not mainly sell "today's generated workout." It sells:
- a structured program library,
- a smart-generated program creator,
- full manual program construction,
- cycle/week-level target editing,
- RIR-aware smart progression,
- equipment-aware load recommendations,
- high-fidelity workout logging,
- analytics around sets, volume, muscle groups, exercises, records, and body metrics.

The biggest implication for HypertrophyOS is that **single-session generation is not enough**. We need a local-first program system where generated sessions, saved workouts, and imported templates all become editable source records.

## Product shape

MacroFactor Workouts is organized around:
- Dashboard: weekly progress, records, insights, muscle groups, exercises, body metrics, habits, weight trend, steps, period data, and dashboard customization.
- Programs: smart-generated programs, build-from-scratch programs, spreadsheet import, active/library programs, cycles, days, rest days, deloads, periodization, schedule editing, gym profiles.
- Workout logging: active workout screen, timers, set rows, previous performance, RIR, set types, warm-ups, plate calculator, bodyweight contribution, supersets, workout options, summaries.
- Exercises: exercise library, custom exercise creation, exercise-specific settings, exercise exclusion, exercise stats.
- History and insights: past workouts, editable logs, date/duration edits, levels/body-map volume, set/volume trends, exercise performance trends.
- Body metrics and photos: measurements, progress photos, before/after photo builder.
- Settings: dashboard, workouts, shortcuts, exercises, gym profiles, units, integrations, data export, theme, lifting/cardio experience.

## Program creation and management

### Creation paths

MacroFactor supports three primary program entry points:
- Smart Generation: creates a complete program from goal, focus/deprioritized muscles, schedule, session duration, gym profile, split, deload preference, experience, name/icon/color.
- Build From Scratch: creates an empty program shell and lets the user add days, exercises, sets, rep ranges, RIR, rest timers, set types, cycles, and periodization.
- Import: imports workouts or full programs using a spreadsheet format.

HypertrophyOS target:
- Support generated programs, hand-built programs, and importable programs as the same underlying source model.
- Use JSON first for open-source/local portability; spreadsheet import can come later.
- Do not treat generated programs as immutable. Every generated output should be editable.

### Active program and library

MacroFactor separates active program from workout/program library. Switching active programs does not delete logged workout history, muscle data, or exercise history.

HypertrophyOS target:
- Add `Program.status` or equivalent: active, library, archived, completed.
- Switching programs must never mutate or delete historical logs.
- Derived recovery, targets, strength, and analytics should rebuild from logged sets, not from program state.

### Cycles and schedules

MacroFactor programs use cycles rather than a strict calendar. Missed workouts do not automatically rewrite the program; users can skip, log rest, or resume where they left off. Programs can run 1-52 cycles. A cycle can include rest days and up to 14 unique training days.

HypertrophyOS target:
- Model cycle index and day order separately from calendar date.
- Keep the shared day template as the fallback while allowing an additive current-cycle prescription
  overlay for a selected slot; merge that overlay before progression so cycle edits do not rewrite
  prior workouts or logged sets.
- Let users pause/resume without losing their place. HypertrophyOS uses `Workout.status = planned`
  for a paused local session, keeps it visible on Workout Home, and restores `in_progress` only when
  the user explicitly resumes it.
- Allow calendar scheduling later, but do not make program logic depend on fixed dates.

### Program ending

When a MacroFactor program block ends, the user can repeat the block or complete it and start/generate/import another program. History remains saved.

HypertrophyOS target:
- Add program completion state.
- Offer repeat block, duplicate and modify, or start/import/generate next block.

## Program customization surface

MacroFactor lets users customize:
- program name, icon, color,
- number of cycles,
- day order and rest days,
- workout duplication,
- exercise add/remove/swap/reorder/move,
- gym profile per program or day,
- sets per exercise,
- min/max rep ranges,
- per-slot reps-first / weight-first progression mode,
- RIR targets,
- rest timers,
- set types,
- deload first/last/none,
- periodization on/off,
- target save scope: current cycle, all cycles for exercise, all exercises for day, all exercises and cycles.

HypertrophyOS target:
- Treat program editing as scoped changes. Every edit needs an explicit apply scope:
  - this session only,
  - this cycle only,
  - all cycles for this exercise,
  - this day,
  - full program.
- The active replacement slice now defaults to this session only and offers an explicit "update
  program" decision after an unlogged structural substitution. Program editing can also apply a
  ranked replacement only to the current cycle through the existing additive cycle overlay; the
  shared source day and other cycles remain unchanged.
- Build-from-scratch program days now support adding known exercise slots, moving them within the
  day, and removing them. Movement preserves slot identity and cycle overlays; removal cleans the
  selected slot's overlays and can leave a temporary empty authoring day, while program starts
  continue to reject an empty day and historical workout/log rows remain untouched.
- Program cycles now also support explicit empty rest slots. Workout Home labels the current rest
  slot and advances it with an explicit skip operation; no workout or logged-set row is created and
  the weekly calendar schedule remains separate from the ordered cycle block.
- Program-day editors now support paired per-slot minimum/maximum rep bounds, and program starts
  pass those bounds into the explainable progression engine. Prescription edits now have explicit
  `this_day` (selected slot), `current_cycle` (an additive overlay for the program pointer's
  cycle), and `all_program` (all matching exercise slots across the shared program template block)
  scopes; current-cycle exercise replacement uses the same overlay boundary without changing the
  source slot's identity.
- Program-day editors now also support optional per-slot tempo notes and a working-set type default
  for rep-based work. The cue and `normal` / `backoff` / `amrap` default are copied into future
  workout slots and shown/used by standard and guided logging; the actual logged `ExerciseSet`
  type remains editable per row. Timed slots and warm-up prescriptions stay outside the default;
  both prescription scopes preserve each target row's structural identity and never rewrite logs.
- Existing programs now expose editable cadence and goal snapshots: cycle count, frequency, training
  days, session duration, split, and goal. The normalized update preserves completed status, clamps
  an out-of-range cycle pointer, and leaves template days and logged history unchanged.

## Smart generation inputs

MacroFactor's smart program generator uses:
- primary training goal,
- lifting experience,
- training schedule,
- days per week,
- session length,
- gym profile/equipment,
- exercise exclusions,
- program structure/split,
- focus muscles,
- deprioritized muscles,
- deload preference.

Screenshots and docs confirm:
- 5 focus points are available for extra muscle focus.
- Up to 5 muscle groups can be deprioritized.
- Frequency uses a plus/minus stepper.
- Goals include hypertrophy, strength, and mixed strength/hypertrophy in the observed flow.

HypertrophyOS target:
- Split "focus" and "deprioritized" muscles into separate fields.
- Store focus as weighted priority points, not only booleans.
- Cap deprioritized muscle count to avoid impossible generation.
- Map primary goal directly to rep ranges, RIR targets, set volume, rest, and progression mode.

## Smart progression

MacroFactor's key behavior:
- Program structure does not auto-change after creation; recommendations update based on logged sets.
- Smart Progression works for smart-generated, edited, and custom programs.
- It uses actual logged performance, including weight, reps, and RIR.
- If targets cannot fit within the programmed rep range or equipment constraints, the app explains the limitation and may suggest recalculation or manual changes.
- It may recommend lower weights/reps when performance indicates the target was too hard.
- It may recommend high reps when the next available equipment jump would be too large.
- New users must choose starting weights until enough logged performance exists.

HypertrophyOS target:
- Keep the program template stable while progression recommendations evolve.
- Ensure progression recommendations are explainable and never hidden mutations.
- Keep equipment constraints in the progression engine, not just the UI.
- Explicitly represent recommendation states: recommended, blocked by equipment, outside rep range, insufficient history, deload/backoff, maintain.

## RIR and effort tracking

MacroFactor uses RIR as a first-class program and logging field:
- RIR targets can be set per exercise/set in a program.
- RIR can be edited during an active workout and after a set is completed.
- RIR scale is 0 to 6+.
- RIR improves future recommendations by describing effort, not just completed work.
- Failure sets are effectively RIR 0.

HypertrophyOS target:
- `ExerciseSet.rir` is already persisted and consumed by progression; this slice adds optional
  `targetRir` to saved/program workout slots and carries it into standard/guided logging as an
  editable per-working-set default.
- Keep both fields optional and keep actual logged RIR authoritative.
- Use RIR to tune progression, not recovery source-of-truth math until the model is documented.

## Advanced set logging

MacroFactor supports:
- standard sets,
- warm-up sets,
- drop sets,
- myo sets/rest-pause,
- failure sets,
- full and partial reps,
- unilateral left/right logging,
- bodyweight contribution and added load,
- set unchecking/editing after accidental logging.

HypertrophyOS target:
- Keep the existing optional `ExerciseSet.rir` and `hitFailure` fields. `ExerciseSet.partialReps`
  now records an optional non-negative count of actual partial reps, remains editable and visible
  in exports/reports, and contributes a conservative 0.5 load-rep credit per partial to derived
  volume and recovery. It remains separate from full-rep counts, so weekly set-target progress,
  strength/PR, and progression math continue to use full reps only. Standard and guided active rows
  can now correct reps, partial reps, load,
  multiplier, RIR, failure, and notes in place, while guided deletion requires an explicit local
  confirmation. `ExerciseSet.setType` now records the additive atomic categories `normal`, `warmup`,
  `backoff`, `timed`, and `amrap`; rep-based program/template slots may now carry a single working-set
  default (`normal`, `backoff`, or `amrap`) that initializes future logging without replacing the
  logged source row. Set types do not change current derived math beyond the synchronized warm-up
  marker. `ExerciseSet.side` now carries an optional `left` / `right` value for custom unilateral
  strength exercises; each side is a separate atomic row, so common bilateral logging stays fast
  and current derived math remains unchanged. Future `ExerciseSet` expansion should be careful about:
  - grouped child entries for drop/myo sets, or a normalized `SetSegment` model,
  - paired left/right grouping if later product research shows it is needed.
- Keep prescription-level `targetRir` separate from the actual logged `ExerciseSet` result.
- Keep simple set entry fast. Advanced set types should not burden normal logging.

## Active workout flow

MacroFactor active logging includes:
- workout duration timer,
- rest timer,
- top exercise navigation,
- highlighted current exercise/set,
- previous performance column,
- weight and reps entry,
- checkmark complete/uncomplete,
- auto-advance after completed exercise,
- workout menu with pause, minimize, complete, workout settings, gym settings, discard,
- post-workout summary with muscles trained, records, volume, duration, start time, and exercise breakdown.

HypertrophyOS target:
- Guided mode should preserve fast table logging but offer a one-current-set phone flow.
- Previous performance must be visible during logging.
- Pause/minimize/complete/discard need explicit states.
- Workout summary should be a first-class finish screen, not only history detail.

## Warm-ups, rest timers, and plate loading

MacroFactor warm-up behavior:
- Smart warm-ups are on by default.
- Warm-ups scale from current working loads.
- Warm-up schemes can be universal, by exercise type, or exercise-specific.
- Schemes use percentages, reps, and reference sets.
- Users can add/remove warm-ups during active workouts.
- Completed warm-up sets can be hidden.

MacroFactor rest behavior:
- Default rest timers vary by movement type.
- Users can set default timers and exercise-specific timers.
- Active rest timer can be adjusted during workouts.

MacroFactor plate behavior:
- Plate calculator uses total target weight including bar.
- It depends on selected bar, base equipment weight, available plates, equipment units, and gym profile.

HypertrophyOS target:
- Generated rep-based strength slots now use a centralized movement-aware baseline: experience
  supplies the base, compounds use `1.25×`, isolation work uses `0.75×`, and other movements use
  `1×`, rounded to 15-second increments. Explicit exercise/template/program/on-demand rest
  prescriptions remain authoritative, and the active session can still make a transient adjustment.
- Rest resolution now has a transient session override above authored round/slot targets, the
  generated movement profile, and the Settings fallback. The override applies to subsequent
  non-warm-up sets across standard, guided, cardio, and timed-interval cards and can be cleared
  without rewriting source rows. A persistent exercise-specific default is now stored with the
  existing exercise feedback record and applied to generated/newly added slots without an explicit
  target; richer warm-up hierarchy remains a future extension.
- Extend equipment profiles with loadable bars, machine base weights, plate inventory, band-resistance checkpoints, increments, and named machine-station overrides.

## Gym profiles and exercise availability

MacroFactor gym profiles include:
- multiple training environments,
- prefilled equipment setups,
- available equipment,
- weight increments, plates, bands, loadable accessories,
- default gym,
- allow exercises despite missing equipment,
- disallow exercises despite available equipment.

HypertrophyOS target:
- Gym profiles need both equipment categories and concrete loading capabilities, including optional named machine stations mapped to machine exercise ids.
- Exercise recommendation should respect:
  - equipment availability,
  - explicit allow list,
  - explicit disallow list,
  - program/day selected gym.

## Exercise library and custom exercises

MacroFactor custom exercises include:
- name,
- trackable metric such as reps or weight,
- exercise type such as compound upper/lower, isolation upper/lower, core,
- laterality,
- primary and secondary muscles,
- resistance equipment,
- bodyweight flag,
- range of motion,
- stability,
- bodyweight contribution,
- movement pattern,
- alternate names,
- description.

Exercise-specific settings include:
- info/instructions/history,
- weights,
- rest timer,
- rest between left/right sets,
- exercise note,
- do not recommend,
- edit duplicate.

HypertrophyOS target:
- Custom exercises need near-content parity with built-in exercises.
- Implemented P4 slice: custom strength exercises can set an optional bodyweight contribution
  override (0–125% in the UI, stored as a 0–1.25 fraction); blank uses the shared fallback and
  the setting feeds recovery, volume, and strength derivations for unloaded rows.
- Implemented P4 slice: custom exercises can also store normalized alternate names used by Library
  search and CSV matching, with collisions rejected so the canonical exercise id remains stable.
- Implemented P4 slice: custom exercises can store a trimmed exercise-level note that appears on
  the detail page and active logging cards, while per-set notes remain source data on `ExerciseSet`.
- Implemented P4 slice: custom strength exercises can choose Reps or Weight as an additive primary
  tracking cue; the active logger still accepts both values and keeps derived math unchanged.
- Implemented P4 slice: custom strength exercises can choose bilateral or unilateral laterality;
  standard and guided logging persist an optional per-row `left` / `right` side, while bilateral
  and legacy rows remain side-neutral. Exercise exclusion is already
  available through the durable Exercise Feedback control and generator eligibility path.

## Dashboard and analytics

MacroFactor dashboard and analytics include:
- weekly workout rings for muscles, sets, and exercises,
- current vs previous cycle comparison,
- active program vs all workouts toggle,
- recent records for volume, reps, estimated 1RM,
- workouts insights for sets and volume over time,
- resistance volume vs bodyweight volume separation,
- top exercises by volume/sets,
- weight trend,
- habits/streak calendar,
- body metrics,
- muscle group set/volume trends,
- exercises overview with recent load and trends,
- exercise detail metrics: 1RM, 3RM, 10RM, total volume, best set volume, heaviest weight, total reps, best set reps, total sets,
- customizable dashboard sections and order.

HypertrophyOS target:
- Keep Body/Targets/Log, but add a configurable dashboard later.
- Add active-program vs all-workouts analytics.
- Separate external-load volume from bodyweight-proxy volume.
- Add a derived latest-logged-program-cycle vs previous-logged-cycle comparison using sessions,
  working sets, full reps, and transparent total volume; the captured workout cycle index remains
  authoritative instead of the advancing program pointer.
- Surface 3RM/10RM estimates from the stable 1RM signal; Exercise History now derives and displays these projections from logged working sets.
- Surface Exercise History detail metrics — total volume, best-set volume, heaviest weight, total full reps, best-set reps, and total working sets — as derived values over the same exercise's logged history. Count only non-warmup sets with positive full reps; use the existing total volume mix (including bodyweight proxy) for volume, and keep the metrics out of persisted source records.

## Body metrics and photos

MacroFactor Workouts tracks:
- scale weight,
- body measurements,
- progress photos from front/side/back,
- configurable visibility,
- before/after photo builder,
- shared data with MacroFactor Nutrition for weight, circumference, and period data.

HypertrophyOS target:
- Keep body metrics local-first.
- Add progress photos locally with export/delete controls before any cloud sync.
- Add visibility toggles so users can hide unused metrics.

## Import, export, sync, integrations

MacroFactor supports:
- spreadsheet import for workouts/programs,
- quick export and granular export,
- export categories including exercises, muscle groups, gym profiles, nutrition, and weight data,
- Apple Health and Google Health Connect integrations,
- no direct device integration except through health platforms in the docs reviewed,
- separate Workouts and Nutrition apps with shared overlapping data but no automatic training/nutrition target adjustment.

HypertrophyOS target:
- JSON backup remains the core trust feature.
- Add program/template JSON import/export before spreadsheet import.
- Keep nutrition integration out of scope except bodyweight/body composition context.

## What HypertrophyOS should copy functionally

Do:
- Program library plus one active program.
- Smart-generated, build-from-scratch, and imported programs.
- Editable cycles/days/rest days.
- Stable program structure plus changing progression recommendations.
- RIR targets and logged RIR.
- Program target editing with explicit selected-day, current-cycle-only, and all-matching-program-slot
  apply scopes, plus current-cycle-only exercise replacement over the same additive overlay.
- Temporary session edits versus update-program edits.
- Equipment-aware weights and plate calculations.
- Bodyweight contribution.
- Full/partial reps.
- Set types.
- Unilateral side logging.
- Dashboard widgets and active-program/all-workouts toggle.
- Granular data export.

Do not:
- Build a full nutrition tracker.
- Hide recommendation logic.
- Require an account for programs.
- Make the local PWA depend on health integrations.
- Copy artwork, icons, UI layout, or proprietary names.

## HypertrophyOS priority deltas

P4 should now be ordered:
1. Program data model and local JSON import/export.
2. Program creator wizard: goal, frequency, duration, gym, split, experience, deload, focus lifts, focus points, deprioritized muscles. Generated-program creation now applies the chosen focus-lift and muscle emphasis to a copied plan and snapshots it on the portable program record; program settings can now edit that intent after creation without rebuilding stable days or logs, and revision-safe regeneration can explicitly rebuild a generated block after history while retaining prior template provenance.
3. Program editor: cycles, days, rest days, exercises, sets, rep ranges, RIR, rest, set types. The
   build-from-scratch path now creates an empty shell, appends blank days, adds known exercise
   slots, and supports moving/removing them before the existing prescription editor fills in the
   detailed plan.
4. Saved workouts as a simpler template surface.
5. Guided active workout mode.
6. Partial reps, RIR, failure, myo/drop sets.
7. Update-program toggle for in-session structural edits.
8. Dashboard/report polish.
9. Progress photos and before/after comparison.
10. Spreadsheet import only after JSON format is stable.

## Open design questions

- Should HypertrophyOS model programs by week, by cycle, or both? MacroFactor's cycle-first model is resilient to missed workouts and should be the starting point.
- Should drop/myo set types be represented as child `SetSegment` records or encoded inside `ExerciseSet`? The current atomic `setType` field covers one-row categories only; prefer normalized child records if drop/myo logging needs multiple weight/reps entries under one set.
- Should focus points live on `Program`, `PlanConfig`, or a separate `MusclePriority` table? Prefer a reusable table keyed by owner type.
- Should session edits always ask whether to update the program, or only when structure changes? MacroFactor only surfaces the decision after structural changes; that is the less noisy path.
- Bodyweight contribution, tracking metric, aliases, exercise notes, and laterality are editable
  for custom exercises. Richer custom movement fields remain separate parity work; durable exercise
  exclusion is covered by Exercise Feedback rather than duplicated custom metadata.
