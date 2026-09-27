---
tier: codex
attempts: 0
commit_paths:
  - app/src/features
  - app/src/ui
  - PROGRESS.md
---

# Task: Only two viewport widths have ever been verified — audit the rest

## Context
Read `CLAUDE.md`. Presentation only.

## The gap

The 2026-08-14 tap-target pass verified every route at **375x812** and re-checked overflow at
**1280px**. Those are the only two widths this app is known to render correctly at. Nothing in
between or outside has been looked at, and the app ships as an installable PWA, so it will be opened
at whatever size the device is.

Widths that matter and are unverified:

- **320px** (iPhone SE 1st gen / small Android). The narrowest realistic phone. Tap targets are now
  44px tall, which is *height*, so the risk here is horizontal: chip rows, the 4-column bottom nav,
  and the workout logging grid (weight / reps / RIR inputs side by side) are the likely breakers.
- **390–430px** (current iPhone range). Probably fine, cheap to confirm.
- **768px / 1024px** (iPad, and iPhone landscape). An installable PWA on iPad is a real use case for
  planning. Does anything assume a phone-width single column?
- **Landscape orientation on a phone** (e.g. 812x375). Short viewport height with a fixed header and
  fixed bottom nav can leave very little scrollable content area, or overlap entirely.

The active workout logging grid is the highest-risk screen at every size — it is the densest layout
and the one used most.

## Goal

Verify each width above in the running app, on every route (`/`, `/body`, `/targets`, `/log`,
`/plan`, `/library`, `/settings`) plus an active workout with a generated session, and fix what
breaks.

Check for, at minimum: horizontal document overflow, text clipped by `overflow: hidden`, elements
rendering outside the viewport, controls overlapping, and the bottom nav covering content.

Use measurement, not eyeballing — compare `documentElement.scrollWidth` against `clientWidth`, and
walk elements for `getBoundingClientRect()` values outside the viewport. Screenshot the failures.

## Constraints
- Fix layout, not content. Do not delete information to make it fit at 320px — reflow it.
- Do not introduce a desktop-only or tablet-only layout branch unless something genuinely requires
  it; prefer fluid layout that works across the range.
- Tap targets must stay >=44px on coarse pointers at every width.

## Acceptance criteria
- A results table in `PROGRESS.md`: width x route, pass/fail, and what was fixed.
- Zero horizontal document overflow at 320, 375, 390, 430, 768, 1024, and phone landscape.
- The active workout logging grid usable at 320px — state explicitly how the weight/reps/RIR row
  behaves there.
- Full suite green.

## Required gate
```
npm --prefix app run test -- --run
```

## On success
Commit as `Responsive: verify and fix layout across the real device range` and append a dated entry
to `PROGRESS.md`.

---
2026-08-14T23:51:48Z | completed by codex-a @ da85544c2
