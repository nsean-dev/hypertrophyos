# Set Notes Specification

## Purpose

Set notes are optional, user-authored context attached to the atomic `ExerciseSet`
record. They help a person remember technique cues, equipment differences, pain or
comfort observations, and other per-set context without changing recovery, volume,
strength, target, or generator calculations.

## Source of truth and normalization

- `ExerciseSet.note` is the source of truth; notes are not copied into a derived
  workout or exercise-level record.
- Notes are local text and remain available through the existing full backup and
  CSV export/import paths.
- Leading and trailing whitespace is removed at the set-operation boundary. Blank
  notes become `null`.
- Notes do not affect engine inputs or any derived analytics.

## Active logging behavior

- Standard strength logging exposes one optional note field beside the quick-entry
  controls.
- Cardio and timed activity logging exposes the same optional note field.
- `Copy` / `Copy Last` carries the previous working set's note into the next entry
  along with the other set fields.
- After a successful new-set log, the note field clears with the other entry
  controls. A failed write leaves the entry intact for retry.
- Existing set rows expose an editable note field. Saving occurs on blur and uses
  the same blank-to-null normalization as new-set logging.
- Generated warm-up shortcuts intentionally create a blank note; a user can add a
  note afterward through the existing row editor.
- The separate guided strength logger remains an independently scoped execution
  surface; it must not change the logged-set schema or source-of-truth rule.

## History behavior

- Completed workout detail shows each non-empty note beside its set metrics.
- Exercise history shows each non-empty note inside the corresponding set chip.
- Empty notes are omitted rather than rendered as placeholder text.

## Verification contract

- Component tests cover new-set note logging, Copy Last note carry-forward, and
  existing-row note edits for strength and activity cards.
- History tests cover note rendering for workout detail and exercise history.
- Operation tests cover trimming and blank normalization at the persistence boundary.
- No Dexie migration or backup-version change is required because `note` already
  exists in the `ExerciseSet` schema and portable formats.
