---
tier: codex
attempts: 0
commit_paths:
  - app/src/index.css
  - app/src/features
  - PROGRESS.md
---

# Task: No `prefers-reduced-motion` support, and rest-timer state changes are not announced

## Context
Read `CLAUDE.md`. Accessibility and presentation only — no engine changes.

## Two grounded findings

### 1. Reduced motion is unhandled

Checked against the running app's stylesheets: **no `prefers-reduced-motion` media query exists
anywhere**. The app's motion surface is small but real:

    transition          9
    transition-shadow   2
    animate-pulse       2
    transition-colors   1

`animate-pulse` is the notable one — it is an indefinite looping animation, which is exactly the
category `prefers-reduced-motion` exists for. Users who set that OS preference (vestibular
disorders, migraine triggers) currently get the animation regardless.

The fix is one rule in `index.css` under `@media (prefers-reduced-motion: reduce)`. Follow the
pattern already established there by the tap-target block: one place, commented with the reasoning.
Reduce or remove transitions/animations rather than deleting the affordance — a pulsing "loading"
state should still communicate loading when motion is off, e.g. via a static style.

### 2. Verify — do not assume — how timer/rest state is announced

`Body.tsx` uses `aria-live="polite"` on two status paragraphs (the `min-h-4` lines), so the codebase
knows the technique. The rest timer (`app/src/features/workout/RestTimer.tsx`) plays an 880Hz tone
on completion.

**Check whether a screen-reader user is told the rest period ended.** An audio cue alone is a
problem for a user who is deaf or has the device muted — which, in a gym, is common. Report what you
find. If it IS already announced, say so and change nothing; if it is not, add a polite live region.

Do NOT make the rest timer announce on every tick — a per-second live region is unusable. Announce
state transitions only (started / finished / skipped).

## Acceptance criteria
- A `prefers-reduced-motion: reduce` block exists in `index.css`, commented with its reasoning, and
  the indefinite `animate-pulse` loops are stilled under it while still conveying their meaning.
- An explicit written finding on whether rest-timer completion is announced to assistive tech, with
  the file and line inspected.
- If a live region is added: it announces transitions only, never per-tick, and has a test.
- Verify reduced motion actually takes effect in the browser (emulate the preference) rather than
  asserting from source. State how you verified it.
- Full suite green.

## Required gate
```
npm --prefix app run test -- --run
```

## On success
Commit as `A11y: honour reduced-motion and announce rest-timer state` and append a dated entry to
`PROGRESS.md`.

---
2026-08-14T18:33:44Z | completed by codex-a @ 1b6288393
