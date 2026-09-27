---
tier: codex
attempts: 0
commit_paths:
  - app/src/features/workout
  - PROGRESS.md
---

# Task: Migrate the workout screens' remaining 71 raw buttons to the Button primitive

## READ FIRST — this is the most-used surface in the app

`features/workout` is where a lifter actually spends their session: the active workout, the log
cards, the rest timer. A regression here is felt mid-set, one-handed, with chalky hands. It is the
last and largest directory of the Button migration (71 raw `<button>` at last count) and it is
deliberately separated from `features/plan` (task 432) so each gets its own verification.

If you cannot complete it safely in one pass, migrate a **complete file at a time** and stop at a
clean boundary. A fully migrated `ExerciseLogCard.tsx` beats a half-migrated directory.

## Context
Read `AGENTS.md`, `app/src/ui/Button.tsx`, and the 2026-08-18 Button entries in `PROGRESS.md`.
The primitive is complete: variants `primary`/`secondary`/`ghost`/`danger`/`outline`/`subtle`/
`selected`/`tertiary`, sizes `xs`/`sm`/`md`, radius `md`/`lg`/`card`/`full`.

## The rule that makes this safe

There is **no `tailwind-merge`** here. Conflicting Tailwind utilities resolve by stylesheet order,
not attribute order — `class="bg-accent bg-surface-2"` and the reverse both compute to
`rgb(44,38,35)`. **Never express a colour, padding or radius difference through `className`.** Add a
real prop/variant, or leave the control alone and say why. `className` is safe only for
non-conflicting concerns (`flex-1`, `w-full`, margins).

## Two constraints this directory must not break

1. **Touch targets.** Every control must stay >=44px on a coarse pointer. The log grid is the
   densest layout in the app and the easiest place to regress this.
2. **iOS zoom.** Text inputs must keep a computed `font-size` of 16px on coarse pointers; below that
   Mobile Safari zooms the viewport on focus and does not zoom back. `index.css` enforces this
   globally — do not add a per-control font-size that fights it.

## Do not force these through the primitive
Icon-only controls with fixed `h-*`/`w-*` geometry, and anything shaped like a card row rather than a
centred action. List each exception with its reason.

## Acceptance criteria
- `features/workout` contains no raw `<button>` except deliberate exceptions, each with a reason.
- No migrated button expresses colour/padding/radius through a conflicting `className` utility.
- **Verified in the running app at 375px, on an actual generated workout** (generate one; do not
  test the empty state only): zero controls under 44px, zero text inputs under 16px, no horizontal
  overflow. Measure it and state the numbers.
- Re-check at **320px**, the narrowest realistic phone.
- The rest timer still starts, counts down, and restores after reload (`RestTimer` tests must pass
  unchanged).
- Full suite, lint, and production build (incl. `check:public-build`) all green.

## Required gate
```
npm --prefix app run test -- --run
```

## On success
Commit as `Refactor: migrate the workout screens to the Button primitive` and append a dated
`PROGRESS.md` entry with before/after counts, the measured 375px/320px results, and any exceptions.

---
2026-08-27T04:14:04Z | completed by codex-a @ 42bd088df
