---
tier: codex
attempts: 0
commit_paths:
  - app/src/index.css
  - app/src/ui/Layout.tsx
  - PROGRESS.md
---

# Task: Keyboard focus is invisible on ~315 of 356 interactive controls

## Context
Read `CLAUDE.md`. This is an accessibility + aesthetics task. Behaviour and engines are out of
scope — do not change training logic.

## The defect

Measured on the running app (`/` at 375px, 29 interactive controls in the DOM): **every one resolves
to `outline-width: 0px` / `outline-style: none` in its resting state.** Source-wide the picture is:

    focus-visible: utilities in .tsx   0
    focus:         utilities in .tsx  41
    interactive controls (<button|<select|<input)  356

So roughly **315 controls have no focus styling at all**, and the 41 that do use the plain `focus:`
variant. `focus:` also matches pointer interaction, so those 41 flash a ring when clicked with a
mouse while still leaving keyboard users unserved everywhere else — the worst of both.

Why it matters here beyond box-ticking: this app is a PWA that is also used on a laptop at a desk
for planning (`/plan`, `/library`, `/settings` are dense forms). Tabbing through the plan editor
currently gives no indication of position at all.

## Goal

Give every interactive control a visible keyboard focus affordance, without showing a ring on mouse
click.

- Prefer ONE rule in `app/src/index.css` using `:focus-visible` over adding a utility to 356 call
  sites — the same reasoning as the tap-target floor already in that file (see the comment there:
  the app has no shared Button primitive, so per-site styling drifts immediately).
- `:focus-visible` is the correct selector precisely because it does NOT fire for mouse clicks.
- The ring must be visible against `bg-base`, `bg-surface`, `bg-surface-2` AND `bg-accent`
  (an accent-filled primary button needs a ring that does not vanish into the accent colour).
  Check all four; `outline-offset` is usually what makes this work.
- Do not remove existing `focus:` utilities blindly — if one is doing something deliberate, keep it;
  if it is redundant with the new global rule, removing it is a simplification, not a regression.

## Acceptance criteria
- Tabbing through `/`, `/plan`, and `/settings` shows a clearly visible focus indicator on every
  control, verified in the browser (state which routes you checked).
- Clicking a button with the mouse does NOT leave a focus ring.
- The indicator is visible on an accent-filled button, not only on dark surfaces.
- Contrast of the indicator against its adjacent background is at least 3:1 (WCAG 1.4.11); state the
  measured ratio.
- No horizontal overflow introduced at 375px (an outline can push layout if it is drawn as border).
- Full suite green.

## Required gate
```
npm --prefix app run test -- --run
```

## On success
Commit as `A11y: give keyboard focus a visible affordance` and append a dated entry to `PROGRESS.md`
recording the measured contrast ratio and the routes verified.

---
2026-08-14T15:40:29Z | completed by codex-a @ baceacb11
