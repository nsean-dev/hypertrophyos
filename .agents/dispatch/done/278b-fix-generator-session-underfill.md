---
tier: codex
attempts: 0
commit_paths:
  - app/src/engines/generator.ts
  - app/src/engines/generator.test.ts
---

# Task: Generator builds a half-length session (time budget vs credited-set unit mismatch)

## Context
Read `CLAUDE.md`, `Workout-Generator-Spec.md` (Stages 2-4), and `app/src/engines/generator.ts`
(`setBudget`, `allocateSets`, `selectExercises`).

## The defect (reproduced by running the real app, then isolated in a probe)

Fresh onboarding: goal=Muscle, experience=Intermediate, split=Push/Pull/Legs, 45 min/session,
equipment = barbell + dumbbell + cable + machine, all muscles 100% recovered, no history.
"Generate Workout" on a push day produced a **2-exercise, 7-set** session:

    Front_Raise_And_Pullover  4 sets  (focus)
    Anti-Gravity_Press        3 sets

Deterministic reproduction against the real dataset:

    setBudget            = 16 sets
    allocateSets ->        chest 5, shoulders 5, triceps 5     (correct)
    candidate pool         chest 42, shoulders 77, triceps 48  (not a shortage)
    BUILT                = 2 exercises, 7 sets
    triceps              = ZERO direct work

`allocateSets` is correct. The loss is entirely in `selectExercises`.

### Root cause: two different units are being subtracted from one budget

`setBudget` is denominated in **actual working sets**, derived from TIME:
`floor(45*60*0.8 / (40s + 90s rest)) = 16` — i.e. ~35 minutes of work.

But `selectExercises` decrements `need` using **credited muscle-sets** (stimulus). The
compound-credit block subtracts `exSets * 0.5` from every secondary muscle. Trace:

    chest 5      -> pick compound, take 4  -> chest 1, shoulders 5->3, triceps 5->3
    chest 1      -> 1 >= minSetsPerMuscle(2) is false -> stop (1 set abandoned)
    shoulders 3  -> pick compound, take 3  -> shoulders 0, triceps 3->1.5
    triceps 1.5  -> 1.5 >= 2 is false -> loop never runs -> NO triceps exercise

Result: 7 real sets (~15 min) for a session the user asked to be 45 min.

A/B, temporarily disabling only the compound-credit block: **2 exercises/7 sets -> 3
exercises/12 sets**, and all three muscles covered. That block alone costs 5 sets and a whole
muscle group.

Secondary loss: leftovers below `minSetsPerMuscle` are silently abandoned (each muscle allocated
5, takes `maxSetsPerExercise` 4, drops the remaining 1). That is another 3 sets.

### Note this is NOT simply "delete the credit"
`Workout-Generator-Spec.md` deliberately specifies compound credit (Stage 3 note: "a bench press
spends chest *and* triceps/shoulder sets, so the budget isn't double-counted"; Stage 4
"Dedup & coverage ... counting secondary credit"). The intent is sound. The bug is that the
**time-derived budget and the stimulus-derived consumption are the same counter**, so satisfying
stimulus ends the session at ~40% of its time budget.

## Goal
Make a generated session actually fill its time budget while keeping the spec's compound-credit
intent. Reconcile the units — for example (implementer's judgement, justify what you pick):
- track time/actual-sets separately from per-muscle stimulus credit, and keep adding work while
  actual sets remain under budget; and/or
- let credit reduce *priority* rather than hard-subtract from `need`; and/or
- guarantee every scheduled muscle gets at least one direct exercise before credit can zero it;
- stop abandoning sub-`minSetsPerMuscle` leftovers (e.g. add them to the last exercise for that
  muscle, or allow a final exercise below the floor).

Do not change `setBudget` or `allocateSets` — they are correct.

## Acceptance criteria
- For the plan above, a push session builds **at least 12 actual working sets** and includes at
  least one exercise whose primary muscle is Triceps.
- Total built sets never EXCEED `setBudget`.
- Compound credit still prevents redundant piling on an already-satisfied muscle (show a test
  where a compound reduces, but does not eliminate, later work for its secondaries).
- Existing generator tests still pass, or are updated with a written justification per change —
  do not weaken an assertion merely to make it pass.
- Add a regression test using the real dataset that fails against current `main`.

## Required gate
```
npm --prefix app run test -- generator.test.ts --run
```

## On success
Commit as `Fix: generated sessions fill their time budget (generator unit mismatch)`

---
2026-08-02T22:14:16Z | completed by codex-a, committed on behalf @ 639f4cbde
