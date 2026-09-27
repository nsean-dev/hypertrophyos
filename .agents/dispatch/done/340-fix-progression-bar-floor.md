---
tier: codex
attempts: 1
commit_paths:
  - app/src/engines/progression.ts
  - app/src/engines/progression.test.ts
  - app/src/engines/generator.ts
  - app/src/engines/generator.test.ts
  - PROGRESS.md
---

# Task: Progression can prescribe a barbell load BELOW the bar (physically impossible)

## Context
Read `CLAUDE.md`, `Progression-Rules-Spec.md` (rule 8, equipment rounding), `lib/plates.ts`, and
`roundedLoad` / `LoadingConstraints` in `app/src/engines/progression.ts`.

## The defect

`Progression-Rules-Spec.md` rule 8 requires that a prescribed load round to something the
equipment can actually hold, and `lib/plates.ts` already models the bar (`PLATE_CONFIG.barKg = 20`,
with an explicit "below the bar" case). `PlanConfig.barWeightKg` exists, is sanitized in
`db/db.ts` (`clampBarWeight`) and is carried on gym profiles.

**But the progression engine never receives it.** `LoadingConstraints` is only:

    export interface LoadingConstraints {
      incrementKg?: number
      availableWeightsKg?: readonly number[]
    }

`grep barWeightKg app/src/engines/progression.ts` returns nothing. So any downward rounding can go
under the bar. Measured with `applyScheduledDeloadRecommendation` over 3000 randomized valid
inputs (weights at or above a 20 kg bar):

    141 / 3000 cases (4.7%) prescribed a load below the bar
    e.g.  current 20 kg (empty bar), 10% deload -> 18 -> rounded down -> 15 kg

15 kg cannot be loaded on a 20 kg barbell. A beginner benching the empty bar, or any light barbell
accessory, hits this on a scheduled deload.

Reachability is confirmed: `loadingConstraintsForExercise` (generator.ts:383) builds barbell
constraints from `barbellLoadingIncrementKg(plan.availablePlatesKg)` and passes no floor;
`db/operations.ts:2320` and `:4162` pass only `{ incrementKg: plan.loadingIncrementKg }`.

Note `recommendProgression`'s ordinary paths were fuzzed separately (4000 cases) and show no other
weight-safety violations — increases are always heavier, deloads lighter, nothing NaN. This is
specifically the missing bar floor.

## Verified fix (prototyped and measured before filing)

Add an optional floor to `LoadingConstraints` and honour it when rounding DOWN:

```ts
export interface LoadingConstraints {
  incrementKg?: number
  availableWeightsKg?: readonly number[]
  /** Physical implement floor: a barbell cannot be loaded below the bar itself. */
  barWeightKg?: number
}
```

In `roundedLoad`, for `direction === 'down'`:
- drop inventory entries below the bar (an entry under the bar is not loadable for that lift);
- after increment rounding, if the result is under the bar, return `{ weightKg: current, blocked: true }`
  so the caller reports "no lighter configured load is available" instead of an impossible number.

Then thread the floor through so it actually applies:
- `loadingConstraintsForExercise` (generator.ts) — include `barWeightKg: plan.barWeightKg` when the
  exercise is barbell/E-Z-bar loaded.

This prototype was run against the same 3000-case fuzz: **0 below-bar results, and 2816 of 3000
still deload normally** — the floor blocks only the impossible ones, it does not suppress deloads.

## Acceptance criteria
- No prescribed weight is ever below `barWeightKg` when that constraint is supplied — assert over a
  randomized or table-driven sweep, not a single example.
- A deload that CAN be satisfied still reduces the weight (no over-blocking); include a case where
  the bar floor is far below the working weight and normal rounding still applies.
- At the floor, the caller reports the existing "no lighter configured load is available" reason
  rather than an impossible load.
- Non-barbell lifts (dumbbell/cable/machine) are unaffected — no floor supplied, behavior unchanged.
- A regression test that FAILS against current `main` (write it first and watch it fail).

## Required gate
```
npm --prefix app run test -- progression.test.ts generator.test.ts --run
```

## On success
Commit as `Fix: never prescribe a barbell load below the bar` and append a dated entry to
`PROGRESS.md`.

---
2026-08-12T12:08:00Z | completed by primary Codex after worker capacity failure; committed as 9a34b62
