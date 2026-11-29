# Workout Generator — Specification

*An original algorithm for building a single workout session. This is our own transparent design. It consumes the **plan config**, the **recovery state** (see `Recovery-Model-Spec.md`), and the **exercise DB** (`exercises.json` → schema), and outputs an ordered `Workout` with `WorkoutExercise` slots and prescribed sets/reps/weight.*

**Inputs → Output**
```
PlanConfig + GymProfile equipment + MuscleRecoveryState + Exercise DB + recent history + ExerciseFeedback
            │
            ▼
   ordered Workout (focus exercise, supersets, warm-ups, set/rep/weight targets)
```

---

## Pipeline overview

```
1. Decide today's muscle emphasis      (split + recovery)
2. Compute a target-set budget          (duration → total working sets)
3. Allocate sets across muscles         (emphasis × recovery × weekly targets)
4. Select exercises per muscle          (equipment, variability, level, feedback, dedup)
5. Prescribe sets/reps/weight           (goal + history + progressive overload)
6. Add warm-up prescriptions, order, group supersets (format toggles)
7. Assemble & return                     (focus exercise, rest times)
```

Each stage is a pure function of its inputs — easy to test in isolation.

### History time boundary

History is evaluated as of the generator's `now` value. Any logged set with `loggedAt > now`
is ignored before history is used for recovery, strength, weekly-target context, recent-exercise
variability, last-weight fallback, or detailed progression. This keeps imported or clock-skewed
future rows from changing a workout recommendation before that time has actually arrived.

Recent-exercise variability uses the rolling `recentExerciseWindowDays` in `GENERATOR_CONFIG`
(14 days by default). Any non-warmup `ExerciseSet` in that inclusive window counts, regardless of
load, so bodyweight and timed work establish familiarity too. Warm-up-only, older, and future rows
do not count at the generator's current `now`. Replacement ranking retains finite future timestamps
from its live history read and reevaluates them at picker render time; they can influence a choice
only once their timestamp has arrived.
The database history fetch must cover the maximum of the configured recovery, strength-recency, and
generator-variability windows so tuning one window cannot silently truncate another input.

---

## Stage 1 — Today's muscle emphasis

The normal Generate Workout entry point chooses candidates from the training split. The
**Pick Muscles** entry point supplies an explicit, non-empty list of canonical muscle-group
ids instead; this bypasses split-day selection while preserving every later generator stage.
The picker does not persist a new plan or alter weekly targets. It creates one generated
session named from the selected muscles (for example, `Chest + Triceps Workout`).
Picker chips show each canonical muscle's recovery percentage when available; long muscle labels
wrap beside the percentage on narrow phones.

Workout Home may also supply transient controls for a Pick Muscles session: a positive
10–180-minute duration, a selected equipment list, or bodyweight-only mode. The generator
applies these values to a copy of `PlanConfig` for that session only, so the saved plan,
active gym profile, weekly targets, and future recommendations remain unchanged. The normal
exercise eligibility, loading inventories, recovery guards, feedback, and progression rules
still apply; the created workout records a reason for each active override.
The persistence boundary rejects an explicit empty or non-canonical muscle selection, an
unsupported duration or equipment label, and contradictory equipment/bodyweight controls before
reading or writing workout state. If recovery and eligibility produce no exercise for any selected
muscle, the request fails without creating an empty workout shell.

The generated-program entry point reuses the same single-session pipeline for an ordered weekly
block. It expands the configured split pattern to `PlanConfig.workoutsPerWeek` days (repeating the
single Full Body day, alternating Upper/Lower, or cycling Push/Pull/Legs, Push/Pull/Hinge/Squat, or
Push/Pull/Legs/Upper/Lower) and snapshots each pure
generator result into a program template. It uses one current recovery/history context for the
block; stored program goal intent is applied before goal-sensitive weekly-target and progression
context is derived. Regeneration rehydrates a non-null stored gym profile's equipment and loading
inventory, rejects a missing stored profile, and uses current inline plan equipment when the stored
profile id is null. No generated workout or logged set is persisted until the user starts a program
day.

Combine the **training split** (what's nominally scheduled) with **recovery** (what's actually ready).

The onboarding and Plan surfaces use the same five supported split options as the pure
generator (`full_body`, `upper_lower`, `push_pull_legs`, `push_pull_hinge_squat`, and
`push_pull_legs_upper_lower`). The hinge day's candidates are Hamstrings, Glutes, Lower Back, and
Abs; the squat day's are Quadriceps, Glutes, Calves, Hips/Adductors, and Abs. Each option must show both its
session pattern and its practical frequency/focus tradeoff so the saved choice is explainable;
the copy is UI guidance only and does not alter the split or recovery math.

- **Split provides the candidate muscle set.** e.g. on a Push/Pull/Legs split, a "Pull" day proposes Upper Back, Lats, Biceps, (rear) Shoulders, Forearms. Full-body proposes all regions.
- **Recovery filters/reweights it.** Each candidate muscle gets an **eligibility weight**:
  ```
  emphasis(m) = recovered_pct(m)/100 × split_priority(m) × target_deficit(m)
  ```
  - `recovered_pct` — from the recovery model; fatigued muscles get downweighted, fresh ones upweighted.
  - `split_priority` — 1.0 for the day's primary muscles, lower for incidental ones.
  - `target_deficit` — how far below the **weekly set target** this muscle is (muscles behind for the week get a boost). Ties the generator to the Targets tab.
- **Hard guard:** if a scheduled muscle is severely fatigued (`recovered_pct < ~35%`), drop or minimize it and optionally suggest swapping the day (mirrors the "Swap Workout" UI).

The default generator keeps split priorities in its single engine config. A day's primary
muscles use `1.0`; incidental candidates use a lower multiplier:

| Day | Primary (`1.0`) | Incidental (`0.75`) | Incidental (`0.5`) |
|---|---|---|---|
| Push | Chest, Shoulders, Triceps | — | — |
| Pull | Upper Back, Biceps | Traps | Forearms, Lower Back |
| Legs / Lower | Quadriceps, Hamstrings, Glutes | Calves, Hips / Adductors | Abdominals |
| Upper | Chest, Shoulders, Triceps, Upper Back, Biceps | Traps | Forearms |
| Full | Chest, Shoulders, Upper Back, Biceps, Quadriceps, Hamstrings, Glutes | — | Abdominals |

Explicit **Pick Muscles** sessions bypass this table and use neutral priority (`1.0`) for
each selected muscle; recovery and weekly-target multipliers still apply.

For a split-generated session, output a ranked list of muscles with emphasis weights. For a
Pick Muscles session, the selected list is the candidate set in the user's canonical display
order; recovery still drops severely fatigued muscles, and weekly-target/focus/deprioritization
weights still affect allocation.

---

## Stage 2 — Set budget from duration

Translate session length into a total number of **working sets** (the thing that actually consumes time).

```
warmup_per_set  = warmup_enabled
                  ? (warmup_rungs_per_exercise / sets_per_exercise) × (warmup_set_s + warmup_rest_s)
                  : 0                                  (e.g. (2/3) × (25s + 45s) ≈ 46.7s)
time_per_set    ≈ avg_set_seconds + rest_seconds + warmup_per_set   (~40s + ~90s + ~47s ≈ 177s)
working_set_budget = floor( (duration_min × 60 × utilization) / time_per_set )
```
- `utilization` ≈ 0.8 (accounts for setup/transitions).
- **Warm-up time is priced into the budget up front, not trimmed afterwards.** Warm-up rungs are
  real minutes; charging each working set its share of them is what keeps the session inside
  `duration`. Before this, the budget counted working sets only and 71 of 72 configurations across
  the experience × duration × day matrix ran over the requested length — the worst,
  intermediate/45min/full-body, at **154%** (69 minutes for a 45-minute request). Pricing them up
  front brings the worst case to 102%.
- A post-hoc trim was implemented and then **rejected**: running after allocation, it necessarily
  fights the allocation, breaking the equal-emphasis guarantee between two Pick Muscles targets and
  collapsing the per-activity budget reservation on short sessions. Prevention beat correction.
- `estimate_session_seconds()` remains the measurement of record (working sets + rest, warm-up
  rungs, and activity slots priced at their reserved rate) and is guarded across the whole matrix
  with a 1.10 tolerance — the slack `utilization` is there to absorb, since the budget cannot know
  the compound/isolation mix before Stage 4 picks exercises.
- `experience` supplies the base rest target. Generated rep-based strength slots then apply the
  centralized movement profile: compounds use `1.25×`, isolation work uses `0.75×`, and unknown
  movement types use `1×`; each result is rounded to the configured 15-second rest granularity.
  Authored template/program/on-demand slots keep their explicit `rest_seconds` prescription.

---

## Stage 3 — Allocate sets across muscles

Distribute the budget proportionally to emphasis, with sane floors/caps.

```
sets(m) = round( working_set_budget × emphasis(m) / Σ emphasis )
```
- **Floor:** a muscle that's included gets ≥ a minimum (e.g. 2–3 sets) or it's dropped entirely (no token 1-set entries).
- If the remaining working-set budget is below that minimum, drop strength muscles entirely instead of emitting an undersized set block; enabled activity reservations can still remain in the workout.
- **Cap:** per-muscle per-session cap (e.g. ≤ ~10 sets) to avoid dumping the whole budget on one fresh muscle.
- **Compound credit:** because compound lifts hit multiple muscles, allocation is reconciled in Stage 4 (a bench press spends chest *and* triceps/shoulder sets), so the budget isn't double-counted.

---

## Stage 4 — Select exercises per muscle

For each muscle needing sets, pick exercises from the DB.

**Filter** the candidate pool:
- `equipment_id ∈ active gym profile` (respect bodyweight-only toggle).
- `category` allowed by config (strength always; stretching/cardio only if enabled).
- `level ≤ experience + 1` (don't hand a beginner expert-only lifts).
- Selected `PlanConfig.limitation_tags` must not match the exercise's explicit movement markers; see `Movement-Limitations-Spec.md`.
- Muscle is `primary` for the exercise (prefer primary movers; secondaries are credited but not selected *for* that muscle).

**Rank** the filtered pool:
- **Compound-first:** prefer `mechanic = compound` early (better time-efficiency, multi-muscle credit), isolation later.
- **Equipment and variability points:** compound preference, equipment tiers, and familiar-versus-novel
  exercise bonuses are soft ranking weights held in the generator's single selection-score config.
  They rank only candidates that already passed the eligibility, recovery, feedback, and deduplication
  rules; they never override those constraints.
- **Staple lifts:** the dataset has no popularity signal, and equal scores used to fall back to
  exercise-id order, which favoured whatever sorted first alphabetically. `lib/stapleExercises.ts`
  is an app-authored list of widely taught lifts covering every canonical muscle;
  membership earns `stapleExerciseBonus` (65, above the compound bonus so a staple curl beats a
  dataset-labelled "compound" drag curl), minus `stapleOrderStep` per list position so the more
  canonical staple wins a tie. Feedback overrides staple status: *recommend less* removes the bonus
  and *recommend more* grants it to any lift. The exercise's reasons gain "A widely used staple lift
  for this muscle." as the lowest-priority line. Staples are never made eligible by this rule.
- **Fitness discipline:** apply the configured `fitness_discipline` movement bonus after the
  compound/equipment/coverage baseline. `general_fitness` is neutral; `bodybuilding` favors
  targeted isolation work; `powerlifting` favors compound work and bench/squat/deadlift
  patterns; `olympic_weightlifting` favors compound work and clean/snatch/jerk patterns. These
  are ranking preferences only: recovery, equipment, experience, feedback, and deduplication
  filters still win, and `goal` continues to control rep ranges.
- **Equipment preference:** optional `equipment_preference` (`free_weights` or `machines`; absent =
  no preference). Candidates in the preferred family (free weights: barbell, dumbbell, EZ bar,
  kettlebells; machines: machine, cable) gain `equipmentPreferenceBonus` (40) and the other family
  loses it; bodyweight, bands, and other gear are neutral. Sized to swap a staple barbell lift for
  its machine counterpart, but it only reorders exercises the plan's equipment already allows.
- **Variability:** `exercise_variability` controls how much we rotate.
  - *Consistent* → favor exercises with a non-warmup set in the recent-exercise window
    (progression continuity).
  - *Varied* → penalize exercises used in that window (novelty), pulling from the deduped pool.
- **Exercise feedback:** use the current `ExerciseFeedback` source record when present.
  - *Recommend more* adds the configured selection bonus.
  - *Recommend less* adds the configured selection penalty but remains eligible as a fallback.
  - *Exclude* is removed when another eligible candidate exists for the muscle; if every candidate
    is excluded, the best excluded candidate is retained so the generated session does not become
    incomplete.
  - A 3-star rating is neutral; ratings above or below 3 adjust the score through one config value.
  - A non-null `ExerciseFeedback.restSeconds` value becomes the default rest target for generated
    strength/activity slots for that exercise; explicit saved-workout, program, or on-demand slot
    prescriptions remain authoritative.
- **Focus exercises:** if enabled, selected `PlanConfig.focus_exercise_ids` receive the configured
  focus-ranking bonus when they are otherwise eligible. The first surviving lift in the configured
  focus-id order is flagged `is_focus` and ordered first, independently of generated compound order.
  If no selected lift survives the existing muscle, recovery,
  equipment, level, feedback, and deduplication filters, fall back to the top eligible compound for
  the day's main muscle.

**Dedup & coverage:** track muscles already satisfied by chosen compounds; stop adding exercises for a muscle once its `sets(m)` is met (counting secondary credit). Avoid two near-identical movements (e.g. two flat barbell presses) unless variability is high and budget allows.

New strength exercises must receive at least the configured minimum working-set block. If the
remaining budget is too small to open another block, deepen an existing strength exercise when its
per-exercise and per-muscle caps allow; otherwise leave the residual unit unused rather than adding
a one-set strength exercise. The single-set activity and timed-interval prescriptions below are
intentional exceptions.

**Activity slots:** when `cardio_enabled` or `stretching_enabled` is on, append at most one
eligible exercise from the corresponding category after the strength selection. Activity candidates
use the same experience/equipment/bodyweight/variability/feedback constraints, reserve one set-
budget unit each, and are created with `target_sets = 1`, null rep/load targets, and no focus or
superset group. The activity logger captures actual duration and metrics; the generator does not
invent a target duration. See `Activity-Logging-Spec.md`.
When `timed_intervals_enabled` is on, convert at most one non-focus strength-family slot in the
selected output into a timed interval rather than appending another exercise. Prefer a body-only
candidate; otherwise use the first eligible non-focus strength slot in generated order. Set
`target_sets` from the centralized generator configuration (default 1), null the rep/load targets,
and set `target_duration_s` from that same configuration. The target is a timer starting point,
not a logged result; the user still records the actual duration through `ExerciseSet.durationS`.
The converted slot is not a superset/circuit member. If no non-focus strength slot exists, leave
the workout unchanged and record a human-readable generation note.
Movement limitations apply to activity candidates as well; if a selected tag removes every
candidate, the activity slot is omitted and the normal no-eligible-candidate note is retained.

---

## Stage 5 — Prescribe sets / reps / weight

Per chosen exercise:

**Reps** — from `goal`:
| Goal | Rep range |
|---|---|
| Strength | 4–6 |
| Build muscle (hypertrophy) | 8–15 |
| Endurance | 15–20 |
| General | 8–15 |

Compounds skew to the lower end of the range, isolations to the higher end.

The hypertrophy band is deliberately wider than the traditional "8–12 zone". Current evidence is
that growth is comparable across a broad load spectrum — roughly 5–30 reps — provided sets are
taken close to failure, with weekly hard-set volume and proximity to failure being the drivers
rather than the rep bracket itself. Effort is already governed by the RIR model in
`Progression-Rules-Spec.md`, so the rep band's job is to bound sensible prescriptions, not to
carry the stimulus. A narrow band also fought real equipment: with coarse dumbbell or plate
increments the nearest loadable weight frequently fell outside 8–12 at a given strength level.
**Strength stays narrow and heavy**, because strength adaptation genuinely is load-dependent.

**Weight** — from history + progressive overload:
- If the user has logged this exercise: start from the **last working weight** and apply progression — if they hit/exceeded target reps last time (the "no more reps" signal in history), bump weight (e.g. +2.5–5% rounded to available increments); if they fell short, hold or reduce.
- Current implementation delegates detailed progression decisions to `Progression-Rules-Spec.md` when the latest exercise session has target sets/reps/weight and logged working sets. If only a last weight is available, the generator keeps the older conservative fixed-step fallback, rounded through the exercise's loading constraints, and explains that fallback (including when loading constraints prevent a higher target). The fallback load must come from a strength-eligible working row (not warm-up or timed, with finite positive reps and weight); weight-only and duration-coded rows are not rep evidence and must not advance the prescription.
- If no history: estimate from a **related lift's est-1RM** (same muscle/pattern) scaled to the rep target, or fall back to a conservative percent-of-bodyweight default by experience level (`bodyweightStrengthFactor`), multiplied by `isolationBodyweightFactor` for isolation lifts and by the lowest `bodyweightLoadScaleByPrimaryMuscle` entry among the exercise's primary muscles (chest press = 1.0; e.g. shoulders 0.5, biceps 0.4, quadriceps/glutes 1.2), so a shoulder raise or curl does not start at a bench-press load. `startingLoadScaleByExerciseId` replaces that muscle scale for the few lifts whose muscle tags misjudge the load pattern: the deadlift family is tagged lower back (like a good morning) but starts at about 1.5x the bench press (bench 1 : squat 1.2 : deadlift 1.5). Dumbbell lifts then take `dumbbellStartingLoadScale` (0.4, the usual per-dumbbell share of a barbell load), because a logged dumbbell weight is one dumbbell. The same bodyweight fallback (`startingWeightKg`) fills unweighted loaded slots when a structured-program day starts and the lifter has never logged that exercise; it never overrides logged history or the saved day. First session is intentionally light to gather data.
- Respect plate/increment granularity. Dumbbell, kettlebell, cable, and machine prescriptions use equipment-specific exact load lists when configured, then the fallback exact list, then the generic increment. Machine exercises may first use a mapped named station's exact stack checkpoints and optional loading increment; see `Machine-Inventory-Spec.md`. Banded prescriptions use optional estimated resistance checkpoints when configured, then the fallback exact list, then the generic increment; these checkpoints are not treated as fixed external force. Barbell prescriptions derive their default loading step from the smallest configured paired plates unless an exact load inventory is supplied.

**Sets** — the per-exercise share of `sets(m)` from Stage 3.

---

## Stage 6 — Warm-up prescriptions, ordering, supersets

- **Warm-up sets** (if enabled): attach a `warmup_sets` prescription to the first eligible heavy
  compound for each primary muscle in generated order. A compound covering multiple new primary
  muscles receives one shared ramp sequence and marks all of those muscles warmed. The default
  centralized ramps are 5 reps at 50% and 3 reps at 75% of the working target, rounded through
  the exercise's kg loading increment and capped below the working target. These are prescriptions,
  not logged sets: the active logger offers each ramp for explicit user logging with
  `is_warmup = true`, so unperformed warm-ups never enter the source-of-truth log or analytics.
  Manual and legacy slots retain the existing fallback quick-warm-up suggestions when the plan
  toggle is enabled. Saved/template/program slots may instead carry an authored ordered plan of up
  to four ramps; that plan is copied into the future `WorkoutExercise` and takes precedence over
  the quick fallback without mutating logged history. Timed/activity slots do not receive strength
  warm-ups.
- **Ordering:** focus exercise first → heavy compounds → accessories → isolation → core/stretching last. Fatigue-sensitive lifts go before the muscles they share get pre-exhausted.
- **Supersets / circuits** (if enabled): group two or three non-competing strength exercises (e.g. push + legs + core) into a `superset_group`; keep each group contiguous in generated order, shorten inter-set rest accordingly, and recompute time budget. Candidate compatibility is checked across every existing group member, so shared canonical muscles, shared primary regions, focus lifts, and activity slots stay out. Active execution behavior is defined in `Superset-Execution-Spec.md`.
- **Timed intervals** (if enabled): convert at most one eligible non-focus strength/bodyweight
  slot to a configured duration target (default one round), preferring body-only exercises and
  excluding it from superset/circuit grouping. Cardio/stretching activity slots use the activity logger's
  actual-duration entry instead; see `Activity-Logging-Spec.md`.

---

## Stage 7 — Assemble & return

Build the `Workout`:
- `name` from the day's emphasis ("Pull Day", "Full Body", or muscle-based for custom).
- ordered `WorkoutExercise` rows (order_index, is_focus, superset_group, target_sets/reps/weight,
  optional target_duration_s, optional warmup_sets, rest_seconds).
- `source = generated`.
- Re-estimate total time with `estimate_session_seconds()` as a check on the promise. The budget already prices warm-up time (Stage 2), so this is verification rather than a trim step; see Stage 2 for why the trim was rejected.

The **Swap / Replace** actions reuse Stages 4–5. The session-level "Replace exercise" action follows `Exercise-Replacement-Spec.md`: it filters and ranks a comparable exercise for the current slot, excludes the current pick, and is only writable before that slot has any logged sets. It preserves slot ordering and non-exercise-specific targets while clearing the old exercise's load/progression explanation. "Pick Muscles" / "Create from scratch" bypass Stage 1 and let the user define the muscle set directly.

---

## Worked sketch (Pull day, 45 min, hypertrophy, intermediate, full commercial gym)

1. **Emphasis:** split proposes Upper Back, Lats, Biceps, Rear Delts, Forearms. Recovery: back ~95%, biceps ~70% (trained 2 days ago). Targets: back behind for the week → boosted.
2. **Budget:** 45 min → ~16 working sets.
3. **Allocate:** Upper Back/Lats ~9, Biceps ~4, Rear Delts ~2, Forearms ~1 (folds into pulls).
4. **Select:** Focus = Pull-Up (compound, lats/upper back). Then Barbell Row, Lat Pulldown, Face Pull, Incline Dumbbell Curl, Hammer Curl.
5. **Prescribe:** Pull-Up 4×7 bodyweight (progress from history), Row 3×8 @ last weight +2.5%, etc.
6. **Format:** warm-ups before first row; no supersets (toggle off); isolation curls last.
7. **Return:** 6 exercises, ~16 working sets, est. 44 min. Matches the kind of session in the reference screenshots.

---

## Parameters to tune (one config)
- `utilization`, `time_per_set`, default `rest_seconds` by exercise type/experience, movement
  multipliers, and rest granularity
- per-muscle min/max sets per session
- recovery thresholds (drop muscle below X% recovered)
- recent-exercise variability window
- progression step sizes and rep ranges per goal
- fitness-discipline movement bonuses (compound/isolation and recognized lift patterns)
- compound/equipment/variability selection-score weights
- the weekly weighted-target credit used for the session-capacity warning
- recommend-more / recommend-less / exclude / rating selection weights
- warm-up ramp percentages
- timed-interval target duration and interval set count

---

## How it ties together
- Reads **recovery** (Stage 1) and **weekly targets** (Stages 1, 3) → consistent with Body and Targets tabs.
- Writes a **Workout** the logging flow (Phase 1) already understands.
- "Swap", "Replace", "Pick Muscles", "Create from scratch" are entry-point variations on the same pipeline.

## Suggested next step
Two good options: (a) **strength-scoring / est-1RM spec** — the last proprietary engine, needed for the Body tab analytics and to seed weights for new exercises in Stage 5; or (b) consolidate everything into a single **technical design doc / spec** you can hand to Claude Code on a Mac to start the actual build. I'd lean toward (a) to finish the algorithm set, then (b) to package it.
