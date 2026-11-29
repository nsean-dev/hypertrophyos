# Technical Design Document — Open-Source Workout App

*A single, build-ready spec consolidating all planning work. It stitches together the feature inventory, MVP roadmap, dataset work, data model, and the three algorithm engines into one document a developer (or Claude Code on a Mac) can build from. Each section links to the detailed companion doc in this folder.*

**Status:** implementation in progress. P1-P3 are implemented in the React/Vite web app; P4 platform and parity work is underway.
**Date:** June 2026.

---

## 0. Project summary

A free, open-source, local-first strength-training app — manual + generated strength workouts, set logging, recovery-aware programming, strength analytics, weekly volume targets, rich customization, and platform integrations. All engines are original, transparent designs; exercise demonstration videos are out of scope. The current implementation is a local-first, self-hostable React/Vite PWA.

**Companion docs** (read for full detail):
- `Free-First-Launch-Plan.md` - free-first distribution, PWA launch, and account-sync sequencing.
- `Exercise-Dataset-Assessment.md` — dataset choice + licensing.
- `Dataset-Profile.md` — profile of the actual data + 14-group taxonomy.
- `Data-Model.md` — full schema.
- `Recovery-Model-Spec.md`, `Workout-Generator-Spec.md`, `Strength-Scoring-Spec.md` — the engines.
- `Progression-Rules-Spec.md` - transparent progression, deload, and equipment-rounding rules.
- `Programs-Spec.md` - local-first structured program model built from ordered workout templates.
- `On-Demand-Workouts-Spec.md` - bundled, offline-ready starter sessions built on the existing logger.
- `Workout-Reports-Spec.md` - derived post-workout report sections and browser-native text sharing.
- `Exercise-Feedback-Spec.md` - local exercise ratings and generator recommendation preferences.
- `Exercise-Replacement-Spec.md` - safe session-only exercise substitution and ranking.
- `Offline-Content-Spec.md` - local-development photo caching and the photo-free public-build boundary.
- `Storage-Management-Spec.md` - advisory browser quota visibility and local-storage boundaries.
- `Local-Data-Controls-Spec.md` - factual privacy disclosure and confirmed same-device erasure.
- `Activity-Logging-Spec.md` - cardio and timed/stretching set entry over existing source fields.
- `Superset-Execution-Spec.md` - contiguous superset/circuit ordering and active-session execution blocks.
- `Workout-Execution-Spec.md` - local pause/resume status semantics and Workout-tab recovery.
- `Gym-Profile-Surface-Spec.md` - visible Workout-tab equipment context and fast profile switching.
- `Machine-Inventory-Spec.md` - named machine stations and per-exercise loading precedence.
- `Workout-Schedule-Surface-Spec.md` - derived current-day schedule context on Workout Home.
- `Workout-Calendar-Spec.md` - local-date workout history and calendar accessibility semantics.
- `Set-Notes-Spec.md` - local per-set notes through active logging and history surfaces.
- `Grouped-Set-Logging-Spec.md` - atomic drop-set/myo-rep entry, child-bout correction, and rest-timer semantics.
- `Focus-Exercise-Spec.md` - explicit cornerstone-lift selection and generator priority behavior.
- `Custom-Exercise-Spec.md` - local custom exercise records, manual activity logging, library CRUD, and backup compatibility.
- `Movement-Limitations-Spec.md` - conservative plan-level movement filters for generation and replacement.
- `Max-Effort-Prompt-Spec.md` - derived, conservative readiness prompts for familiar high-effort top sets.
- `Generator-Explainability-Spec.md` - persisted, deterministic reasons for generated sessions and exercise choices.
- `External-Workout-Import-Spec.md` - reviewable Strong, StrongLifts, Hevy, Fitbod, and FitNotes iOS/Android workout-history CSV migration.
- `app/src/data/exercises.json` — the 875-exercise dataset, ready to import.

---

## 1. Scope

**In scope:** four-tab app (Workout / Body / Targets / Log), plan configuration, onboarding, manual + generated workouts, structured programs, saved workouts/templates, guided workouts, on-demand templates, set-level logging, rest timer, supersets, warm-ups, timed intervals, exercise feedback, reps-in-reserve/no-more-reps, transparent progression rules, exercise history & trends, workout reports, recovery body map, strength scores & est-1RM, weekly set targets, body composition, progress photos, calendar, PRs/streaks/milestones, gym/equipment profiles, units, data import/export, self-hosted PWA installability, and later platform integrations (Apple Health/Watch/widgets/Live Activities, Android Health Connect/Wear OS, Strava/Fitbit, Bluetooth heart-rate support).

**Out of scope:** exercise demonstration videos and paid subscription management. Text instructions are included. The inherited exercise photos were removed (unverified rights); the app renders placeholders until owner-reviewed AI-generated replacements exist (`../EXERCISE_IMAGES.md`). Community features are an optional later-phase decision; if implemented, it should be self-hosted, private by default, and easy to disable.

**Original reimplementations (not copied):** recovery model, workout generator, strength scoring. All documented and tunable.

---

## 2. Architecture

**Offline-first, single-device for v1.** The actual build is a React 19 + TypeScript + Vite + Tailwind web app with Dexie/IndexedDB, packaged as a self-hostable PWA. The free-first launch path is documented in `Free-First-Launch-Plan.md`: publish the PWA/static site first, keep GitHub as the open-source home, and add optional account sync only after local backup/restore and the P4 workout loop are polished. An iOS App Store build wraps this same app with Capacitor (decided 2026-10-02; `../NATIVE_IOS.md`). Cloud accounts/sync, Android, wearable apps, and third-party integrations are later phases and additive.

**Primary mobile target:** the iPhone workout loop, shipped both as the installed
PWA and as the Capacitor App Store app built from the same code (`../NATIVE_IOS.md`).
Keep the PWA responsive and offline-capable across devices; do not silently convert
the web app to a different native stack.

**Mobile numeric entry:** numeric inputs throughout onboarding, workouts, planning, body tracking,
exercise preferences, and Settings expose a **Done** action on iOS. Done dismisses the number pad by
blurring the field; it does not submit a new record. Existing edits retain their current blur-to-save
behavior, while unsaved form drafts remain explicit until the user activates their save action.

```
┌─────────────────────────────────────────────┐
│ UI layer  (4 tabs + plan config + logging)   │
├─────────────────────────────────────────────┤
│ Engines:  Recovery │ Generator │ Strength    │  ← pure functions over the data layer
├─────────────────────────────────────────────┤
│ Data layer:  local DB (Dexie/IndexedDB)     │  ← log is source of truth; derived data cached
├─────────────────────────────────────────────┤
│ Content:  exercises.json + text instructions │
└─────────────────────────────────────────────┘
```

**Key invariants:**
- The **logged set is the source of truth**; recovery, scores, volume, and target progress are derived and rebuildable.
- **Weight stored in kg**; converted to lb at display.
- All muscle references use the **14-group canonical taxonomy**; a lookup maps raw dataset labels → canonical at import.
- Every algorithm's magic numbers live in a **single config table** per engine for tuning without code changes.

**Tech stack (actual):** React 19 + TypeScript + Vite + Tailwind, Dexie/IndexedDB for offline local storage, Vitest for unit tests, oxlint for linting. The iOS app is the same build in a Capacitor shell (`../NATIVE_IOS.md`); Android or wearable apps are future companion surfaces, not a silent migration path.

---

## 3. Data model (summary)

Full detail in `Data-Model.md`. Entities:

- **Content:** `Exercise`, `ExerciseMuscle` (weighted primary 1.0 / secondary 0.5 links to `MuscleGroup`), `ExerciseImage`, and `MuscleGroup` (14 fixed). Equipment is a normalized label vocabulary stored directly on exercises and plan/profile records, not a separate content entity or Dexie table.
- **Config:** `PlanConfig`, `GymProfile` + `GymEquipment`, `BodyMetric` snapshots, `ExerciseFeedback` preferences.
- **Logging (core):** `Workout` → `WorkoutExercise` → `ExerciseSet` (one logical set/rest-period
  unit) → optional ordered `SetSegment` children for drop/myo bouts. The workout CSV preserves the
  parent row; the full JSON backup preserves the complete normalized log.
- **Derived (computed on demand, not stored):** `MuscleRecoveryState`, `StrengthScore` (time-series), `WeeklyTarget` + `MuscleTargetProgress`, and personal records. The pure engines derive them from source rows at read time; none is a Dexie table or backup field.

For load-based volume and recovery, a working bout's **effective rep credit** is
`full_reps + (partial_reps × 0.5)`, and its effective load is that credit × `weight_kg ×
multiplier`. A grouped drop/myo set sums its parent and child bouts for load/fatigue while remaining
one set for target/count purposes. Partial reps and child bouts remain distinct source data.
Strength/PR and progression calculations use the parent set's full reps only.

---

## 4. The three engines (summary)

### Recovery model (`Recovery-Model-Spec.md`)
Each working set deposits fatigue into its muscles (`effective_load × involvement`), decaying exponentially per muscle half-life. Normalized against a personalized capacity → `recovered_pct` per muscle. Drives the body map and the generator.
```
fatigue(m) = Σ effective_load × involvement(m) × exp(−ln2 × Δt / half_life(m))
recovered_pct(m) = 100 × (1 − min(1, fatigue(m)/capacity(m)))
```

### Workout generator (`Workout-Generator-Spec.md`)
7-stage pipeline: emphasis (split × recovery × weekly-target deficit) → set budget from duration → allocate sets → select exercises (equipment/level/variability/feedback, compound-first) → prescribe sets/reps/weight (goal + progressive overload) → warm-ups/order/supersets → assemble & return. Swap/Replace/Pick-Muscles/Create-from-scratch are entry-point variants of the same pipeline; Pick Muscles bypasses only split-day candidate selection and keeps the shared safety/progression stages.

### Strength scoring (`Strength-Scoring-Spec.md`)
Est-1RM per set uses the configured formula (Epley default, Brzycki alternative with its own rep cap); per-muscle scores normalize 1RMs to strength-to-bodyweight indices and aggregate by involvement+recency; overall score weights muscles by region. Derived daily series feed Body-tab charts, PRs, and averages. The same estimator seeds generator weights for new exercises.

### Weekly set-target accounting (`TARGETS_CONFIG`)
Each canonical muscle has a base weekly working-set target scaled by the selected training goal. Logged sets credit primary muscles at 1.0 and secondary muscles at 0.5. The Targets screen therefore labels its weekly total "target sets credited": one logged set can credit several muscles, so the total is not a count of logged sets. The generator's target-deficit multiplier is `floor + range × unmet_fraction`; defaults of 0.5 and 1.0 make a met target read 0.5 and a wholly unmet target read 1.5. Missing custom-map entries use the configured base-set and goal-multiplier fallbacks. These values live in the pure target engine's `TARGETS_CONFIG`; the 1.0/0.5 muscle-credit rule remains the canonical taxonomy contract.

Targets-tab muscle labels wrap within narrow phone cards so credited set totals remain visible. The
Workout dashboard's weekly-target and strength-trend muscle labels also wrap so their credited-set
counts and strength scores stay visible. Dashboard volume-mix values and progress-ring percentages
use the compact numeric scale so their full readouts fit cards and rings at phone widths.

### Achievement milestones (`ACHIEVEMENTS_CONFIG`)
Workout-count and consecutive-week badge thresholds, plus the minimum normalized weekly goal, live in one config while retaining the current defaults: workout counts **1, 10, 25, 50, 100, 250, 500, 1,000**; streaks **4, 12, 26, 52 weeks**; minimum goal **1 workout/week**. Counts derive from completed workouts only through the supplied evaluation time, and an uncompleted current week does not break a streak.

### Progression rules (`Progression-Rules-Spec.md`)
Pure set/weight progression over logged working sets. Handles reps-first and weight-first modes, available-equipment rounding, deloads after severe misses, optional RIR/failure effort signals, and explainable blocked recommendations when the user has earned a heavier load but the configured equipment cannot provide it.

---

## 5. Build phases

| Phase | Delivers | Engines needed |
|---|---|---|
| **P1 — Tracker (MVP)** | Exercise library, browse/search, manual workout build, set logging, rest timer, history, local DB, units | none (CRUD + timer) |
| **P2 — Smart programming** | Plan config, **recovery model**, **generator**, splits, replace, warm-ups, supersets | Recovery, Generator |
| **P3 — Analytics & goals** | est-1RM, **strength scores**, recovery body map, weekly set targets, periodization, PRs/streaks, calendar, calories | Strength scoring |
| **P4 — Local-first parity & PWA** | Self-host installability, onboarding, complete plan controls, structured programs, saved workouts/templates, guided mode, exercise feedback/RiR, transparent progression rules, timed intervals, on-demand templates, workout reports/sharing, body composition, progress photos, explainability, backup/restore | Existing engines plus UI/data extensions |
| **P5 — Native/platform & optional community** | Self-hosted sync, Apple Health/Watch/widgets/Live Activities, Android Health Connect/Wear OS, Strava/Fitbit, heart rate, exercise percentiles, coach chat, optional Clubs/community | Backend/native integration layers |

**Critical path:** P1 produces the logged data → recovery model (P2) reads it → generator (P2) and analytics (P3) read recovery + scores.

---

## 6. Pre-build data tasks
1. **Import** `exercises.json` → schema, applying raw→canonical muscle map and 1.0/0.5 weights.
2. **Backfill equipment** on 77 exercises (else invisible to equipment-filtered generation). Implemented in `app/src/db/equipmentBackfill.ts` during content normalization.
3. **Review secondaryMuscles** on the 272 source rows without secondaries (else recovery may under-credit assisting muscles) — runtime normalization now records 199 conservative app-authored links plus 73 reviewed primary-only outcomes; any future wger-derived enrichment must remain separately attributed under CC-BY-SA share-alike.
4. **Review force and mechanic gaps** — runtime normalization now accounts for all 30 null force rows (8 conservative values plus 22 intentional nulls) and all 87 null mechanic rows (6 conservative values plus 81 intentional nulls). Cardio, carries, mobility, stretching, SMR, support-only, and combined movement patterns remain null when no single filter classification is reliable; the raw source remains unchanged.
5. **Add bodyweight load fractions** per bodyweight exercise (for recovery + strength signal). Initial transparent estimates now live in `app/src/lib/bodyweightLoad.ts`; tune from real logs over time. Custom strength exercises may provide an optional per-exercise override, stored as a fraction and used by recovery, volume, and strength derivations.

---

## 7. Implementation handoff notes
- **This planning was done in Cowork; the build is in `app/`.** Continue in the existing React/Vite/Dexie web app unless the user explicitly asks to create a separate native client.
- P1-P3 are implemented. P4 parity continues alongside the Capacitor iOS app (`../NATIVE_IOS.md`); wearable/backend work stays later.
- Implement each engine as **pure, unit-tested functions** over the data layer; keep parameters in config.
- **Licensing:** the base dataset repository declares the Unlicense for its original work, but this does not establish rights to inherited exercise photos. Keep those photos out of public builds until their rights are verified or cleared replacements are available. Any future wger-derived data needs an explicit decision and CC-BY-SA 4.0 attribution/share-alike compliance; maintain provenance in the repo's attribution and licensing files. *(Not legal advice — review before publishing.)*

---

## 8. Open decisions deliberately left to the build
- Exact tuning of all engine parameters (calibrate against real logged data).
- Backend/auth choice for optional sync; see `Free-First-Launch-Plan.md` for the current free-first sequencing and backend options.
- Whether to model cardio recovery (excluded in v1).
- Whether optional community/Clubs belongs in the project, and if so whether it is local-only, self-hosted, or federation-capable.

---

*Planning phase complete. All companion specs and the dataset are in this folder, ready for implementation.*
