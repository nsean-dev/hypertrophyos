# Recovery Model — Specification

*An original, transparent muscle-recovery model for the open-source app. Fitbod's recovery algorithm is proprietary; this is our own design, grounded in standard training-science concepts (volume load, muscle involvement, and exponential recovery). It must be documented and tunable — never a black box.*

**What it produces:** a `recovered_pct` (0–100%) for each of the 14 muscle groups at any moment in time. This single output drives the **body map** (color per muscle) and feeds the **workout generator** (prefer recovered muscles, avoid fatigued ones).

---

## 1. Core idea

Each working set you log deposits **fatigue** into the muscles it works (more into primary movers, less into secondaries). Fatigue then **decays exponentially** over time as the muscle recovers. A muscle's `recovered_pct` is just how much of its accumulated fatigue has decayed away, scaled against a personal capacity.

Three inputs decide how much fatigue a set deposits:
1. **How much work** — the set's parent and any drop/myo child-bout volume load (full reps plus
   half-credit partial reps × weight).
2. **How involved the muscle was** — primary (full) vs secondary (half).
3. **How long ago** — older fatigue has already partly decayed.

---

## 2. Inputs (all available in the schema)

| Input | Source | Role |
|---|---|---|
| Working sets (last ~10 days) | `ExerciseSet` where `is_warmup = false`, plus any valid `SetSegment` children | the fatigue events |
| Effective load per set | parent load plus `Σ (segment full reps + segment partial reps × 0.5) × segment weight_kg × parent multiplier` | work magnitude for load-based fatigue |
| Muscle involvement | `ExerciseMuscle.weight` (1.0 primary / 0.5 secondary) | distributes work to muscles |
| Time since set | `now − logged_at` | drives decay |
| Per-muscle recovery rate | model parameter (table below) | how fast a muscle bounces back |
| Per-muscle capacity | derived from user's recent training | normalizes fatigue to 0–1 |

Warm-up sets are excluded. Bodyweight exercises (weight = 0) use a **bodyweight proxy load** so they still generate fatigue (see §6).

---

## 3. The formula

### Fatigue from a single set, for one muscle
```
set_fatigue(m) = effective_load × involvement(m) × decay(Δt, m)
```
where the exponential decay term is:
```
decay(Δt, m) = exp( −ln(2) × Δt / half_life(m) )
```
- `Δt` = hours since the set was logged.
- `half_life(m)` = hours for that muscle's fatigue to halve (table in §5).
- At `Δt = 0`, `decay = 1` (full fatigue); at `Δt = half_life`, `decay = 0.5`; and so on.

For a rep-based working set, `effective_load` uses `effective_rep_credit × weight_kg ×
multiplier`, where `effective_rep_credit = full_reps + (partial_reps × 0.5)`. This fixed half-rep
credit applies to volume and recovery only; partial reps do not increase full-rep counts or enter
strength, PR, target-progress, or progression calculations.

For `drop`/`myo` parents, compute that load once for the parent top/activation bout and once for
each valid `SetSegment`, using the parent multiplier and exercise/bodyweight proxy, then sum the
results before muscle involvement and decay are applied. Child bouts inherit the parent analytics
scope but never become extra weekly working sets.

### Total current fatigue for a muscle
Sum the decayed contribution of every recent working set that touches it:
```
fatigue(m) = Σ_sets  effective_load × involvement(m) × decay(Δt, m)
```

### Convert to a 0–1 fatigue ratio, then to recovered %
Raw fatigue is in load units, so normalize against the muscle's **capacity** (its typical fresh-to-worked load — see §4):
```
fatigue_ratio(m) = min(1, fatigue(m) / capacity(m))
recovered_pct(m) = 100 × (1 − fatigue_ratio(m))
```

`recovered_pct = 100` → fresh (neutral on the body map). `recovered_pct ≈ 0` → fully fatigued (red on the body map).

---

## 4. Capacity (the normalizer)

Capacity answers "how much work *for this person* counts as fully fatiguing this muscle?" Without it, a strong lifter and a beginner would read the same color for very different efforts.

**Definition (rolling, personalized):**
```
capacity(m) = k × mean(qualifying workout-session load for muscle m over the trailing 4–6 weeks)
```
- A session is identified by its owning `Workout.id` through `WorkoutExercise.workout_id`, not by its
  local calendar date. Separate workouts on one day remain separate observations, and a workout
  spanning midnight remains one observation.
- For each session, sum eligible bout load multiplied by each muscle's involvement weight. To keep
  incidental exposure from shrinking the denominator, a session qualifies only when its load for
  that muscle is at least `capacitySessionFloorFraction` (currently `0.3`) of that muscle's largest
  session load in the window.
- Personalize only after at least two qualifying workout sessions. Until then, use the
  **experience-level default** for the user's beginner/intermediate/advanced setting.
- `k` is currently `1.5` (tunable): a single hard session should push a muscle most of the way to
  fatigued, but a genuinely huge session can still max it out.
- The current rolling window is 42 days and its capacity is recomputed whenever recovery is derived;
  it is not a stored weekly snapshot. The long window smooths ordinary changes, while a new
  qualifying session can affect capacity immediately.
- If a set's `WorkoutExercise` cannot be associated with its owning workout, its fatigue still
  contributes to the numerator, but it is not evidence for personalized capacity.

---

## 5. Per-muscle recovery rates (half-lives)

Larger muscles and heavy compound movers recover slower; small muscles recover faster. Starting values (hours), to be tuned with real data:

| Muscle group | Half-life (h) | Full-ish recovery* |
|---|---|---|
| Quadriceps | 48 | ~3 days |
| Hamstrings | 48 | ~3 days |
| Glutes | 48 | ~3 days |
| Lower Back | 60 | ~3.5 days |
| Chest | 40 | ~2.5 days |
| Upper Back | 40 | ~2.5 days |
| Shoulders | 36 | ~2 days |
| Triceps | 30 | ~2 days |
| Biceps | 30 | ~2 days |
| Traps | 36 | ~2 days |
| Calves | 24 | ~1.5 days |
| Forearms | 24 | ~1.5 days |
| Abdominals | 24 | ~1.5 days |
| Hips / Adductors | 36 | ~2 days |

\*"Full-ish" ≈ when fatigue has decayed to ~10–15% (about 3 half-lives).

These are deliberately conservative and centralized in one config table so they can be tuned without touching logic.

---

## 6. Edge cases & rules

- **Bodyweight exercises** (`weight_kg = 0`): substitute a proxy load = `bodyweight_fraction × user_bodyweight × effective_rep_credit`, where `bodyweight_fraction` is a per-exercise estimate (e.g. push-up ≈ 0.65). Default to a mid value if unknown.
- **Cardio / timed sets** (`duration_s`/`distance_m`, no reps×weight): out of scope for muscle fatigue in v1; they don't deposit strength fatigue. Revisit if cardio recovery is wanted later.
- **Partial reps:** each recorded partial contributes a fixed 0.5 load-rep credit when the set also
  has positive full reps. The shared rule is deliberately conservative and centralized so it can be
  tuned later without changing logged source rows.
- **Source rows without secondary muscles** (272 exercises): normalization adds conservative, app-authored secondary links for 199 rows; the other 73 were reviewed and remain primary-only because an assisting muscle could not be assigned confidently. Only normalized links contribute fatigue, so ambiguous rows may still under-count assisting work rather than inventing it.
- **Future-dated rows:** ignore sets with `logged_at > now`; they are not yet elapsed fatigue events and must not alter current fatigue, capacity, or `last_trained_at`.
- **Lookback window:** only sum sets from the last ~10 days; older sets have decayed to negligible fatigue, so ignoring them is safe and cheap.
- **Recompute trigger:** recompute on app open, after logging a set, and on a timer while the app is open (decay is continuous in time).

---

## 7. Worked example

User logs a chest session, then we read recovery 24h later.

**Session (working sets):**
- Bench press 3×8 @ 80 kg → effective load per set = 8 × 80 = 640; chest is **primary** (involvement 1.0), triceps & shoulders **secondary** (0.5).
- 3 sets → chest receives 3 × 640 × 1.0 = **1920** load-units (before decay).

**24h later**, chest half-life = 40h:
```
decay = exp(−0.693 × 24 / 40) = exp(−0.416) = 0.660
fatigue(chest) = 1920 × 0.660 = 1267
```
Suppose chest capacity (from history) = 2000:
```
fatigue_ratio = min(1, 1267 / 2000) = 0.633
recovered_pct(chest) = 100 × (1 − 0.633) = 37%   → still fairly fatigued (orange/red)
```
Triceps got 3 × 640 × 0.5 = 960 raw; with triceps half-life 30h:
```
decay = exp(−0.693 × 24 / 30) = 0.574
fatigue(triceps) = 960 × 0.574 = 551
```
With triceps capacity 1200 → ratio 0.46 → **recovered ≈ 54%** (recovering, lighter color).

**Generator reading this:** chest at 37% recovered → don't program heavy chest today; triceps at 54% → light/optional; legs untouched at ~100% → good candidate. Exactly the behavior the app should show.

---

## 8. Parameters to tune (all in one config)
- `half_life(m)` per muscle (§5)
- capacity multiplier `k` and the rolling window length (§4)
- experience-level capacity defaults
- Defensive fallback values for incomplete per-muscle/experience maps (36-hour half-life, 1,500 load-unit capacity, and 1.0 experience multiplier); keep these in `RECOVERY_CONFIG` alongside the complete canonical maps.
- bodyweight load fractions per exercise
- lookback window length
- partial-rep load credit (currently 0.5 per recorded partial)
- Fresh-muscle display cutoff (inclusive recovered %, initially 90; presentation only, does not alter the recovery calculation)

Keeping every magic number in a single config table means the model can be calibrated against real logged data later without rewriting logic.

---

## 9. How this plugs in
- **Body map (Body tab):** color each muscle by `recovered_pct`.
- **Generator (Phase 2):** score candidate muscles by `recovered_pct`; bias selection toward fresh muscles and away from fatigued ones, respecting the chosen split.
- **"Fresh muscle groups" stat & "days since last workout":** count recovery states at or above the configured fresh-muscle display cutoff (inclusive) and read `Workout.completed_at`; the cutoff does not change the recovery calculation.

## Suggested next step
With recovery defined, the **workout generator** is the natural follow-on — it consumes recovery + plan config + the exercise DB to actually build a session. I can spec its selection algorithm (split handling, muscle prioritization, set/rep prescription, variability) next.
