# Grouped Set Logging Specification

## Purpose

Drop sets and myo-rep/rest-pause sets are one logical strength set made of a parent bout plus one
or more follow-on bouts. The active logger must let a lifter author and correct that complete source
record without turning each bout into an ordinary set, starting ordinary rest too early, or losing
the draft when a write fails.

This specification supplies the active-entry contract for the normalized `ExerciseSet` →
`SetSegment` model in `Data-Model.md`. It does not change the persisted shape, derived-engine
rules, or portable-backup format.

## Terms and source of truth

- A **grouped set** has an `ExerciseSet.setType` of `drop` or `myo`.
- The parent `ExerciseSet` stores the top set (drop) or activation set (myo).
- Ordered `SetSegment` children store only the later bouts. Exercise identity, side, multiplier,
  and bodyweight contribution are inherited from the parent chain.
- The parent plus its children are source records. Volume and recovery sum every valid bout, while
  strength, PR, progression, weekly targets, calories, and ordinary set counts continue to use the
  parent-only contract in `Data-Model.md`.
- Weight entry follows the app-wide units setting at the UI boundary and is converted to kg before
  persistence.

## New grouped-set entry

The standard and guided strength loggers expose `Drop set` and `Myo-reps` beside the existing
Normal, Back-off, and AMRAP working-set choices. Saved-workout, template, and program slots may
also author one default from Normal, Back-off, AMRAP, Drop, or Myo. A Drop/Myo default seeds one
empty follow-on-bout draft and opens the grouped editor for a fresh workout; the user still supplies
the actual bouts and commits the complete group through the atomic logging operation. The slot
default does not prescribe a bout count or load pattern, and each logged row remains editable.
Choosing a grouped type during execution remains available independently of the slot default.

Selecting a grouped type reveals a **Follow-on bouts** builder under the parent fields:

- The existing reps, partial reps, load, multiplier, RIR, failure, note, and optional side fields
  describe the parent bout.
- Each child draft captures positive full reps, optional partial reps, optional load, optional RIR,
  failure, and optional non-negative whole seconds of intra-set rest **before** that child.
- Drop-set child load commonly descends and myo child load commonly repeats, but neither convention
  is a storage validation rule. The logger must not reject a legitimate variant merely because its
  load pattern differs.
- A new myo child defaults its intra-set rest to 15 seconds. A new drop child leaves rest blank.
  These defaults live in one grouped-entry config object and remain editable.
- At least one valid follow-on bout is required before a newly authored grouped set can be logged.
  A persisted grouped parent with zero children remains legal for interrupted entry, import
  compatibility, and later correction.
- The builder has explicit Add bout and Remove draft actions. Removing an unsaved draft changes no
  source record.

`Copy Last` copies the prior parent fields. When the prior set is grouped, it also copies that
set's ordered child-bout shape into editable drafts while retaining the currently selected side for
unilateral logging. When the prior set is ordinary, child drafts clear. Generated quick-log buttons
may prefill the parent of a grouped set, but they must not write until at least one child exists and
the user explicitly logs the complete group.

Warm-up and grouped modes are mutually exclusive. Choosing Drop set or Myo-reps clears the transient
warm-up toggle; choosing warm-up returns the transient working type to Normal and clears only
unsaved child drafts. No persisted child is silently removed.

## Atomic persistence

A dedicated `logGroupedSet` operation writes the new parent and all child bouts in one Dexie
transaction:

1. Canonicalize and validate a non-warm-up, non-timed `drop` or `myo` parent.
2. Require at least one child and validate every child before writing any row.
3. Allocate one parent `setIndex`, one parent id, stable child ids, and gap-free child indexes.
4. Add the fresh parent and children together, defaulting child timestamps to the parent timestamp.
5. Return the parent id only after the transaction commits.

Inside that same read-write transaction, verify the referenced `WorkoutExercise` still exists before
allocating or inserting the parent. If the slot was removed while the logger was open, reject the
stale submission and write neither the parent nor any child. Ordinary `logSet` performs the same
in-transaction slot check; both operations include `workoutExercises` in their write scope so slot
removal and logging serialize against one another.

The operation captures the authored parent and child inputs before yielding, so later caller edits
cannot change an in-flight group. Ordinary and grouped set saves both allocate their next parent
index inside a write transaction, after the highest surviving index; deleting an earlier parent
must not make the next logged set reuse an existing index.

If validation or persistence fails, neither a parent nor a child may remain. The standard and guided
forms retain every parent and child draft for correction/retry and surface the error through the
existing shared error path. Authored-field validation identifies the field to correct; storage
exception details remain private. The submit action is guarded against double activation, and
guided Previous/Next controls are disabled while a new set is saving.

Existing `logSet` field normalization and rest behavior are unchanged for ordinary and warm-up rows. Existing child CRUD
operations remain the correction path for already-persisted groups.

## Existing grouped-set editing

Every persisted drop/myo parent in the standard and guided strength logger renders an ordered
**Follow-on bouts** panel directly beneath that parent:

- The collapsed summary names each bout in order and shows reps, optional partial reps, display-unit
  load, optional RIR/failure, and rest-before.
- Add, Edit, Save, Cancel, and Delete actions use `addSetSegment`, `updateSetSegment`, and
  `deleteSetSegment`. Draft state remains visible after a failed write.
- Deleting a child uses an explicit confirmation and the operation's existing sibling renumbering.
- Adding, editing, or deleting a child does not create another parent set, change the parent's
  `setIndex`, or start ordinary rest.
- If the last child is deleted, the typed parent remains visible with an empty builder. The user may
  add a replacement child or change the parent type through the existing set editor.
- Changing a parent away from drop/myo remains rejected while children exist. The UI reports that
  failure with a remove-bouts instruction rather than deleting children; the standard type selector
  continues to display the saved type after a rejected change.
- Deleting the parent uses the existing cascading `deleteSet` operation.

Completed-workout and Exercise History surfaces continue to use the already implemented read-only
segment rendering. This slice does not make completed history editable.

## Rest timer and guided navigation

A newly saved grouped set triggers the ordinary workout rest timer **once, after the complete
parent-plus-children transaction commits**. Child creation or correction never starts that timer.
The ordinary rest duration continues to resolve from the session override, workout slot, and
Settings fallback exactly as it does for a straight set.

The child `restSeconds` value is descriptive intra-set source data, not a request to overwrite the
ordinary Rest Timer prescription. This slice does not add an automatic intra-set countdown.

Guided mode counts one newly saved parent toward `targetSets` and evaluates auto-advance once after
the grouped transaction succeeds. It never auto-advances after an individual child mutation.

## Validation and normalization

The operation boundary remains authoritative:

- parent and child full reps are positive whole numbers for grouped entry;
- optional partial reps and rest seconds are non-negative whole numbers;
- optional load is finite and non-negative after conversion to kg;
- optional RIR is a whole number from 0 through 10;
- parent type is `drop` or `myo`, never warm-up or timed;
- child order is stable and gap-free;
- side and multiplier are inherited from the parent, never duplicated on children.

The UI may prevent obviously incomplete submission, but operation validation must still reject
malformed direct callers. No maximum bout count or forced drop/myo load pattern is introduced.

## Accessibility and mobile behavior

- Every field and action for a saved child bout has a stable accessible name containing the
  exercise, parent set number, and bout number. The new-set draft continues to identify its
  exercise and draft bout. Visible field labels remain compact.
- The grouped-set submit action includes the exercise name in its accessible name (for example,
  **Log grouped set for Bench Press**) so parallel exercise cards remain distinguishable.
- Status and failure text uses the existing announced surfaces.
- Add/Save/Delete actions expose busy state and meet the app's 44-pixel coarse-pointer target.
- The child editor uses a stacked phone layout and must not widen the active-workout viewport at
  320 or 375 CSS pixels.
- Removing persisted child data requires confirmation; removing an unsaved draft does not.

## Offline-first and portability

No Dexie migration or backup bump is required. The feature uses the existing v11
`exerciseSetSegments` table and JSON backup v9. Workout CSV remains parent-only and intentionally
lossy for grouped child bouts. The feature introduces no network dependency, account requirement,
or derived cache.

## Verification contract

- Pure tests cover grouped type detection, entry defaults, child-draft parsing, kg/lb conversion,
  stable ordering, and validation without mutating input.
- Operation tests prove all-or-nothing parent/child writes, one parent set index, inherited
  timestamps, deterministic child order, malformed-child rollback, and double-call isolation.
- Standard and guided component tests cover type selection, draft preservation on failure, one rest
  callback, guided auto-advance, grouped Copy Last, quick-log prefill without premature persistence,
  and add/edit/delete correction paths.
- Existing volume/recovery and backup tests remain green and continue to prove the derived/storage
  contract.
- A browser smoke test checks grouped entry and editing at 320px and 375px without horizontal
  overflow.

## Non-goals

- No automatically generated Drop/Myo prescriptions; grouped defaults are user-authored on saved
  workouts, templates, or program slots, or selected during execution.
- No automatic coaching enforcement for load drops, myo mini-set reps, or bout count.
- No automatic intra-set countdown, haptics, or background alert.
- No strength/PR/progression use of child bouts.
- No CSV child-bout flattening and no schema or backup-format change.
