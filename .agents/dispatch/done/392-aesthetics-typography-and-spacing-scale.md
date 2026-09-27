---
tier: codex
attempts: 0
commit_paths:
  - app/tailwind.config.js
  - app/tailwind.config.ts
  - app/src/index.css
  - app/src/features
  - PROGRESS.md
---

# Task: Typography and spacing are ad-hoc — establish and enforce a scale

## Context
Read `CLAUDE.md` and `app/src/index.css` (which already defines `.eyebrow`, `.ol-card` and
`.ol-pill` as shared component classes — evidence that a design system was intended but only
partially built). Presentation only.

## The problem

`index.css` establishes three shared classes, then everything else is hand-written utilities at each
call site. The tap-target work on 2026-08-14 exposed what that produces: three different minimum
heights (`min-h-9`, `min-h-10`, `min-h-11`) for the same kind of control in three files, each
written independently. Type and spacing have had no equivalent audit at all.

Symptoms to confirm before fixing (measure, do not assume):
- how many distinct `text-*` sizes are actually in use across `app/src/features/`, and whether any
  are one-offs used once or twice;
- whether the same semantic role (card title, row label, secondary metadata, numeric readout) is
  rendered at different sizes on different screens;
- whether arbitrary values (`text-[11px]`, `text-[13px]`) are used where a scale step exists.

Report the counts first. If the app turns out to be consistent already, say so and close the task —
do not restyle a codebase that is fine.

## Goal

Define a small type scale keyed to ROLE, not to pixel size, and apply it. The roles this app
actually has, from reading the screens:

- screen title, card title, row label, secondary metadata, eyebrow (exists), numeric readout
  (the large stat figures), and button label.

Numeric readouts deserve specific attention: weights, reps and percentages are scanned mid-set at
arm's length, and they are the one thing that should be *larger* than a general design system would
suggest. Check that tabular figures (`font-variant-numeric: tabular-nums`) are used wherever numbers
are stacked in a column — without it, digits shift width and columns visibly jitter as values
update during a workout. That is a concrete, checkable defect, not a taste call.

## Constraints
- Do not change the font family or the overall visual character. This is about consistency, not a
  redesign.
- Preserve the existing `.eyebrow` / `.ol-card` / `.ol-pill` classes; extend that pattern rather
  than replacing it.
- No behaviour changes; keep accessible names and test ids stable.

## Acceptance criteria
- A count of distinct text sizes and arbitrary-value usages BEFORE the change, in `PROGRESS.md`.
- A role-keyed scale documented and applied, or a written finding that the app was already
  consistent.
- `tabular-nums` applied wherever numbers are column-aligned; state where you found it missing.
- Verified in the running app at 375px — state which screens you looked at.
- Full suite green.

## Required gate
```
npm --prefix app run test -- --run
```

## On success
Commit as `Aesthetics: enforce a role-keyed type scale` and append a dated entry to `PROGRESS.md`.

---
2026-08-14T22:47:38Z | completed by codex-a @ fa44de7c8
