---
tier: local
attempts: 0
commit_paths:
  - app/src/features/workout/ExerciseLogCard.tsx
  - app/src/features/workout/ExerciseLogCard.test.tsx
  - PROGRESS.md
---

# Task: Verify set entry boundaries in the non-guided log card

## Why this exists
774 source lines against 32 tests. Task 494 touched only this card's weight unit and accessible
name; the entry boundaries themselves were left alone.

Unlike the guided card, this one commits edits on **blur** rather than through a save button
(`onBlur` -> `updateSet` wrapped in `surface`), so its failure behaviour is a different shape and
needs its own look - do not assume the guided card's conclusions carry over.

## Goal
Cover what a blurred edit does with blank, zero and non-numeric input, and what happens when the
write fails: with no form to keep open, establish what the lifter actually sees and whether the
field keeps what they typed.

## Acceptance criteria
- Blank means null, not 0; a non-numeric entry does not become a zero-weight set.
- A failed blur-write is announced through the shared surface, and the commit states what happens to
  the typed value.
- Warm-up rows and working rows stay distinguishable through an edit.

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
Commit with message `P4: verify log card set entry boundaries` and append a dated entry to `PROGRESS.md`.

---
2026-09-23T06:46:59Z | completed by codex-a @ d0e773bda
