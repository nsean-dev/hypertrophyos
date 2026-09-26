# Custom Exercises — Specification

Custom exercises are user-owned, device-local content records. They extend the bundled
exercise library without changing the bundled dataset or requiring an account.

## Record contract

Each custom record uses the existing `Exercise` content shape and is stored in the local
`customExercises` Dexie table:

- `id` is generated with the `custom_` prefix and never collides with bundled content.
- `name` is required and trimmed.
- `category` is one of `strength`, `cardio`, or `stretching`. Strength rows can be selected by
  the recovery-aware generator; cardio and stretching rows use the existing duration-based
  activity logger when manually selected.
- `muscles` contains one primary canonical muscle group with weight `1.0` and zero or more
  distinct secondary canonical groups with weight `0.5`.
- `equipment`, `level`, `mechanic`, `force`, and text instructions are editable metadata.
- `note` is an optional trimmed, user-authored exercise-level cue shown on the custom detail
  page and active logging cards; it is separate from ordered technique instructions and set notes.
- Strength records may include an optional `trackingMetric` of `reps` or `weight`. It defaults to
  `reps` when absent and only chooses the primary cue shown by the active logger; both reps and
  load remain available on each `ExerciseSet` for normal history and derived analytics.
- Strength records may include an optional `laterality` of `bilateral` or `unilateral`. It defaults
  to `bilateral` when absent. Unilateral logging requires a `left` or `right` value on each newly
  logged `ExerciseSet`; the two sides remain separate atomic rows and the metadata does not change
  derived calculations.
- `aliases` is an optional list of trimmed, case-insensitively unique alternate names. The
  canonical name is never duplicated as an alias; aliases are used by Library search and CSV
  exercise-name matching, and create/update/portable-import operations reject aliases that resolve
  to another exercise or to a curated bundled import alias.
- Create/update validation reads persisted custom rows and writes inside one `customExercises`
  read-write transaction, so canonical and alternate-name uniqueness holds across concurrent
  tabs; fresh create rows use an add-only write so a generated-id collision cannot replace an
  existing custom exercise. The in-memory content index is hydrated only after a successful commit.
- Portable template/program imports apply the same persisted-name validation inside their additive
  insertion transaction, rejecting a local canonical or alternate-name collision before any
  imported program, template, slot, or custom row is committed.
- Strength records may include an optional `bodyweightLoadFraction` override from `0` through
  `1.25` (stored as a fraction; the form displays `0` through `125%`). An omitted or `null`
  value uses the existing bundled estimate or generic `0.65` fallback; `0` intentionally
  contributes no bodyweight proxy. The override is used by recovery, volume, and strength
  derivations only when the exercise is bodyweight/unloaded.
- `images` is empty. Custom exercise images and demonstration media remain outside this slice
  and the project's no-video boundary.
- `isCustom = true` and `source = "user"` identify the local owner and licensing boundary.

The 14-group canonical taxonomy is mandatory. The UI exposes one primary group and optional
secondary groups; the operation layer revalidates ids and weights before writing.

## User workflow

The Exercise Library provides a Create Custom Exercise form and labels custom rows. A custom
exercise detail page supports editing all metadata and deleting the record when it is unused.
Deletion is rejected when any workout slot, saved/program template, current-cycle replacement,
Plan or program focus intent, or Plan/GymProfile machine-station mapping references the id, because
removing the content would make historical or planned records unreadable. Editing does not
rewrite logged sets; recovery, target, strength, and report calculations intentionally derive
from the current exercise metadata, and the UI keeps the operation local and explicit.

The form also accepts alternate names one per line. They remain local metadata and do not change
the canonical exercise id used by logged sets, workout slots, templates, programs, or derived
calculations. An optional exercise note is shown again when the movement is selected for active
logging, while per-set notes remain attached to individual logged sets.

Strength custom exercises also expose an optional bodyweight contribution percentage. Leaving it
blank preserves the shared fallback behavior; the persisted value is a kg-independent fraction so
the same setting works for any current bodyweight metric and unit display.

The form also exposes a strength-only primary tracking metric (Reps or Weight). This is a logging
cue rather than a second source record: the active logger continues to accept both values so
existing volume, recovery, strength, and history derivations remain unchanged.

Strength custom exercises also expose a bilateral/unilateral laterality setting. The standard and
guided loggers show a side selector for unilateral rows, carry the side through Copy Last and row
editing, and keep bilateral/legacy rows side-neutral. Warm-ups can carry the selected side too;
left and right are not implicitly paired or multiplied.

Custom exercises are included in library search/filtering, CSV name matching, manual workout
selection, replacement, recovery/target/strength calculations, and strength generation when
their metadata satisfies the existing plan constraints. Custom strength rows can also be chosen
as Plan/program focus lifts, and custom machine rows can be mapped to named machine stations; both
selectors read the hydrated local library. Custom cardio and stretching rows are manually
selectable and log through the existing activity card; the generator intentionally keeps automated
activity slots on bundled candidates so custom activities are never silently recommended.

## Backup and migration

Full JSON backup format is currently v8 and includes `data.customExercises`. Restore accepts
versions 1 through 8; v1–v5 backups normalize the missing array to `[]`, while v6–v8 custom
rows accept the same strength/cardio/stretching categories. The optional `aliases`, `note`,
`bodyweightLoadFraction`, `trackingMetric`, and `laterality` fields are additive, so older custom
rows use an empty alias list, no exercise note, the shared bodyweight fallback, `reps` as the
tracking cue, and bilateral logging. Logged `side` is also additive; older backup rows restore
with a null/absent side. Restore replaces the local custom library
atomically with the rest of the device-owned source records, then hydrates the synchronous
content index used by pure engines. Restore also rejects canonical or alternate names that
collide with bundled exercises or another custom row in the same backup, and rejects missing
`custom_*` links from workout/template/feedback/cycle records plus Plan/Program focus intent and
Plan/GymProfile machine-station mappings. Unknown non-custom exercise ids remain preserved for
legacy source-history compatibility.
No custom data is sent to a server.

Dexie advances to v9 with the `customExercises` table. Existing databases and legacy-name
migrations default to an empty custom library.

## Non-goals

- Cloud sync, sharing, or exercise videos.
- New custom activity categories, interval-specific prescriptions, or custom exercise media.
- Per-workout copies of exercise metadata; the logged set remains the source of truth.
