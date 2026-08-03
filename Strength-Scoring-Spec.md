# Strength Scoring & Est-1RM — Specification

*The last of the three "intelligence" engines. Fitbod's strength scores ("mSTRENGTH") are proprietary; this is our own transparent design. It produces three things the Body tab and the generator need:*

1. **Estimated 1-rep-max (est-1RM)** per exercise — the base unit of strength.
2. **Muscle strength score** — a per-muscle-group number that rolls up exercise 1RMs.
3. **Overall strength score** — a single headline number.

All three are **time-series** (one point per active day) so the Body tab can chart trends, show personal records, and averages. Everything is derived from logged working sets — fully rebuildable.

---

## 1. Estimated 1-rep-max (est-1RM)

The foundation. For any working set with reps and weight, estimate the one-rep max.

**Formula — Epley (with a low-rep guard):**
```
est_1rm = weight × (1 + reps / 30)
```
- For `reps = 1`, est_1rm = weight (correct).
- Epley is simple, widely used, and accurate in the 1–10 rep range. Above ~12 reps it drifts, so **cap the rep count used to ~12** (sets above that estimate 1RM from reps=12; they're endurance work, not max-strength signal).
- Apply per **working set** (warm-ups excluded). `weight` includes the `multiplier` and any added weight.
- Partial reps remain visible source detail but do not increase the full-rep count used by Epley,
  est-1RM, PR detection, or strength trends.
- **Bodyweight exercises:** use the bodyweight proxy load from the recovery spec (bodyweight_fraction × user_bodyweight) as `weight`, so pull-ups/push-ups still produce a strength signal. Pure rep-only sets with no load model are excluded.

**Per-exercise current est-1RM** = the best (max) est_1rm from that exercise's recent working sets (e.g. trailing 4–6 weeks), so a single fluke isn't permanent but a real PR registers immediately.

**Exercise-history rep-max projections:** the exercise history surface reports the best estimated 1RM plus projected 3RM and 10RM loads when valid working-set history exists. The 3RM and 10RM values invert the same Epley relation from that best estimated 1RM:
```
projected_load = best_est_1rm / (1 + target_reps / 30)
```
The target rep counts are 3 and 10. These are presentation-only derived values; they do not add a persisted source field or record.

> Alternative formula (Brzycki) is interchangeable; keep the choice in config so it can be swapped/compared. Epley is the default.

---

## 2. Muscle strength score

Roll each muscle group's exercises up into one number.

**Step 1 — pick the muscle's representative lifts.** For muscle `m`, take exercises where `m` is a **primary** mover and the user has recent history. Weight each exercise's contribution by involvement and recency.

**Step 2 — normalize across exercises.** Raw 1RMs aren't comparable (a deadlift 1RM dwarfs a curl 1RM). Convert each to a **relative strength index** so they combine fairly:
```
exercise_index = est_1rm(exercise) / bodyweight        (strength-to-bodyweight ratio)
```
Optionally scale by standard strength-ratio references per lift so "intermediate bench" and "intermediate squat" land on a similar 0–100ish band. (Reference ratios live in config; start simple with bodyweight normalization and refine later.)

**Step 3 — aggregate.** The muscle score is the involvement-weighted average of its exercises' indices, mapped to a friendly scale (e.g. ×100):
```
muscle_score(m) = scale × Σ (exercise_index × involvement × recency) / Σ (involvement × recency)
```
- `involvement` = 1.0 primary (secondary lifts can contribute at 0.5 if desired).
- `recency` = decay weight so stale lifts fade (e.g. same exponential idea as recovery, but over weeks).

This mirrors the reference screens: per-muscle scores (Chest 94, Shoulders 81…) that aggregate into push/pull/leg groupings.

---

## 3. Overall strength score

```
overall = Σ (muscle_score(m) × region_weight(m)) / Σ region_weight(m)
```
- `region_weight` lets big movers (legs, back, chest) count more than small ones (forearms, calves), so the headline number reflects meaningful strength. Weights in config.
- Maps to a single 0–100ish figure like the "Overall Strength 90" screen.

---

## 4. Time-series, PRs, and averages

**Time-series:** recompute scores **as of each day the user trained**, storing one `StrengthScore` row per scope (exercise / muscle / overall) per active day. This produces the Body-tab charts (Week / Month / 6 Months / Year) and "your average" directly.

**Personal records:** on logging a set, compare its est_1rm to the exercise's prior best.
- If it exceeds the prior best → flag `ExerciseSet.is_pr = true` and surface the trophy/record indicator (seen in the workout summary).
- Track PR types the UI shows: max est-1RM, max reps at a weight, max weight. Each is a simple per-exercise running max.

**Averages:** "Your Average" = mean of the score series over the selected timeframe; "Personal Record" = series max. Both are trivial queries over `StrengthScore`.

---

## 5. How it feeds the generator (closing the loop)

The generator's Stage 5 (weight prescription) needs a starting weight for exercises with **no history**:
- Take a **related lift** the user *has* done (same muscle + similar pattern/mechanic), read its est-1RM, and estimate the new exercise's working weight via reference strength ratios, then back-calculate from the target rep range:
  ```
  target_weight ≈ est_1rm_estimate / (1 + target_reps/30)
  ```
- First prescription is deliberately conservative (e.g. 85–90% of estimate) to gather a real data point safely.

This is why strength scoring is specced alongside the generator — they share the est-1RM unit and its transparent rep-max projections.

---

## 6. Worked example

User benches 80 kg × 5 (working set), bodyweight 85 kg.
```
est_1rm = 80 × (1 + 5/30) = 80 × 1.167 = 93.3 kg
exercise_index = 93.3 / 85 = 1.10  → bench strength-to-bw ratio
```
If this beats their prior bench est-1RM (say 90 kg) → `is_pr = true`, record surfaced.

Chest muscle score blends bench (primary, index 1.10), incline press (primary), dips, etc., recency-weighted, ×100 → e.g. a Chest score in the low 90s — matching the kind of number on the reference Body screen. Overall blends all 14 muscles by region weight into a single ~90.

---

## 7. Parameters to tune (one config)
- 1RM formula choice (Epley default / Brzycki) and the rep cap (~12)
- recency decay (weeks) for both representative lifts and series
- per-lift reference strength ratios (optional normalization)
- region weights for the overall score
- score scale factor and trailing-window length
- secondary-muscle contribution to muscle scores (on/off, weight)

---

## 8. What's now fully specified
With this, all three intelligence engines are designed:
- **Recovery model** → body map + generator emphasis.
- **Workout generator** → builds sessions.
- **Strength scoring / est-1RM** → Body-tab analytics, PRs, and generator weight seeding.

Together with the **feature inventory, MVP roadmap, dataset profile, and data model**, the planning phase is essentially complete.

## Suggested next step
Consolidate everything into a single **Technical Design Document** — one file that stitches the inventory, roadmap, schema, and the three engine specs into a coherent spec a developer (or Claude Code on a Mac) can build from. I can assemble that next.
