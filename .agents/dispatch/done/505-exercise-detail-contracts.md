---
tier: local
attempts: 0
commit_paths:
  - app/src/features/library/ExerciseDetail.tsx
  - app/src/features/library/ExerciseDetail.test.tsx
  - PROGRESS.md
---

> **ALREADY COMPLETED - do not re-run.** Delivered by commit `ecccd16`
> ("P4: verify exercise detail contracts") on 2026-09-09, with a `PROGRESS.md` entry and gates
> green. The file reappeared in `queue/` afterwards - the dispatcher requeues a task left in
> `active/` when it finds it orphaned - so it is filed here in `done/` with this note rather than
> deleted, to stop it being picked up a second time.


# Task: Verify the exercise detail screen

## Why this exists
One of the few feature screens untouched by this series. It is where a lifter reads how to perform a
movement and reaches its history, so a missing instruction or a wrong muscle label is misinformation
about the exercise itself.

## Goal
Cover what the screen does with incomplete catalog data - an exercise with no instructions, no
images, no secondary muscles, and one that does not exist at all - plus any write it performs and
what a failure of that write leaves on screen.

## Acceptance criteria
- A missing exercise gives an accessible not-found state rather than a blank screen.
- Absent instructions, images or secondary muscles are shown as absent, not as empty scaffolding.
- Muscle labels come from the canonical taxonomy, never raw ids (a regression of exactly that kind
  was fixed in `StrengthTrendWidget`).

## Context
Read `AGENTS.md` first. Read the existing tests and find what they do NOT pin. If a guarantee belongs to an engine or producer and is covered there, say so and cover only what this file decides. Closing a task by reporting its premise was already satisfied is a good outcome.

## Constraints
- Do not violate the Core invariants in `AGENTS.md`. Weights are stored in kg: displayed weights are
  CONVERTED, never relabelled; an `aria-label` REPLACES a visible label so it must carry the unit;
  blank input means `null`, never 0.
- Modify only the declared `commit_paths`. If the right fix reaches beyond them, revert it and queue
  a follow-up declaring the files it needs (tasks 484 -> 487).
- Do not add defensive code for an input the app cannot produce - verify reachability first.
- **Break each new guard and confirm it fails.** If a mutation reddens nothing, suspect the test
  first: can the FIXTURE express the difference, did you mutate the line the behaviour comes from,
  and is the test reaching the element by a path the mutation does not touch?
- A new top-level `describe` does NOT inherit the outer `beforeEach`. Re-run whatever setup that
  block does (mock resets, live-query configuration) or nothing will render.
- `npm run test` does not typecheck; `tsc -b` has caught six real errors in this series.
- Large test files are slow: run mutations two at a time or the command times out.

## Required gates (must all pass before commit)
```
npm --prefix app run lint
npm --prefix app run test
npm --prefix app run build
git diff --check
```

## On success
Commit with message `P4: verify exercise detail contracts` and append a dated entry to `PROGRESS.md`.
