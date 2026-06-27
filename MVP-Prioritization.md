# Open-Source Fitbod Rebuild — MVP Prioritization

*Sorts the complete feature set (see `Feature-Inventory.md`, `Fitbod-Feature-Audit.md`, `MacroFactor-Workouts-Feature-Audit.md`, and `Competitive-Research-Grocery-List.md`) into build phases. Goal: every Fitbod-like capability that makes sense for a free, open-source, self-hostable app, except exercise demonstration videos and paid subscription management. This roadmap orders work so the app stays usable while the harder coaching, platform, and community layers are added.*

---

## Guiding principle

Fitbod is two products stacked together:

1. **A workout tracker** — log sets, see history, browse exercises. Well-understood, mechanical, low-risk.
2. **An AI coach** — generate workouts, model recovery, score strength, periodize progression. This is the differentiated, algorithm-heavy part and the bulk of the real engineering.

Current MacroFactor Workouts / Boostcamp-style market research adds a third layer: **a structured program system** — multi-week plans, reusable templates, transparent progression rules, and import/exportable program data.

Build the tracker first (it's independently useful and validates your data model), then build the coach and program layer on top of the data it collects.

---

## Phase 1 — MVP (a usable workout tracker)

**Goal: a person can plan a session manually, log it, and review history. Fully offline, single device.**

| Feature | Notes |
|---|---|
| Exercise library (data) | Name, equipment, primary/secondary muscles, text instructions, static image. **No videos.** Biggest content task — start sourcing now. |
| Browse / search exercises | Filter by muscle and equipment. |
| Create workout from scratch | Manually add exercises and target sets. |
| Set logging | Reps, weight, warm-up flag, notes; support kg/lb. |
| Rest timer | Auto-start after a set, alert on finish. |
| Workout history | Past workouts list with volume + exercise summary. |
| Exercise history | Per-exercise list of past performances. |
| Local persistence | Offline-first DB; the schema from the CSV export is your starting point. |
| Units & basic settings | lb/kg, rest defaults. |

**Why these:** they're the foundation every other feature reads from. Nothing here needs an algorithm — it's CRUD + a timer — so it's fast to ship and gives you real logged data to build the coach against.

---

## Phase 2 — Plan engine & smart programming (the core differentiator)

**Goal: the app generates workouts for you. This is what makes it "Fitbod" and not just a logger.**

| Feature | Notes |
|---|---|
| Plan configuration (My Plan) | Equipment, location/gym profiles, workouts-per-week, duration, experience, split. |
| **Recovery model** | Per-muscle fatigue from logged volume that decays over time. Powers generation + body map. Hardest single piece. |
| **Workout generator** | Build a session from plan settings while respecting recovery. The headline feature. |
| Training split logic | Push/Pull/Legs and other splits; swap workout type. |
| Exercise replacement | Substitute by similar muscle group. |
| Warm-up set generation | Auto-add warm-ups for heavy lifts. |
| Supersets & circuits | Grouped execution. |
| Focus exercises | Prioritized lifts in a session. |

**Why second:** all of this depends on (a) an exercise database with good muscle mapping and (b) logged history to drive recovery. Both exist after Phase 1.

---

## Phase 3 — Analytics, scoring & goals

**Goal: show progress and close the motivation loop.**

| Feature | Notes |
|---|---|
| Estimated 1-rep-max | Per-exercise, charted over time. |
| Strength scoring | Per-muscle and overall "strength score" with history. Needs a defined formula. |
| Recovery body map | Front/back anatomical heatmap of fatigue (reads Phase 2 model). |
| Weekly set targets | Per-muscle volume goals, primary=1 / secondary=0.5 weighting, weekly % completion. |
| Progression / periodization | Phase-based prescription that adapts set/rep/weight to performance. |
| PRs, streaks, milestones/badges | Achievement system. |
| Calendar | Monthly view with per-day session indicators. |
| Calorie estimation | Per workout. |

**Why third:** these are read/visualization layers over data Phases 1–2 produce. High user value, moderate effort, low risk.

---

## Phase 4 — Platform, integrations & extras

**Goal: complete the local-first web/PWA experience, then prepare the surfaces that need native apps, sync, or third-party services.**

| Feature | Notes |
|---|---|
| Self-hosted PWA install foundation | Manifest, icons, service worker, headers, self-hosting docs, production route splitting. This is now started. |
| Onboarding flow | Goal/discipline, experience, equipment, schedule days, split, duration, injuries/limitations, focus areas, body metrics. |
| Plan completeness | Cardio, stretching, timed intervals, bodyweight-only, focus exercises, exercise diversity, equipment-weight inventories. |
| Structured programs | Active program, weeks/cycles, scheduled program days, planned exercise targets, and program-derived workouts that remain editable. |
| Program/template import-export | JSON import/export for programs and saved templates so open-source users can share and self-host plans without an account. |
| Saved workouts | Save, reuse, edit, and regenerate saved sessions. Include adaptation options: original weights, latest logged weights, or current recommendations. |
| Guided workout mode | Step-by-step execution flow for mobile/watch-style use. |
| In-workout feedback | Exercise rating, recommend more/less, reps-in-reserve, no-more-reps/failure proximity, and notes. |
| Transparent progression rules | Rep-range progression, available-equipment rounding, deload/backoff logic, RIR-aware adjustments, and explainable "why this changed" output. |
| Timed intervals | Timed exercise blocks for circuits, conditioning, stretching, and mobility. |
| On-demand workouts / exercise plans | Local guided templates and multi-week plans that self-hosters can extend. |
| Workout report + sharing | Post-workout report, shareable image/text export, and richer finish flow. |
| Body composition | Track weight, body fat, measurements, and trends locally. |
| Progress photos | Store/compare body photos locally; keep export/delete controls. |
| Explainability / insights | Show why a workout, exercise, set/rep target, or weight was recommended. |
| Data export | CSV (match the export schema you already have) plus backup/restore for self-hosted trust. |
| Plate calculator | Done; keep as a small, configurable helper. |

## Phase 5 — Native integrations, sync & optional community

**Goal: add features that cannot be fully delivered by the local web app alone.**

| Feature | Notes |
|---|---|
| Optional accounts & self-hosted sync | Cross-device sync; raises backend/auth/conflict-resolution scope. Keep local-only mode first-class. |
| Apple Health sync | Workouts, energy, body metrics. Requires native iOS bridge or companion app. |
| Apple Watch app | Log sets, rest timer, heart rate standalone. Requires native watch app. |
| iOS widgets / Live Activities | Lock-screen/home-screen workout surfaces. Native iOS phase. |
| Android Health Connect | Android health data sync. Native Android phase. |
| Wear OS | Log sets, rest timer, and heart-rate surfaces. Native Android wearable phase. |
| Strava / Fitbit integrations | Third-party auth and sync; decide whether this lives in native clients or the self-hosted backend. |
| Bluetooth heart-rate capture | Possible in some browsers, but native support is more reliable. |
| Exercise percentiles / aggregate benchmarks | Only if HypertrophyOS defines an ethical opt-in aggregate data model; never require cloud data. |
| Coach chat / AI analyst | Watchlist after explainability exists. Should explain HypertrophyOS's transparent engines, not imitate Fitbod copy. |
| Clubs/community | Fitbod now has beta Clubs. For HypertrophyOS, make this optional, self-hosted, private by default, and easy to disable. |

---

## Explicitly out of scope
- **Exercise demonstration videos / how-to media** — per your decision.
- **Paid subscription management** — not relevant to a free, open-source app.
- **Mandatory cloud or social dependency** — local-first must remain fully usable without accounts.

---

## Recommended build order, in one line

Tracker (P1) → Generator + recovery (P2) → Analytics + targets (P3) → programs/templates + local-first execution parity (P4) → sync/native integrations/optional community (P5).

## The four things that will actually decide the project
1. **Exercise database** — sourcing an openly-licensed dataset with accurate primary/secondary muscle mapping. Without this, nothing else works. Investigate options (e.g. open exercise datasets) before committing.
2. **Recovery model** — Fitbod's is proprietary; you'll need to design your own (volume × muscle involvement, decaying over recovery days). Defines the whole "smart" experience.
3. **Strength scoring formula** — also proprietary; pick or invent a transparent formula (e.g. based on estimated 1RM normalized by bodyweight) and document it.
4. **Program/progression layer** — MacroFactor Workouts and program-first trackers make this table stakes. HypertrophyOS needs transparent multi-week programs, reusable templates, and progression rules that can be exported, edited, and explained.
