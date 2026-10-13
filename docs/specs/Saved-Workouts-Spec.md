# Saved Workouts / Templates — Spec

*P4 feature spec. Vetted by a four-lens adversarial design review (migration/back-compat, core
invariants, forward-compat to structured Programs, tests/UX) before implementation. This is the
atomic "program-first" unit a future structured `Program` composes from, and it resolves the open
blocker "define the Program/template data model before coding structured programs."*

---

## Goal

Let a user **save a workout as a reusable template** (from the active session or any past workout)
and **start a fresh workout from a saved template**. A template is a *plan*, never a *log*: it holds
exercise prescriptions, never `ExerciseSet` rows. This keeps the core invariant intact — the logged
set remains the single source of truth; recovery/strength/targets/PRs stay derived and rebuildable.

## Data model (`types.ts`)

```ts
export type TemplateSource = 'manual' | 'from_workout' | 'generated'

/** A reusable workout template — a plan, not a log. Atomic unit of a future structured Program. */
export interface WorkoutTemplate {
  id: string
  name: string
  notes: string | null
  source: TemplateSource
  sourceWorkoutId: string | null   // provenance back-link (null for manual/generated origin)
  programId: string | null         // forward-compat: owning Program (null = standalone saved workout)
  programOrderIndex: number | null // forward-compat: position within its Program
  createdAt: number
  updatedAt: number
}

/** An exercise slot within a template, in order. Mirrors WorkoutExercise's prescription fields. */
export interface TemplateExercise {
  id: string
  templateId: string
  exerciseId: string
  orderIndex: number
  isFocus: boolean
  supersetGroup: number | null
  targetSets: number | null
  targetReps: number | null
  targetWeightKg: number | null   // kg internally, like WorkoutExercise
  /** Optional default for rep-based working sets: normal, backoff, amrap, drop, or myo. */
  setType?: 'normal' | 'backoff' | 'amrap' | 'drop' | 'myo' | null
  /** Optional desired reps in reserve for each non-warm-up working set; 0–10. */
  targetRir?: number | null
  /** Optional generated duration target for a strength timed interval; absent on legacy rows. */
  targetDurationS?: number | null
  /** Optional exact positive duration in seconds for each authored timed round. */
  roundDurationsS?: number[] | null
  /** Optional exact non-negative rest in seconds for each authored timed round. */
  roundRestSeconds?: number[] | null
  /** Optional generated or authored ramp-up plan; absent on legacy rows. */
  warmupSets?: WarmupSetPrescription[] | null
  restSeconds: number | null
}
```

`TemplateExercise` mirrors `WorkoutExercise`'s prescription shape exactly, so save-from-workout and
instantiate-into-workout are pure field copies. `programId`/`programOrderIndex`/`sourceWorkoutId` are
nullable now (always `null` for standalone saved workouts) so a future `Program = ordered templates +
schedule + progression rules` is a purely additive Program table — zero template re-migration and no
template rewrite when Program is added. Id prefixes: `wt` (template), `te` (template exercise);
`prog`/`pd` reserved for the future Program/ProgramDay. Full-device backup versions may advance for
other source records; the Program addition should remain additive to templates.

## Dexie schema (`db.ts`) — v4

```ts
workoutTemplates!: Table<WorkoutTemplate, string>
templateExercises!: Table<TemplateExercise, string>
// incremental store, mirroring the v2/v3 pattern:
this.version(4).stores({
  workoutTemplates: 'id, updatedAt, programId',
  templateExercises: 'id, templateId, orderIndex',
})
```

`hasUserData()` counts both new tables (so a fresh v4 install holding only templates isn't
misclassified as empty and clobbered by a legacy import). `doMigrateLegacyDatabase()` adds both to the
`toArray` batch, the transaction table list, and guarded `bulkPut`s (legacy DBs predate templates, so
the copy is always empty — but kept symmetric to avoid a future legacy-copy bug).

## Operations (`operations.ts`)

**Pure builders** (Dexie-free, deterministically testable — `now`/`makeId` injectable, mirroring
`buildBodyMetricRecord`):

- `buildTemplateFromWorkout({ name, source, sourceWorkoutId, wes }, { now?, makeId? })
  → { template, templateExercises }` — sorts `wes` by `orderIndex`, re-indexes contiguously, mints
  fresh `wt`/`te` ids, copies prescription fields, links to `template.id`. Total on empty input
  (returns `templateExercises: []`); the *DB op* is what rejects an empty save.
- `buildWorkoutRecordsFromTemplate(template, templateExercises, { now?, makeId? })
  → { workout, workoutExercises }` — workout is `status: 'in_progress'`, `source: 'template'`,
  `startedAt: now`, `completedAt: null`; workoutExercises copy prescription, contiguous order, fresh
  `we` ids. It rejects an empty `templateExercises` list before creating a workout shell.
  **Creates zero `ExerciseSet` rows.** An unknown/deleted `exerciseId` is preserved verbatim (the id
  is the source of truth; the UI falls back to the raw id like `WorkoutDetail`).
- `buildImportedTemplateRecords(exported, { now?, makeId? }) -> { template, templateExercises }`
  takes a validated portable template export, mints fresh local `wt`/`te` ids, resets stale
  `sourceWorkoutId` / `programId` / `programOrderIndex`, coerces `source: 'manual'`, preserves the
  prescription fields, and re-indexes slots contiguously. Import is additive and never overwrites an
  existing saved workout.

**DB ops:**

- `listTemplateSummaries() → { template, exerciseCount, templateExercises }[]` (one consistent
  templates/slots read transaction; child rows are sorted by saved order for the Workout Home
  preview).
- `getTemplateExercises(templateId)` — `where('templateId').sortBy('orderIndex')`.
- `saveWorkoutAsTemplate(workoutId, name?) → templateId` — captures the workout and ordered wes in
  one read-only transaction, **throws on a missing workout or 0 exercises**, then builds the fresh
  template from that consistent source snapshot; default name = `workout.name`; `source:
  'from_workout'`; `sourceWorkoutId = workout.id`; one tx add + bulkAdd. Fresh template/slot ids
  use add-only writes, so an accidental collision rejects without overwriting an existing saved
  workout. A concurrent source edit is wholly before or after the snapshot, so the saved workout
  never mixes parent metadata with child prescriptions.
- `createWorkoutFromTemplate(templateId) → workoutId` — captures the template and its ordered
  exercises in one read-only transaction, rejects an empty saved workout, and then performs one tx
  add workout + bulkAdd wes (no `exerciseSets` table — matches `createGeneratedWorkout`). Fresh
  workout/slot ids reject collisions without overwriting an existing session. The parent/slot
  snapshot is wholly before or after a concurrent template edit, so a new workout never mixes
  metadata from one saved version with prescriptions from another.
- `createWorkoutFromTemplateWithOptions(templateId, options) → workoutId` — uses that same atomic
  template/slot snapshot before optionally adapting its copied prescriptions. `original_template`
  keeps the saved targets, `latest_logged` uses the latest non-warm-up logged weight per exercise,
  and `current_recommendation` runs the pure progression engine against the latest logged exercise
  session using the active plan's rep range and equipment loading constraints. The template rows are
  never mutated; slots without usable recent working-set history keep their saved targets. When
  `regenerate` is true, the operation still validates the template through the snapshot, then
  delegates to the recovery/equipment-aware workout generator and returns a fresh generated workout;
  this takes precedence over weight adaptation and still creates no logged sets or changes to the
  saved template.
- `renameTemplate(id, name)` — `name.trim() || 'Template'`, stamps `updatedAt` (matches
  `renameWorkout`). UI treats a cancelled prompt (`null`) as a no-op, distinct from empty string.
- `deleteTemplate(id)` — cascade delete `templateExercises` then the template, one tx.
- `duplicateTemplate(id)` — captures the saved-workout parent and ordered slots in one read-only
  transaction, then copies them into a fresh standalone template named `<original> Copy`, mints
  fresh `wt`/`te` ids, inserts them with add-only semantics, re-indexes slots contiguously, and
  resets source/program provenance so the copy cannot mutate the original or a future Program. A
  concurrent edit is wholly before or after that source snapshot, so the copy cannot mix parent
  metadata with prescriptions.
- `moveTemplateExercise(templateExerciseId, direction)` — reorders a slot within its saved workout
  and compacts `orderIndex` values; boundary moves are no-ops except for order normalization.
- `removeTemplateExercise(templateExerciseId)` — removes one slot, compacts remaining order, and
  rejects deletion of the final exercise so saved workouts stay directly startable.
- `updateTemplateExercisePrescription(templateExerciseId, patch)` — explicitly updates only target
  sets, target reps, target weight (kg internally), optional paired rep bounds, progression mode
  (`reps_first` / `weight_first`), working-set type default (`normal` / `backoff` / `amrap`), tempo
  notes, target RIR (0–10), target duration (seconds), per-round timed durations/rest values, and
  rest seconds for one saved slot in a single local transaction; tempo notes and set-type defaults
  are user-facing execution guidance and are not part of derived math. A positive target duration
  switches the slot to timed logging, clears rep/load/set-type/progression-mode/tempo/target-RIR
  advice, and uses target sets as its fixed round count. Optional comma-separated schedules must
  contain exactly one value per round; blank schedules fall back to the base duration/rest values.
  An optional warm-up plan accepts up to four ramp rows, each with positive reps and an optional
  non-negative kg load; blank rows are removed and the plan is copied into future workouts without
  creating logged sets. A positive target duration clears the warm-up plan along with rep/load
  advice, because timed/activity slots do not use strength warm-ups. Blank duration returns the slot
  to rep-based prescription editing and clears any timed schedules.
  All other slot fields and all logged history remain unchanged.
- `replaceTemplateExercise(templateExerciseId, replacementExerciseId)` — replaces an unlogged saved
  slot with a known exercise selected from the current eligible candidate list while preserving
  slot identity/order/focus/grouping, target sets/reps, and rest. It clears target weight,
  timed-interval duration, and warm-up prescriptions because those values describe the old movement;
  the template timestamp is updated in the same local transaction and no workout or logged set is
  changed. Program-owned templates are rejected until the program editor owns that mutation.
- `exportWorkoutTemplateJson(templateId) -> string` emits a single-template JSON file with
  a consistent read-only snapshot of `workoutTemplates`, `templateExercises`, and `customExercises`.
  Concurrent multi-table edits must not mix an old template with new prescriptions or definitions.
  Preserve existing timed canonicalization, deterministic ordering, and missing-source errors;
  serialize after the snapshot completes. Export writes no source/default rows, does not mutate the
  hydrated content catalog, and rejects failed reads instead of returning partial files. It keeps
  `app: 'HypertrophyOS'`, `kind: 'workout_template'`, `version: 1`, `exportedAt`, `data.template`,
  deterministically sorted `data.templateExercises`, and the referenced user rows in optional
  `data.customExercises`.
- `importWorkoutTemplateJson(text) -> templateId` parses/normalizes that file, rejects duplicate
  source slot/custom ids before remapping, builds fresh local records with
  `buildImportedTemplateRecords`, remaps custom exercise references to fresh local ids, and inserts
  the new template, slots, and custom rows with add-only semantics in one tx, so an accidental
  generated-id collision cannot overwrite an existing saved workout or custom definition.

## Backup / restore (`operations.ts`) — template addition in version 2, backward compatible

- This slice introduced `BACKUP_VERSION = 2` and `ACCEPTED_BACKUP_VERSIONS = [1, 2]`. The version
  guard became **set membership**, not equality — bumping the constant alone would make every existing
  v1 file unrestorable and break the 4 existing `backupFixture()` tests. Later source-record additions
  may advance the current export version while keeping v1/v2 restore compatibility.
- `data` gains `workoutTemplates: WorkoutTemplate[]` and `templateExercises: TemplateExercise[]`.
- v1 files lack those keys, so read them as
  `Array.isArray(data.workoutTemplates) ? tableArray(...) : []` — **not** the strict `tableArray`
  (which throws on an absent key). v1 → empty template arrays.
- `normalizeBackupTemplate` / `normalizeBackupTemplateExercise` validate types; the exercise
  normalizer reuses the **exact** `WorkoutExercise` helpers (`nullableWholeNumber`,
  `sanitizeNonNegative(nullableFiniteField(...))` for kg, `Math.max(0, Math.round(...))` for order,
  `boolField`) so a `from_workout` template normalizes byte-for-byte like its origin workout.
- `ensureBackupLinks` adds an orphan check: every `templateExercise.templateId` must resolve to a
  template id, else throw `Backup template exercise <id> points to a missing template.` (no-op for v1).
- Export sorts both new tables deterministically: templates by `updatedAt` then `id`;
  templateExercises by `templateId` then `orderIndex` then `id` (mirrors `workoutExercises`).
- Restore adds both tables to the transaction list **and** the clear/bulkPut body (omitting the
  tx-list entry is a guaranteed Dexie "table not part of transaction" throw). `BackupRestoreResult`
  gains `templatesRestored` / `templateExercisesRestored`.
- Per-round timed schedules are optional fields on existing template/workout rows. They remain
  compatible with the current backup and portable template/program format versions: older files
  omit the arrays and normalize them to null. Authored `warmupSets` arrays are additive in the same
  way, so older files omit them and restore/import normalizes the absence to no authored plan.

## UI

- **WorkoutHome**: a "Saved workouts" section backed by `useLiveQuery(() => listTemplateSummaries())`
  (so create/rename/delete refresh reactively). Search matches template names and the names of
  exercises in each template; matching result counts are announced to assistive technology, and
  unmatched searches announce an empty-results message and offer a clear-search action. Saved-workout
  names wrap within narrow phone cards so the full user-entered title remains readable. Tap a row →
  `createWorkoutFromTemplate` →
  `/workout/:id`; zero-exercise legacy/imported rows remain visible for recovery actions but their
  launch control is disabled with an explanation. Each start card previews the ordered exercise
  names and saved set/repetition or timed targets, load in the selected unit, rest, and authored
  warm-up count before the user starts it. A regeneration choice replaces the saved exercise
  preview with an explanation of the current-plan generation; a weight adaptation labels shown
  loads as saved-template targets and explains the selected adaptation. The regeneration toggle
  exposes its pressed state to assistive technology. Per-row rename (prompt,
  null = no-op), duplicate, and delete (confirm). In-flight
  guard so a double-tap can't start two workouts. Edit expands the saved workout inline, with
  up/down/remove controls for existing exercise slots plus an explicit prescription form for target
  sets, target reps, optional minimum/maximum rep bounds, target weight (entered in kg), optional
  target duration, and rest seconds. Long exercise names wrap within narrow phone cards so each
  slot stays identifiable.
  A positive duration enables fixed timed rounds and sets the rep/load fields aside. Saving updates
  only the future template plan; existing workouts and logs are never rewritten. Each slot also has a ranked
  `Replace` picker using the current plan's equipment/experience/limitation rules and exercise
  feedback; replacement preserves the slot structure while clearing exercise-specific load advice.
  Each exercise editor action and prescription control names its current slot ordinal and exercise
  for screen-reader navigation. Icon-only reorder and remove controls use at least 44px touch
  targets.
  Template import/export also lives here: the section stays visible with zero saved workouts so a
  fresh install can import one, per-row export downloads `hypertrophyos-template-<name>-<day>.json`,
  duplicate creates an independent local copy, and import accepts the portable template JSON file as
  an additive new saved workout.
- **ActiveWorkout**: "Save as template" near Discard/Finish — **guarded/disabled at 0 exercises** and
  during the async save (mirrors WorkoutHome's `generating` flag); inline "Saved" confirmation.
- **WorkoutDetail** (completed): "Save as Template" next to "Copy Report" — the repeat-a-past-workout
  flow; same in-flight guard + inline status.

## Tests (`operations.test.ts`, pure)

- `buildTemplateFromWorkout`: copies prescription fields, contiguous order, fresh `wt`/`te` ids,
  correct `templateId`, `sourceWorkoutId`, nulls for program fields; **empty `wes` → 0 exercises**.
- `buildWorkoutRecordsFromTemplate`: `in_progress` + `source: 'template'`, copied prescription, fresh
  links, rejects empty templates, and creates **zero ExerciseSet rows**; unknown `exerciseId` preserved
  verbatim.
- `buildDuplicatedTemplateRecords`: fresh template/slot ids, `<name> Copy`, compacted order, copied
  prescriptions, and reset source/program links.
- Template exercise editing: move up/down preserves all prescription fields and compacts order;
  remove compacts order and rejects deleting the final exercise. Prescription editing changes only
  target sets/reps/weight/duration/rest; a positive duration creates fixed timed rounds and clears
  rep/load advice and warm-ups, while blank duration returns to rep-based editing. Authored warm-up
  plans round-trip through save/start and portable template export/import. Exercise identity, order,
  focus, grouping, and other non-target fields remain unchanged.
- Template exercise replacement: pure replacement preserves the slot id/order/focus/grouping,
  target sets/reps, and rest while clearing weight, timed duration, and warm-ups; the picker uses
  deterministic replacement ranking and the DB operation updates only the future template plan.
- Template export/import: portable template files normalize with backup-grade sanitation; malformed
  files, wrong kind/version, and mismatched `templateId` links throw clear errors; imported records
  get fresh local ids, standalone provenance, and contiguous slot order; generated-id collisions are
  rejected without changing existing source rows. Referenced custom exercise definitions round-trip
  with fresh ids, while an unresolved `custom_*` reference is rejected.
- Backup: v2 export→normalize preserves templates; **v1 fixture (no template arrays) → empty arrays**;
  a **version:3 fixture throws** `/unsupported.*version/i`; orphan `templateExercise` throws
  `/missing template/i`; deterministic export ordering for multiple templates/exercises.

## Non-goals (deferred to later slices)
Full structured `Program` (ordered template days + weekly schedule + transparent progression rules);
richer program-owned template editing; compound
`[templateId+orderIndex]` index and template-level rest defaults (additive later, no migration).
