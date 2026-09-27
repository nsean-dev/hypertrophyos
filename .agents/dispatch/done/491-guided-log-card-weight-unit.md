---
tier: local
attempts: 0
commit_paths:
  - app/src/features/workout/GuidedExerciseLogCard.tsx
  - app/src/features/workout/GuidedExerciseLogCard.test.tsx
  - PROGRESS.md
---

# Task: Check the guided log card's per-set weight input and its unit

## Context
Read `AGENTS.md` first. Read the existing tests before adding any and find what they do NOT pin. If
a guarantee belongs to an engine or a producer and is covered there, say so and cover only what this
file decides. Closing a task by reporting its premise was already satisfied is a good outcome.

**Do not rank targets by test count alone** - `contentBackfill.test.ts` looks thin at 6 tests but
those loop over all 199 shipped rules.

## Why this exists
915 source lines against 21 tests, and a specific lead found during task 487.

That task fixed the prescription form's weight input, whose `aria-label` replaced a visible
"Weight (kilograms)" label and so hid the unit from screen-reader users. This card has an
input with the same shape - `aria-label={`Weight for set ${i + 1}`}`, stating no unit.

**It is NOT the same bug and must not get the same fix reflexively.** Unlike the prescription
field, this value follows the lifter's chosen display units. Work out what the accessible
name should say when the unit can change, and check the value is converted on the way in and
out - that exact conversion was a live bug in `BodyCompositionWidget` the same day.

## Goal
Establish what unit this input is in, confirm the conversion is right in both directions,
and make the accessible name honest about it. Then cover the per-set logging boundaries the
existing tests miss.

## Constraints
- Do not violate the Core invariants in `AGENTS.md`. Weights are stored in kg: a displayed weight
  must be CONVERTED, never relabelled, and an `aria-label` REPLACES the visible label, so it must
  carry the unit too. Both were live bugs found on 2026-09-07.
- Modify only the declared `commit_paths`. If the right fix reaches beyond them, do what task 484
  did: revert it and queue a follow-up declaring the files it needs.
- Do not add defensive code for an input the app cannot produce - verify reachability first.
- **Break each new guard and confirm it fails.** If a mutation reddens nothing, the test is usually
  at fault: check whether the FIXTURE can even express the difference (an empty default object made
  a merge-precedence test unfailable in task 489).
- A new top-level `describe` does not inherit the outer `beforeEach`; reset any mock you assert was
  not called, or the assertion runs on leftovers.
- `npm run test` does not typecheck. `tsc -b` in the build gate has caught four real errors here.

## Acceptance criteria
- The unit the input expects is unambiguous to a screen-reader user.
- A weight typed in pounds is stored as the correct kg value, and redisplays unchanged.
- If the conclusion is that no change is needed, say why rather than changing it anyway.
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
Commit with message `P4: verify guided log card weight handling` and append a dated entry to `PROGRESS.md`.
