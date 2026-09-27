---
tier: codex
attempts: 0
commit_paths:
  - PROGRESS.md
---

# Task: Re-run the five design audits on screens changed since 2026-09-07 (report only)

## Context
Read `AGENTS.md` and the 2026-09-07 PROGRESS entry "Design — five audits run against the running
app, 15 defects fixed". It documents a repeatable method: undefined colour tokens, WCAG contrast
(composited through transparent ancestors, real size/weight threshold), 44px touch targets, clipped
text (`scrollWidth > clientWidth` on boxes that actually clip), accessible names, and
`:focus-visible` coverage — each validated against planted failures before its result is believed.
That sweep reached zero on every audit. Since then these surfaces changed:

- Grouped drop/myo logging: the follow-on bout editor in the standard and guided loggers.
- `TemplatePrescriptionForm` gained Drop set / Myo-reps defaults (program and saved-workout editors).
- Empty-state calls to action moved to `LinkButton` / `AnchorButton` (Workout Home gym-profile card,
  dashboard widgets, Body composition/photos, Targets).
- Exercise history empty state, library surface, and program-day editors.

## Goal
Run all six audit checks at 375px and 320px on those surfaces in the running dev app, with a real
generated or program workout (not only empty states), including a slot prescribed as a drop set so
the bout editor renders. Re-validate each audit against planted failures first, as the original
entry did, and say so. Also note that a `tailwind.config.js` change needs a dev-server restart.

## Constraints
- **Report only.** Do not change any source file. Record every finding in `PROGRESS.md` with the
  surface, viewport, element, measured value, and threshold, so each can become its own fix task.
- If an audit returns zero on a surface, state the element and control counts it measured, so a
  zero is distinguishable from a check that saw nothing.
- Keep the report compact: one table plus a short method note.

## Acceptance criteria
- Each of the six checks was validated against a planted failure before being trusted.
- Every changed surface above was measured at both 375px and 320px with real data.
- Findings are specific enough to fix without re-running the audit.

## Required gates (must all pass before commit)
```
npm --prefix app run lint
npm --prefix app run test -- --run --maxWorkers=2
npm --prefix app run build
git diff --check
```

## On success
Commit with message `Design: re-run the five audits on surfaces changed since 2026-09-07` and append
the dated findings entry to `PROGRESS.md` with the exact gate results.
