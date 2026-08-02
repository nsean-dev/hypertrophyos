# Custom Exercises — Specification

Custom exercises are user-owned, device-local content records. They extend the bundled
exercise library without changing the bundled dataset or requiring an account.

## Record contract

Each custom record uses the existing `Exercise` content shape and is stored in the local
`customExercises` Dexie table:

- `id` is generated with the `custom_` prefix and never collides with bundled content.
- `name` is required and trimmed.
- `category` is `strength` for this first vertical slice, so complete custom lifts can be
  selected by the recovery-aware generator and all existing logging/history/analytics paths.
- `muscles` contains one primary canonical muscle group with weight `1.0` and zero or more
  distinct secondary canonical groups with weight `0.5`.
- `equipment`, `level`, `mechanic`, `force`, and text instructions are editable metadata.
- `images` is empty. Custom exercise images and demonstration media remain outside this slice
  and the project's no-video boundary.
- `isCustom = true` and `source = "user"` identify the local owner and licensing boundary.

The 14-group canonical taxonomy is mandatory. The UI exposes one primary group and optional
secondary groups; the operation layer revalidates ids and weights before writing.

## User workflow

The Exercise Library provides a Create Custom Exercise form and labels custom rows. A custom
exercise detail page supports editing all metadata and deleting the record when it is unused.
Deletion is rejected when any workout slot or saved/program template references the id, because
removing the content would make historical or planned records unreadable. Editing does not
rewrite logged sets; recovery, target, strength, and report calculations intentionally derive
from the current exercise metadata, and the UI keeps the operation local and explicit.

Custom exercises are included in library search/filtering, CSV name matching, manual workout
selection, replacement, recovery/target/strength calculations, and strength generation when
their metadata satisfies the existing plan constraints. No custom exercise is recommended as
an activity slot because this slice creates strength records only.

## Backup and migration

Full JSON backup format advances to v6 and includes `data.customExercises`. Restore accepts
versions 1 through 6; v1–v5 backups normalize the missing array to `[]`. Restore replaces the
local custom library atomically with the rest of the device-owned source records, then hydrates
the synchronous content index used by pure engines. No custom data is sent to a server.

Dexie advances to v9 with the `customExercises` table. Existing databases and legacy-name
migrations default to an empty custom library.

## Non-goals

- Cloud sync, sharing, or exercise videos.
- Custom cardio/stretching records or interval-specific prescriptions.
- Per-workout copies of exercise metadata; the logged set remains the source of truth.
