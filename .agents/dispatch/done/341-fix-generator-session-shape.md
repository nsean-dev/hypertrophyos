---
tier: codex
attempts: 0
commit_paths:
  - app/src/engines/generator.ts
  - app/src/engines/generator.test.ts
  - PROGRESS.md
---

# Task: Generator fills its budget with single-set filler and near-duplicate presses

## Context
Read `CLAUDE.md`, `Workout-Generator-Spec.md` (Stage 4 "Dedup & coverage", Stage 6 ordering), and
`selectExercises` in `app/src/engines/generator.ts`.

**Do not regress the two fixes already in place.** Both are verified working and must stay working:
- the time-budget fix (`stimulusNeed` vs `actualSets`) — a 45-min push day now builds all 16 sets
  and gives triceps direct work;
- the ranking fix (`951f308`) — presses now outrank annotation-broad pullovers, and Olympic lifts
  are correctly excluded via `ex.category === 'olympic weightlifting' || /\b(clean|snatch|jerk)\b/i`.

## The remaining defect (measured against the current build)

45 min, PPL, intermediate, `build_muscle`, equipment barbell+dumbbell+cable+machine, all muscles
100% recovered, `day: 'push'`:

    Barbell Bench Press - Medium Grip            4
    Barbell Incline Shoulder Raise               3
    Close-Grip Barbell Bench Press               3
    Decline Close-Grip Bench To Skull Crusher    1
    Barbell Guillotine Bench Press               1
    Bradford/Rocky Presses                       1
    Floor Press                                  1
    Barbell Incline Bench Press - Medium Grip    1
    Seated Barbell Military Press                1

The lead is now correct (bench press first, every movement `force: push`, no pullovers, no Olympic
lifts). Two problems remain:

1. **Single-set filler.** 16 sets are spread over 9 exercises, **6 of them a single set**. The
   backfill adds one set at a time to a NEW exercise instead of deepening one already selected. A
   lone working set of a heavy barbell press is not a meaningful stimulus and wastes the setup time
   the Stage 2 budget is meant to model. A lifter will not perform this session as written.

2. **Near-duplicate movements.** Five barbell bench-press variants in one session (Medium Grip,
   Close-Grip, Guillotine, Incline Medium Grip, Floor Press, plus the Decline Close-Grip
   Bench-to-Skull-Crusher). Stage 4 says: "Avoid two near-identical movements (e.g. two flat
   barbell presses) unless variability is high and budget allows." `exerciseVariability` here is
   `balanced`, not high.

### Why the current tests do not catch it
`generator.test.ts` (54 passing) asserts the budget is filled and that
`targetSets >= 1 && <= maxSetsPerExercise`. A session of six single-set exercises satisfies both.
There is no assertion about minimum block size or movement diversity.

## Goal
Keep the budget filled and the current ordering/ranking behavior, while producing a session a
lifter would actually perform. Implementer's judgement; justify the approach. Suggestions:
- prefer deepening an already-selected exercise over opening a new one during backfill, and give a
  NEW exercise a minimum block size (config knob, e.g. `minSetsPerNewExercise`);
- suppress near-duplicates with a movement signature (primary muscle + `force` + equipment, or a
  name-stem heuristic) — allow a second from a group only when variability is high or nothing else
  is eligible.

Tunables belong in `GENERATOR_CONFIG`, not inline (`CLAUDE.md` invariant 4). No hardcoded
exercise-id lists in engine code.

## Acceptance criteria
- Same plan as above: total built sets still equals the Stage 2 budget (16), and every scheduled
  muscle (chest, shoulders, triceps) still gets direct work.
- **At most one** single-set exercise in the session (ideally zero).
- **At most two** exercises sharing a movement signature — five barbell bench variants must not
  co-occur at `balanced` variability.
- Regression tests over the real dataset that FAIL against current `main` (write them first and
  watch them fail, per the project's mutation-testing convention).
- The existing budget/ranking/Olympic assertions still pass unchanged.

## Required gate
```
npm --prefix app run test -- generator.test.ts --run
```

## On success
Commit as `Fix: generator backfill deepens sets instead of scattering single-set filler`
and append a dated entry to `PROGRESS.md`.

---
2026-08-12T11:53:45Z | completed by codex-a @ 2e4ef61f3
