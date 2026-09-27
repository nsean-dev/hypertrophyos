---
name: feature-build
description: Orchestrated end-to-end loop for shipping non-trivial HypertrophyOS features, schema changes, backup-format changes, and core workflow changes. Use when building a sizable app feature, Dexie migration, JSON backup/import/export change, or anything touching source-of-truth logging, kg units, muscle taxonomy, pure engines, or P4 local-first parity.
---

# Feature Build

Use this with `spec-driven-build`. For `/loop`, broad "continue", or usage-sensitive runs, also use
`usage-efficient-loop` to constrain context, delegation, and stop conditions. `spec-driven-build`
keeps implementation faithful to the design docs; this skill defines the agentic loop for scouting,
reviewing, implementing, verifying, and syncing the repo.

## Loop

1. **Scout.** Read `AGENTS.md`, `Technical-Design-Document.md`, `PROGRESS.md`, `Data-Model.md`, and
   the companion spec for the slice. For large docs, prefer targeted sections unless the whole doc is
   needed. Read the real files likely to change. Check `git status --short` and treat unrelated
   uncommitted changes as user-owned.

2. **Constrain the slice.** Pick the smallest coherent vertical change in phase order. Do not start
   structured Programs until the Program data model is written. For Dexie or backup changes, write or
   update the design doc before app code.

3. **Pre-review expensive changes.** For Dexie schema, backup format, or engine contracts, run a
   design review before coding. If a workflow runner is available, use `.claude/workflows/diff-review.js`
   as the model. Otherwise do four explicit passes: migration/back-compat, core invariants,
   forward-compat, and tests/UX. Fold confirmed blockers into the spec first.

4. **Implement vertically.** Prefer pure builders with injectable `now`/`makeId`, then thin DB ops,
   then reactive UI. Keep records local/exportable. Guard async UI actions against double-submit.

5. **Review the diff.** Run the diff-review workflow if available. If not, manually review changed
   files through the same lenses and fix confirmed issues before verification.

6. **Verify.** Run focused tests for touched modules, then `npm --prefix app run lint`,
   `npm --prefix app run test`, and `npm --prefix app run build`. For browser-visible work, also run
   or smoke-test the UI when practical. If WSL exposes only Windows Node shims, use a temporary Linux
   Node in `/tmp/codex-node` and report that in verification.

   **The build gate is load-bearing and must run on the exact final tree.** `tsc -b` fails on unused
   imports/vars that Vitest ignores, and its incremental cache can hide errors when files changed
   after an earlier build. If ANY file changes after a gate ran (including PROGRESS.md-adjacent test
   edits), re-run the full ladder before committing. Two commits on 2026-07-01 passed 256/256 tests
   but failed `tsc -b` on unused test imports — a green Vitest run is not a shippable tree.

7. **Sync docs.** Update `PROGRESS.md` newest-first with the exact verification line. Update any
   design docs changed by the implementation and record design deltas.

## Offline-First Checklist

When adding a table or persisted field, move every layer together:

- Dexie table/class/store declarations and version bump when needed.
- Legacy database migration reads, transaction table list, and writes.
- `DEFAULT_*` values plus clamp/normalization for old rows.
- JSON backup version only when the exported shape changes incompatibly or gains new persisted source
  records; restore must accept every shipped version by membership, not equality.
- Backup normalizers using the existing field helpers so live rows and restored rows match.
- Parent-child link validation in `ensureBackupLinks`.
- Deterministic export ordering.
- Restore transaction table list, clear order, and bulkPut body.
- Pure tests for builders/normalizers plus old-version restore and orphan-link failures.

## Shared-Tree Coordination

Claude Code (Windows) and Codex (Linux/WSL) build in this same folder. Rules learned from real
collisions:

- Never commit a file while another agent's uncommitted edits to that same file sit in the tree —
  check `git diff <file>` for hunks you did not author before staging it.
- **Never destroy another agent's UNSTAGED changes.** *(2026-07-02/03: a concurrent agent's
  unstaged engine fixes were wiped twice by tree-normalizing steps and had to be re-applied.)*
  Do not run `git checkout -- .`, `git restore [--worktree]`, `git stash` without a guaranteed
  immediate pop, `git clean`, or `git reset --hard` on paths you did not author this session —
  scope tree-modifying git commands to your own explicit pathspec, never `.` or `-A`. If you need
  to verify the exact staged state, use a disposable `git worktree` instead of stripping the
  shared working copy; otherwise verify the working tree and commit your own files by pathspec.
  If a file you must edit carries foreign unstaged hunks, flag it in `PROGRESS.md` and pick a
  different slice — the other agent commits fast and the file will free up.
- Commit promptly after gates pass; long-lived uncommitted work in this shared tree is the
  failure mode both agents must avoid.
- Platform reinstalls swap native binaries (`oxlint`, `vitest`, `rolldown`) between win32 and Linux.
  "Command not recognized" or missing-native-module errors mean reinstall for your platform; never
  commit a `package-lock.json` mutated by a platform reinstall.
- `git status` entries with no `git diff` content are CRLF/stat-cache phantoms — leave them alone.

## Invariants

- `ExerciseSet` is the source of truth. Templates, programs, and recommendations are plans, not logs.
- Weight stays kg internally and converts only at display.
- Use the 14 canonical muscle groups and involvement weights primary `1.0`, secondary `0.5`.
- Engines stay pure with a single config object for tunables.
- Do not add exercise videos, mandatory cloud, or mandatory social features.
