---
tier: codex
attempts: 0
commit_paths:
  - app/src/engines/targets.ts
  - app/src/engines/targets.test.ts
  - app/src/engines/generator.ts
  - PROGRESS.md
---

# Task: Review weekly volume targets and per-muscle frequency against current evidence

## READ FIRST — a documented "no change" is a successful outcome

Evidence review of prescription defaults. Do not manufacture a change. See task 384's preamble.

## Current state (verify before reasoning)

`app/src/engines/targets.ts`:

    baseWeeklySets: { 1:14, 2:12, 3:10, 4:14, 5:8, 6:8, 7:10,
                      8:6, 9:14, 10:12, 11:12, 12:10, 13:8, 14:10 }
    goalMultiplier: { build_muscle: 1.2, strength: 0.8, endurance: 1.3, general: 1.0 }

So hypertrophy targets land at roughly **7–17 hard sets per muscle per week**. A prior review judged
this well aligned with the dose-response literature (broadly ~10–20 hard sets/muscle/week, with
diminishing but generally non-negative returns above that) and made no change. **That prior review
covered VOLUME only.** Frequency was not examined, and that is the substance of this task.

## The actual question: frequency

For a matched weekly volume, spreading sets across **two or more sessions per muscle per week**
performs at least as well as — and often better than — concentrating them in one, largely because
per-session set quality falls off once a muscle has accumulated many sets in one bout.

The generator has the machinery that decides this:

    minSetsPerMuscle: 2
    maxSetsPerMuscle: 9        // per session
    splitPriorityByDay: { push: {...}, pull: {...}, legs: {...}, upper/lower/full: {...} }

Questions to answer against the code, not from memory:

1. For each supported split at each supported weekly frequency (`workoutsPerWeek`), how many times
   per week does a given muscle actually get trained? Build the matrix. A Push/Pull/Legs split at
   3 days/week trains each muscle **once**, which is the case most likely to fall short.
2. Does `maxSetsPerMuscle: 9` interact badly with low frequency? If a muscle is trained once a week
   and capped at 9 sets in that session, the weekly target of up to 17 is **unreachable** — the user
   would be shown a target they cannot hit by following the app's own generated workouts. Verify
   whether that is true. If it is, that is a genuine defect, not a tuning preference.
3. Does the app warn the user, or adjust targets, when their chosen split and days-per-week make the
   weekly target unreachable? Silence here is the real failure mode: the Targets screen would show
   perpetual under-completion with no explanation.

Question 2 is the highest-value one. Answer it first, with the arithmetic shown.

## Goal
Answer all three questions with evidence from the code, and fix anything question 2 or 3 exposes.
Prefer making the mismatch VISIBLE to the user (or reconciling target with achievable volume) over
silently changing the numbers.

## Acceptance criteria
- The split x frequency matrix from question 1, recorded in `PROGRESS.md`.
- Explicit arithmetic for question 2 showing whether the weekly target is reachable at each
  frequency, per split.
- If a defect is confirmed: a test that FAILS against current `main` (write it first, watch it
  fail), then the fix.
- Any config change is config-only, with the spec updated in the same change.
- Full suite green.

## Required gate
```
npm --prefix app run test -- targets.test.ts generator.test.ts --run
```

## On success
Commit as `Evidence: reconcile weekly volume targets with achievable frequency` (or a `Docs:` commit
if the review finds nothing) and append a dated entry to `PROGRESS.md`.

---
2026-08-14T18:58:28Z | completed by codex-a @ 3836a5e28
