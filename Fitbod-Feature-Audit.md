# Fitbod Feature Parity Audit

*Research date: 2026-06-26. Purpose: keep HypertrophyOS's roadmap aligned with the current Fitbod capability set while staying clean-room, open-source, and self-hostable.*

This is a functional inventory only. Do not copy Fitbod's UI, copy, icons, illustrations, videos, screenshots, names for proprietary systems, or proprietary algorithms. The HypertrophyOS implementation should use original UX, original engine formulas, transparent configuration, and openly licensed content.

## Sources checked

Primary sources:
- Fitbod help center: Workout & Training Features category - https://help.fitbod.me/hc/en-us/categories/1500000286421-Workout-Training-Features
- Feature Overview section - https://help.fitbod.me/hc/en-us/sections/360012732693-Feature-Overview
- My Plan article - https://help.fitbod.me/hc/en-us/articles/34336407191191-My-Plan
- Exercise & Workout Customization section - https://help.fitbod.me/hc/en-us/sections/31812780318743-Exercise-Workout-Customization
- Workout Schedule & Logging section - https://help.fitbod.me/hc/en-us/sections/1500000505721-Workout-Schedule-Logging
- Training Program & Goals section list - https://help.fitbod.me/hc/en-us/categories/1500000286421-Workout-Training-Features
- Progress & Performance Tracking section - https://help.fitbod.me/hc/en-us/sections/1500000536822-Progress-Performance-Tracking
- Integrations section - https://help.fitbod.me/hc/en-us/sections/35305345636375-Integrations
- Clubs article - https://help.fitbod.me/hc/en-us/articles/38657483026967-Clubs
- iOS Widget article - https://help.fitbod.me/hc/en-us/articles/360058341233-iOS-Widget
- Health Connect article - https://help.fitbod.me/hc/en-us/articles/22109292991895-Health-Connect-on-Android

Secondary current-market signal:
- TechRadar interview with Fitbod CEO, published 2026-06-20, mentioning 2026 rollouts and prototypes such as Injury Mode, Exercise Percentiles, Live Heart Rate, Workout Insights, and Coach Chat - https://www.techradar.com/health-fitness/fitness-apps/its-no-longer-enough-for-an-app-to-tell-you-what-to-do-people-want-to-know-why-fitness-app-fitbods-founder-on-the-reason-behind-the-ai-fitness-boom

## Executive summary

HypertrophyOS already covers the core of Fitbod's older public feature set: workout logging, exercise library, history, rest timer, recovery model, generated workouts, strength scoring, weekly targets, calories, calendar, achievements, plate calculator, and offline-first storage.

The research pass found several important parity gaps or under-specified areas:
- Plan setup is larger than the current docs captured: onboarding, workout schedule, split choice, goal, experience, equipment, gym profiles, cardio, stretching, warm-up/circuit/timed-interval toggles, exercise variability, focus exercises, fitness discipline, injuries/limitations, and focus areas.
- Workout execution needs richer feedback loops: exercise rating, reps-in-reserve/no-more-reps, saved workout adaptation options, guided workout mode, pause/stop/report flows, workout sharing, notes, and on-demand workouts.
- Analytics needs body composition, workout reports, exercise percentiles, workout insights/explainability, live heart-rate surfaces, and progress photo comparisons.
- Platform parity is broader than "Apple Health/Watch + Strava/Fitbit": iOS widgets, Live Activities, Wear OS, Android Health Connect, and Bluetooth heart-rate device support are now part of the competitive set.
- The old "Fitbod has no social/community features" statement is outdated. Fitbod now documents Clubs as a beta feature. For HypertrophyOS, this should become an explicit optional later-phase decision, preferably self-hosted and instance-local if built.

## 2026-06-27 deep-dive additions

Fitbod is still the recovery-aware single-session generation benchmark. The current help center shows that Fitbod's real product surface is broader than "generate a workout":

### Plan and recommendation settings

Fitbod's My Plan surface centralizes settings that affect future recommendations:
- location/gym profile and equipment,
- workout duration,
- workouts per week and schedule,
- training split,
- fitness goal and fitness discipline,
- fitness experience,
- exercise variability/diversity,
- focus exercises,
- bodyweight-only,
- warm-up sets,
- circuits and supersets,
- timed intervals,
- cardio recommendations,
- stretching/warm-up/cooldown,
- manage exercises,
- injuries and limitations,
- pregnancy mode.

HypertrophyOS implication:
- Plan configuration must be more than a few toggles. It should become a stable recommendation contract read by generator, progression, warm-up, interval, and replacement logic.

### Today's workout customization

Fitbod separates durable plan settings from temporary session adjustments:
- Swap within current training split.
- Pick muscle groups for today's workout.
- Load saved workouts.
- Create from scratch.
- Use on-demand workouts.
- Adjust today's duration.
- Adjust today's available equipment.

HypertrophyOS implication:
- Add a "today only" layer on top of `PlanConfig`, so users can change time/equipment/muscle focus without mutating the long-term plan.

### Workout editing and execution

Fitbod allows editing before, during, and after workouts:
- add, delete, replace, reorder exercises,
- edit target muscle groups,
- edit duration/equipment before start,
- pause workouts,
- save workouts,
- add exercise notes,
- log reps/weight/duration,
- capture RIR,
- run rest timers,
- use warm-ups,
- use circuits/supersets,
- use timed intervals,
- review workout report afterward.

HypertrophyOS implication:
- Guided mode must not remove power-user editing. The right shape is fast guided logging plus an escape hatch to full workout editing.

### Circuits and supersets

Fitbod supports both automatic grouping and manual grouping. Groups can be created in planned or in-progress workouts, reordered as sections, duplicated, unbundled, logged together, and in some cases normalized to use common weights.

HypertrophyOS implication:
- The current local-first slice uses `superset_group` for contiguous two/three-member execution
  blocks without adding schema. A future richer section model may still be needed for explicit
  type, rounds, common-load normalization, and section actions.

### Custom exercises

Fitbod custom exercises include:
- name,
- primary and secondary muscles,
- reps or timed tracking,
- weight-based or bodyweight tracking,
- unilateral or bilateral,
- equipment,
- private user library,
- saved-workout inclusion,
- recovery and calorie contribution.

Limitations from Fitbod's docs:
- custom exercises are not automatically recommended by Fitbod's algorithm,
- custom exercise details cannot be edited after creation.

HypertrophyOS implication:
- HypertrophyOS should exceed Fitbod here: custom exercises should be editable and eligible for generation when metadata is complete.

### Feedback loops

Fitbod documents several feedback surfaces:
- recommend more,
- recommend less,
- exclude exercises,
- RIR / exertion,
- no-more-reps style failure signal,
- injuries and limitations,
- exercise notes.

HypertrophyOS implication:
- Treat feedback as source records, not UI-only flags. Feedback should influence generator eligibility, replacement ranking, progression, and future explainability.

### Reports and analytics

Fitbod's progress surface includes:
- workout reports,
- weekly set targets,
- records and metrics,
- live heart-rate tracking,
- year-in-review reports,
- muscle recovery,
- body composition,
- progress/performance tracking,
- strength and estimated-max trends.

HypertrophyOS implication:
- Workout completion needs a report screen. Longer-term analytics should expose "all workouts" versus "active program" and make volume/target/recovery effects clear.

### Platform and ecosystem

Fitbod's current help center documents:
- Apple Health,
- Apple Watch,
- Apple AirPods Pro support,
- Health Connect on Android,
- Wear OS on Android,
- iOS widgets,
- Clubs beta.

HypertrophyOS implication:
- PWA remains the correct first launch path, but native/platform work should be kept as P5. Avoid promising these surfaces before local-first core parity works.

## Fitbod vs MacroFactor Workouts product distinction

Fitbod is strongest at:
- recovery-aware daily workout generation,
- body map/recovery presentation,
- quick swap/replacement flows,
- integrated workout reports,
- wearable/platform surfaces.

MacroFactor Workouts is strongest at:
- structured multi-cycle programs,
- editable program targets,
- RIR-aware smart progression,
- equipment-aware progression constraints,
- detailed program import/export and dashboard analytics.

HypertrophyOS should combine the functional shape:
- Fitbod-like daily recommendation and recovery,
- MacroFactor-like program/template/progression architecture,
- Strong/Hevy-like fast manual logging,
- open-source local ownership and transparent engine explanations.

## Parity matrix

Status key: Built = present in the current web app; Partial = some foundation exists but not full parity; Missing = not implemented; Excluded = intentionally out of scope.

| Area | Fitbod capability | HypertrophyOS status | Notes / desired HypertrophyOS shape |
|---|---|---:|---|
| Core navigation | Workout, Body, Targets, Log/Profile surfaces | Built | Current app follows the four-surface structure. Keep original visual language. |
| Exercise library | Search, filter, detail pages, equipment and muscle metadata | Built | The raw snapshot still has 272 rows without source secondaries; app normalization now records 199 conservative links and 73 reviewed primary-only outcomes, while all raw force/mechanic gaps have explicit positive or intentional-null runtime outcomes. Offline-image validation remains. Equipment gaps and bodyweight fractions now have app-side coverage. |
| Exercise media | Demonstration videos / how-to media | Excluded | Keep excluded for licensing and scope. Use text instructions and openly licensed static images only. |
| Manual workouts | Create workout from scratch, add exercises, log sets | Built | Continue preserving kg internally and lb/kg display conversion. |
| Generated workouts | Recovery-aware generated sessions from plan settings | Built | Generator exists; plan inputs need more Fitbod-parity controls. |
| Rest timer | Auto rest timer and per-exercise rest durations | Built / Partial | Timer starts from explicit slot prescriptions or the settings fallback, active sessions can apply a transient session-wide override to subsequent non-warm-up sets, generated and newly manually added slots apply a persistent exercise-specific feedback default when no explicit slot target exists, generated rep-based strength slots otherwise derive movement-aware defaults from the experience base (compound 1.25x, isolation 0.75x, other 1x, rounded to 15 seconds), and active sessions support pause/resume/restart/skip plus transient +/-15-second adjustment without changing the prescription; accessible audio/haptic feedback and best-effort browser alerts are included, while reliable delivery after page termination and scheduled background reminders remain future work. |
| Plate calculator | Barbell plate loading helper | Built | Recently added. Keep unit-aware and configurable. |
| Warm-up sets | Automatic warm-up prescriptions | Built / Partial | Generated eligible compounds now carry centralized ramp prescriptions, and saved/program exercise slots can author up to four ordered reps-plus-kg ramps; standard/guided/activity logging records each planned warm-up as an actual excluded-from-analytics set and transiently hides completed rows without changing source data. Notification polish and richer percentage-based schemes remain. |
| Supersets/circuits | Group exercises and run them back-to-back | Built / Partial | Generator groups two or three non-competing strength exercises contiguously, active workout renders alternating pair blocks or round-based circuit blocks, and the standard view can manually group/ungroup strength slots; common-load normalization remains out of scope. |
| Timed intervals | Timed exercise mode | Built / Partial | Cardio/stretching slots and one generated non-focus strength slot use the countdown-backed duration logger; the offline catalog includes a fixed six-round cardio interval with round progress and target-duration carry-forward, and saved/program prescription editors can author fixed timed rounds. Explicit browser alerts now complement timer completion when permitted; reliable background delivery after page termination remains future work. |
| Cardio logging | Duration, distance, incline, resistance | Built / Partial | Active workout cards now write and edit the existing duration/distance/incline/resistance fields; generator adds one eligible cardio slot when enabled, and the on-demand catalog includes a fixed-duration cardio starter, while richer cardio programming remains. |
| Add set / notes | Add sets and free-form notes during logging | Built / Partial | Standard strength/activity cards and guided strength logging accept optional notes; Copy Last carries them forward, both active strength surfaces can edit existing notes, and completed detail/history render them. |
| Exercise replacement | Replace with similar movement/equipment option | Built / Partial | Standard active-workout cards, standalone saved-workout editors, and structured program-day editors now offer deterministic, muscle/equipment-aware replacement before any future set is logged; program-derived active sessions default to session-only, source program editing can apply to all future uses, and the program editor can now apply a ranked replacement only to the current cycle without rewriting history; broader movement-pattern replacement remains a future extension. |
| Excluded exercises | Block exercises from recommendations | Built / Partial | Exercise detail can persist exclusions; the generator honors them when an eligible alternative exists. |
| Preferred exercises | Prefer/favorite exercises in generation | Built / Partial | Exercise detail and completed-workout cards persist explicit rating and recommend more/less feedback; broader replacement UX remains. |
| Custom exercises | User-created exercises | Built / Partial | Local custom strength, cardio, and stretching records now support full metadata, canonical muscles, library CRUD, manual activity logging, strength-generator integration, and backup; custom activity auto-recommendation, media, and richer movement fields remain future work. |
| Saved workouts | Save sessions and reuse later | Built | Workout Home saves completed or planned sessions as local templates, supports start/edit/duplicate/rename/delete, and provides additive JSON import/export. |
| Saved workout adaptation | Original weights, current recommendations, or latest logged weights | Built | Starting a saved template offers original-template, latest-logged, current-recommendation, or fresh recovery/equipment-aware generation while leaving the template unchanged. |
| On-demand workouts | Browse prebuilt/guided sessions | Built / Partial | Workout Home ships fourteen fully bundled, offline-resolvable authored sessions across bodyweight, dumbbell, barbell, cable, kettlebell, cardio, and mobility paths; timed activity presets route through the existing duration logger, while broader authored catalog and self-host extension remain future work. |
| Exercise plans/programs | Multi-week plans such as "Beginner Strength" | Built / Partial | Local structured Programs support active/library/completed status, current-plan smart generation, four bundled authored starter plans including an equipment-free Bodyweight Base path, a build-from-scratch shell with blank days and addable exercise slots, explicit ordered rest slots with safe pointer skipping, program-day exercise add/reorder/remove controls, ordered template days, editable cadence/goal snapshots (cycles, frequency, training days, duration, split, and goal), inline day prescription editing with optional per-slot min/max rep bounds, reps-first/weight-first progression mode, explicit selected-day, current-cycle-only, or all-matching-program-slot apply scope, additive cycle overlays merged before progression/deload, current-cycle-only ranked exercise replacement, revision-safe generated-program regeneration after history that retains prior template provenance, and ranked source-exercise replacement, cycle pointers, schedules, scheduled first/last-cycle deloads, program-derived workouts with current logged-history progression recommendations, an explicit session-replacement-to-future-program update choice, completed-program restart without deleting prior logs, duplication, and portable JSON; richer multi-slot cycle structure and boundary deload remain future work. |
| Guided workout mode | Step-by-step exercise/set flow | Built / Partial | Guided workout mode provides one exercise/set flow with quick logging, the latest completed same-exercise performance, rest behavior, warm-ups, effort, notes, feedback, in-place correction or confirmed removal of logged rows, and automatic advance after the final prescribed working set or activity round while retaining manual previous/next navigation; wearable-specific surfaces remain future work. |
| Workout sharing | Share completed/planned workout summaries | Built / Partial | Completed reports support Web Share text, clipboard fallback, local dependency-free SVG card download, and browser-rasterized PNG card download; planned/in-progress sessions share prescription-only text without completed metrics; social/public-link sharing remains future work. |
| Workout report | Post-workout summary with records, volume, muscles, calories | Built / Partial | Completed workout detail now renders derived duration, volume, calories, PRs, target progress, recovery impact, and next-session hints; per-exercise persisted progression actions/reasons appear alongside logged rows, and it also offers a one-click full JSON backup reminder separate from report sharing. |
| Exercise rating | In-workout feedback for recommendation quality | Built / Partial | Library detail, completed-workout cards, standard/activity active cards, and guided strength logging persist 1–5 ratings plus more/less/exclude preferences; richer explainability remains. |
| Reps in reserve / no-more-reps | Capture effort and failure proximity | Built / Partial | `ExerciseSet.rir` and `hitFailure` are persisted through standard and guided logging, included in backup normalization, and consumed by progression recommendations; saved/program slots can carry optional target RIR, paired min/max rep bounds, and a per-slot reps-first/weight-first mode that pre-fills effort and constrains the next recommendation without replacing actual logged effort. Rep-based logging also preserves optional actual partial-rep counts; each partial now contributes conservative 0.5 load-rep credit to derived volume and recovery, while full-rep strength/PR/progression semantics remain unchanged. |
| Max effort day / PR prompts | Prompt high-effort attempts when ready | Built / Partial | Workout Home now shows one derived controlled-top-set prompt after consistent recent sessions, recovered primary muscles, stable recent est-1RM performance, and a non-failure/cooldown guard; it does not prescribe a one-rep max or mutate a workout. |
| Workout pause/stop controls | Pause, cancel, finish, backfill past sessions | Built / Partial | Pausing preserves the local workout and its sets, paused sessions remain visible on Workout Home, and Resume returns them to the active flow; Finish confirms a derived working-set summary and Discard confirms the destructive removal of all logged rows before returning Home, while History can create dated completed shells and completed reports can reopen the logger for editing; broader cancel/stop polish remains. |
| Workout schedule | Weekly training goal/schedule and reminders | Built / Partial | Plan and Program schedules now surface today's training/rest status and session duration on Workout Home; browser reminders remain future work. |
| Fitness goal | Muscle tone, bodybuilding, strength, powerlifting, general fitness, Olympic weightlifting | Partial | Current goals are simpler. Expand only where generator prescriptions change. |
| Fitness discipline | Plan-level training discipline selector | Built / Partial | My Plan and onboarding persist general fitness, bodybuilding, powerlifting, or Olympic weightlifting; the pure generator applies transparent movement-ranking preferences while goal rep ranges remain independent. Richer discipline-specific programming remains future work. |
| Experience | Beginner/intermediate/advanced | Built | Used by generator/recovery after support pass. |
| Splits | PPL and other split choices | Built / Partial | Full Body, Upper / Lower, and Push / Pull / Legs now share generator-backed options and explain their session pattern plus frequency/focus tradeoff in onboarding and Plan; adding more split patterns remains a later extension. |
| Focus exercises | Prioritize selected cornerstone lifts | Built / Partial | My Plan and structured programs now store up to three searchable strength-lift ids; generated program creation applies the selected program snapshot and the program settings editor can replace or clear it without rebuilding existing days or logs. Explicit regeneration reapplies the stored intent to a clean block in place or creates a new current revision after history/current-revision edits while retaining prior template provenance. |
| Focus areas | Prioritize body areas/muscles | Built / Partial | Plan and the program settings editor store weighted focus-muscle points plus a separately capped deprioritized-muscle list; generated creation applies them to the copied generation plan, and post-creation edits update the portable program intent without mutating My Plan, stable program days, or logs. Explicit regeneration can apply the intent to a clean block or a new revision after history/current-revision edits, retaining prior source rows. |
| Target muscles / pick muscles | Generate a workout around chosen muscles | Built / Partial | Workout Home offers a today-only picker across the 14 canonical muscle groups plus transient per-session duration, equipment, and bodyweight-only overrides; the shared generator keeps recovery and plan safeguards, and the saved plan/gym profile remains unchanged. |
| Exercise diversity | More consistent vs more varied recommendations | Built / Partial | Plan now explains the Consistent/Balanced/Varied tradeoff, and each generated session records the active rotation preference in its explanation; recovery, equipment, and eligibility guards still take precedence. |
| Gym profiles | Named locations and equipment sets | Built / Partial | Plan owns full profile editing; Workout Home now shows the active equipment context, configured machine-station count, and offers fast switching. Richer location metadata remains out of scope. |
| Equipment inventory | Available equipment and equipment weights | Built / Partial | Plan and named gym profiles store exact fallback, dumbbell, kettlebell, cable, machine, bar, and per-side plate inventories; banded movements accept conservative estimated resistance checkpoints, and named machine stations can map machine exercises to station-specific stack loads/increments. |
| Bodyweight-only | Toggle bodyweight-only workouts | Built / Partial | Per-exercise bodyweight load fractions now feed recovery/strength; keep tuning as real logs accumulate. |
| Cardio preferences | Add cardio to plan | Built / Partial | Plan toggle now adds one eligible cardio slot to generated workouts; richer cardio programming and UI controls remain. |
| Stretching / mobility | Dynamic, static, primers, soft tissue, warm-up routines | Built / Partial | Plan toggle now adds one eligible timed stretching slot; richer mobility sequencing remains. |
| Pregnancy mode | Pregnancy-aware workout constraints | Missing | If built, make it cautious, transparent, and clearly not medical advice. |
| Injuries / limitations | Avoid or modify movements around injuries | Built / Partial | `PlanConfig` now stores six known conservative movement-family tags. New generator recommendations and replacement candidates filter explicit matching markers and explain the active labels; the existing free-form note remains advisory. Pregnancy mode, medical assessment, and automatic modification remain future work. |
| Body tab recovery | Muscle recovery percentage and body map | Built | Keep transparent model, not Fitbod's proprietary formula. |
| Body tab strength | Overall and per-muscle strength, est-1RM trends | Built | Current strength engine and charts cover most core parity. |
| Body composition | Weight/body fat/measurements tracking | Built | Body stores local weight, body-fat, and measurement snapshots with history and trends; Workout Home also surfaces the latest local weight/body-fat trend; platform sync remains a later P5 decision. |
| Progress photos | Local photo storage/comparison | Built / Partial | Body stores, compares, deletes, and full-backup-restores local pose-tagged photos; upload/sync is intentionally excluded from the first local-first release. |
| Weekly targets | Weekly set targets by muscle group | Built | Already follows primary=1 / secondary=0.5 weighting. |
| Exercise history | Per-exercise results and trends | Built | Add exercise percentiles later if source data/privacy model supports it. |
| Workout history | Calendar, past workouts, volume, calories, records | Built | Add richer report/share flow. |
| Achievements/rewards | Badges, milestones, streaks, Fitbod Rewards-like motivation | Built / Partial | Achievements exist. Fitbod Rewards specifically is not needed unless replacing with non-monetized local milestones. |
| Explainability | Why this workout/exercise/weight was chosen | Built / Partial | Generated workouts persist deterministic session and exercise-selection reasons; active standard, guided, activity, and workout-detail surfaces expose selection context, while persisted progression actions/reasons explain target changes and richer insights remain future work. |
| Coach chat | Chat-style training interpreter/analyst/coach | Missing | Watchlist only; build after explainable engines and local privacy posture are settled. |
| Apple Health | Workouts, calories, body metrics sync | Missing | Requires native wrapper or user-mediated export/import. |
| Apple Watch | Log sets, timer, heart rate | Missing | Requires native companion app. |
| Live Activities | iOS lock-screen/live workout surfaces | Missing | Native iOS phase, not browser-only. |
| iOS widgets | Widget surfaces | Missing | Native/iOS phase; web PWA can add installability first. |
| Wear OS | Android wearable app | Missing | Later native/platform phase. |
| Android Health Connect | Android health sync | Missing | Later native/platform phase. |
| Strava / Fitbit | Ecosystem integrations | Missing | Needs account/auth/backend or per-device auth. |
| Bluetooth heart rate | Live heart-rate capture from compatible devices | Missing | Browser support is possible but uneven; native support is stronger. |
| Accounts/sync | Cross-device sync | Missing | Optional self-hosted backend; keep local-first and open-source. |
| Data import/export | CSV portability | Built | This is core to self-host trust. |
| Subscription management | Paid subscription controls | Excluded | Not relevant for a free open-source app. Replace with donation/support links only if desired. |
| Clubs/community | Beta group/community feature | Missing / Decision needed | Old docs said no social. Update scope: optional P5/P6 self-hosted clubs, disabled by default. |

## Roadmap implications

### P4A - Self-hosted PWA and install polish

Already started: manifest, service worker, icons, deployment headers, self-hosting docs, production route splitting.

Finish:
- Install prompts and iOS home-screen guidance.
- Offline verification for app shell and local data.
- Full local/static exercise images or a documented optional media bundle.

### P4B - Onboarding and plan completeness

Add a proper first-run wizard and plan editor for:
- Fitness goal / discipline.
- Experience, workouts per week, workout duration, schedule days.
- Location/gym profile and equipment inventory, including available weights.
- Split, exercise diversity, focus exercises, target muscles/focus areas.
- Warm-up sets, circuits/supersets, timed intervals, cardio, stretching, bodyweight-only.
- Excluded/preferred exercises.
- Injuries/limitations and pregnancy mode as conservative constraints.

### P4C - Workout execution parity

Build the missing active-session features:
- Guided workout mode.
- Saved workouts with adaptation options.
- On-demand workout templates.
- Exercise rating / recommend more / recommend less.
- Safe session-only exercise replacement with similar-muscle alternatives.
- Activity-aware cardio and timed/stretching logging over the existing local `ExerciseSet` fields.
- First-class generated superset/circuit execution blocks (two or three compatible members) plus standard-view manual grouping/ungrouping.
- Reps-in-reserve, no-more-reps, failure/effort feedback.
- Better pause, finish, report, and share flows.
- Strength timed-interval conversion using the existing duration logger; fixed multi-round timed
  authoring now reuses saved/program prescription editors, while round-specific variation remains.

### P4D - Body, reports, and progress

Add:
- Body composition metrics and local progress photos.
- Post-workout report screen.
- Generator/exercise/weight explanations.
- Exercise percentiles only if HypertrophyOS can define an ethical, local or opt-in aggregate data model.

### P5 - Native/platform integrations

Add only after the PWA/local app is solid:
- Optional self-hosted account/sync backend.
- Apple Health, Apple Watch, Live Activities, and iOS widgets.
- Android Health Connect and Wear OS.
- Strava/Fitbit and other third-party integrations.
- Bluetooth heart-rate capture.

### P6 - Optional community

If the project wants parity with Fitbod Clubs, design an open-source version as:
- Self-hosted, instance-local clubs.
- Private by default.
- No public feed required.
- Easy to disable for solo users.
- Clear export/delete controls.

## Scope corrections

- Replace "Fitbod has no social/community features" with "Fitbod has a beta Clubs feature; HypertrophyOS community is an optional later-phase decision."
- Keep exercise videos/how-to media out of scope. Text instructions, static images, and local diagrams remain in scope.
- Keep paid subscription management out of scope. The project goal is free and open source.
- Treat native mobile integrations as later platform work. The current app is a React/Vite web app and PWA; do not silently migrate it to React Native or SwiftUI.
