---
tier: codex
attempts: 0
commit_paths:
  - app/src/engines/generator.ts
  - app/src/engines/generator.test.ts
  - Workout-Generator-Spec.md
  - PROGRESS.md
---

# Task: Review rest-period defaults against current meta-analytic evidence

## READ FIRST — this may correctly end in "no change"

This is an evidence REVIEW, not a known bug. The current values may well be right. If your reading
of the evidence says they are, write that conclusion into `PROGRESS.md` with the reasoning and close
the task WITHOUT touching the config. A documented "we checked, it stands" is a successful outcome
here — do not manufacture a change to look productive.

## Context
Read `CLAUDE.md`, `Workout-Generator-Spec.md`, and `restSecondsForExercise` in
`app/src/engines/generator.ts`.

## Current state

`app/src/engines/generator.ts`:

    restSecondsByExperience: { beginner: 75, intermediate: 90, advanced: 120 },
    restSecondsByMovement:   { compound: 1.25, isolation: 0.75, other: 1 },
    restGranularitySeconds:  15,

Rest is `experience x movement`, rounded to 15s. That yields, for compounds:
beginner 75 x 1.25 = 93.75 -> **90s**; intermediate 90 x 1.25 = 112.5 -> **120s**;
advanced 120 x 1.25 = 150 -> **150s**. For isolation: beginner 75 x 0.75 = 56.25 -> **60s**.

**Verify these numbers yourself before reasoning about them** — a previous session mis-stated the
compound rest, self-corrected, and the correction is the only reason the number above is right.
Compute the full matrix and put it in `PROGRESS.md`.

## The evidence to weigh

The relevant literature (Schoenfeld et al. 2016 on 1 vs 3 minutes; Grgic et al. 2018 meta-analysis
on rest interval and hypertrophy) points to longer rest — commonly >=2 minutes on multi-joint work —
being superior to short rest, with the mechanism being maintenance of volume load across sets rather
than anything hormonal. Short rest compromises the reps completed in later sets, which reduces the
hard-set volume that actually drives the adaptation.

Points to think through rather than assume:

- The beginner compound value (90s) is the one below the commonly cited 2-minute mark. Is training
  age a defensible reason to rest less? Beginners use lower absolute loads and generate less
  systemic fatigue per set — but they also fatigue faster relative to their capacity and have poorer
  technique under fatigue, which cuts the other way.
- Isolation at 60s for beginners: single-joint work recovers faster, and the volume-load argument is
  weaker for small muscles. Is 60s enough to avoid truncating the next set?
- The app now prescribes up to 15 reps for hypertrophy (2026-08-13 change). Higher-rep sets are
  more metabolically demanding and arguably need MORE rest, not less. Does the rest model interact
  with the rep band at all? Currently it does not — rest is independent of prescribed reps. Consider
  whether that is a real gap.

## Goal

Reach and document a defensible position. Either:
- **no change**, with the reasoning recorded; or
- adjust the config values (config only, no inline magic numbers), update
  `Workout-Generator-Spec.md` in the SAME change per the docs-and-code-together invariant, and
  justify each changed number in the code comment.

Do not change `restGranularitySeconds` or the multiplier structure unless you argue for it
explicitly — the rounding behaviour is depended on by existing tests.

## Acceptance criteria
- The full experience x movement rest matrix is computed and recorded in `PROGRESS.md`.
- A clear evidence-based conclusion, with sources named.
- If values change: spec updated to match exactly, existing tests updated with written
  justification (never loosened), and rest still ascends with experience and with compound-ness.
- If nothing changes: task closed with the analysis committed to `PROGRESS.md` only.

## Required gate
```
npm --prefix app run test -- generator.test.ts --run
```

## On success
Commit as `Evidence: review rest-period defaults` (or `Docs: record rest-period evidence review` if
no behaviour changed).

---
2026-08-14T16:22:44Z | completed by codex-a @ 8f4d3e6f8
