---
tier: codex
attempts: 0
commit_paths:
  - Strength-Scoring-Spec.md
  - app/src/engines/strength.ts
  - app/src/engines/strength.test.ts
  - PROGRESS.md
---

# Task: The strength score's reference ratios are undocumented magic numbers

## READ FIRST

This may correctly end in "documented, values unchanged". Do **not** invent strength standards to
justify the current numbers, and do not tune them to feel better. If you cannot source a defensible
basis, say so plainly and document them as provisional with that caveat. A documented "these are
provisional and here is why" is a successful outcome; a fabricated citation is not.

## Context
Read `Strength-Scoring-Spec.md` (especially §2, §6, §7) and `STRENGTH_CONFIG` in
`app/src/engines/strength.ts`.

## The gap

`MVP-Prioritization.md` names the strength scoring formula as one of **the four things that will
actually decide the project**, and its requirement is explicit: *"pick or invent a **transparent**
formula ... and **document it**."*

The score is computed as:

    score = min(scoreCap, round(scoreAnchor * exercise_index / refRatio[muscle]))

with `scoreAnchor: 90`, `scoreCap: 99`, and a 14-entry `refRatio` table carrying only the inline
comment *"rough intermediate standards; tunable"*. **Those 14 numbers set every per-muscle score and
therefore the headline Overall Strength figure, and none of them appear in the spec.** §7 lists
"per-lift reference strength ratios" as a tunable parameter but never records the chosen values or
where they came from.

The chest anchor is at least self-consistent: the spec's worked example (bench 80x5 @ 85 kg bw ->
index 1.10) with `refRatio[1] = 1.1` and `scoreAnchor = 90` yields ~90, matching the spec's "low
90s", and `strength.test.ts` pins it to the 85-95 band. **No other muscle has that treatment.**

Entries worth scrutinising specifically (state a verdict on each, even if the verdict is "leave it"):
- `10: 1.1` Hamstrings - as a *bodyweight-ratio anchor* this reads high if the representative lift
  is a leg curl, and reasonable if it is an RDL. Which lifts actually resolve as primary-hamstring
  in the bundled catalogue? That decides whether the anchor is right.
- `12: 1.6` Calves - identical to the squat and deadlift anchors. Defensible or copied?
- `11: 1.6` Glutes - hip thrust standards are usually well above squat standards.
- `6: 1.1` Traps - shrug loads are typically higher than bench relative to bodyweight.
- `13: 0.6` Hips/Adductors and `8: 0.45` Forearms - are these anchored to any real lift at all?

## Goal

Make the formula transparent, per the project's own criterion.

1. Record the full `refRatio` and `regionWeight` tables **in the spec**, with the representative lift
   each anchor is meant to describe.
2. For each entry, state its basis. Acceptable bases, in order of preference: a cited public
   strength-standard source; a derivation from another anchor; or an explicit "provisional, not yet
   sourced" label. Mixing these is fine - being silent is not.
3. Any value you change must be justified in the spec AND pinned by a test in the style of the
   existing chest calibration test, so it cannot drift silently.
4. If a muscle's anchor cannot be tied to a representative lift that actually exists as a primary
   mover in the bundled catalogue, that is a finding worth reporting on its own.

## Acceptance criteria
- Spec contains both tables with a stated basis per entry.
- Any changed value has a spec justification and a calibration test.
- The existing chest calibration test still passes unchanged.
- `PROGRESS.md` records which anchors are sourced and which remain provisional.
- Full suite green.

## Required gate
```
npm --prefix app run test -- strength.test.ts --run
```

## On success
Commit as `Docs: make the strength score's reference ratios transparent`.

---
2026-08-18T20:56:26Z | completed by codex-a @ de819ffe7
