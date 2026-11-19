# Structured Programs - Spec

*P4 feature spec. This defines the local-first program layer before coding it, so the app can move
from standalone saved workouts to ordered multi-day plans without weakening the logged-set
source-of-truth invariant.*

## Gym-profile ownership

A program may reference a named local gym or have no gym link. Creation and duplication check
that a selected gym still exists inside the transaction that writes the program and its days;
deletion during authoring or generation rejects before any new source rows are saved. Deleting
a gym clears the optional link on existing programs without changing their prescriptions,
copied settings, or workout history. These writes share the gym/program transaction boundary,
so concurrent creation or duplication cannot reintroduce a deleted gym reference.

## Goal

Let a user keep a local library of structured programs, set one as active, start the next planned
day, and export/import a complete program as JSON. A program is a plan, never a log: it composes
`WorkoutTemplate` days and `TemplateExercise` prescriptions, while real performance stays in
`Workout`, `WorkoutExercise`, and `ExerciseSet`.

## Generated multi-week programs

The first generated-program flow creates a reusable one-week block from the current My Plan
settings and the existing transparent workout generator:

- `createGeneratedProgram({ name, cycleCount })` reads the current plan, settings, feedback, and
  logged-set-derived recovery/progression context using the same input preparation as
  `generateAndCreateWorkout`. It also accepts an optional program-creation emphasis override:
  weighted focus muscles and up to five deprioritized muscles are applied to a copied plan for
  this generation only; the global My Plan remains unchanged. The wizard's cadence, split, goal,
  and selected gym snapshot are likewise applied to a copied plan and persisted on the new program.
- It generates one ordered day per configured weekly session. `full_body` repeats Full Body;
  `upper_lower` alternates Upper and Lower; and `push_pull_legs` cycles Push, Pull, and Legs until
  `workoutsPerWeek` days are present.
- Each generated day becomes a program-owned `WorkoutTemplate` with `source = 'generated'`, and
  each generated exercise becomes a `TemplateExercise` prescription. The generation snapshot is
  intentionally a starting block: later program-day edits affect future sessions only.
- The new `Program` is a library record with `source = 'generated'`, the current plan's schedule,
  split, goal, session duration, and gym profile, plus the requested cycle count. The generator's
  day notes are retained on their templates when present. The program also snapshots the chosen
  focus/deprioritized muscle intent so an exported program documents the settings that produced its
  initial block.
- The operation is atomic and creates no `Workout` or `ExerciseSet` rows. Starting a program day
  later remains the only path that creates a workout, preserving the logged-set source-of-truth
  invariant.

If a generated day has no eligible exercises after the normal plan/recovery/equipment guards, the
operation rejects the entire program and leaves no partial source records.

## Authored starter-program catalog

The local catalog may also ship a small set of authored starter programs for users who want a
multi-week plan without first creating saved workouts or configuring the generator. Each catalog
entry contains a stable slug, description, cycle count, schedule, split/goal snapshot, ordered day
names, and fixed positive sets/reps/rest prescriptions. Exercise names must resolve completely from
the normalized bundled library before an entry is shown; an unresolved entry is hidden rather than
creating a partial program. The authored cadence, schedule, day count, labels, and positive
prescriptions are validated as one entry as well, so malformed bundled data cannot surface a
partially usable starter.

`createStarterProgram(slug)` materializes one selected entry as a fresh library `Program` with
program-owned manual `WorkoutTemplate` days and `TemplateExercise` prescriptions. The result is
fully editable, exportable, duplicable, and startable through the same program flow as any other
local program. Each materialization creates only plan records: no `Workout` or `ExerciseSet` rows
are created, and the logged set remains the source of truth. The program keeps `source = 'manual'`
because the authored entry becomes an ordinary user-owned local plan after creation; repeated use
creates an additive copy with fresh ids. This catalog is bundled content, not a network catalog,
new database table, or backup-format change.

The current catalog includes `Starter Full Body`, `Bodyweight Base`, `Upper / Lower Base`, and
`Push / Pull / Legs Base`. `Bodyweight Base` uses only normalized `body only` exercises so a user
who starts with bodyweight-only onboarding or a home/travel setup has a complete three-day program
path without needing to edit equipment-dependent prescriptions first.

Starter volume is checked by `lib/starterProgramVolume.test.ts`: at the program's workouts per
week, every major muscle (chest, shoulders, triceps, upper back, biceps, quadriceps, hamstrings,
glutes) gets at least 40% of the goal's weekly set target, and no muscle exceeds 150%. Starters are
deliberately below full target so a new lifter can add volume. `Bodyweight Base` is exempt for
shoulders and biceps: without equipment there is no beginner-appropriate direct movement (inverted
rows load the back; handstand push-ups are expert-level).

## Build-from-scratch programs

Build-from-scratch is the manual authoring path for users who want the same structured program
model without selecting saved workouts or asking the generator for exercises:

- `createProgramFromScratch(input)` creates a manual library `Program` shell with the selected
  cadence, split, goal, gym snapshot, deload mode, optional muscle-emphasis intent, and optional
  focus-lift intent. It creates
  no workout, template-day, template-exercise, or logged-set rows.
- `addProgramDay(programId, name)` creates an empty program-owned `WorkoutTemplate` at the end of
  the ordered day block. The temporary empty day is valid while authoring and uses `source =
  'manual'`; it is not a workout and has no log rows.
- `addProgramTemplateExercise(programId, templateId, exerciseId)` requires a known normalized
  exercise and a day owned by the supplied program, then appends a fresh `TemplateExercise` slot.
  The starter prescription is three sets, ten reps, no load, and the current device default rest;
  all future fields remain editable through the normal program prescription editor.
- `addProgramRestDay(programId, name)` appends an explicit program rest slot with
  `WorkoutTemplate.isRestDay = true` and no `TemplateExercise` rows. `setProgramDayRestStatus` can
  mark an empty authoring day as rest or return it to an empty training-day shell; a day with
  exercises must be emptied before it can become a rest slot.
- Adding, editing, or reordering source rows never creates or rewrites `Workout` or `ExerciseSet`
  records. A program day with no exercise remains unstartable and reports that requirement when a
  start is attempted; a shell with no days remains a library authoring state until the user adds a
  day.

### Explicit rest-day slots

Rest days are now represented additively in the existing ordered template block rather than by a
new `ProgramDay` table. A rest slot has `isRestDay = true`, zero exercise prescriptions, and can be
duplicated, moved, exported, imported, and deleted like any other program slot. Legacy templates
without the optional field normalize to `false`; standalone saved workouts and generated/starter
training days always normalize to `false`.

When an active program pointer lands on a rest slot, Workout Home labels it as a rest day and offers
`skipProgramRestDay(programId)`. The skip uses the same cycle/day pointer transition as a completed
training day, creates no workout or sets, and can complete the final cycle if the rest slot is last.
`createWorkoutFromProgramNextDay` rejects a rest slot instead of silently advancing it, preserving
an explicit user-visible transition. Rest slots do not alter the program's weekly `scheduleDays`;
they are ordered cycle slots until a richer calendar model is designed.

This path reuses `Program`, `WorkoutTemplate`, and `TemplateExercise`; it adds no Dexie table or
backup version. Empty program-owned templates are permitted only as an in-progress authoring
state or an explicit rest slot, while generated, starter, saved-workout, and imported training-day
paths continue to require complete day prescriptions.

### Program exercise structural editing

Program-day exercise slots are source-plan rows and can be structurally edited without changing
history:

- `moveProgramTemplateExercise(programId, templateExerciseId, direction)` reorders the selected
  program-owned slot within its day, compacts `orderIndex`, preserves the slot id and all cycle
  overlays, and updates the day/program timestamps.
- `removeProgramTemplateExercise(programId, templateExerciseId)` removes the selected
  program-owned slot, compacts the remaining slots, and deletes cycle overlays that point to the
  removed slot. A program day may temporarily become empty during authoring; starting that day
  still rejects it with the existing no-exercises guard.
- Both operations validate the supplied program link and update only program source rows. They do
  not delete or rewrite `Workout`, `WorkoutExercise`, or `ExerciseSet` history, including history
  created from an earlier version of the day.

### Program focus-lift intent

Structured programs may carry an ordered `focusExerciseIds` snapshot for up to three known normalized
strength exercises, including hydrated user custom exercises. The list is program-generation intent,
not a claim about logged performance:

- Program creation paths may copy the selected My Plan focus lifts into the new program. A generated
  program uses the selected list while building its initial weekly block, with the existing generator
  eligibility, equipment, recovery, and limitation guards still authoritative.
- `updateProgramSettings` may replace or clear the list. The program editor exposes the same bounded
  selection as My Plan, and portable/full JSON preserves it as an additive optional field; missing
  legacy rows and backups normalize to an empty list.
- Editing the list changes only the program metadata and future explicit generation intent. It does not
  rebuild existing program days, change current-cycle overlays, mutate My Plan, or rewrite workouts or
  logged sets. The explicit regeneration paths below are the only rebuild paths; ordinary starts never
  rebuild a program implicitly.

### Explicit regeneration of a generated program

`regenerateGeneratedProgram(programId)` explicitly rebuilds a generated program from its stored intent
and current live context. It has two safe paths:

- The target must be a non-archived, non-completed generated program. Manual/starter/imported programs
  and archived/completed programs are rejected with an actionable error.
- Regeneration reads the current plan's recovery, history, feedback, and equipment context, then
  overlays the stored program cadence, split, goal, gym snapshot, focus-muscle, deprioritized-muscle,
  and focus-lift intent. The saved global `PlanConfig` is never changed.
- Before loading live generator context, capture the program, current-revision days/slots/overlays,
  and whether any program workout exists in one read-only transaction. In the replacement transaction,
  compare that source snapshot again before any writes. A concurrent source edit or regeneration
  rejects with a reload/retry error, even if `updatedAt` is unchanged. Comparison is independent of
  object-property order, and unrelated programs or historical source revisions do not invalidate it.
  Generation stays outside both transactions; later log changes that do not alter this source snapshot
  remain intact and do not require a global history lock.
- When the current revision has no program workout and no current-revision overlay, the operation keeps
  the existing revision and replaces only that unstarted source block, as before.
- When any program workout or current-revision overlay exists, the operation increments the program's
  `revision`, retains the old program-owned templates/slots and their provenance links, and writes a
  fresh current-revision block with new day/slot ids. The pointer resets to cycle 1/day 1. Historical
  workouts and logged sets keep their original `programTemplateId`; new starts use only the new block.
- A revision change supersedes current-revision future edits, but does not delete them: their slots remain
  attached to the prior revision for full-backup/history fidelity. Portable program export includes only
  the current revision and its overlays. No regeneration path creates or rewrites a `Workout` or
  `ExerciseSet` row.

### Program revisions and historical source rows

`Program.revision` identifies the current source-plan block and defaults to `0` for legacy rows.
Program-owned `WorkoutTemplate.programRevision` records which block owns a day; legacy program days
without the field normalize to revision `0`, while standalone saved workouts keep it null. All current
program editing, day listing, cycle-overlay lookup, progression starts, and portable exports filter to
the program's current revision. Older revisions remain read-only provenance for workouts that point at
their template ids and are included in full JSON backup.

Deleting one day is still allowed after it has been started. If any workout references the deleted
day's template id (including an unfinished workout with no sets), retain the entire old source block
and its cycle overlays unchanged. Increment `Program.revision` and copy only the surviving days,
slots, and their overlays into the new current revision with fresh ids and remapped links. Preserve
all prescriptions, rest-day flags, source provenance, cycle-specific replacements, and optional
warm-up inheritance. Preserve the program's status and cycle pointer; preserve the next day by
identity where it survives, otherwise select the following day or the last remaining day. Do not
reset the program or rewrite any workout, exercise, set, or child bout. Current-day lists and portable
export show only the surviving new block; full backup retains both blocks.

An unused day can still be deleted in place, removing its slots and overlays without changing the
revision or the surviving ids. Reject deletion of the final day and stale/foreign day ids before any
writes. Read workout references and commit all plan changes in one transaction including `workouts`,
so starting a day concurrently cannot race the provenance decision. Any failure rolls back the whole
deletion/revision. This uses the existing revision fields; no schema or backup-version change is needed.

Deleting a program with any workout provenance is refused because removing the `Program` or its template
ids would orphan historical source links. The UI directs the user to archive the program instead;
unstarted programs can still be deleted normally. Archiving never removes source rows or history.

## Implemented source data model

The current implementation stores the smallest source records needed for ordered program days,
with additive revision and generation-intent fields preserved for legacy rows and backups:

```ts
export type ProgramStatus = 'active' | 'library' | 'completed' | 'archived'
export type ProgramSource = 'manual' | 'generated' | 'imported'
export type ProgramDeloadMode = 'none' | 'first_cycle' | 'last_cycle'

export interface Program {
  id: string
  name: string
  notes: string | null
  status: ProgramStatus
  source: ProgramSource
  cycleCount: number
  currentCycleIndex: number
  currentTemplateIndex: number
  workoutsPerWeek: number
  scheduleDays: number[]
  sessionDurationMin: number
  trainingSplit: TrainingSplit
  goal: Goal
  focusMuscleTargets: PlanMuscleFocus[]
  deprioritizedMuscleGroupIds: number[]
  focusExerciseIds?: string[]
  gymProfileId: string | null
  deloadMode: ProgramDeloadMode
  repScheme?: ProgramRepScheme // absent = 'static'
  rirRamp?: boolean // absent = off
  revision?: number
  createdAt: number
  updatedAt: number
}
```

Program days are existing `WorkoutTemplate` rows:

- `WorkoutTemplate.programId = program.id`
- `WorkoutTemplate.programOrderIndex = 0..n-1`
- `WorkoutTemplate.isRestDay = true` marks an explicit rest slot; missing/false means a training day
- `TemplateExercise` rows remain the exercise prescriptions for that day
- standalone saved workouts keep `programId = null`

`focusMuscleTargets` uses the same 14-group ids and five-point budget as `PlanConfig`, while
`deprioritizedMuscleGroupIds` is a separate list capped at five and mutually exclusive with focus
targets. These are editable program-generation intent snapshots, not logged or derived data.
Legacy program rows and older portable/full backups may omit them; normalization supplies empty
arrays. The generated-program creator applies the selected values to a copied `PlanConfig` before
exercise selection, then stores the normalized snapshot on the resulting `Program`. The program
editor can update the stored intent after creation for an explicit regeneration flow, but
starting an existing program continues to reuse its stable, editable template block; changing
either the global plan or the stored program intent does not rewrite that block automatically.

This deliberately avoids a separate `ProgramDay` table. The ordered `WorkoutTemplate` block now
supports explicit rest slots additively through `isRestDay`; the program's weekly `scheduleDays`
still describes the calendar cadence, while the pointer walks the ordered cycle slots. If later
calendar dates or richer per-cycle structure becomes necessary, add records additively rather than
rewriting templates. The current-cycle overlay uses this record:

```ts
export interface ProgramCycleOverride {
  id: string
  programId: string
  cycleIndex: number
  templateExerciseId: string
  /** Null keeps the source-template exercise; otherwise this is the cycle-only replacement. */
  exerciseId: string | null
  targetSets: number | null
  targetReps: number | null
  targetWeightKg: number | null
  setType: 'normal' | 'backoff' | 'amrap' | null
  minReps: number | null
  maxReps: number | null
  progressionMode: 'reps_first' | 'weight_first' | null
  tempoNotes: string | null
  targetRir: number | null
  targetDurationS: number | null
  roundDurationsS: number[] | null
  roundRestSeconds: number[] | null
  restSeconds: number | null
  createdAt: number
  updatedAt: number
}
```

It materializes editable prescription fields for one program-owned slot and zero-based cycle. The
source template remains the fallback for every field not overridden, while the override itself is
the effective prescription for that slot when the cycle starts. A non-null `exerciseId` replaces the
source exercise for that cycle only; slot identity, order, focus, grouping, and preserved targets
remain attached to the original `TemplateExercise`. Replacing a cycle slot clears exercise-specific
load, timed, warm-up, and tempo advice using the shared replacement builder, while keeping the
current effective sets/reps/rest. Redundant overlays equal to the base prescription are removed.
The record is additive and portable through the full backup and program JSON formats; it never
rewrites a workout or logged set.

## Program-derived workouts

Starting a program day creates a fresh in-progress workout from that day's template. The workout
creation still creates zero `ExerciseSet` rows. The current implementation stores these nullable
provenance fields on `Workout`:

- `programId`
- `programTemplateId`
- `programCycleIndex`

and extend `Workout.source` with `program`. Older workouts/backups default these fields to `null`.
Analytics continue to derive from logged sets, not from program state.

The first start operation requires an active program. After the workout and workout-exercise slots
are created successfully, the program pointer advances to the next ordered template day. The pointer
wraps to day 0 on the next cycle after the final day in a cycle. After the final day of the final
cycle is started, the program status becomes `completed` and the pointer remains on that completed
day until the user restarts it or duplicates it.

If the current ordered template is an explicit rest slot, workout creation rejects it with an
actionable skip message. `skipProgramRestDay` advances the same pointer without creating a workout;
consecutive rest slots are skipped one at a time, and a final rest slot can complete the final cycle.

Restarting a completed program is an explicit lifecycle action, not a destructive reset:

- `restartCompletedProgram(programId)` requires a completed program with at least one day.
- It resets `currentCycleIndex` and `currentTemplateIndex` to zero, makes that program active, and
  demotes any other active program to library status in one transaction.
- It preserves the program templates, program id, and every historical `Workout`, `WorkoutExercise`,
  and `ExerciseSet` row. New starts continue to use the same program provenance, so the logged set
  remains the source of truth and progression can use the prior run's history.
- A restart does not rewrite or delete historical logs; users who want an independent adherence
  history can still use `duplicateProgram`.

When a program day starts, the operation uses the current transparent progression recommendation
for each slot that has recent working-set history. The program's saved goal selects the progression
mode (`strength` uses weight-first; other goals use reps-first), while the current loading settings
provide equipment rounding. The operation evaluates logged history as of one current timestamp:
future-dated `ExerciseSet` rows remain local source data but cannot change the new workout until their
`loggedAt` time arrives, while an exact-boundary row remains eligible. Slots without usable history
keep their saved targets, and duration-based activity slots are excluded from rep/weight progression.
The recommendation target, action, and reason are copied to the new `WorkoutExercise`; the
program-owned `TemplateExercise` is never mutated. This keeps progression explainable and rebuildable
from logged sets while allowing the program block to remain a stable source plan.

`Program.deloadMode` makes one boundary cycle a transparent scheduled deload:

- `none` leaves every cycle on the normal progression path.
- `first_cycle` applies the deload while `currentCycleIndex` is zero.
- `last_cycle` applies the deload while `currentCycleIndex` is the final cycle.

After the normal progression recommendation is calculated, each rep-based slot in the scheduled
cycle loses one working set (minimum one) and reduces a positive target load by 10%, rounded down
through the current equipment constraints. The target reps remain unchanged. If no lighter load is
available, the load is held and the workout explanation says so. Slots without a rep target and
timed activities are unchanged. A program with one cycle treats that cycle as both the first and
last boundary. Scheduled deloads affect only the newly instantiated `WorkoutExercise` rows; the
program template and logged sets remain untouched.

`Program.repScheme` (optional; absent means `static`) sets where each rep-based slot's target sits in
its rep range (`minReps`-`maxReps`, else the program goal's generator range):

- `static` keeps the progression engine's targets unchanged (double progression).
- `linear` moves from the top of the range in the first cycle to the bottom in the last.
- `reverse_linear` moves from the bottom of the range to the top.
- `undulating` rotates training days (rest days excluded) through the top, middle, and bottom of the
  range (`REP_SCHEME_CONFIG.undulatingPositions`).

When the scheme changes a slot's reps, a known target load moves to the load of equal estimated 1RM
at the new reps (the strength engine's estimator), rounded down to loadable equipment, and the
workout explanation names the scheme. The scheme runs after the normal progression recommendation
and before a scheduled deload. Like deloads, it changes only the new `WorkoutExercise` rows.

`Program.rirRamp` (optional; absent means off) is an effort ramp: when true, every rep-based slot
without its own `targetRir` gets the cycle's ramped target, from `RIR_RAMP_CONFIG.startRir` (3) in
the first cycle to `endRir` (1) in the last, rounded to whole reps; a scheduled deload cycle uses
`deloadRir` (4). Authored slot RIR always wins, and the program template is never rewritten.

Timed program-day slots may also carry optional exact per-round duration and rest schedules. The
arrays are copied into the fresh `WorkoutExercise` without mutating the program template; the active
activity logger selects the schedule entry for the next un-warm-up round, while each logged
`ExerciseSet.durationS` remains the authoritative actual duration. Blank schedules retain the base
duration/rest behavior, and rep/weight progression remains excluded for timed slots.

Rep-based program-day slots may also carry an optional `targetRir` from 0 through 10. It is one
desired reps-in-reserve target applied to each non-warm-up working set in that slot; the active and
guided loggers use it as the initial RIR entry for each new set, but never force the user's result.
The actual logged `ExerciseSet.rir` remains the source of truth and continues to drive the existing
RIR-aware progression rules. Timed/activity slots clear or ignore `targetRir`.

Rep-based program-day slots may also carry an optional paired `minReps` / `maxReps` range. Both
bounds are whole numbers, `minReps` is at least 1, and `maxReps` cannot be below `minReps`. When
present, the range overrides the active plan goal's default progression range for that slot;
`targetReps` remains the current target within the range. The bounds are copied into the fresh
`WorkoutExercise` and remain unchanged when a recommendation adjusts the current target. Timed or
activity slots clear or ignore the bounds, and legacy slots without them retain goal-based ranges.

Rep-based program-day slots may also carry an optional `progressionMode`: `reps_first` adds reps
inside the slot's range before increasing load, while `weight_first` increases load once the lower
bound is solid. When absent, the owning plan goal selects the default mode (`strength` uses
`weight_first`; other goals use `reps_first`). The mode is copied into a fresh `WorkoutExercise`,
does not mutate the template when a recommendation is applied, and timed/activity slots clear or
ignore it.

Rep-based program-day slots may also carry optional trimmed `tempoNotes` text, such as `3-1-1` or
`controlled eccentric`. It is a user-facing execution cue, not a logged result and not an input to
recovery, volume, strength, or progression math. The cue is copied into a fresh
`WorkoutExercise`, shown in standard and guided prescription summaries, and cleared when the slot
becomes timed/activity-based or when an exercise is replaced. Blank text is stored as null.

Rep-based program-day slots may also carry an optional `setType` default: `normal`, `backoff`,
`amrap`, `drop`, or `myo`. Missing or null means Normal. The default is copied into a fresh
`WorkoutExercise` and initializes the standard/guided working-set selector — including seeding one
empty follow-on bout when the default is `drop`/`myo`, opening the grouped-set editor immediately
on a fresh workout — but the user may change each logged row; the actual `ExerciseSet.setType`
(and its `SetSegment` children) remains the source of truth. Timed/activity slots clear or ignore
the default, and generated warm-up prescriptions remain separate from this field. This is a single
default for a slot, not a per-set pattern: mixed normal/back-off/AMRAP schedules across a slot's
sets remain deferred, and an authored default does not prescribe how many follow-on bouts a `drop`/
`myo` set should have — that stays a per-session logging decision.

Rep-based program-day slots may also carry an optional authored `warmupSets` plan with up to four
ordered ramps. Each ramp stores positive reps and an optional non-negative kg load; the plan is a
prescription only and becomes an `ExerciseSet` with `isWarmup = true` only when the user explicitly
logs that ramp. Generated slots keep the centralized 50%/75% defaults unless the user edits the
source plan. The plan is copied into newly started workouts, remains outside recovery/volume/
strength/target math, and is preserved by saved/program JSON and full backup. A current-cycle
overlay can override the shared plan, while an older overlay without `warmupSets` inherits the
source slot. Timed/activity slots clear or ignore the plan.

## Progression and targets

The first program version reuses the existing transparent progression engine:

- Template exercises store the current prescription.
- Template exercises may store a paired per-slot rep range that overrides the plan goal range for
  progression.
- Template exercises may store a per-slot progression mode that overrides the plan goal's default
  reps-first or weight-first strategy.
- At start time, the app may choose original template targets, latest logged targets, or current
  progression recommendations using `Progression-Rules-Spec.md`.
- The program template is stable by default; changing a workout during execution does not mutate the
  program unless a later "update program" flow explicitly applies that structural change.

### In-session structural replacement scope

When a program-derived workout replaces an unlogged `WorkoutExercise`, the default scope is this
session only. The active strength card may then ask whether to update future sessions from the
program day as well. A confirmed update calls
`applyProgramReplacementFromWorkout(workoutExerciseId, originalExerciseId)`, which verifies the
program provenance, the program/template link, the absence of logged sets, and the source slot's
`orderIndex` plus original exercise id before applying the current replacement to the template.
It uses the same replacement builder as plan editing, clears movement-specific prescription advice,
and updates the program day and owning program timestamps in one transaction. It never rewrites the
current `Workout` or any `ExerciseSet` rows. Canceling the prompt leaves only the session slot
changed.

The program editor also offers an explicit **current cycle only** replacement. It writes the
effective replacement exercise into the current cycle's `ProgramCycleOverride`, leaves the shared
source slot and other cycle overlays unchanged, and uses the same eligibility/ranking rules as
ordinary program replacement. A future-program replacement still clears every overlay for the
source slot because it changes the shared movement; a cycle-only replacement can be removed by
replacing that cycle with the source exercise or by editing the source day. Neither path rewrites
existing workouts or logged sets.

### Program prescription apply scope

Program-owned templates are one shared source block reused by every cycle. The inline program-day
prescription editor offers explicit scopes:

- `this_day` updates the selected `TemplateExercise` slot only. Because the day template is shared
  across cycles, the edit affects that slot in every future use of the day.
- `all_program` updates every program-owned `TemplateExercise` whose `exerciseId` matches the
  selected slot, across all ordered program days. Each matching row keeps its own id, template
  link, order, focus, superset grouping, and other non-prescription metadata; the same editable
  patch is normalized against each row's timed or rep-based compatibility rules.
- `current_cycle` writes an additive `ProgramCycleOverride` for the selected slot at the program's
  current cycle pointer. The editor reads the effective overlay so a second edit composes on top of
  the current-cycle prescription or exercise replacement. Starting that cycle merges the overlay
  before progression and deload logic; the shared source template remains unchanged. A composing
  edit updates the existing overlay in place (keeping its id and `createdAt`); the first overlay for
  a slot and cycle is a fresh row written add-only, so a generated-id collision rejects the edit
  rather than replacing another cycle's overlay. Cycle-only exercise replacement follows the same
  rule.

All scopes update only future source/override rows and the owning timestamps in one transaction.
They never rewrite existing `Workout`, `WorkoutExercise`, or `ExerciseSet` rows. Existing
`this_day` and `all_program` edits do not delete current-cycle overlays; a replacement clears
overlays for the replaced slot because its template-exercise identity no longer represents the same
movement.

### Program cadence and goal edits

The program editor may also update the existing program snapshot after creation. The supported
fields are `cycleCount`, `workoutsPerWeek`, `scheduleDays`, `sessionDurationMin`, `trainingSplit`,
`goal`, `focusMuscleTargets`, `deprioritizedMuscleGroupIds`, and `focusExerciseIds`:

- `cycleCount` is clamped to 1–52. If the current cycle pointer is outside the new range, it is
  clamped to the final valid cycle. Editing a completed program does not silently restart it; the
  existing explicit restart action remains required.
- `workoutsPerWeek` is clamped to 1–14, `sessionDurationMin` to 10–180 minutes, and schedule days
  are deduplicated to valid Sunday-through-Saturday values with at least one retained day. These
  are cadence metadata and do not add, remove, or reorder template days.
- `trainingSplit` and `goal` are validated against the existing generator-supported values. The
  goal affects future program-start progression defaults when a slot has no explicit progression
  mode; existing template prescriptions remain unchanged.
- `focusMuscleTargets` and `deprioritizedMuscleGroupIds` use the same five-point/five-muscle
  normalization and conflict rules as program creation. `focusExerciseIds` is normalized to at most
  three ordered unique ids. For all three intent fields, an omitted field keeps its current value;
  an explicit null or empty array clears that part of the intent. These edits update the stored
  program snapshot and export without changing My Plan, the existing template block, current-cycle
  overlays, existing workouts, or logged sets. An explicit regeneration action can apply the updated
  intent to a fresh current revision when history or current-revision edits require provenance
  preservation; ordinary program starts do not silently rebuild user-edited days.

`updateProgramSettings(programId, patch)` writes the normalized source program and its timestamp in
one transaction. It never rewrites program-day templates, existing workouts, or logged sets, and it
adds no schema, backup, or derived-record field.

## Operations

First code slice should provide pure builders plus thin Dexie operations:

- `buildProgramRecords(input, { now?, makeId? })` creates a `Program`, ordered program templates,
  and template exercises with fresh ids and contiguous order.
- `buildGeneratedProgramRecords(input, generatedWorkouts, { now?, makeId? })` converts an ordered
  generated weekly block into a generated `Program`, program-owned generated templates, and
  template prescriptions with fresh ids and contiguous order.
- `buildProgramRecordsFromTemplates(input, templates, templateExercises, { now?, makeId? })` copies
  standalone saved workouts into fresh program-owned days with fresh ids and contiguous day/slot
  order.
- `createGeneratedProgram({ name, cycleCount, deloadMode? })` generates the current plan's weekly
  block and persists it atomically as a library program without creating workouts or logged sets.
  Optional cadence/split/goal/gym fields plus `focusMuscleTargets`,
  `deprioritizedMuscleGroupIds`, and `focusExerciseIds` are normalized, applied to a copied plan for
  generation, and stored on the program. Fresh program/template/slot rows use add-only writes, so
  an id collision rejects without overwriting an existing plan.
- `regenerateGeneratedProgram(programId)` explicitly rebuilds a generated program from the current
  recovery/history/equipment context plus its stored program intent. It preserves the program id and
  user-facing metadata; an unstarted clean block is replaced in place, while a started or current-
  overlay block gets a new revision and retains its old source rows for historical template links.
  It rejects manual/non-generated programs and archived/completed programs.
- `createStarterProgram(slug, deloadMode?)` resolves one complete authored catalog entry and
  persists its program-owned manual days atomically without creating workouts or logged sets.
- `createProgramFromScratch(input)` creates an empty manual library program shell without day or
  exercise rows; `addProgramDay(programId, name)` appends a blank program-owned day; and
  `addProgramTemplateExercise(programId, templateId, exerciseId)` appends a known exercise with
  the standard starter prescription while validating program ownership.
- `moveProgramTemplateExercise(programId, templateExerciseId, direction)` reorders a slot within
  its owned day while preserving slot identity and overlays; `removeProgramTemplateExercise(...)`
  removes a slot, compacts the day, and cleans its cycle overlays while allowing a temporary empty
  authoring day.
- `createProgramFromTemplates(input)` captures the selected standalone saved-workout parents and
  their prescriptions in one read-only transaction, then creates a local library program while
  preserving the originals as reusable saved workouts. Fresh program/template/slot rows use
  add-only writes, so an id collision rejects without overwriting an existing plan. A concurrent
  template edit is wholly before or after that source snapshot, so the new program cannot mix a
  saved-workout parent with slots from another revision.
- `listProgramSummaries()` returns programs with day count and active marker.
- `listProgramDaySummaries(programId)` returns ordered template days with exercise counts for a
  compact detail view.
- `renameProgram(programId, name)` updates the local program name without touching its days or logs.
- `setActiveProgram(programId)` makes one library program active and demotes the previous active
  program to library status without deleting logs; archived programs must be restored first and
  completed programs use `restartCompletedProgram` or `duplicateProgram`.
- `restartCompletedProgram(programId)` resets a completed program to its first cycle/day, makes it
  active, and demotes any previous active program without changing templates or historical logs.
- `setProgramDeloadMode(programId, deloadMode)` changes the future scheduled-deload boundary for
  an existing program without rewriting its templates or historical workouts.
- `archiveProgram(programId)` marks a program archived without deleting program days or historical
  workouts.
- `restoreProgram(programId)` returns an archived program to library status.
- `createWorkoutFromProgramNextDay(programId)` requires an active program, applies current
  progression recommendations without mutating the source template, merges the current-cycle
  overlays before progression/deload, instantiates the current template, stamps workout program
  provenance, then advances the program pointer only after creation succeeds. The fresh workout
  and workout-exercise rows use add-only writes, so an id collision rolls back without replacing
  an existing session.
- `duplicateProgram(programId)` captures the program plus its current-revision days, slots, and
  cycle overlays in one read-only transaction, then creates an independent manual library copy with
  fresh program/template/slot ids and resets its cycle/template pointer to the first day. Fresh
  copied rows use add-only writes, so an id collision rejects without overwriting the source or
  another local plan. A concurrent source edit is wholly before or after that snapshot, so the
  copy cannot mix parent metadata with a different source-plan revision.
- `renameProgramDay(programId, templateId, name)` renames a program-owned day without changing its
  exercise prescriptions or historical workouts.
- `updateProgramSettings(programId, patch)` validates and normalizes the program's cycle count,
  frequency, schedule days, session duration, split, goal, and optional focus/deprioritized muscle
  and focus-lift intent; clamps the current cycle pointer when needed; preserves completed status;
  updates the program timestamp; and never rewrites templates, overlays, or workout/log rows.
- `updateProgramTemplateExercisePrescription(programId, templateExerciseId, patch, scope =
  'this_day')` updates the selected program-day slot's future-session sets, reps, kg load, optional
  rep bounds, progression mode, working-set type default, tempo notes, target RIR, duration, and
  rest values. `this_day` updates only that slot; `all_program` applies the same editable patch to
  every program-owned slot with the selected exercise id; `current_cycle` stores the effective
  prescription for the selected slot at the program's current cycle pointer without mutating its
  base template. All scopes verify program ownership, preserve row identity/order/focus/group and
  any non-target metadata, and update the owning program timestamp in the same transaction. A
  positive duration enables fixed timed rounds and clears rep/load/set-type/progression/tempo/
  target-RIR advice; blank duration returns the slot to rep-based editing. It must not rewrite
  workouts or logged sets.
- `replaceProgramTemplateExercise(programId, templateExerciseId, replacementExerciseId)` validates
  that the replacement is a known, different exercise and that the slot belongs to the supplied
  program, then preserves slot identity/order/focus/group, target sets/reps/rest, and other structural
  fields while clearing exercise-specific weight, timed-duration, and warm-up advice. It updates the
  program day and owning program timestamps together and must not rewrite workouts or logged sets.
- `replaceProgramCycleExercise(programId, templateExerciseId, replacementExerciseId)` applies the
  same validated replacement only at the program's current cycle pointer. It preserves the shared
  source slot and all other cycle overlays, stores the effective replacement in the additive cycle
  overlay, clears exercise-specific advice, and never rewrites workouts or logged sets.
- `applyProgramReplacementFromWorkout(workoutExerciseId, originalExerciseId)` applies a previously
  chosen replacement to the owning program day only after the caller's explicit update decision. It
  requires an unlogged program-derived slot and an exact program-day source match by order and
  original exercise id, then updates the source template and program timestamps atomically without
  rewriting the current workout or logged sets.
- `moveProgramDay(programId, templateId, direction)` reorders the existing program-owned
  `WorkoutTemplate` days, compacts `programOrderIndex`, and preserves the current next-day template
  by identity when possible.
- `addProgramDayFromTemplate(programId, templateId)` copies a standalone saved workout into the end
  of an existing program as a fresh program-owned day. The new day and slots use add-only writes;
  the owning program timestamp remains an update to the existing program row.
- `addProgramRestDay(programId, name)` appends an explicit empty rest slot, and
  `setProgramDayRestStatus(programId, templateId, isRestDay)` toggles only an empty day between
  rest and training authoring states.
- `duplicateProgramDay(programId, templateId)` inserts a fresh manual copy of the selected day after
  the source day with copied `TemplateExercise` prescriptions, copied cycle overlays for the copied
  slots, and compacted day order. Existing day-order rows are updated, while the copied day, slots,
  and overlays use add-only writes so a fresh-id collision cannot overwrite another source row.
- `deleteProgramDay(programId, templateId)` removes one program day and its slots, rejects deleting
  the final day, compacts day order, and preserves the current next-day template by identity when
  possible. A day referenced by any workout uses the revision-preserving deletion contract above;
  its source rows remain available for history. Confirmation explains that existing workouts/logs
  are kept.
- `skipProgramRestDay(programId)` requires the active pointer to be an explicit rest slot and
  advances the cycle/day pointer without creating a workout or logged set.
- `deleteProgram(programId)` deletes an unstarted program and all of its source revisions. It rejects
  programs with any historical or active workout provenance so backups cannot contain orphaned program
  or template links; archive is the non-destructive action for programs with history.

## Backup and portable export

Full JSON backup should include `programs`, all program-owned template revisions, and
`programCycleOverrides` with deterministic ordering. `Program.revision` and
`WorkoutTemplate.programRevision` and `WorkoutTemplate.isRestDay` are additive fields in backup v8;
missing values normalize to zero/false for program-owned rows and null for standalone templates.
Rest slots must have no `TemplateExercise` rows. Missing
`ProgramCycleOverride.exerciseId` values normalize to null, preserving the prior
prescription-only behavior. The override array is additive to backup v8; older files restore with
`programCycleOverrides: []`.
Restore validates each override's program, cycle, template-day, and template-exercise links before
replacing local source records.

Portable program JSON should be separate from full-device backup:

Capture the program, current-revision templates, slots, cycle overrides, and referenced custom
definitions together in one read-only transaction over `programs`, `workoutTemplates`,
`templateExercises`, `programCycleOverrides`, and `customExercises`. Concurrent multi-table edits
must appear wholly before or after this snapshot, including focus-only and cycle-replacement custom
definitions. Preserve current normalization, deterministic ordering, and missing-reference errors.
Serialize JSON after the transaction completes, without writing source/default rows or mutating the
hydrated catalog. A failed read rejects the export; the portable format remains v1.

```json
{
  "app": "HypertrophyOS",
  "kind": "program",
  "version": 1,
  "exportedAt": 0,
  "data": {
    "program": {},
    "workoutTemplates": [],
    "templateExercises": [],
    "programCycleOverrides": [],
    "customExercises": []
  }
}
```

Import is additive and mints fresh local ids. Program/template/slot/override links from the
exporting device are rewritten to the new local ids, including custom exercise definitions referenced
by focus intent, template slots, or cycle-only replacements. Old program files without the optional
override, rest-day, or custom-exercise arrays remain valid, with missing rest flags treated as training
days; a `custom_*` reference without a matching definition is rejected.
An imported pack must contain at least one day, and every non-rest day must contain at least one
exercise. The exporting device's `gymProfileId` is cleared because gym profiles are not carried in
the portable pack; retaining that id could create an orphan or attach the program to an unrelated
local profile. Fresh rows use add-only writes, so a local id collision rejects and rolls back the
whole import instead of overwriting existing source data.
The portable parser rejects duplicate source ids for program templates, template exercises, and
cycle overrides and custom exercises before remapping, because those ids are the link keys used during
import.

## UI scope

First program UI should stay utilitarian:

- Plan tab: active program summary, set active, duplicate, export, import, archive/delete. Program
  names wrap inside narrow phone cards so the full user-entered name stays readable beside actions.
- Next Workout and Program Adherence dashboard card names wrap on narrow phones so program and day
  titles remain visible.
- Program creation: generated programs can choose weighted focus muscles, up to five deprioritized
  muscles, and up to three focus lifts without changing the global My Plan; the selected intent is
  visible in the program snapshot and travels with program export.
  Saved-workout names wrap within narrow phone cards when choosing templates for a new program.
- Training-day selectors in onboarding, My Plan, and program authoring wrap into a four-column grid
  on narrow phones, with 44px minimum-width touch targets; wider layouts use one seven-day row.
- Muscle focus increment/decrement controls in My Plan and program editors have at least 44px
  touch targets on phones while keeping their compact desktop sizing. Focus-muscle labels wrap
  within narrow rows so they remain readable beside the weighted point controls.
- Program creation also offers a build-from-scratch shell. Its day editor can append blank days and
  known exercise slots before using the existing prescription editor to set sets, reps, load, RIR,
  rest, set type, tempo, and progression fields.
- Workout tab: "Next program workout" shows and starts the active program's current template;
  program and day names wrap on narrow phones so the selected workout remains readable;
  the start or rest-skip action's VoiceOver name includes the program and current day, and its busy
  name includes the pending action;
  an empty training day is visibly unavailable until the user adds at least one exercise in My Plan.
- Program detail: ordered day list using template names that wrap on narrow phones, with exercise
  counts and move/duplicate/delete controls; an inline editor for each day's future exercise
  prescriptions with add, move, remove,
  explicit selected-day, current-cycle-only, or all-matching-program-slot apply scope, a
  cadence/goal/emphasis editor, an explicit revision-safe regenerate action for generated programs,
  a ranked replacement picker for each program-day exercise, and an add-saved-workout control that
  offers only standalone templates with at least one exercise. Empty saved templates remain
  available in the saved-workout surface but are explained as unavailable program-day sources.
  Programs with history expose archive rather than destructive delete. Each program-day action
  names its day ordinal and name for screen-reader navigation. Day editor controls and prescription
  fields also name the exercise slot ordinal and exercise. Icon-only day and exercise
  reorder/remove controls use at least 44px touch targets.

Do not build a social program marketplace in the local-first core.

### Program adherence dashboard

The Workout dashboard may expose a derived program-adherence widget without adding a
persisted record:

- Completed `Workout` rows count only when their `programId` matches the active program;
  incomplete, unassociated, and other-program workouts do not inflate adherence.
- The four-week rate is completed active-program sessions in the current four local
  calendar weeks divided by `workoutsPerWeek * 4`, capped at 100 percent. The raw
  completed and scheduled counts remain visible so extra sessions are not hidden.
- The current local Sunday-through-Saturday row is derived from `scheduleDays` and
  completed timestamps. Each day distinguishes completed, due-but-unlogged, upcoming,
  and rest-day states; no random or placeholder state is allowed.
- The widget's current-week count and streak use the same program-scoped completed rows
  and a Sunday-based week aligned with `scheduleDays`; the current week receives the
  same in-progress grace as the existing achievements rules. This view is rebuildable
  from program metadata and logged workout rows and is excluded from backup/schema changes.
  All adherence fields, including the latest-workout summary, evaluate completed rows as of
  the widget's current timestamp; future-dated completed or started rows remain local source
  data but cannot appear as completed history before their timestamps arrive.

### Program cycle comparison dashboard

The Workout dashboard may also expose a derived cycle-comparison card for the active program:

- It reads only `ExerciseSet` rows linked through `WorkoutExercise` to that program's workouts,
  using the workout's captured `programCycleIndex`; rows with missing program provenance are ignored.
- A working rep set is a non-warm-up row with a positive full `reps` value. Timed/activity rows,
  warm-ups, and non-positive rows do not contribute to the comparison.
- The **latest cycle** is the highest cycle index containing at least one working rep set. The
  **previous cycle** is the greatest lower cycle index containing working rep sets. This deliberately
  uses logged history rather than `Program.currentCycleIndex`, because the program pointer advances
  when a session starts and can be ahead of the user's latest completed or active logged work.
- Each cycle summary shows distinct logged sessions, working sets, full reps, and derived total
  volume. Volume uses the existing effective-load formula plus the same conservative bodyweight
  proxy used by the Volume Mix, recovery, and strength contracts.
- Logged sets from both `in_progress` and `completed` program workouts count because the logged set
  remains authoritative; planned workouts with no sets and unresolved links do not.
- The card evaluates linked workout timestamps and `ExerciseSet.logged_at` through its current
  timestamp. Future-dated source rows remain local but cannot affect the comparison before they
  occur; exact-boundary rows remain eligible.
- If only one logged cycle exists, the card shows that cycle and explains that another logged cycle
  is required for comparison. The view is rebuildable and adds no source field, Dexie table, backup
  field, or cached derived record.

## Tests

Cover pure builders and backup normalization first:

- program ids, template ids, and template-exercise ids are fresh and internally linked
- program template order is contiguous
- scratch-program creation leaves an empty library shell, blank-day creation appends an ordered
  empty manual template, and adding an exercise validates ownership/content and uses starter
  prescription defaults
- explicit rest-day creation produces an empty flagged slot, toggling requires an empty day, rest
  slots cannot be instantiated as workouts, and skipping advances the pointer without workout/log rows
- program exercise movement preserves slot identity/order compaction and cycle overlays, while
  removal compacts the day, removes only the selected slot's overlays, allows a temporary empty
  authoring day, and leaves workout/log rows untouched
- every starter-program catalog entry resolves all exercise names and uses positive fixed
  sets/reps/rest prescriptions
- starter-program creation produces fresh, linked program/template/slot records and zero workouts
  or logged sets
- program-day prescription edits require the supplied program link, preserve non-target slot fields,
  preserve/sanitize optional target RIR, apply the selected-day and all-matching-program-slot scopes,
  update all touched source timestamps, and leave workout/log rows untouched
- program emphasis normalizes to the five-point/five-muscle caps, removes focus/deprioritized
  conflicts, changes only a copied generation plan, and round-trips through portable/full JSON
  export without mutating the global plan
- program focus-lift intent normalizes to at most three ordered unique ids, applies to generated
  program creation without changing My Plan, and round-trips through portable/full JSON; editing
  or clearing it changes only program metadata and leaves existing days, overlays, and logs intact
- guarded regeneration preserves the generated program id and stored intent, replaces a clean
  unstarted source block in place or creates a new current revision after history/overlays, resets
  its pointer, rejects manual sources, and leaves My Plan, workouts, and logged sets unchanged
- current-cycle prescription edits materialize an additive overlay, compose on a prior overlay,
  remove redundant overlays, merge before progression/deload at workout start, and leave the base
  template plus workout/log rows untouched
- current-cycle-only program exercise replacement uses the ranked replacement picker, persists the
  replacement in the current-cycle overlay, preserves the shared source slot and other cycles, and
  leaves workout/log rows untouched
- program settings edits clamp/validate cadence and goal fields, normalize focus/deprioritized intent,
  preserve completed status, clamp an out-of-range cycle pointer, and leave templates, overlays, and
  workout/log rows untouched
- program-day exercise replacement requires the supplied program link and a known different exercise,
  preserves structural and target fields, clears movement-specific advice, updates both source
  timestamps atomically, and leaves workout/log rows untouched
- an active program-session replacement remains session-only unless the user explicitly approves the
  future-program update prompt; an approved update requires an unlogged slot and exact source-slot
  match, while canceling leaves the program template untouched
- setting one active program demotes the previous active program
- starting a program day creates a workout and workout exercises but zero sets
- starting a rest slot is rejected, while skipping it advances the pointer and can complete a final
  cycle without creating a workout or logged set
- older backups restore with empty programs
- orphan program-owned templates or missing program links are rejected in backup restore
- portable program import rewrites all ids and remains additive

## Non-goals

Native widgets, account sync, social program marketplace, spreadsheet import, richer grouped set
types (drop/myo/segments), and exercise-level override tables are later additive slices.
