# Fitbod — Feature Inventory

*A screen-by-screen catalog of the app's functionality, derived from 17 reference screenshots, a 12,500-row workout export, supplementary Fitbod research, and the 2026-06-26 official-help parity audit in `Fitbod-Feature-Audit.md`. This is a descriptive inventory of what the app does, intended as the foundation for a clean-room, open-source rebuild. It documents functionality only — not visual assets, copy, or design to be copied.*

**Scope decision:** the goal is to reproduce **every** Fitbod capability that makes sense for a free, open-source, self-hostable app, **except exercise demonstration videos / how-to media** and paid subscription management. Fitbod now documents a beta Clubs/community feature, so community is no longer assumed absent; it is an explicit optional later-phase decision. Sections 1–7 cover what's visible in the screenshots; **Section 8 captures the remaining features confirmed through research** that aren't shown in the screenshots.

---

## App structure

The app is organized around a persistent bottom tab bar with four tabs:

1. **Workout** — today's plan and workout execution
2. **Body** — strength results and muscle recovery
3. **Targets** — weekly set-volume goals per muscle group
4. **Log** — profile, calendar, and workout history

A floating **Start Workout** button appears across most tabs.

---

## 1. Workout tab

### Today's workout view
- Shows the current day's workout (e.g. "Pull Day") with a summary line: number of exercises and number of muscles worked.
- Quick chips for **session duration** (e.g. 45m) and **active plan/profile** (e.g. a named profile).
- **Swap** button to change the workout type.
- Workout Home also exposes a **Pick Muscles** today-only flow: select one or more of the 14 canonical groups, optionally override that session's duration or equipment/bodyweight mode, and generate a named custom session without changing the saved plan.
- Per-exercise list cards, each showing: thumbnail, exercise name, prescribed sets × reps × weight, a trend arrow (progression indicator), and an overflow (•••) menu.
- A **Focus Exercise** is highlighted/labeled at the top of the list.
- Generated sessions expose compact **Why this workout?** and **Why this exercise?** disclosures from the transparent selection/progression context.
- Workout Home shows at most one derived **Controlled top set** prompt when a familiar lift has consistent recent performance and all of its primary muscles are recovered; it never creates or mutates a workout.
- Large **Start Workout** call-to-action.
- Workout Home puts start/resume controls before its detailed analytics. **Training insights** opens the recovery, target, and trend cards on demand so the first screen stays focused on the workout.
- Workout Home dashboard widgets include a derived local body-composition card with the latest weight/body-fat values, short trend sparklines, and a link into the Body composition view.
- When an active Program exists, Workout Home exposes a transient **Analytics scope** toggle: **All logged workouts** or **Active program**. The selected scope feeds only the dashboard's weekly-target, strength-trend, recent-PR, Volume Mix, and Top Exercises cards; recovery, adherence, body composition, and the dedicated analytics tabs retain their existing scopes. No source rows are changed or added.
- The dashboard **Volume Mix** card shows current-week external-load volume versus the transparent bodyweight-proxy volume used for bodyweight movements. It follows the same analytics scope, excludes warm-ups and timed rows, labels the values as kg-reps (or lb-reps), and remains a derived view that does not replace existing total-volume, recovery, or target math.
- The dashboard **Top Exercises** card ranks up to three current-week exercises by the same derived total volume (including bodyweight-proxy volume), shows working-set and full-rep counts, follows the same analytics scope, and excludes warm-ups, timed rows, and unresolved exercises.
- When an active Program exists, the dashboard **Cycle Comparison** card compares the latest two program cycles that contain logged rep work. It shows distinct logged sessions, working sets, full reps, and derived volume for each cycle; it uses captured workout cycle provenance rather than the advancing program pointer, includes in-progress logged sets, and excludes warm-ups, timed rows, and unresolved links.

### Exercise library / custom exercises
- Browse/search/filter the bundled exercise library plus local custom exercises.
- Default list order is **Most completed**: rank exercises by the number of distinct completed
  workouts containing at least one logged non-warm-up set with positive reps, duration, or distance.
  Count an exercise at most once per workout, include only source rows visible through the current
  time, and derive counts from the log for both bundled and custom exercises. Search and filters
  apply before sorting and the initial **50-card** display batch; users can reveal further batches
  of 50 until all matches are reachable. A search/filter/sort change starts again at the first
  batch. Ties and no-history lists use name A–Z, and users can switch to A–Z explicitly. Cards
  with history show the completed-workout count. On narrow screens, search and sorting remain
  visible while filters and optional offline-photo preparation begin collapsed; active filter
  chips remain visible and the controls can be expanded without losing their selections.
- **Create Custom Exercise** form for name, force, level, mechanic, equipment, instructions, and
  one primary plus optional secondary canonical muscle groups. Strength custom exercises may also
  set an optional bodyweight contribution percentage for transparent recovery, volume, and
  strength derivations, a Reps-or-Weight primary tracking cue for the active logger, alternate
  names for Library search and CSV matching, an exercise-level note shown while logging, and
  bilateral/unilateral laterality for per-set left/right logging.
- Custom exercise detail supports editing and guarded deletion; custom records remain available
  to manual selection, generation, history, and analytics.

### Swap Workout sheet
- **Within Training Split**: pick from the configured split days (Push / Pull / Leg), with the current selection checked.
- **New Workout** options:
  - **Pick Muscles** — build a session by selecting target muscles
  - **Saved Workouts** — reuse previously saved sessions
  - **Create Workout From Scratch** — fully manual build
  - **On Demand Workouts** — pre-made/guided sessions

### Exercise detail / logging sheet
- Hero image/illustration of the exercise with a **How-To** play button (video/demo).
- Action chips: **rest timer** (e.g. 2:00 rest), **History**, **Replace** (swap this exercise), and **More**.
- A coaching/phase banner (e.g. "Phase 2 of 4: Dialing It In") with a short guidance message — implies a periodization engine.
- Editable set rows: numbered sets with **Reps** and **Weight (lb)** fields, plus an **Added Weight** concept (for bodyweight + added load).
- **Add Set** control.

### Exercise History (Results tab)
- Reverse-chronological log of past performances, grouped by date ("Yesterday", specific dates).
- Per session: status tag (e.g. "No more reps"), working sets with reps (and weight), and an **Est. 1 Set Max** value (e.g. "8.7 Reps in 1 Set").

### Exercise History (Trends tab)
- Line charts of progression over "Most Recent Performances":
  - **Est. 1 Set Max** with current value and last-logged date
  - **Reps** trend
- Implies per-exercise time-series metrics.

---

## 2. Body tab

### Results sub-tab — Strength scores
- **Overall Strength** headline score (e.g. 90) with a segmented bar visualization.
- Grouped by muscle category (Push / Pull / Leg Muscles), each with an aggregate "mSTRENGTH" score.
- Per-muscle rows (Chest, Shoulders, Triceps, Back, Biceps, …) each with a numeric score and a sparkline trend, tappable for detail.

### Muscle strength detail
- Per-muscle score range over time (e.g. "80–94 mSTRENGTH") with selectable timeframe (Week / Month / 6 Months / Year).
- Line chart over the period, plus **Personal Record** and **Your Average** stats.
- Explanatory copy describes strength tracking independent of specific exercises.

### Exercise-level strength detail
- Same timeframe selector, charting **Est. 1 Rep Max** for a specific exercise (e.g. a range in lb), with **Personal Record** and **Your Average**.
- Explains "Estimated One Rep Max" as a strength-per-weighted-rep calculation used as a progression gauge.

### Recovery sub-tab
- Two headline stats: **Days Since Your Last Workout** and **Fresh Muscle Group** count.
- An original anatomical **body map** (front and back views) with all 14 canonical muscle groups shown as shaped regions rather than schematic blocks. The strength-athlete silhouette has broad shoulders and chest, a clear taper, full arms, and developed thighs. A visible key maps fatigued to red, recovering to amber, and ready to neutral; the exact percentages remain in the grouped rows below. On narrow phones the Body view selector forms two rows instead of overflowing horizontally.
- Implies a per-muscle recovery model that decays over time and informs workout recommendations.

---

## 3. Targets tab

### Weekly Set Targets
- Date-ranged week (e.g. Jun 21–27) with an overall **completion percentage** (e.g. 81%) shown in a hexagonal progress visual.
- Per-category progress: Push / Pull / Leg Muscles, each showing completed vs target sets and "X to go".
- **History** section with past weeks' hexagon snapshots.

### Target detail (expanded)
- Per muscle-category breakdown into individual muscles (Chest, Shoulders, Triceps; Back, Biceps; Quadriceps, Hamstrings, Glutes…), each with completed/target sets and remaining count.
- Counting rule noted: **primary muscles = 1 set, secondary muscles = 0.5 sets** (sets are weighted by muscle involvement).

---

## 4. Log tab

### Profile header
- User name, **total workouts** count (e.g. 445), **milestones/badges**, **weekly goal** progress (e.g. 4/4 days), and a **current streak** (e.g. 65 weeks).
- Settings and a "bag/equipment" entry point.

### Calendar
- Monthly calendar with a per-day workout indicator showing session duration (e.g. "58m"), month switcher.

### Past Workouts
- Reverse-chronological list grouped by date.
- Per session card: workout name (e.g. "Push Day"), **exercises** count, **volume** (total lb), **calories** (kcal), a preview list of exercises, and a "records" indicator.
- **+** to add/log a past workout manually.

### Workout summary detail
- Header with date/time, muscle illustrations, and stats: **Calories**, **Volume**, **Records** (PR trophy count).
- Full exercise list with every logged set (reps × weight per set), focus-exercise labeling, and per-exercise overflow menus.
- Per-exercise selection and progression explanations are shown when persisted recommendation metadata exists.
- Completed reports can be copied/shared as text and downloaded as local SVG or PNG cards; planned and in-progress sessions share prescription-only text.

---

## 5. Plan configuration (My Plan)

Reached from the top of the Workout tab. Controls the recommendation engine.

### Location & equipment
- **Location** profiles (named gym/home setups, switchable).
- **Equipment** — multi-select of available equipment (e.g. "41 Selected").
- **Bodyweight-only** toggle.

### Training profile
- **Workouts Per Week** (e.g. 4)
- **Duration** per session (e.g. 45 min)
- **Experience** level (e.g. Intermediate)

### Training format
- **Training Split** (e.g. Push/Pull/Legs)
- Split choices explain their session pattern and the practical frequency/focus tradeoff before the user saves the plan.
- **Exercise Variability** (e.g. More Consistent ↔ more varied)
- **Focus Exercises** (on/off)
- **Warm-Up Sets** toggle
- **Circuits & Supersets** toggle
- **Timed Intervals** toggle

### Preferences
- **Units** (lb / kg)
- **Cardio** selection
- **Stretching** (on/off)
- **Manage Exercises** — custom/blocked/preferred exercises

---

## 6. Cross-cutting systems (inferred from the above)

These are the engines behind the screens — the hard, valuable parts of a rebuild:

- **Exercise database** — name, equipment, primary/secondary muscles, how-to media, bodyweight vs loaded, movement category.
- **Workout generator** — produces a session from plan settings (split, duration, equipment, experience, variability) while respecting recovery state.
- **Recovery model** — per-muscle fatigue that accumulates from logged volume and decays over time; drives the body map and recommendations.
- **Strength scoring** — per-exercise Est. 1RM and aggregated per-muscle "mSTRENGTH" scores with historical series.
- **Progression / periodization** — phase-based guidance ("Phase 2 of 4") and set/rep/weight prescription, including optional per-slot rep bounds and reps-first/weight-first mode, that adapts to logged performance.
- **Set-target accounting** — weekly volume goals per muscle with primary/secondary weighting (1 / 0.5 sets), grouped by local calendar weeks from Monday midnight up to (but excluding) the next Monday midnight.
- **Program lifecycle** — active/library/completed/archived programs can be generated, started from a build-from-scratch shell with blank days and known exercise slots, add/reorder/remove program-day exercise slots, add and skip explicit ordered rest slots, snapshot and edit ordered focus-lift plus weighted focus/deprioritized generation intent, explicitly regenerate a generated block from that stored intent with revision-safe historical provenance, edit cadence and goal snapshots after creation, apply selected-day, current-cycle-only, or all-matching-slot prescription changes, replace an exercise only in the current cycle without mutating the shared source day, restart completed programs from the first cycle/day without deleting prior logs, and duplicate remains available for an independent history. Intent edits update program metadata/export only; stable program days and logged history are not silently rebuilt, while regeneration either replaces a clean unstarted block in place or writes a new current revision when history or current-revision edits exist.
- **Logging & history** — set-level records, volume and calorie computation, PR detection, streaks, milestones, calendar.

---

## 7. Data model hints from the export

The workout export (`WorkoutExport.csv`, ~12.5k rows) confirms the granularity of stored data. Each row is a single set with columns:

`Date, Exercise, Reps, Weight(kg), Duration(s), Distance(m), Incline, Resistance, isWarmup, Note, multiplier`

Notable points:
- Weight stored in **kg** internally (UI converts to lb per preference).
- `Duration`, `Distance`, `Incline`, `Resistance` support **cardio and machine** exercises, not just free-weight reps.
- `isWarmup` flags warm-up vs working sets (warm-up sets are excluded from strength/PR math), while
  additive `ExerciseSet.setType` metadata distinguishes normal, warm-up, back-off, timed, AMRAP,
  drop, and myo rows without changing the existing straight-set contracts. Saved/program exercise
  slots can carry only a normal/back-off/AMRAP default that initializes future logging; the actual
  logged row remains authoritative. Drop/myo parents may own normalized `SetSegment` child bouts
  that add volume and recovery fatigue while the parent alone remains eligible for strength, PR,
  progression, and set-count math. Full JSON backup preserves those children; the workout CSV stays
  parent-only and therefore lossy for grouped bouts. Standard and guided strength logging author a
  new parent plus its child bouts atomically, start ordinary rest once after the complete group, and
  expose child correction without inflating logical-set counts. A
  unilateral custom strength row can carry an additive `side` value (`left` or `right`) without
  changing the source-record relationship.
- `multiplier` likely accounts for per-side or bilateral loading (e.g. dumbbells × 2).
- `Note` allows free-text per set.

---

## 8. Additional features (confirmed via research, not visible in screenshots)

These are real Fitbod capabilities not captured in the reference screenshots. Including them here keeps the rebuild's feature target complete.

The full 2026-06-26 source-backed matrix lives in `Fitbod-Feature-Audit.md`. Important updates from Fitbod's current help center:
- **My Plan is broader than earlier notes:** fitness discipline, focus areas, injuries/limitations, pregnancy mode, cardio, stretching, timed intervals, equipment-weight inventories (including conservative band-resistance checkpoints and named per-machine station overrides), schedule days, explicit focus exercises, and exercise diversity all need explicit roadmap coverage.
- **Workout execution has more feedback loops:** in-workout exercise rating, reps-in-reserve / no-more-reps effort tracking, optional full/partial-rep logging, typed set logging for normal/warm-up/back-off/timed/AMRAP rows, saved-workout adaptation options, guided workout mode, on-demand workouts, workout sharing, pause/stop/report flows, and richer notes.
- **Analytics is broader:** body composition, progress photos, workout reports, exercise percentiles, live heart-rate views, and "why this was recommended" explanations should be tracked as parity targets.
- **Platform parity includes more surfaces:** Apple Health/Watch, iOS widgets, Live Activities, Android Health Connect, Wear OS, Strava, Fitbit, and Bluetooth heart-rate device support.
- **Community changed:** Fitbod Clubs exists as a beta feature. If HypertrophyOS implements this, it should be optional, self-hosted, private by default, and easy to disable.

### Workout execution add-ons
- **Rest timer** — auto-starts after logging a set; tone/vibration alert; persistent exercise-specific rest defaults plus explicit per-slot prescriptions. (Chip seen in screenshots; full behavior confirmed.)
- **Supersets & circuits** — group exercises to perform back-to-back. Generated two- or three-member non-competing groups are kept contiguous and rendered as alternating/round-based active-workout blocks; standard active mode also supports manual strength-slot grouping/ungrouping.
- **Plate calculator** — shows which plates to load for a barbell target weight.
- **Warm-up generation** — auto-added warm-up sets for heavy lifts, plus editable up-to-four-ramp
  plans on saved/program exercise prescriptions.
- **Focus exercises** — choose up to three cornerstone strength lifts in My Plan; eligible selected lifts are prioritized and one is marked as the generated workout focus.
- **Mobility / stretching modules** — dynamic stretching, static stretching, primers, and soft-tissue/warm-up routines toggled per session.
- **Exercise replacement / substitution** — swap an exercise for one hitting similar muscles when equipment/time is limited (the "Replace" action); program-derived sessions keep the swap session-only by default, program editors can update the shared future source or only the current cycle, and all paths preserve logged history.
- **Quick-add / manual logging** — log past or off-plan workouts manually.

### Tracking & analytics (beyond the visible charts)
- **Exercise history metrics** — best estimated 1RM, projected 3RM and 10RM, total and best-set volume, heaviest weight, total and best-set full reps, total working sets, plus the 1RM trend chart. These are derived from the logged exercise history. The Next target preview uses the most recently logged rep-based working session; warm-ups and timed rows never seed its performance or fallback load, even if a timed workout is the newest displayed session.
- **Volume, intensity, and fatigue tracking** across 14 individual muscle groups.
- **Heart-rate capture** during workouts (via Apple Watch).
- **Calorie estimation** per workout.
- **Progress photos** — store and compare body photos over time.
- **Personal records & achievements/milestones** — PR detection, badges, streaks.

### Onboarding & goals
- **Initial onboarding flow** — goal selection (build muscle / strength / endurance / general fitness), experience, equipment, schedule, body metrics; final confirmation saves the plan and completion state atomically.
- **Goal-driven programming** — rep ranges and exercise selection adapt to the chosen goal.

### Integrations & platform
- **Apple Health** sync (workouts, energy, body metrics).
- **Apple Watch app** — log sets, run the rest timer, monitor heart rate standalone.
- **Strava and Fitbit** integration.
- **Account & sync** — cloud account, cross-device sync, data export (the CSV we have).
- **Units, notifications, and app preferences.**

### Content dependency
- **Exercise library (~600–1,600 exercises)** with metadata, instructions, and muscle mapping.
  - **Exercise demonstration videos / how-to media are explicitly OUT of scope** for this rebuild. Everything else about each exercise (name, equipment, muscles, text instructions, static illustration) is in scope. The "How-To" play button and any video player are the only intentionally-omitted pieces.

### Scope notes from the 2026 parity audit
- **Exercise demonstration videos / how-to media** remain intentionally out of scope. Text instructions, open static images, and local diagrams remain in scope.
- **Paid subscription management** is out of scope because HypertrophyOS is free and open source.
- **Social/community** is no longer "confirmed absent." Fitbod Clubs is documented as beta; HypertrophyOS should treat clubs/community as an optional P5/P6 self-hosted module, not as a core requirement for the local-first app.

---

## Original planning checklist (historical)

1. **Product spec** — turn this inventory into a written spec with screen flows and acceptance criteria.
2. **MVP prioritization** — decide which systems are v1 (logging, history, manual workouts) vs later (recovery model, auto-generation, strength scoring).
3. **Data model** — formalize schema from the export + screens.
4. **Platform path** — keep the current React/Vite/Dexie web app as the local-first PWA; treat native iOS/Android, wearables, and sync as deliberate companion phases.
5. **Exercise content** — sourcing an openly-licensed exercise database + media (the biggest content dependency).

*Note on IP: this rebuild should treat Fitbod as functional inspiration only. App functionality is not protected, but the specific visual design, icons, illustrations, exercise media, and marketing copy are. Design an original look and source openly-licensed content.*
