---
tier: codex
attempts: 0
---

# Task: Implement SetSegment drop-set logging (data + operations layer only)

## Context
Read `CLAUDE.md` first. Specs: `Data-Model.md` (SetSegment design), `MacroFactor-Internals-and-Local-Build-Research.md` (set types).
Note: an earlier attempt at this task produced real progress in `db.ts`/`operations.ts`/`types.ts`/`volume.ts` that may or may not still be present — check `git log` and `git status` first; if a partial/uncommitted version of this work already exists, review and complete it rather than starting over blind.

## Goal
Implement the already-designed `SetSegment` structure for drop sets at the data/operations layer: types in `types.ts` matching `Data-Model.md` exactly, Dexie schema migration in `db/db.ts`, mutations in `db/operations.ts`, and inclusion in JSON backup/restore. Volume math (`lib/volume.ts`) must count segment load correctly. NO UI in this task.

## Constraints
- Logged set remains source of truth; segments are part of the logged record, not derived.
- Weights in kg internally.
- Backup format change must be versioned and restore must accept older backups without segments.
- If `Data-Model.md`'s SetSegment design is ambiguous or contradictory, STOP and write findings into this file.

## Acceptance criteria
- Types/schema/operations match `Data-Model.md` field names exactly.
- Unit tests: segment CRUD, volume contribution, backup round-trip old + new format.

## Required gates (must all pass before commit)
```
npm --prefix app run lint
npm --prefix app run test
npm --prefix app run build
git diff --check
```

## On success
Commit as `P4: SetSegment drop-set data layer` and append a dated PROGRESS.md entry.

---
2026-07-04T12:10:43Z | completed by codex-a
