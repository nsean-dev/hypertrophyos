---
tier: codex
attempts: 2
commit_paths:
  - app/src/engines/generator.ts
  - app/src/engines/generator.test.ts
  - PROGRESS.md
---

# Task: Warm-up ladders still prescribe barbell loads below the bar

## Context
Read `CLAUDE.md`, `Smart-Warmups-Spec.md`, `lib/plates.ts`, and `buildWarmupPrescriptions` in
`app/src/engines/generator.ts` (~line 1223).

## Why this is a follow-up, not a duplicate

The implement-floor fix for **progression/deload** has already landed and is verified working:
`LoadingConstraints.barWeightKg` exists, `roundedLoad` filters inventory to `>= bar` and clamps
downward rounding, and `loadingConstraintsForExercise` threads `plan.barWeightKg` through behind an
`isBarbellLoaded` guard. Do not change or regress any of that.

**Warm-up generation was never wired to that floor**, so the same physically-impossible loads are
still produced. Measured on the current build with `warmupSetsEnabled`, sweeping working weights
20 / 22.5 / 25 / 30 / 40 / 60 / 100 kg:

    18 of 21 barbell warm-up prescriptions are below the 20 kg bar

For a 20 kg working set — an empty bar, the normal beginner case on bench and common on light
barbell accessories — the generated ladder is:

    warm-up 1:  10 kg    <- half a bar; cannot be loaded
    warm-up 2:  15 kg    <- cannot be loaded

This is the most user-visible instance of the defect: it renders on the workout screen before a
beginner's first working set.

Two properties already hold and must NOT regress (both measured at 0 violations):
- warm-up ladders ascend;
- no warm-up exceeds the working set.

## Goal
Make the percentage ladder respect the same implement floor the progression path now uses. Reuse
that notion rather than re-deriving a second one in the warm-up code path.

Behaviour at the floor is a judgement call — state what you chose and why. Reasonable options:
- clamp a rung to the bar and drop the now-duplicate rung, so an empty-bar working set yields a
  single bar-weight warm-up (or none) instead of two impossible ones;
- skip rungs that would land at or below the bar and keep only the loadable ones.

Do not emit a load the equipment cannot hold, and do not silently produce an empty ladder for a
heavy lift.

## Acceptance criteria
- No generated warm-up load is below `plan.barWeightKg` for a barbell-loaded exercise. Assert over
  the sweep above (20, 22.5, 25, 30, 40, 60, 100 kg), not a single example.
- Ladders still ascend, and still never exceed the working set.
- When the working weight IS the bar, the result degrades sensibly (single bar rung or none) rather
  than emitting impossible loads.
- Non-barbell lifts (dumbbell/cable/machine) are unaffected — no floor supplied, behaviour unchanged.
- A regression test that FAILS against current `main` (write it first and watch it fail, per the
  project's mutation-testing convention).

## Required gate
```
npm --prefix app run test -- generator.test.ts --run
```

## On success
Commit as `Fix: warm-up ladders never prescribe a load below the bar` and append a dated entry to
`PROGRESS.md`.

---
2026-08-14T01:26:43Z | no new commit produced x2 (log: failed/346-fix-warmup-bar-floor.md.log)
