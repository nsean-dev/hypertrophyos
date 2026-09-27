---
tier: codex
attempts: 0
commit_paths:
  - app/src/engines/progression.ts
  - app/src/engines/progression.test.ts
  - Progression-Rules-Spec.md
  - PROGRESS.md
---

# Task: Review RIR / proximity-to-failure targets against current evidence

## READ FIRST — "no change" is an acceptable, successful outcome

This is an evidence review of a prescription default, like the rep-band task (2026-08-13). If the
current model holds up, record the analysis in `PROGRESS.md` and close it without editing config.
Do not manufacture a change.

## Context
Read `CLAUDE.md`, `Progression-Rules-Spec.md`, and `app/src/engines/progression.ts` — specifically
`highRirThreshold` and the RIR-target rule.

## Why this matters more than it used to

The 2026-08-13 change widened the hypertrophy rep band to 8–15 explicitly on the reasoning that
**effort, not the rep bracket, is the lever** — hypertrophy is comparable across a broad load range
*provided sets are taken close to failure*. That change deliberately shifted weight onto the RIR
model. So the RIR model is now load-bearing in a way it was not before, and deserves the same
scrutiny the rep band just got.

## The evidence to weigh

- Proximity to failure drives hypertrophy at a given volume; sets terminated far from failure
  (high RIR) under-stimulate (Refalo et al. 2023 and related work).
- Training TO failure is not required and carries a real fatigue cost that can reduce subsequent
  volume — the practical consensus lands at a few reps in reserve on most work, with failure
  reserved for isolation or the last set.
- Self-reported RIR is systematically **inaccurate in less experienced lifters**, who typically
  underestimate how many reps they have left. Any model that trusts user-entered RIR should be more
  conservative for beginners than for advanced lifters.

Questions to answer against the actual code:

1. What does `highRirThreshold` currently do, and is a single global threshold defensible when RIR
   accuracy varies with training age? The app already knows `experience`.
2. Does the model treat compound and isolation work the same? The fatigue cost of failure differs
   sharply between them.
3. Does anything currently *reward* a user for stopping too far from failure — e.g. can a set logged
   at high RIR still trigger a load increase? If so, that is a genuine defect, not a tuning question,
   and should be fixed regardless of the rest of this review.

Question 3 is the one most likely to surface a real bug. Check it first and report the answer
explicitly either way.

## Goal
A defensible, documented position on the RIR model, and a fix if question 3 exposes one.

## Acceptance criteria
- Explicit written answers to all three questions above, grounded in the code (cite line numbers).
- Sources named for any evidence claim.
- If behaviour changes: `Progression-Rules-Spec.md` updated in the SAME change; existing tests
  updated only with written justification; a new test covering the changed rule that FAILS against
  current `main` (write it first and watch it fail, per the project's mutation-testing convention).
- If nothing changes: analysis committed to `PROGRESS.md` only.

## Required gate
```
npm --prefix app run test -- progression.test.ts --run
```

## On success
Commit as `Evidence: review proximity-to-failure targets` (or `Fix: ...` if question 3 found a real
defect) and append a dated entry to `PROGRESS.md`.

---
2026-08-14T18:02:21Z | completed by codex-a @ 9ff7d373f
