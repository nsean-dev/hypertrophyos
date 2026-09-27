---
name: feature-build
description: Orchestrated end-to-end loop for shipping a non-trivial HypertrophyOS feature or schema change — scout, vet the design with a review workflow, implement, adversarially review the diff, verify, and sync docs. Use when building a sizable feature/engine/data-model change (not a one-line fix), especially anything touching Dexie schema, the JSON backup format, or a core invariant. Complements spec-driven-build (which covers faithfulness to the design docs); this skill covers the agentic orchestration and the offline-first back-compat checklist.
---

# Feature Build (orchestrated)

A repeatable loop for landing a substantial change correctly the first time. The expensive-to-reverse
decisions in this app are **Dexie schema migrations** and the **JSON backup format** — vet them with
an independent review *before* coding, and adversarially review the diff *after*.

## Loop

1. **Scout inline.** Read the relevant design docs (`Saved-Workouts-Spec.md`, `Data-Model.md`, the
   engine specs, the competitive audits) and the real code you'll touch: `types.ts`, `db/db.ts`,
   `db/operations.ts` (esp. backup export/restore + `ensureBackupLinks`), the feature components, and
   `ui/hooks.ts`. Establish a green baseline: `npm --prefix app run test` / `lint` / `build`.

2. **Write a proposed spec**, then **vet it with a design-review workflow** before coding. Run the
   `diff-review` workflow's sibling pattern — independent reviewers across migration/back-compat,
   core invariants, forward-compat, and tests/UX — and a synthesis that returns go / go-with-changes /
   no-go. Fold the required changes into a committed design doc (e.g. `Saved-Workouts-Spec.md`).

3. **Implement**, smallest coherent vertical slice first. Pure, unit-tested builders (Dexie-free,
   `now`/`makeId` injectable like `buildBodyMetricRecord`) + thin DB ops, mirroring existing patterns
   (`buildImportRecords`, `createGeneratedWorkout`). UI lists must be `useLiveQuery`-backed; guard
   async actions against double-tap.

4. **Adversarially review the diff:** `Workflow({ scriptPath: '.claude/workflows/diff-review.js',
   args: { diffPath, changedFiles, contextFiles, focus } })`. It surfaces findings per lens and refutes
   each one (refute-by-default), so only confirmed issues survive. Fix the confirmed ones; re-run.

5. **Verify** (per `<verification_workflow>` when browser-observable): `lint` + full `test` + `build`,
   then a preview smoke test of the happy path. Never ask the user to check manually.

6. **Sync docs & commit.** Update `PROGRESS.md` (newest at top, with the exact verification line) and
   any design doc the build changed; note design deltas. Small, phase-referenced commits.

## Offline-first back-compat checklist (Dexie + JSON backup)

When a change adds a table or a field, all of these must move together or data breaks:

- [ ] **Dexie**: add the `Table` to the class, bump `this.version(N).stores({...})` incrementally
      (declare only new/changed tables, like v2/v3/v4 did).
- [ ] **Legacy migration** (`db.ts`): add new tables to `hasUserData()` counts, the `toArray` batch,
      the migration **transaction table list**, and the guarded `bulkPut`s.
- [ ] **Backup version**: bump `BACKUP_VERSION`, but **accept all prior versions by membership, not
      equality** — old exported files must still restore. Coalesce absent arrays (`Array.isArray(x) ? … : []`),
      don't feed a possibly-missing key to the throwing `tableArray` helper.
- [ ] **Normalizers**: reuse the existing field helpers (`nullableWholeNumber`,
      `sanitizeNonNegative(nullableFiniteField(...))` for kg, `boolField`, `oneOf`) so restored rows
      match their live counterparts byte-for-byte.
- [ ] **`ensureBackupLinks`**: validate every new child→parent link (throw a distinct message).
- [ ] **Export**: deterministic multi-key sort for each new table.
- [ ] **Restore**: add new tables to the **transaction table list** AND the clear/bulkPut body
      (omitting the tx-list entry is a guaranteed Dexie "table not part of transaction" throw); extend
      `BackupRestoreResult`.
- [ ] **Tests** (pure, no Dexie — match `operations.test.ts`): builder field-copy/order/links + empty
      input; backup round-trip; **old-version file → new arrays default empty**; unsupported version
      throws; orphan link throws.

## Invariant guardrails
Logged `ExerciseSet` is the only source of truth — a template/program is a *plan*, never a log;
builders must create **zero** `ExerciseSet` rows. Weight stays kg internally. 14-group taxonomy,
primary 1.0 / secondary 0.5. Engines pure with one config object, no inline magic numbers. No exercise
videos / no mandatory cloud.
