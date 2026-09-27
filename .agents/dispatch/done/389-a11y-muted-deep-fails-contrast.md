---
tier: codex
attempts: 0
commit_paths:
  - app/tailwind.config.js
  - app/tailwind.config.ts
  - app/src/index.css
  - PROGRESS.md
---

# Task: `text-muted-deep` fails WCAG AA contrast, and it is the app's most common secondary text

## Context
Read `CLAUDE.md`. This is a design-token change: one colour value, applied app-wide. No engine or
behaviour changes.

## The defect — measured, not estimated

Computed in the running app on `/` (relative luminance per WCAG 2.x, contrast against the nearest
opaque ancestor background):

| foreground | background | size | measured | required | verdict |
| --- | --- | --- | --- | --- | --- |
| `rgb(138, 126, 118)` (`text-muted-deep`) | `rgb(35, 31, 28)` (`bg-surface`) | 12px / 400 | **4.15:1** | 4.5:1 | FAIL |
| `rgb(138, 126, 118)` (`text-muted-deep`) | `rgb(35, 31, 28)` (`bg-surface`) | 14px / 400 | **4.15:1** | 4.5:1 | FAIL |

It misses AA by a small margin — but this is the token used for nearly all secondary text, and it
occurred **42 times on that single screen** (38 of them the muscle-name labels under the recovery
chart, at 12px). It is small text, which is exactly where the 4.5:1 threshold applies.

Real-world consequence beyond compliance: this app is read at arm's length, in a gym, often in poor
or harsh lighting, by someone mid-set. Low-contrast 12px secondary text is the first thing to become
unreadable in those conditions.

A third measured failure was `rgb(184, 173, 164)` on a translucent `rgba(242,237,232,0.05)` layer at
**1.89:1** (the `↑↓` trend glyphs). Treat that number as approximate — the background was resolved by
walking to the nearest non-transparent ancestor, so a translucent overlay makes it an estimate.
Re-measure it properly against the actual composited colour before acting on it.

## Goal

Raise `muted-deep` (and any sibling token that fails) to meet **4.5:1 against every surface it is
actually used on** — `bg-base`, `bg-base-deep`, `bg-surface`, and `bg-surface-2`. Check all four:
passing against one surface and failing on another is the trap here.

Keep the design intent. `muted-deep` exists to sit *below* `muted` in the hierarchy, so:
- do not simply set it to `ink` — that collapses the hierarchy the palette is built on;
- find the lightest-touch value that clears 4.5:1 on the darkest surface it is used on, and confirm
  it is still visibly distinct from `muted`;
- if the hierarchy genuinely cannot survive the constraint, say so and propose reducing the number
  of tiers instead of shipping an inaccessible one.

## Acceptance criteria
- A before/after contrast table for every affected token against all four surfaces, in `PROGRESS.md`,
  with computed ratios.
- Every text token used at <18.66px clears 4.5:1 on the surfaces it appears on.
- `muted-deep` remains visually distinct from `muted` — state both new ratios.
- The `↑↓` glyph case re-measured against its true composited background and resolved or explicitly
  dismissed with the corrected number.
- Verified in the running app by re-running a contrast sweep, not only by editing the config.
- Full suite green.

## Required gate
```
npm --prefix app run test -- --run
```

## On success
Commit as `A11y: raise secondary text tokens to meet AA contrast` and append a dated entry to
`PROGRESS.md` with the measurement table.

---
2026-08-14T19:30:47Z | completed by codex-a @ d37eef39e
