---
tier: local
attempts: 0
commit_paths:
  - app/src/features/settings/Settings.tsx
  - app/src/features/settings/Settings.test.tsx
  - PROGRESS.md
---

# Task: Verify the settings screen and what it writes

## Context
Read `AGENTS.md` first. Read the existing tests and find what they do NOT pin. If a guarantee
belongs to an engine, a producer or a shared helper and is covered there, say so and cover only what
this file decides. Closing a task by reporting its premise was already satisfied is a good outcome -
many in this series ended that way.

## Why this exists
622 source lines against 17 tests, and it is the screen that writes the singleton every other
screen reads. Task 496 pinned the WRITERS in `db.ts`; this is the UI on top of them.

Check the unit handling here specifically: bodyweight is stored in kg, and this screen is
where the lifter changes both the value and the unit. A conversion bug of exactly that shape
was live in `BodyCompositionWidget` on 2026-09-07.

## Goal
Cover changing units (the stored kg must not change when only the display unit does), editing
bodyweight in each unit, a rejected save, and any destructive action the screen offers.

## Constraints
- Do not violate the Core invariants in `AGENTS.md`. Weights are stored in kg: displayed weights are
  CONVERTED, never relabelled; an `aria-label` REPLACES a visible label so it must carry the unit;
  blank input means `null`, never 0.
- Modify only the declared `commit_paths`. If the right fix reaches beyond them, revert it and queue
  a follow-up declaring the files it needs (tasks 484 -> 487).
- Do not add defensive code for an input the app cannot produce - verify reachability first.
- **Break each new guard and confirm it fails.** If a mutation reddens nothing, suspect the test
  first: check the fixture can express the difference, that you mutated the line the behaviour comes
  from, and that the test is not reaching the element by a path the mutation does not touch (a
  visible label rather than the accessible name, for instance).
- A new top-level `describe` does not inherit the outer `beforeEach`; reset any mock you assert was
  not called.
- `npm run test` does not typecheck; `tsc -b` in the build gate has caught five real errors here.
- Large test files are slow: run mutations two at a time, not six, or the command times out.

## Acceptance criteria
- Switching display units converts what is shown and leaves the stored kg alone.
- A rejected save is announced and the entered values survive.
- Any destructive action confirms first, and declining it does nothing.
- Every new test names the behaviour it pins, not the function it calls.
- Report the mutation used for each guard and which test caught it.

## Required gates (must all pass before commit)
```
npm --prefix app run lint
npm --prefix app run test
npm --prefix app run build
git diff --check
```

## On success
Commit with message `P4: verify settings screen contracts` and append a dated entry to `PROGRESS.md`.
