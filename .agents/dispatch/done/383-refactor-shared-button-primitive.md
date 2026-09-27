---
tier: codex
attempts: 0
commit_paths:
  - app/src/ui/Button.tsx
  - app/src/ui/Button.test.tsx
  - app/src/ui/index.ts
  - PROGRESS.md
---

# Task: No shared Button primitive — control sizing is duplicated across ~105 call sites and drifts

## READ FIRST — this is a refactor with a real regression surface

This touches presentation across the whole app. It must not change behaviour. If you cannot complete
it safely in one pass, do a COMPLETE job on a bounded subset (see "Staging" below) rather than a
half-migration of everything.

## Context
Read `CLAUDE.md`, then `app/src/index.css` (the tap-target comment) and `PROGRESS.md`'s 2026-08-14
entry, which is the evidence for this task.

## The problem

Button and chip sizing is inline Tailwind, repeated:

    py-1.5 in .tsx        80
    px-2.5 py-1 in .tsx    7
    px-4 py-2 in .tsx     18
    <button|<select|<input 356

There is no `Button` component in `app/src/ui/`. The consequences are already documented, not
hypothetical:

- On 2026-08-14 **every one of the 21 controls on onboarding measured under the 44px touch minimum**
  (chips 24px, primary CTA 36px). A single primitive would have had one place to be wrong.
- The fix had to be a global CSS floor *plus* nine individual `min-h-*` corrections, because
  hand-written utilities on individual controls silently overrode the global rule.
- `WorkoutHome.tsx` had already independently arrived at `min-h-11` while `OnDemandWorkoutSection`
  used `min-h-10` and `PlanScreen` used `min-h-9` — three different answers to the same question in
  one codebase.

## Goal

Introduce a single `Button` primitive in `app/src/ui/` that owns size, radius, focus, disabled and
variant styling, and migrate call sites to it.

Suggested API (yours to justify): `variant` (`primary` | `secondary` | `ghost` | `danger`),
`size` (`sm` | `md`), plus `className` passthrough for genuine one-offs. It must:

- default to a >=44px touch target, so the CSS floor in `index.css` becomes a safety net rather than
  the mechanism;
- forward `ref` and spread native button props (`type`, `disabled`, `aria-*`, `onClick`);
- default `type="button"` — a bare `<button>` inside a form defaults to `submit`, and this codebase
  has forms (`Body.tsx`, `Log.tsx`, `CustomExerciseForm.tsx`). Getting this wrong causes accidental
  submits, so add a test for it;
- keep the existing visual design. This is a refactor: screenshots before and after should match on
  desktop.

## Staging

Do NOT migrate all ~105 sites in one commit. Land the primitive plus ONE fully migrated feature
directory, and list the remaining directories in `PROGRESS.md` as follow-up. A complete, verified
slice beats a broad half-migration.

Start with `app/src/ui/widgets/` — it is self-contained and already has per-widget tests.

## Acceptance criteria
- `Button` exists, is exported from `app/src/ui/index.ts`, and has its own test file covering:
  variants, disabled, the `type="button"` default, ref forwarding, and that `className` merges
  rather than replaces the base classes.
- The chosen directory is fully migrated — no raw `<button className="...">` left in it.
- No visual regression: verify the migrated widgets in the running app and say so explicitly.
- Every migrated control is still >=44px on a coarse pointer.
- Full suite green; the existing widget tests must pass WITHOUT being loosened. If a test queried a
  class name that changed, update the query, not the assertion's intent.

## Required gate
```
npm --prefix app run test -- --run
```

## On success
Commit as `Refactor: introduce a shared Button primitive` and append a dated entry to `PROGRESS.md`
listing exactly which directories are migrated and which remain.

---
2026-08-14T16:10:45Z | completed by codex-a @ 434a716c5
