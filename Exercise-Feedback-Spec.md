# Exercise Feedback Spec

*P4 local-first source records for exercise ratings and generator recommendation preferences.*

## Purpose

HypertrophyOS needs a durable feedback loop so a user's experience with an exercise can affect
future generated workouts. Feedback is user-owned source data, not a transient UI flag and not a
replacement for the logged set source of truth.

The first slice supports one current feedback record per exercise:

- a 1–5 exercise rating;
- a recommendation preference: recommend more, recommend less, or exclude.

The record is local, exportable, restorable, and independent of a particular workout. It remains
valid when the exercise is viewed from the library, a completed workout, or a future replacement
flow.

## Source record

`ExerciseFeedback` is keyed by a stable local id derived from `exerciseId`, so saving feedback
updates the current record instead of accumulating duplicate preference rows.

| Field | Type | Meaning |
|---|---|---|
| `id` | string | deterministic local key for the exercise feedback record |
| `exerciseId` | string | normalized exercise id; preserved even if content is later unavailable |
| `rating` | `1..5 \| null` | user's latest quality/usefulness rating |
| `recommendation` | `more \| less \| exclude \| null` | generator preference |
| `createdAt` / `updatedAt` | epoch ms | local record timestamps |

If both rating and recommendation are cleared, the record is deleted. Empty feedback therefore
does not become a meaningless row in a backup.

## Generator contract

The generator receives an optional `exerciseFeedbackById` map. Omitting it preserves the existing
behavior for pure callers and older integrations.

- `more` adds a configurable selection bonus.
- `less` adds a configurable selection penalty but does not make an exercise impossible to use.
- `exclude` removes an exercise from the candidate pool when another eligible candidate exists for
  that primary muscle. If the user has excluded every eligible candidate for that muscle, the
  generator uses the best excluded fallback rather than returning an incomplete session.
- Ratings adjust the selection score around a neutral 3-star rating using a single generator
  config value.

Feedback affects exercise selection only in this slice. It does not rewrite logged history,
change recovery math, or silently mutate the user's plan. Future replacement and explainability
surfaces should consume the same source record and scoring contract.

All feedback weights live in `GENERATOR_CONFIG`; no selection magic numbers are embedded in the
pipeline.

## User surfaces

The library exercise detail surface, completed-workout exercise cards, and active standard/activity
logging cards expose the same control (full-size on library detail, compact in workout surfaces):

- five rating buttons;
- `Recommend more`, `Neutral`, `Recommend less`, and `Exclude` choices;
- an explicit saved status and non-blocking error handling.

Controls are idempotent and can be toggled off. The exercise detail surface is the durable place
to manage a preference; completed-workout and active standard/activity surfaces are in-session
feedback prompts. The separate guided strength logger remains an independently scoped execution
surface and must continue to use the same source record when its owner integrates feedback.

## Storage and backup

- Dexie adds an `exerciseFeedback` table in the next schema version with indexes for `exerciseId`
  and `updatedAt`.
- Legacy database migration copies the table when present and includes it in the user-data check.
- Full JSON backup format v5 includes `exerciseFeedback` and restores older v1–v4 backups with an
  empty feedback array.
- Restore validates ratings, recommendation values, timestamps, and duplicate exercise keys before
  replacing local records.

## Non-goals

- No cloud sync, social aggregation, or global exercise popularity model.
- No exercise videos or proprietary recommendation algorithm.
- No feedback event history in this slice; the current user-owned preference is sufficient for the
  local generator contract.
