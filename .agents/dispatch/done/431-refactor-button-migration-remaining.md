---
tier: codex
attempts: 0
commit_paths:
  - app/src/features/library
  - app/src/features/settings
  - app/src/features/history
  - app/src/features/body
  - app/src/ui
  - PROGRESS.md
---

# Task: Finish the Button migration for the small directories

## Context
Read `CLAUDE.md`/`AGENTS.md`, then `app/src/ui/Button.tsx` and the 2026-08-18 entry in
`PROGRESS.md`, which contains the style-signature census this task depends on. The primitive is
already extended: variants `primary`/`secondary`/`ghost`/`danger`/`outline`/`subtle`/`selected`,
sizes `xs`/`sm`/`md`, and a `radius` axis of `md`/`lg`/`card`/`full`.

## Scope — the SMALL directories only

Remaining raw `<button>` counts at 2026-08-18:

| directory | raw buttons |
| --- | --- |
| `features/library` | 27 |
| `ui` (root, outside widgets) | 12 |
| `features/settings` | 10 |
| `features/history` | 6 |
| `features/body` | 5 |
| `features/onboarding` | 1 (intentional - see below) |

Repo-wide at that point: **192 raw `<button>` remaining, 37 `<Button>` migrated.** Re-count before
you start rather than trusting these numbers - other tasks may have moved them.

**`features/plan` (46 remaining) and `features/workout` (85) are OUT OF SCOPE.** PlanScreen's 10
`bg-base-deep` action buttons were already migrated to `variant="subtle" size="xs" radius="md"` and
verified live (238 controls on that screen, none under 44px); the rest of PlanScreen is untouched. They are the two densest
screens in the app and deserve their own task with their own visual verification.

## The one rule that makes this safe

This project has **no `tailwind-merge`**. Two conflicting Tailwind utilities are resolved by their
order in the generated stylesheet, NOT by the order they appear in the class attribute. Verified in
the running app: `class="bg-accent bg-surface-2"` and `class="bg-surface-2 bg-accent"` BOTH compute
to `rgb(44,38,35)`.

So: **never express a visual difference by passing a conflicting utility through `className`.** If a
call site needs a colour, padding or radius the primitive does not offer, either add it to the
primitive as a real prop/variant, or leave that button unmigrated and say why. `className` is safe
only for non-conflicting concerns (`flex-1`, `w-full`, `self-start`, margins).

## Do not force these through the primitive

Some controls are not "a button" in the primitive's sense, and migrating them fights the component:
- `Calendar.tsx` uses fixed `h-8 w-8` icon buttons - geometry the primitive's padding would break.
- Onboarding's "Bodyweight only" is a card row (`justify-between`, `p-4`, wrapping a toggle switch),
  not a centred action. It is the 1 remaining onboarding button and is intentionally left alone.
Leave anything of that shape and list it, with the reason, in `PROGRESS.md`.

## Acceptance criteria
- The five in-scope directories contain no raw `<button>` except ones explicitly listed as
  deliberate exceptions with a stated reason.
- No migrated button expresses colour/padding/radius through a conflicting `className` utility.
- Verified in the running app at 375px on every screen touched: **zero interactive controls under
  44px** and **no horizontal document overflow**. Measure it (compare
  `documentElement.scrollWidth` to `clientWidth`, and walk `getBoundingClientRect()` heights) -
  do not eyeball it. State which screens you checked.
- Existing tests pass without being loosened; where a test queried a class name that changed, update
  the query, not the assertion's intent.
- Full suite, lint, and production build (incl. `check:public-build`) all green.

## Required gate
```
npm --prefix app run test -- --run
```

## On success
Commit as `Refactor: migrate the remaining small directories to Button` and append a dated entry to
`PROGRESS.md` recording the per-directory before/after counts and any deliberate exceptions.

---
2026-08-18T20:33:46Z | completed by codex-a @ 7f4bb2c88
