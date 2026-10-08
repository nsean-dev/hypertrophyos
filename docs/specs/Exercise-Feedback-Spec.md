# Exercise Feedback Spec

*P4 local-first source records for exercise ratings, rest targets, and generator recommendation preferences.*

## Purpose

HypertrophyOS needs a durable feedback loop so a user's experience with an exercise can affect
future generated workouts. Feedback is user-owned source data, not a transient UI flag and not a
replacement for the logged set source of truth.

The current slice supports one current feedback record per exercise:

- a 1–5 exercise rating;
- a recommendation preference: recommend more, recommend less, or exclude;
- an optional exercise-specific rest target in seconds.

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
| `restSeconds` | `0..3600 \| null` | preferred rest target when no explicit slot prescription exists |
| `createdAt` / `updatedAt` | epoch ms | local record timestamps |

If rating, recommendation, and rest target are all cleared, the record is deleted. Empty feedback
therefore does not become a meaningless row in a backup.

`saveExerciseFeedback` merges a partial patch with the current record inside one
`exerciseFeedback` read-write transaction. This preserves fields omitted by one control when
another partial update lands nearby; if the merged record is empty, its deletion occurs in that
same transaction.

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
- A saved `restSeconds` preference is copied into newly generated strength or activity slots when
  no explicit slot target exists. Explicit saved-workout, program, or on-demand slot prescriptions
  remain authoritative; changing the preference never rewrites an existing workout, template, or
  logged set.

Ratings and recommendation choices affect exercise selection in this slice; the rest target affects
new slot defaults only. Feedback does not rewrite logged history, change recovery math, or silently
mutate the user's plan. Future replacement and explainability surfaces should consume the same
source record and scoring contract.

All feedback weights live in `GENERATOR_CONFIG`; no selection magic numbers are embedded in the
pipeline.

## User surfaces

The library exercise detail surface, completed-workout exercise cards, active standard/activity
logging cards, and the guided strength logger expose the same control (full-size on library detail,
compact in workout surfaces):

- five rating buttons;
- `Recommend more`, `Neutral`, `Recommend less`, and `Exclude` choices;
- the rating and recommendation buttons include the exercise name in their accessible names, so
  feedback remains identifiable when multiple exercise cards are present;
- on the full library detail surface, an optional exercise rest default in seconds;
- an explicit saved status and non-blocking error handling.

Controls are idempotent and can be toggled off. The exercise detail surface is the durable place
to manage a preference, including the persistent rest default; completed-workout, active
standard/activity, and guided surfaces are in-session feedback prompts and may show the current
rest default in compact form. The guided logger uses the same source record and compact control
without changing the set/logging schema.

## Storage and backup

- Dexie stores `ExerciseFeedback` in the existing `exerciseFeedback` table with indexes for
  `exerciseId` and `updatedAt`; adding `restSeconds` requires no schema version bump.
- Legacy database migration copies the table when present and includes it in the user-data check.
- Full JSON backup format v7 includes `exerciseFeedback.restSeconds`; older rows/files missing the
  additive field normalize it to `null`.
- Restore validates ratings, recommendation values, rest targets, timestamps, and duplicate
  exercise keys before replacing local records.

## Non-goals

- No cloud sync, social aggregation, or global exercise popularity model.
- No exercise videos or proprietary recommendation algorithm.
- No feedback event history in this slice; the current user-owned preference is sufficient for the
  local generator contract.
