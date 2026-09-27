---
tier: codex
attempts: 1
commit_paths:
  - app/src/engines/generator.ts
  - app/src/engines/generator.test.ts
---

# Task: Generator ranks pullovers above bench press (annotation breadth used as quality proxy)

## Context
Read `CLAUDE.md`, `Workout-Generator-Spec.md` (Stage 4 selection), and `rankExercise` in
`app/src/engines/generator.ts`.

## The defect (found by running the app, then measured against the real dataset)

A fresh 45-minute Push day (intermediate, barbell+dumbbell+cable+machine) generated:

    FOCUS  Front Raise And Pullover   4 x 8 @ 47.5 kg
           Anti-Gravity Press         3 x 8 @ 47.5 kg

`Workout-Generator-Spec.md` says the focus exercise is "the top compound for the day's main
muscle". A user opening Push day expects a bench press, not a pullover — and the FOCUS slot is the
most visible prescription in the app.

This is not one unlucky pick. Ranking every chest-primary candidate available with that equipment
(42 of them) shows the top three are ALL pullovers, above every bench press variant:

    Bent-Arm_Dumbbell_Pullover           4 muscles  breadth 20  score 80
    Front_Raise_And_Pullover             4 muscles  breadth 20  score 80
    Straight-Arm_Dumbbell_Pullover       4 muscles  breadth 20  score 80
    Barbell_Bench_Press_-_Medium_Grip    3 muscles  breadth 15  score 75
    Barbell_Guillotine_Bench_Press       3 muscles  breadth 15  score 75
    Barbell_Incline_Bench_Press          3 muscles  breadth 15  score 75

### Root cause
`rankExercise` scores:

    compound ? 60 : 0
  + EQUIPMENT_TIER[equipment]
  + Math.min(ex.muscles.length, 4) * 5      <-- this
  + variability / focus / feedback

The comment reads "prefer broader, more complete movements", but `muscles.length` measures **how
many muscles the dataset happens to annotate**, not how complete the movement is. A pullover
annotated lats+chest+shoulders+triceps outranks a bench press annotated chest+shoulders+triceps by
5 points — purely an artifact of `exercises.json` authoring. Equipment tier and the variability
bonus are equal across these candidates, so breadth is the sole discriminator, and the 5-point step
is large enough that no bench press can ever win.

### Note the interaction with the under-fill bug (task 278b)
Preferring 4-muscle exercises also drains more secondary "need" through the compound-credit path,
so this makes the half-length-session bug worse. Fixing them together is reasonable, but they are
distinct defects: 278b is about how many sets get built, this is about which lifts get chosen.

### Measured: the breadth term is saturated, so it is nearly useless as a signal

Of the 875 exercises, **283 (32%) already have 4+ annotated muscles**, so they all hit
`Math.min(len, 4)` and receive the identical maximum +20. The breadth term therefore does not rank
"more complete" movements — it splits the dataset into a permanently-favoured third and everything
else, then leaves alphabetical id order to break ties inside it.

Distribution of annotated muscles (primary+secondary):

    1: 272   2: 140   3: 180   4: 135   5: 46   6: 46   7: 22   8: 19   9: 7   10: 4   11: 4

A sample of that always-top-ranked group shows what it actually promotes:
Advanced_Kettlebell_Windmill, Alternate_Leg_Diagonal_Bound, Alternating_Renegade_Row,
Atlas_Stone_Trainer, Atlas_Stones, Anti-Gravity_Press. These outrank every bench press for a
hypertrophy chest day.

## Goal
Make Stage 4 selection pick movements a lifter would recognise as the right lift for the day,
without hardcoding a favourites list. Implementer's judgement; justify the approach. Options:
- stop using raw `muscles.length` as a quality proxy — cap or remove the breadth term, or weight it
  by PRIMARY involvement rather than total annotated muscles;
- add an explicit, data-driven notion of a movement's centrality for its primary muscle (for
  example: primary-role weight, `force` (push/pull), or a small curated tier in the dataset rather
  than in engine code);
- keep breadth only as a tie-break AFTER a stronger signal.

Do not special-case exercise ids inside `generator.ts` — tunables belong in config or data
(`CLAUDE.md` invariant 4: no inline magic numbers).

## Acceptance criteria
- For the plan above, the Push-day FOCUS slot is a recognised primary chest press (a bench-press
  variant or equivalent barbell/dumbbell press), not a pullover or a front raise.
- No hardcoded exercise-id allow/deny list in engine code.
- A regression test that ranks the real chest candidate pool and asserts a press outranks the
  pullovers — it must fail against current `main`.
- Existing generator tests still pass, or are updated with a written justification per change.

## Required gate
```
npm --prefix app run test -- generator.test.ts --run
```

## On success
Commit as `Fix: rank primary movements above annotation-breadth artifacts in the generator`
