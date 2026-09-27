---
tier: codex
attempts: 0
commit_paths:
  - app/src/features/plan
  - PROGRESS.md
---

# Task: Migrate PlanScreen's remaining 38 raw buttons to the Button primitive

## Context
Read `AGENTS.md`, `app/src/ui/Button.tsx`, and the 2026-08-18 Button entries in `PROGRESS.md`.
Tasks 383 and 431 migrated `ui/widgets`, `library`, `settings`, `body` and part of `plan`. The
primitive is complete: variants `primary`/`secondary`/`ghost`/`danger`/`outline`/`subtle`/`selected`
/`tertiary`, sizes `xs`/`sm`/`md`, and a `radius` axis `md`/`lg`/`card`/`full`.

Scope is **`app/src/features/plan` only** (38 raw `<button>` at last count). `features/workout` has
its own task; do not touch it here.

## The rule that makes this safe

This project has **no `tailwind-merge`**. Conflicting Tailwind utilities resolve by their order in
the generated stylesheet, NOT by their order in the class attribute. Verified in the running app:
`class="bg-accent bg-surface-2"` and `class="bg-surface-2 bg-accent"` BOTH compute to
`rgb(44,38,35)`.

So **never express a colour, padding or radius difference by passing a conflicting utility through
`className`** — it will silently win or lose depending on stylesheet order. If a call site needs
something the primitive does not offer, add it to the primitive as a real prop/variant, or leave
that button alone and say why. `className` is safe only for non-conflicting concerns (`flex-1`,
`w-full`, `self-start`, margins).

## Do not force these through the primitive

PlanScreen is dense and contains controls that are not "a button" in the primitive's sense — grid
cells, icon-only toggles with fixed `h-*`/`w-*` geometry, and card rows using `justify-between`.
Migrating those fights the component. Leave anything of that shape and list it, with its reason, in
`PROGRESS.md`.

## Acceptance criteria
- `features/plan` contains no raw `<button>` except deliberate exceptions, each listed with a reason.
- No migrated button expresses colour/padding/radius through a conflicting `className` utility.
- **Verified in the running app at 375px on `/plan`**: zero interactive controls under 44px and no
  horizontal document overflow. Measure it (compare `documentElement.scrollWidth` to `clientWidth`,
  and walk `getBoundingClientRect()` heights) — do not eyeball it. State what you measured.
- `/plan` is one of the densest screens; confirm the layout still fits at **320px** too.
- Existing tests pass without being loosened. Where a test queried a class name that changed, update
  the query, not the assertion's intent.
- Full suite, lint, and production build (incl. `check:public-build`) all green.

## Required gate
```
npm --prefix app run test -- --run
```

## On success
Commit as `Refactor: migrate PlanScreen to the Button primitive` and append a dated `PROGRESS.md`
entry with before/after raw-button counts and any deliberate exceptions.

---
2026-08-26T03:45:58Z | completed by codex-a @ ced2529d9
