# Strength Scoring & Est-1RM — Specification

*The last of the three "intelligence" engines. This is our own transparent design. It produces three things the Body tab and the generator need:*

1. **Estimated 1-rep-max (est-1RM)** per exercise — the base unit of strength.
2. **Muscle strength score** — a per-muscle-group number that rolls up exercise 1RMs.
3. **Overall strength score** — a single headline number.

All three are **time-series** (one point per active day) so the Body tab can chart trends, show personal records, and averages. Everything is derived from logged working sets — fully rebuildable.

---

## 1. Estimated 1-rep-max (est-1RM)

The foundation. For any working set with reps and weight, estimate the one-rep max.

**Estimator selector — `STRENGTH_CONFIG.estimator`:** `epley` (default) or `brzycki`.

Epley:
```
est_1rm = weight × (1 + reps / 30)
```
- Brzycki:
```
est_1rm = weight × 36 / (37 − reps)
```
- For either estimator, `reps = 1` returns the lifted weight exactly. Epley is widely used for lower-rep strength work; estimates drift at high rep counts, so its cap is 12. The Brzycki cap is 9. Both caps are stored in `STRENGTH_CONFIG.repCapByEstimator`; repetitions above the selected cap use that cap rather than treating endurance work as an ever-rising max-strength signal.
- Brzycki's original article describes the relation for reps-to-fatigue below 10 and cautions that accuracy declines around and above 10; this implementation therefore caps its 1RM input at 9. See [Brzycki (1993)](https://doi.org/10.1080/07303084.1993.10606684). The Exercise History 10RM remains an inverse projection under the selected formula, not a directly validated Brzycki 1RM input.
- Apply per **working set** (warm-ups excluded). Rows marked with `isWarmup` or `setType: warmup` are excluded; timed/activity rows (`setType: timed` or legacy rows with a positive `durationS`) are also excluded, even if stale reps/load fields are present. `weight` includes the `multiplier` and any added weight.
- Partial reps remain visible source detail but do not increase the full-rep count used by either estimator,
  est-1RM, PR detection, or strength trends.
- For a grouped `drop`/`myo` record, only the parent top/activation `ExerciseSet` is eligible.
  `SetSegment` children are fatigued follow-on bouts: they add volume and recovery fatigue but do
  not create independent est-1RM candidates, PRs, progression performances, or strength points.
- **Bodyweight exercises:** use the bodyweight proxy load from the recovery spec (bodyweight_fraction × user_bodyweight) as `weight`, so pull-ups/push-ups still produce a strength signal. Pure rep-only sets with no load model are excluded.

**Per-exercise current est-1RM** = the best (max) est_1rm from that exercise's recent working sets (e.g. trailing 4–6 weeks), so a single fluke isn't permanent but a real PR registers immediately.

**Exercise-history rep-max projections:** the exercise history surface reports the best estimated 1RM plus projected 3RM and 10RM loads when valid working-set history exists. The 3RM and 10RM values invert the same selected estimator from that best estimated 1RM:
```
Epley:   projected_load = best_est_1rm / (1 + target_reps / 30)
Brzycki: projected_load = best_est_1rm × (37 − target_reps) / 36
```
The target rep counts are 3 and 10. These are presentation-only derived values; they do not add a persisted source field or record. The same estimator choice also governs PRs, strength scores, reports, max-effort checks, and related-lift generator seeding. Inverse calculations use the requested target reps rather than the observed-set cap; Brzycki projections above 9 reps are mathematical extrapolations beyond its recommended input range. Invalid/non-positive results are rejected.

---

## 2. Muscle strength score

Roll each muscle group's exercises up into one number.

**Step 1 — pick the muscle's representative lifts.** The audit table names a
primary lift candidate for each muscle so the ratio has a concrete movement
to describe. In the current implementation, aggregation includes every
recent exercise with a normalized link to `m`: primary links contribute 1.0
and secondary links contribute 0.5. The named primary lift is therefore a
calibration proxy, not an exclusion rule for secondary exercises.

**Step 2 — normalize across exercises.** Raw 1RMs aren't comparable (a deadlift 1RM dwarfs a curl 1RM). Convert each to a **relative strength index** so they combine fairly:
```
exercise_index = est_1rm(exercise) / bodyweight        (strength-to-bodyweight ratio)
```
The current implementation scales the index with the per-muscle proxy in §2.1
so different load magnitudes land on a comparable 0–100ish band. These are
config values, not published strength standards; the audit records that
limitation rather than implying an intermediate classification.

**Step 3 — aggregate.** The muscle score is the involvement-weighted average of its exercises' indices, mapped to a friendly scale (e.g. ×100):
```
muscle_score(m) = scale × Σ (exercise_index × involvement × recency) / Σ (involvement × recency)
```
- `involvement` = 1.0 primary and 0.5 secondary in the current normalized content contract.
- `recency` = decay weight so stale lifts fade (e.g. same exponential idea as recovery, but over weeks).

This mirrors the reference screens: per-muscle scores (Chest 94, Shoulders 81…) that aggregate into push/pull/leg groupings.

---

### 2.1 Current reference-ratio audit

The implementation stores one `refRatio` per canonical muscle group, not one
independently calibrated ratio per exercise. The ratio is dimensionless:

```
exercise_index = est_1rm_kg / bodyweight_kg
score = min(scoreCap, round(scoreAnchor × exercise_index / refRatio[muscle]))
```

If a custom config omits a muscle's ratio, the engine uses the defensive
`STRENGTH_CONFIG.fallbackRefRatio`; this does not change the complete default
per-muscle table above.

With the current `scoreAnchor = 90`, a representative lift exactly at its
group's `refRatio` reads 90 before the cap. The engine then aggregates all
normalized exercise-muscle links, so a group's value is a proxy for the
weighted average of the user's logged primary and secondary exercises; it is
not a claim that every exercise in the group shares the same strength
standard.

The audit below uses the bundled `app/src/data/exercises.json` primary-muscle
labels after the project's canonical mapping. A “lift-like primary candidate”
means a row in the `strength`, `powerlifting`, `olympic weightlifting`, or
`strongman` category; stretching, mobility, and cardio rows were not treated
as representative strength lifts. The app's normalization backfills
secondary links but does not add new primary links.

No public strength-standard source is currently cited for these values. The
chest value has an internal derivation from the worked example in §6; the
other values remain explicitly provisional. **No value changed in this audit.**

| Muscle ID | Canonical group | `refRatio` | Representative primary lift intended by this proxy | Bundled-catalogue check | Basis and verdict |
|---:|---|---:|---|---|---|
| 1 | Chest | 1.10 | Barbell Bench Press - Medium Grip | Present; `strength`, primary `chest` | **Derived from the §6 worked example**, where 80 kg × 5 at 85 kg bodyweight gives 1.098, rounded to 1.10. This is not an external standard. **Verdict: leave unchanged; internally calibrated only.** |
| 2 | Shoulders | 0.65 | Standing Military Press | Present; `strength`, primary `shoulders` | **Provisional, not yet sourced.** A primary overhead-press candidate exists, but no public standard or derivation supports 0.65. **Verdict: leave unchanged pending a source.** |
| 3 | Triceps | 0.55 | Triceps Pushdown | Present; `strength`, primary `triceps` | **Provisional, not yet sourced.** This is an isolation proxy, not a cited bodyweight standard. **Verdict: leave unchanged pending a source or per-lift model.** |
| 4 | Upper Back | 1.10 | Bent Over Barbell Row | Present; `strength`, primary `middle back` → Upper Back | **Provisional, not yet sourced.** A row candidate exists, but 1.10 is not derived from a published row standard. **Verdict: leave unchanged pending a source.** |
| 5 | Lower Back | 1.60 | Barbell Deadlift | Present; `strength`, primary `lower back` | **Provisional, not yet sourced.** A deadlift candidate exists; 1.60 is not validated as an intermediate deadlift ratio. **Verdict: leave unchanged pending a source.** |
| 6 | Traps | 1.10 | Barbell Shrug | Present; `strength`, primary `traps` | **Provisional, not yet sourced.** The value is not justified by a shrug standard; the expected difference between shrug loads and bench loads is an open calibration question. **Verdict: leave unchanged; do not describe as validated.** |
| 7 | Biceps | 0.45 | Barbell Curl | Present; `strength`, primary `biceps` | **Provisional, not yet sourced.** A curl candidate exists, but 0.45 has no cited public basis. **Verdict: leave unchanged pending a source.** |
| 8 | Forearms | 0.45 | Farmer's Walk is the closest loaded candidate; wrist-curl rows also exist | Present; `strongman`, primary `forearms`; multiple wrist-curl candidates | **Provisional, not yet sourced, with no single selected standard lift.** A candidate exists, but loaded carries and wrist curls do not provide one obvious comparable bodyweight-ratio anchor. **Verdict: leave unchanged, but treat the value as unvalidated rather than as a real forearm standard.** |
| 9 | Quadriceps | 1.60 | Barbell Squat | Present; `strength`, primary `quadriceps` | **Provisional, not yet sourced.** A squat candidate exists; 1.60 is not tied to a cited squat standard. **Verdict: leave unchanged pending a source.** |
| 10 | Hamstrings | 1.10 | No single lift: Romanian Deadlift and Lying Leg Curls are both primary candidates; Seated/Standing Leg Curl, Glute Ham Raise, Good Morning, and stiff-legged deadlift rows also exist | Present; multiple `strength`/`powerlifting`/`olympic weightlifting` primary rows | **Provisional, not yet sourced.** The catalogue contains both hinge and curl representatives, so 1.10 cannot honestly be called either a leg-curl anchor or an RDL anchor. The current per-muscle implementation also combines logged exercise links. **Verdict: leave unchanged; a future source should choose a pattern or move to per-lift ratios.** |
| 11 | Glutes | 1.60 | Barbell Hip Thrust | Present; `powerlifting`, primary `glutes` | **Provisional, not yet sourced.** Hip thrust is a real primary candidate, but equality with the squat value is not a derivation and may not represent a hip-thrust standard. **Verdict: leave unchanged; do not describe as validated.** |
| 12 | Calves | 1.60 | Standing Barbell Calf Raise | Present; `strength`, primary `calves` | **Provisional, not yet sourced.** A calf-raise candidate exists, but the identical 1.60 value used for squat/deadlift has no documented basis and may be copied. **Verdict: leave unchanged; do not describe as validated.** |
| 13 | Hips / Adductors | 0.60 | Thigh Adductor | Present; `strength`, primary `adductors` → Hips / Adductors | **Provisional, not yet sourced.** A real primary adductor machine exists, but no public bodyweight-ratio standard has been selected. **Verdict: leave unchanged and explicitly provisional.** |
| 14 | Abdominals | 0.55 | Weighted Crunches (Ab Crunch Machine is another primary candidate) | Present; `strength`, primary `abdominals` | **Provisional, not yet sourced.** A weighted ab exercise exists, but 0.55 has no cited public basis. **Verdict: leave unchanged pending a source.** |

**Catalogue finding.** Every canonical group has at least one lift-like
primary candidate, so this audit found no group whose ratio is impossible to
associate with any primary strength row. That does not make the ratios valid:
Hamstrings has materially different hinge and curl candidates, while Forearms
and Hips / Adductors have candidates without a uniquely defensible
bodyweight-ratio standard. Those are calibration gaps, not missing-content
gaps.

## 3. Overall strength score

```
overall = Σ (muscle_score(m) × region_weight(m)) / Σ region_weight(m)
```
- The denominator includes all 14 canonical muscle groups. A group with no valid recent history has
  a score of 0 and remains in the denominator; this keeps the headline an overall-body score rather
  than an average of only the regions the user has trained.
- `region_weight` lets big movers (legs, back, chest) count more than small ones (forearms, calves), so the headline number reflects meaningful strength. Weights in config.
- A custom config that omits a muscle's region weight uses the defensive
  `STRENGTH_CONFIG.fallbackRegionWeight`; the default table remains complete.
- Maps to a single 0–100ish figure like the "Overall Strength 90" screen.

### 3.1 Current region-weight audit

`regionWeight` is an overall-score influence heuristic, not a strength
standard, hypertrophy claim, or citation-backed physiological ranking. The
weights were retained as product-level choices so major compound regions have
more influence and small/accessory regions have less influence. **No value
changed in this audit, and none of these weights is publicly sourced.** The
basis is stated per entry so a future retune has an explicit decision to
replace.

| Muscle ID | Canonical group | `regionWeight` | Basis and verdict |
|---:|---|---:|---|
| 1 | Chest | 1.0 | **Provisional product heuristic:** baseline influence for a major push region. **Verdict: leave unchanged; not externally sourced.** |
| 2 | Shoulders | 0.8 | **Provisional product heuristic:** substantial push influence, below the chest baseline. **Verdict: leave unchanged; not externally sourced.** |
| 3 | Triceps | 0.5 | **Provisional product heuristic:** smaller direct/secondary push contribution. **Verdict: leave unchanged; not externally sourced.** |
| 4 | Upper Back | 1.0 | **Provisional product heuristic:** baseline influence for a major pull region. **Verdict: leave unchanged; not externally sourced.** |
| 5 | Lower Back | 0.8 | **Provisional product heuristic:** meaningful hinge-region influence without letting one region dominate. **Verdict: leave unchanged; not externally sourced.** |
| 6 | Traps | 0.5 | **Provisional product heuristic:** supporting upper-back influence. **Verdict: leave unchanged; not externally sourced.** |
| 7 | Biceps | 0.5 | **Provisional product heuristic:** smaller direct pull contribution. **Verdict: leave unchanged; not externally sourced.** |
| 8 | Forearms | 0.3 | **Provisional product heuristic:** small/accessory and measurement-ambiguous contribution. **Verdict: leave unchanged; not externally sourced.** |
| 9 | Quadriceps | 1.2 | **Provisional product heuristic:** slight extra lower-body compound influence. **Verdict: leave unchanged; not externally sourced.** |
| 10 | Hamstrings | 1.0 | **Provisional product heuristic:** baseline influence for a major lower-body region. **Verdict: leave unchanged; not externally sourced.** |
| 11 | Glutes | 1.0 | **Provisional product heuristic:** baseline influence for a major lower-body region. **Verdict: leave unchanged; not externally sourced.** |
| 12 | Calves | 0.5 | **Provisional product heuristic:** smaller lower-leg contribution. **Verdict: leave unchanged; not externally sourced.** |
| 13 | Hips / Adductors | 0.5 | **Provisional product heuristic:** smaller/accessory lower-body contribution. **Verdict: leave unchanged; not externally sourced.** |
| 14 | Abdominals | 0.5 | **Provisional product heuristic:** core/accessory contribution. **Verdict: leave unchanged; not externally sourced.** |

---

## 4. Time-series, PRs, and averages

**Time-series:** compute scores **as of each day the user trained**, one point per scope (exercise / muscle / overall) per active day (`computeStrengthSeries`, `computeMuscleScoreSeries`, `computeExercise1RMSeries`). The series is derived when a chart asks for it; no `StrengthScore` rows are stored. This produces the Body-tab charts (Week / Month / 6 Months / Year) and "your average" directly. If a caller omits its selected chart timeframe, the engine uses `STRENGTH_CONFIG.defaultSeriesWindowWeeks` (16 weeks); callers may override it.

**Personal records:** a working set is a PR when its est-1RM exceeds that exercise's prior running best (`findPRSetIds`). PRs are derived on demand from the logged sets and never stored, so there is no `ExerciseSet.is_pr` flag to go stale when a set is edited or deleted. Recent-PR widgets and the workout report both read this derivation, respecting the same as-of boundary so a later set cannot relabel an earlier one.
- The implemented PR type is max est-1RM. Max reps at a weight and max weight are not tracked today; add them as further pure derivations if the UI needs them.

**Averages:** "Your Average" = mean of the score series over the selected timeframe; "Personal Record" = series max. Both are computed from the derived series.

On the Body tab, each muscle score row is a link to that muscle's trend detail and has a minimum
44px touch height on phones. Trend timeframe controls provide at least 44px-wide targets on
touchscreens, and their heading can wrap to keep the full range selector inside narrow cards.

---

## 5. How it feeds the generator (closing the loop)

The generator's Stage 5 (weight prescription) needs a starting weight for exercises with **no history**:
- Take a **related lift** the user *has* done (same muscle + similar pattern/mechanic), read its est-1RM, scale it by the reference-strength ratio and conservative factor, then invert the configured estimator at the target rep range:
  ```
  Epley:   target_weight ≈ est_1rm_estimate / (1 + target_reps/30)
  Brzycki: target_weight ≈ est_1rm_estimate × (37 - target_reps) / 36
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
If this beats their prior bench est-1RM (say 90 kg), the derivation marks it as a PR and the record is surfaced; nothing is written to the set.

Chest muscle score blends bench (primary, index 1.10), incline press (primary), dips, etc., recency-weighted, ×100 → e.g. a Chest score in the low 90s — matching the kind of number on the reference Body screen. Overall blends all 14 muscles by region weight into a single ~90.

---

## 7. Parameters to tune (one config)
- 1RM formula choice (`STRENGTH_CONFIG.estimator`, Epley default) and per-estimator rep caps (`repCapByEstimator`: Epley 12, Brzycki 9)
- recency window and half-life for representative lifts and series (`recencyWindowDays`, `recencyHalfLifeDays`), plus the default series chart window (`defaultSeriesWindowWeeks`; callers may override it)
- per-muscle reference-ratio proxies (currently one proxy per canonical group; see §2.1)
- region weights for the overall score (currently provisional product heuristics; see §3.1)
- defensive missing-entry defaults for custom configs (`fallbackRefRatio: 1`, `fallbackRegionWeight: 0.5`)
- score scale factor and trailing-window length
- Muscle contributions use the normalized canonical links: primary 1.0 and secondary 0.5. This is
  fixed by the taxonomy contract, not a strength-engine tuning parameter.

---

## 8. What's now fully specified
With this, all three intelligence engines are designed:
- **Recovery model** → body map + generator emphasis.
- **Workout generator** → builds sessions.
- **Strength scoring / est-1RM** → Body-tab analytics, PRs, and generator weight seeding.

Together with the **feature inventory, MVP roadmap, dataset profile, and data model**, the planning phase is essentially complete.

## Suggested next step
Consolidate everything into a single **Technical Design Document** — one file that stitches the inventory, roadmap, schema, and the three engine specs into a coherent spec a developer (or Claude Code on a Mac) can build from. I can assemble that next.
