---
tier: codex
attempts: 1
commit_paths:
  - app/src/features/plan/PlanScreen.tsx
  - PROGRESS.md
---

# Task: Bring PlanScreen.tsx's 17 undocumented raw buttons up to the Button-migration standard

## Context

`PlanScreen.tsx` was migrated to the shared `Button` primitive on 2026-08-25 (commit `ced2529`,
PROGRESS.md "UI refactor — migrated PlanScreen to the shared Button primitive"). Since then the
screen has grown new UI (schedule-day grids, muscle-priority steppers, day reordering) and now has
**17 raw `<button>` elements with zero explanatory comments** — `grep -n "<button" app/src/features/plan/PlanScreen.tsx`.

Compare this to `app/src/features/workout/WorkoutHome.tsx` and `ActiveWorkout.tsx`, which went
through the same migration and have **every** raw button preceded by a one-line
`{/* Deliberate raw exception: ... */}` comment explaining exactly why it's excluded (fixed
icon-geometry controls, full-card-row disclosures, custom-layout selection cards). Read those two
files first — several of PlanScreen's raw buttons are the *identical shape* to already-documented
exceptions there:

- `PlanScreen.tsx:378` `Toggle()` is a byte-for-byte duplicate of `WorkoutHome.tsx`'s `ToggleRow`
  (full-row toggle with custom switch geometry) — same exception applies.
- `PlanScreen.tsx:2757/2768/2801` and `:2390/2400` (reorder/delete icon buttons, fixed `h-8 w-8`)
  mirror `WorkoutHome.tsx:1163-1200`'s documented icon-control exception.
- `PlanScreen.tsx:2477` (replacement candidate cards) mirrors `ExerciseLogCard.tsx:401`'s
  documented multi-line-card exception.
- `PlanScreen.tsx:1069`, `:1772` (selectable exercise chips) look like `ActiveWorkout.tsx:481`'s
  documented selectable-card exception — verify the shape actually matches before assuming so.
- `PlanScreen.tsx:1017`, `:1537`, `:2061` are **three separate hand-rolled implementations** of the
  same day-of-week toggle-chip grid, each expressing selected/unselected color via a ternary in
  `className` (`on ? 'bg-accent text-accent-ink' : 'bg-surface-2 text-muted'`). This is exactly the
  pattern the Button primitive exists to prevent, and having three copies is its own bug surface
  (a future color-token change has to be applied three times, and already might not have been).
- `PlanScreen.tsx:1318/1328`, `:1664/1674` (muscle-priority +/- steppers) — check whether these are
  fixed-geometry icon controls (an exception) or plain +/- actions that should just be `Button`.

## Goal

For every one of the 17 raw buttons: either (a) it is a genuine shape exception — add the same
`{/* Deliberate raw exception: <reason> */}` comment style already used in `workout/*`, reusing the
exact reasoning where the shape is identical, or (b) it is not a real exception — migrate it to
`Button` with the correct variant/size/radius, matching the sibling `Button` call sites already in
this file for the same visual weight.

Additionally, **deduplicate the three day-toggle-chip grids** (`:1017`, `:1537`, `:2061`) into one
shared local component (or the existing `Toggle`/`Field` pattern if it fits) so the selected/
unselected styling exists in exactly one place. Do not change the three call sites' current
behavior — only remove the duplication.

## Constraints

- Use the project `spec-driven-build` and `feature-build` skills.
- There is **no `tailwind-merge`** — conflicting Tailwind utilities resolve by stylesheet order, not
  attribute order. Never express a color/padding/radius difference through a conflicting
  `className`; add a real `Button` prop/variant instead, or leave it raw with a documented reason.
- Touch targets stay >=44px on a coarse pointer; text inputs stay at a computed 16px font-size
  (unaffected here, but don't regress it while editing nearby markup).
- Do not touch `app/src/features/workout/*` or `app/src/features/history/Calendar.tsx` — those are
  already correctly documented; this task is PlanScreen only.
- Small, focused diff. If a button's correct classification is genuinely ambiguous, document your
  reasoning in this file and default to the more conservative choice (leave raw with a comment)
  rather than guessing.

## Acceptance criteria
- `grep -n "<button" app/src/features/plan/PlanScreen.tsx` shows only buttons each preceded by a
  `Deliberate raw exception` comment.
- No migrated button expresses color/padding/radius through a conflicting `className` utility.
- Exactly one implementation of the day-toggle-chip grid remains; all three call sites use it and
  behave identically to before (same selected days toggle, same visual result).
- **Verified in the running app at 375px**, on the actual Plan screen (all three places a day grid
  appears: onboarding-style plan setup, schedule editing, and wherever the third instance is):
  zero controls under 44px, no horizontal overflow. Measure and state the numbers.
- Full suite, lint, and production build (incl. `check:public-build`) all green.

## Required gates (must all pass before commit)
```
npm --prefix app run lint
npm --prefix app run test
npm --prefix app run build
git diff --check
```

## On success
Commit as `Refactor: bring PlanScreen's raw buttons up to the Button-migration standard` and append
a dated `PROGRESS.md` entry with the before/after button count, which were migrated vs. documented
as exceptions, and the deduplication result.

## Completion note — 2026-09-07

Completed and verified. The scoped PlanScreen/PROGRESS change is present on `master` in commit
`8242691` (the dispatcher later folded the already-finished PlanScreen diff into that commit;
do not duplicate it). Raw buttons are 17 -> 10, with 7 migrated and 10 documented exceptions;
the three weekday grids share one `DayToggleGrid`. Browser verification passed at 375px and
320px with 44x44 minimum controls and no horizontal overflow. Final gates pass: 124 test files
and 1,587 tests, lint, production build with public-build check, and `git diff --check`.
