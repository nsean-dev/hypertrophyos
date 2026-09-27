---
tier: codex
attempts: 0
---

# Task: Timed-interval set type (data + operations layer only)

## Context
Read `CLAUDE.md` first. Specs: `Data-Model.md`, `MacroFactor-Internals-and-Local-Build-Research.md` (set types), `MacroFactor-Workouts-Feature-Audit.md`. Active-workout already has timed-block countdown presets per PROGRESS.md for rest; this task is a distinct logged set TYPE for time-based work (e.g. planks, farmer carries, isometric holds) as opposed to weight x reps.

## Goal
Add a timed-interval logged-set representation: duration (seconds) as the primary logged metric alongside optional load, following the same "logged set is source of truth" pattern as `ExerciseSet`. Cover `types.ts`, Dexie schema/migration in `db/db.ts`, mutations in `db/operations.ts`, and JSON backup/restore. Volume/muscle-map contribution rules for timed sets must be defined explicitly (may be zero-volume/duration-only if `Data-Model.md` says so) rather than guessed. NO UI in this task.

## Constraints
- Logged set remains source of truth; do not derive duration from anything else.
- Weights (if present) stored in kg internally.
- Backup format change must be versioned and restore must accept older backups without timed-interval data.
- If `Data-Model.md`'s set-type design is ambiguous or contradictory for timed intervals, STOP and write findings into this file rather than inventing behavior.

## Acceptance criteria
- Types/schema/operations match `Data-Model.md` field names exactly (extend the doc first if the field doesn't exist yet, per the spec-driven-build workflow).
- Unit tests: timed-set CRUD, volume/duration contribution, backup round-trip old + new format.

## Required gates (must all pass before commit)
```
npm --prefix app run lint
npm --prefix app run test
npm --prefix app run build
git diff --check
```

## On success
Commit with message `P4: Timed-interval set data layer` and append a dated entry to `PROGRESS.md`
describing what changed and which gates passed.

---
2026-07-04T12:21:26Z | completed by codex-a

---
2026-07-04T19:12:24Z | completed by codex-a, committed on behalf @ 2f140f9df
