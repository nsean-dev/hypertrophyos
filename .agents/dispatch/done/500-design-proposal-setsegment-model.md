---
tier: claude-review-first   # NOT codex|local — see "Why this needs review before dispatch" below
attempts: 1
commit_paths:
  - app/src/types.ts
  - app/src/db/db.ts
  - app/src/db/operations.ts
  - app/src/lib/csv.ts
  - app/src/lib/volume.ts
  - app/src/engines/recovery
  - app/src/engines/strength
  - Data-Model.md
  - Workout-Execution-Spec.md
  - Activity-Logging-Spec.md
---

# Design proposal: the grouped `SetSegment` model for drop/myo-rep sets

## Why this needs review before dispatch

This touches every core invariant at once: the logged-set source of truth, the Dexie schema
version, the portable CSV format, and the backup version — plus three engines (`volume`,
`recovery`, `strength`) that must not double-count. Per this project's own working agreement,
schema/backup/invariant work escalates to a full review pass before a Codex account churns on it.
**Do not just hand this file to `dispatch.sh` as-is.** Read it, adjust anything wrong, and only then
either split it into normal `tier: codex` task files or implement it directly.

## The gap (already documented, not yet designed)

- `Data-Model.md:358` — `set_type` enum note: "drop/myo grouped records remain deferred".
- `Workout-Execution-Spec.md:192-194` — "Drop sets and myo/rest-pause sets remain deferred because
  their multiple load/repetition segments need a normalized child `SetSegment`-style model."
- `Activity-Logging-Spec.md` has the analogous timed/activity deferral for its own row shape.

Today `ExerciseSet` (`app/src/types.ts:120`) is one flat record: one `reps`, one `weightKg`, one
`rir`, one `hitFailure`. A drop set — e.g. 100kg×8 to failure, drop to 70kg×6 to failure, drop to
50kg×5 to failure — is one thing the lifter did between rest periods, but has three distinct
load/rep/RIR/failure segments. There is currently no way to log this without either lying (picking
one segment's numbers) or logging three separate `ExerciseSet` rows that masquerade as three
ordinary working sets (which corrupts `setIndex` ordering, per-set rest-timer semantics, and set
counts everywhere that counts "sets performed").

## Proposed shape

Keep `ExerciseSet` as the *envelope* row (id, workoutExerciseId, setIndex, note, loggedAt, side —
everything that's true of the whole rest-period unit), and move the per-segment numbers into an
optional child array:

```ts
export interface SetSegment {
  reps: number | null
  weightKg: number | null
  partialReps?: number | null
  rir: number | null
  hitFailure: boolean
}

export interface ExerciseSet {
  // ...unchanged envelope fields (id, workoutExerciseId, setIndex, note, multiplier, loggedAt, side, isWarmup, setType)
  /** Present only for drop/myo-rep sets; absent/null means the single-segment legacy shape below applies. */
  segments?: SetSegment[] | null
  // existing reps/weightKg/rir/hitFailure/partialReps fields STAY as they are today —
  // for a segmented set they mirror the LAST segment (so every existing reader that
  // doesn't know about `segments` keeps working, showing the final drop's numbers,
  // which is also what recovery/volume should treat as "the set" if it can't be taught
  // to sum segments yet). durationS/distanceM/incline/resistance stay envelope-level
  // (a drop set's timed/cardio siblings don't currently need segments).
}
```

This mirrors the "add an optional field, legacy rows omit it" pattern already used for `setType`,
`side`, and `partialReps` on this exact table — no new Dexie table, no new migration function,
`Dexie.version(n)` bump not required unless indexing `segments` directly (it shouldn't need to be:
nothing queries inside it).

## What has to change and what must NOT

- **Backup**: bump `BACKUP_VERSION` (`app/src/db/operations.ts:126`) from 8 to 9. Add 9 to
  `ACCEPTED_BACKUP_VERSIONS`. A v8 restore must produce `segments: null|undefined` on every row —
  do not backfill a fake single-element array (`undefined` and `[]` must stay distinguishable from
  "has real segments").
- **CSV**: this is the harder constraint — the CSV is one row per set today. Read `lib/csv.ts`'s
  existing legacy 11/12/13-column inference before deciding, but the likely-correct shape is: keep
  one CSV row per **segment** when segments exist (same `setIndex`, an added `segmentIndex`
  column), and one row per set (no `segmentIndex` / value `0`) otherwise — so a legacy importer that
  doesn't know about segments still sees a defensible row per set at worst. Export/import round-trip
  must be exact; write the mixed-file fixture (some rows segmented, some not) before writing the
  reader.
- **Engines — do not double-count.** `lib/volume.ts`, `engines/recovery`, `engines/strength` all
  currently read `reps`/`weightKg`/`rir`/`hitFailure` directly off `ExerciseSet`. Decide, explicitly
  and document in `Progression-Rules-Spec.md` or wherever fits: does total volume for a drop set sum
  every segment's `reps * weightKg`, or only count the heaviest? (Sum is almost certainly correct —
  that's the actual mechanical work performed — but say so in the spec, don't leave it implicit.)
  Whichever helper answers this must be a single pure function every engine calls; do not let three
  engines independently reduce `segments`.
- **Do not touch** `setIndex` semantics, `WorkoutExercise`/`TemplateExercise` prescriptions, or the
  timed/activity (`durationS`-based) row shape — those are out of scope for this change.
- **UI is explicitly out of scope for this task.** This is a data-model and engine-contract proposal
  only. A guided-mode/log-card UI for entering multiple drop segments is a separate, later piece of
  work once this foundation exists.

## Acceptance criteria for whoever implements this
- `ExerciseSet` gains `segments?: SetSegment[] | null`; every existing test that constructs an
  `ExerciseSet` fixture without `segments` still passes unchanged (proves true backward compat).
- A new pure helper (name it something like `resolveSetSegments(set): SetSegment[]` returning
  `set.segments ?? [{ reps: set.reps, weightKg: set.weightKg, rir: set.rir, hitFailure: set.hitFailure, partialReps: set.partialReps }]`)
  exists in one place; `volume`, `recovery`, and `strength` engines are updated to call it instead of
  reading the flat fields directly, with tests proving segmented and non-segmented sets produce the
  documented (summed) result.
- Backup v8→v9: round-trip test restoring a v8 backup produces `segments` absent on every row, and a
  v9 backup with real segments restores them exactly.
- CSV: round-trip test for a file mixing plain and segmented sets.
- Update `Data-Model.md` (remove the "remains deferred" note, document the real shape),
  `Workout-Execution-Spec.md`, and add whichever engine spec now defines the summation rule.
- Full suite, lint, and production build green.

## On success
Commit as `P4: add the grouped SetSegment model for drop/myo-rep sets` (or split into staged commits
if that's cleaner — schema+backup first, then engines, then docs) and append a dated `PROGRESS.md`
entry noting the backup version bump prominently (anyone reading the changelog needs to see v8→v9
immediately).

## Hold note — 2026-09-07

Held for primary design review before dispatch. This proposal is explicitly marked `claude-review-first`
and must not be sent to a Codex worker until its schema, backup, CSV, and engine-contract decisions
are reviewed and either split into safe implementation tasks or implemented deliberately.
