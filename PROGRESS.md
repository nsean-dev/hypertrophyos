# PROGRESS — Build Handoff Log

*Shared between Cowork (design) and Claude Code (build). Keep it current so either side can pick up the thread. Newest at top.*

- **Progression history integrity + duration contract (2026-09-26):** Saved-template `latest_logged` and `current_recommendation` paths, plus program progression, now share one read-only Dexie snapshot for historical `WorkoutExercise` prescriptions and `ExerciseSet` performance. Real IndexedDB cross-connection regressions reproduce the former mixed recommendation and stale-template fallback after a concurrent parent/set deletion, and verify coherent results. When no target load exists, fallback selection excludes warm-ups and rows without positive reps; regression covers a heavier warm-up and rep-less row. UX decision: retain the supported **10–180 minute** range for quick and long sessions, and describe it as a generator time-budget target rather than guaranteed elapsed duration; `Data-Model.md` now matches. No runtime range or preset-control change made. Verification: **145/145 files, 2,396/2,396 tests, unhandled=0 PASS**; lint, TypeScript/production build, public-build check (**1,804 files; 1,746 exercise images**), and `git diff --check` **PASS**. The known entry-chunk warning remains (**742.48 KB minified / 172.50 KB gzip**).

- **Bundle-size audit (2026-09-26, report-only):** An in-memory Vite build (`write: false`) measured the entry at **742,481 B / 171,222 B gzip** and the shared `ui` chunk at **209,053 B / 50,641 B gzip**. Rollup’s module report attributes the entry’s largest contributions to React DOM’s production client (452,138 rendered bytes) and `exercisesLean.json` (309,601 rendered bytes), pulled into startup through `App.tsx` → `db/content.ts` hydration. The shared chunk is dominated by `db/operations.ts` (233,873 rendered bytes) and `generator.ts` (47,648 rendered bytes). Screens are already route-lazy. This warning is an optimization lead, not by itself proof of a user-visible regression; any split must preserve catalog startup behavior and the PWA’s offline shell. No source change made.

- **Code-review finding — progression fallback load (2026-09-26):** The new load-match guard correctly compares logged working-set loads with a positive prior target, but `highestLoggedWeight` selected across every performance row. This could let warm-up or null-rep loads seed a prescription and cause a false hold. Fixed by deriving the fallback only from non-warm-up rows with positive reps and positive finite load; see the progression-history integrity entry above. The four pre-existing progression-owned files remain untouched.

- **Primary integration and UX review (2026-09-26):** Fast-forwarded the consistent CSV snapshot fix (`56f0256`) into `master`. On the combined primary tree—including the separately preserved progression edits—the full suite passed **143/143 files, 2,393/2,393 tests, unhandled=0**; lint, production/public build (**1,804 files; 1,746 exercise images**), and `git diff --check` also passed. Design drift: saved `PlanConfig.session_duration_min` was documented as **15–90**, while UI/storage/backup supported **10–180**. UX decision and documentation alignment are recorded in the newer progression-history/duration entry above; no runtime range change was needed.

- **Review fix — consistent workout CSV exports (2026-09-26):** `exportWorkoutsCsv` now reads logged sets, referenced workout slots, and referenced custom-exercise names in one read-only Dexie transaction. This prevents a concurrent multi-table deletion from exporting an orphaned set as `Unknown`, and makes custom-name exports reflect persisted cross-tab renames rather than a stale per-tab cache. Added real IndexedDB concurrency regressions for atomic deletion and custom-name rename. Full suite **143/143 files, 2,388/2,388 tests, unhandled=0 PASS**; lint, production build, public-build check (**1,804 files; 1,746 exercise images**), and `git diff --check` **PASS**. The existing entry-chunk warning remains **742.48 KB minified / 172.51 KB gzip**. npm audit reports **0 production advisories** and **7 development-tree advisories** (4 moderate, 3 high); dependency remediation remains separate.

- **Design-sync correction — engine config and strength invariant (2026-09-26):** Current
  `GENERATOR_CONFIG.selectionScoring` includes `recentlyUsedBonus`, `variedNoveltyBonus`, and
  `balancedBonus`; the earlier note below that these were hard-coded is stale (the config change is
  in `2066a7a`). Removed the contradictory Strength-Scoring-Spec §7 tuning item: normalized
  secondary contribution is fixed at 0.5 (primary 1.0) by the shared taxonomy contract and is not a
  `StrengthConfig` knob. One design question remains open: the generator spec says Strength **3–6**,
  while code prescribes **4–6**; keep current behavior until product intent is settled.

- **Review — program JSON import recovery (2026-09-26):** Added a UI regression for a rejected additive program import: verifies actionable retry, file-input cleanup, restored trigger focus, and a successful retry reading/importing the same pack. Focused and full suites **142/142 files, 2,391/2,391 tests, unhandled=0 PASS**; lint, TypeScript/production build, public-build check (**1,804 files; 1,746 exercise images**), and `git diff --check` **PASS**. Existing entry chunk warning remains **742.48 KB minified / 172.50 KB gzip**.

- **Review — saved-workout replacement retry failure (2026-09-26):** Added a UI regression proving a rejected replacement write preserves the saved exercise and picker, exposes a Retry action, and retries the same slot/candidate before closing the picker on success. Focused test and full suite **142/142 files, 2,390/2,390 tests, unhandled=0 PASS**; lint, TypeScript/production build, public-build check (**1,804 files; 1,746 exercise images**), and `git diff --check` **PASS**. Existing entry chunk warning remains **742.48 KB minified / 172.50 KB gzip**.

- **Spec clarification — empty progression inventory (2026-09-26):** Documented that an omitted or empty exact-weight list uses the configured increment, while a nonempty list is authoritative. This matches `normalizeAvailableWeights` in `progression.ts` and the existing empty-inventory regression in `progression.test.ts`; progression behavior is unchanged.

- **Engine config — centralize Body fresh-muscle cutoff (2026-09-26):** Moved the existing inclusive 90% fresh-count threshold into `RECOVERY_CONFIG` and documented it as a presentation-only setting that does not change recovery math. Added a 90% included / 89% excluded boundary regression. Commit `e497976`. Full suite **142/142 files, 2,384/2,384 tests PASS**; lint, TypeScript/production build, public-build check (**1,804 files; 1,746 exercise images**), and `git diff --check` **PASS**. Existing entry-chunk warning: **742.48 KB minified / 172.51 KB gzip**.

- **Review fix — exercise-history variability wiring (2026-09-26):** Replacement ranking now receives per-exercise logged timestamps and checks them at picker render time, so old rows expire and future-dated rows become eligible only when their timestamp arrives; unavailable history remains distinct from known-empty history. Generator fetch now covers the maximum configured recovery, strength-recency, and variability windows. Added helper, hook, UI-wiring, cutoff/future-date, and longer-window regression coverage. Lint **PASS**; full suite **142/142 files, 2,351/2,351 tests, unhandled=0 PASS**; TypeScript/production build and public-build validation (**1,804 files; 1,746 exercise images**) **PASS**. Existing entry-chunk warning remains **742.36 KB minified / 172.46 KB gzip**.

- **Design sync — 2026-09-26:** Reviewed schema/logging types, taxonomy, engine contracts, scope, and source-of-truth behavior. The reviewed ExerciseSet/SetSegment kg fields and normalized muscle links match the data model; the raw-label map matches all 14 canonical groups; recovery decay and Epley/Brzycki scoring formulas match their specs; generator stages 1–7 have corresponding implementation; no video/social feature code was found; analytics derive from logged source rows. Remaining drift: generator code uses strength reps 4–6 while the spec says 3–6; reconcile the written range with the intended product behavior before changing either. Strength spec §7 calls secondary contribution tunable, but §2 and the project invariant fix it at primary 1.0 / secondary 0.5 and code uses normalized `m.weight`; remove that stale tuning option from the design. The former fresh-threshold drift is resolved by `e497976`: inclusive 90% presentation cutoff is now in `RECOVERY_CONFIG` and the recovery spec.

- **Review — grouped-bout mutation and restore validation drift (2026-09-26):** Closed by `77e29ca` and `fda2f03`. Grouped child add/update, grouped-parent corrections, and v9 backup normalization now reject malformed values at their operation boundary instead of rounding, clamping, or clearing them. Patch semantics preserve `undefined` as omitted and `null` as an explicit clear; invalid timestamp edits use the existing positive-timestamp fallback. Added regressions for malformed parent/child changes and atomic restore rejection. Current full suite **142/142 files, 2,384/2,384 tests PASS**; lint, TypeScript/production build, public-build check (**1,804 files; 1,746 exercise images**), and `git diff --check` **PASS**.

- **Review — replacement-history recency boundaries (2026-09-26):** Closed by commit `575f4d1`. `useRecentExerciseTimestamps` retains future-dated non-warm-up rows; replacement ranking evaluates those timestamps against a fresh render-time `now`, so future rows become eligible and expired rows age out without requiring a database write. Hook and ranking regressions cover future timestamps and expiry. This supersedes the earlier note that future rows could remain absent until a query refresh.

- **Review — generator variability history horizon (2026-09-26):** `getCurrentGeneratorInput` now includes `GENERATOR_CONFIG.recentExerciseWindowDays` in its fetch horizon, closing the earlier >42-day gap; an integration regression covers a window longer than recovery/strength history. The fixture scope issue was corrected. Current verification: build and public-build check **PASS** (1,804 files / 1,746 exercise images); focused generator, replacement, history, database, and UI tests **833/833 PASS**; full suite **142/142 files, 2,350/2,350 tests PASS**. `git diff --check` is clean. No additional feature-source change made during review.

- **P4 — Reject incomplete versioned backup tables (2026-09-26):** Missing additive table arrays
  now default to empty only for backup versions before that table was introduced; from its
  introduction onward, a missing or non-array key rejects normalization before the replace
  transaction can clear local records. This preserves v1–v9 restore compatibility and the existing
  v1–v8 empty-SetSegment behavior without changing JSON format v9 or Dexie schema v11. Added
  coverage for all 10 additive tables and a restore test proving persisted rows survive a malformed
  current-version backup; completed the v9 segment fixture with all required arrays. Focused backup
  and segment tests **462/462 PASS**; full suite **142/142 files, 2,343/2,343 tests, unhandled=0
  PASS**; lint, TypeScript/production build, public-build validation (**1,804 files; 1,746 exercise
  images**), and `git diff --check` **PASS**. Existing entry-chunk warning remains **742.36 KB
  minified / 172.46 KB gzip**.

- **Engine config — centralize generator selection-score weights (2026-09-26):** Moved the existing
  compound bonus, equipment tiers/fallback, consistent/varied/balanced bonuses, and weekly weighted-
  target credit into `GENERATOR_CONFIG`; defaults and generated ranking behavior are unchanged.
  Updated `Workout-Generator-Spec.md` to make these soft preferences and tunable weights explicit.
  Added custom-config tests for each score family and the weekly-capacity warning. Generator tests
  **91/91 PASS**; full suite **142/142 files, 2,332/2,332 tests, unhandled=0 PASS**; lint,
  TypeScript/production build, public-build validation (**1,804 files; 1,746 exercise images**),
  and `git diff --check` **PASS**. The existing entry-chunk warning remains **742.36 KB minified /
  172.47 KB gzip**. The rep-range and secondary-scoring wording questions in the design-sync note
  remain open; do not change their behavior without settling the written intent.

- **Design-sync follow-up — remaining generator/strength drift (2026-09-26):** The previously
  logged PWA update and restore-disclosure findings are closed by `5f97e9c` and `2f491d3`.
  Three contract mismatches remain from this read-only pass:
  - `Workout-Generator-Spec.md:223` specifies Strength **3–6**, while
    `app/src/engines/generator.ts:290` prescribes **4–6**. Commit `d064e580` intentionally kept
    the code range when widening hypertrophy reps; reconcile the written range with that choice or
    change code if 3–6 is still the design.
  - The generator spec says variability bonus/penalty weights are tunable
    (`Workout-Generator-Spec.md:304`), but `rankExercise` hard-codes +25 for consistent/varied and
    +12 for balanced (`app/src/engines/generator.ts:839-841`); `GeneratorConfig` has no matching
    fields. Per the engine-config invariant, expose these as config values or explicitly make them
    fixed design constants.
  - `Strength-Scoring-Spec.md:213` lists secondary-muscle scoring as configurable on/off/weight,
    but `app/src/engines/strength.ts:231-232` uses normalized `ExerciseMuscle.weight` directly,
    matching the global primary 1.0 / secondary 0.5 invariant. Remove the stale tuning item or
    resolve the intended exception before changing code.
  No production or design-spec changes were made in this review; the rep-range intent remains an
  explicit decision rather than an inferred behavior change.

- **P4 — Disclose all replaced data in the backup-restore confirmation (2026-09-26):** The
  destructive Settings warning now names workout logs (sets and grouped bouts), saved workout
  templates, programs/current-cycle changes, custom exercises, settings/plan, exercise feedback,
  body measurements/photos, and gym profiles/equipment. This matches the restore transaction's
  source tables; restore behavior and JSON formats are unchanged. Extended the exact-copy test to
  require the previously omitted templates, current-cycle changes, and gym equipment. Settings
  tests **32/32 PASS**; full suite **142/142 files, 2,330/2,330 tests, unhandled=0 PASS**; lint,
  TypeScript/production build, public-build validation (**1,804 files; 1,746 exercise images**),
  and `git diff --check` **PASS**. Next: continue the remaining source/design audit; device-side PWA
  update and offline validation still needs real-device testing.

- **P4 — Keep the active PWA shell stable during online updates (2026-09-26):** Same-origin
  navigation now serves the active worker's own build-specific root before attempting the network,
  so a reachable newer deployment cannot replace the current app HTML before the user applies its
  waiting worker. If the shell is missing or CacheStorage fails, navigation and cache-first app
  assets fall back to network; offline navigation retains its explicit 503 response. The runtime
  regression covers offline shell use, an online waiting deployment, and CacheStorage failure for
  both navigation and a generated asset. Updated `Offline-Content-Spec.md`. Focused service-worker
  runtime tests **5/5 PASS**; full suite **142/142 files, 2,330/2,330 tests, unhandled=0 PASS**;
  lint, TypeScript/production build, public-build validation (**1,804 files; 1,746 exercise
  images**), and `git diff --check` **PASS**. Existing Vite entry warning remains **742.36 KB
  minified / 172.46 KB gzip**.

- **Design-sync review — PWA update gating and restore disclosure (2026-09-26):** Two code-level
  mismatches remain. `app/public/sw.js` handles navigations network-first and uses its build-specific
  cached root only after a fetch failure, while `Offline-Content-Spec.md` says navigation stays on
  the active worker's shell until activation. A VM reproduction with an old root cached and a
  successful network response from a new deployment returned the new deployment HTML; the runtime
  test covers only the offline fallback for this old-worker case. Code should serve the active
  worker's shell for navigation until activation and add a successful-online-navigation regression.
  Separately, the destructive restore confirmation in `Settings.tsx` omits saved workout templates
  and gym equipment, although full restore clears `workoutTemplates`, `templateExercises`, and
  `gymEquipment`. Code should name those records and extend its exact-copy test. Focused service-
  worker and Settings tests **37/37 PASS**; these pass against current behavior/text and do not close
  either finding. No source fix was made in this review.

- **P3 — Configure the strength estimator without changing its default (2026-09-26):** Closed the
  documented Epley/Brzycki selector gap. `STRENGTH_CONFIG.estimator` now selects the formula,
  defaulting to Epley; formula-specific observed-set caps are 12 (Epley) and 9 (Brzycki). The
  Brzycki cap follows its original paper's stated useful range below 10 reps; inverse projections
  above 9 remain explicitly approximate. The selector now flows through working-set 1RMs, PRs,
  strength scores, reports, max-effort checks, Exercise History projections, and related-lift
  generator seeding. Generator config injection is optional and transient; no schema, backup, or
  persisted data changed. Updated the strength, data-model, technical-design, and max-effort specs.
  A local Qwen3.6 review surfaced the missing selector; its later concerns about invalid inverse
  targets and the rep cap were checked against the implementation and original formula source, and
  did not reproduce.
  Focused tests: strength **44/44**, generator **89/89**; full suite **142/142 files, 2,330/2,330
  tests, unhandled=0 PASS**; lint, TypeScript/production build, public-build check (**1,804 files;
  1,746 exercise images**), and `git diff --check` **PASS**. The existing Vite entry warning remains
  **742.36 KB minified / 172.46 KB gzip**; no chunking change was made.

- **P4 report — withhold mixed-activity calorie estimates (2026-09-26):** Resistance MET calories
  are now unavailable for any report containing a typed `timed` row or a legacy positive-duration
  row; the shared detector keeps the engine and report UI aligned. The enhanced report now gives the
  estimator all report-time-filtered source rows instead of filtering timed rows out first. Detail
  shows an unavailable marker and explanation, while text/card exports omit the estimate. A local
  Qwen3.6 review prompted end-to-end detail coverage; a second review caught and corrected a weak
  card fixture so it includes both resistance work and timed activity. Its apparent as-of filtering
  concern was refuted against both loaders' `filterSetsAt(..., reportAt)` calls. Focused tests
  **86/86 PASS**; full suite **142/142 files, 2,324/2,324 tests, unhandled=0 PASS**; lint, production
  build/public-build validation (**1,804 files; 1,746 exercise images**), and `git diff --check`
  **PASS**.

- **Design-sync follow-up (2026-09-26):** Qualified `Dataset-Profile.md` to match the committed
  best-effort image-cache contract: assets are bundled and attempted, but successful installation
  does not guarantee every photo is cached. Separately, `Strength-Scoring-Spec.md` §7 requests an
  Epley/Brzycki estimator choice in config, while `StrengthConfig` has no selector and both forward
  and inverse calculations hardcode Epley. Existing Epley behavior still matches its examples; no
  calculation defect was confirmed and no engine change was made during this review. If implemented,
  formula selection must cover 1RM estimation, inverse rep-max projections, and generator weight
  seeding consistently, with tests for both formulas.
  `Recovery-Model-Spec.md` §8 also lists partial-rep load credit as tunable, while the implementation
  centralizes `0.5` in `app/src/lib/reps.ts` outside `RECOVERY_CONFIG`. Volume and recovery share the
  helper, so the value is consistent today; if calibration is intended, code should expose one
  shared config path consumed by both rather than separate copies. No calculation defect was found.

- **PWA photo-cache contract review — distinguish emitted assets from cached assets (2026-09-26):** The repository contains **1,746 images / 98,671,281 bytes (~98.7 MB)**. `install` awaits the full bounded-batch precache before resolving `waitUntil`, while `Promise.allSettled` permits every image request to fail without rejecting worker installation; the worker logs failures and attempts to cache missed images on later online views. The runtime test explicitly covers successful installation when all image requests fail. Reconciled `Offline-Content-Spec.md`, `Free-First-Launch-Plan.md`, and `app/README.md`: the catalog is bundled and attempted, but only the launch-critical shell is guaranteed by successful installation. This documents existing behavior without changing it. Service-worker runtime tests **5/5 PASS**; production/public-build validation (**1,804 files; 1,746 exercise images**) and `git diff --check` **PASS**. First-install/update latency and actual offline image coverage still need real-device/network testing.

- **Startup-bundle review — no chunking change justified yet (2026-09-26):** All feature routes in
  `App.tsx` are already lazy-loaded. The remaining entry payload includes the exercise catalog
  through `hydrateCustomExercises`, which startup runs before selecting onboarding or the normal
  router. The entry is **742.36 KB minified / 172.46 KB gzip**; the 500 KB Vite warning is based on
  minified size, not the transferred gzip size. A local Qwen3.6 review agreed that moving the
  required startup hydration behind another dynamic import risks adding a request/latency without
  proving better first useful paint. No chunk configuration or warning threshold was changed.
  Revisit only with cold-load FCP/LCP measurements on representative mobile/slow-network profiles.

- **Settings test hygiene — settle mount-time storage checks (2026-09-26):** The `Settings` mount
  effect resolves storage-protection and quota checks asynchronously; synchronous tests were ending
  while those React state updates were pending. Added a test helper that waits for both visible
  “Checking...” controls to clear, and used it in the affected Settings tests. This is test-only;
  the UI and storage behavior are unchanged. A partial local Qwen3.6:35b-a3b-coding review also
  pointed to the mount effect; its incorrect claim that React `act` is deprecated was rejected
  against the installed React/testing setup. Settings tests **32/32 PASS** without `act(...)`
  warnings; full suite **142/142 files, 2,319/2,319 tests, unhandled=0 PASS** with no `act(...)`
  warnings; lint, production build/public-build validation (**1,804 files; 1,746 exercise
  images**), and `git diff --check` **PASS**.

- **Test hygiene — flush async React updates in affected tests (2026-09-26):** Wrapped the deferred
  save-promise releases in `act` for `CustomExerciseForm` and `ExerciseFeedbackControl`, and settled
  the completed-workout report effect inside `act` in the affected `WorkoutDetail` tests. This is
  test-only synchronization; app behavior and data contracts are unchanged. Focused tests **38/38
  PASS** without `act(...)` warnings; full suite **142/142 files, 2,319/2,319 tests, unhandled=0
  PASS**; lint, production build/public-build validation (**1,804 files; 1,746 exercise images**),
  and `git diff --check` **PASS**. The full suite still emits `act(...)` warnings from Settings
  tests, which need a separate trace. The build also reports a **742 KB minified entry chunk**
  (**172 KB gzip**) over Vite's 500 KB warning threshold; assess separately for a real load-time
  benefit before changing chunking.

- **P3 — Explain the last-weight generator fallback (2026-09-26):** When only a prior working
  weight is available, Stage 5 already applies its conservative fixed step and rounds through the
  active equipment loading constraints, but the generated workout did not explain that choice.
  It now records a reason for both an upward step and a load-limited result that does not advance;
  target-weight selection is unchanged. Updated `Workout-Generator-Spec.md` to make the explanation
  part of the contract. Generator tests **89/89 PASS**; full suite **142/142 files, 2,319/2,319
  tests, unhandled=0 PASS**; lint, production build/public-build validation (**1,804 files; 1,746
  exercise images**), and `git diff --check` **PASS**.

- **Strength-scoring review — no verified drift (2026-09-26):** A local Qwen3.6:35b-a3b-coding
  pass and direct cross-check of `Strength-Scoring-Spec.md` §§1–4 against `strength.ts` and its
  tests found no verified behavior/spec mismatch in Epley estimation, bodyweight loads, recency- and
  involvement-weighted scores, active-day as-of series, or deterministic PR ordering. The 38 focused
  engine tests pass. The ratio and region-weight calibration limits remain explicitly documented in
  §§2.1/3.1, rather than being implementation drift. Broader project review remains in progress.

- **P3 — Clarify recovery capacity map key (2026-09-26):** Corrected a stale inline comment that
  described the capacity map as grouped by local day. The implementation and `Recovery-Model-Spec.md`
  §4 already group by owning `Workout.id`; this is documentation-only and does not change behavior.
  The same-day and midnight-spanning workout regressions cover the grouping semantics. Focused
  recovery tests **31/31 PASS**; full suite **142/142 files, 2,319/2,319 tests, unhandled=0 PASS**;
  lint, production build/public-build validation (**1,804 files; 1,746 exercise images**), and
  `git diff --check` **PASS**.

- **P2 — Reject stale workout-slot set writes (2026-09-26):** `logSet` and `logGroupedSet` now
  verify that the referenced `WorkoutExercise` exists inside the same read-write transaction as
  insertion. Both include `workoutExercises` in the transaction scope shared with slot removal, so
  a stale submission rejects without creating an orphaned set or grouped-set child. Added operation
  tests for stale ordinary/grouped submissions and real IndexedDB coverage for both operation
  orders; each case checks the final source rows plus parseable JSON-backup and CSV exports. Updated
  the data-model, grouped-set, and activity-logging contracts; no schema or backup-version change.
  Qwen3.6:35b-a3b-coding's second review questioned the empty post-removal export assertions; the
  concern was checked against `removeWorkoutExercise`'s transactional set/segment cascade and was a
  false positive. Lint, production build/public-build validation, and the full suite pass (142/142
  files, 2,319/2,319 tests, `unhandled=0`). Existing orphan rows from earlier app versions are not
  automatically repaired; this closes new creation through the logger APIs, and any legacy-data
  repair should be handled separately to avoid silent data loss.

- **P4 — Continue recommendations from the previous workout prescription (2026-09-26):**
  `current_recommendation` repeatedly used the unchanged saved-template targets as its progression
  base. After a successful 3×8@100 session produced 3×9@100, the next successful 3×9@100 could
  recommend 3×9@100 again instead of advancing to 3×10@100; the same stale base could repeat a
  load increase. The history selector now pairs latest eligible set performance with that
  workout slot's recorded rep/load targets. Repeated starts build on those targets without changing
  the saved template; current slot sets, range, and mode remain authoritative, and an explicit
  current-cycle program override seeds its effective target. Legacy null targets still fall back
  to the current slot and logged load. Updated `Progression-Rules-Spec.md` and added selector,
  repeated-rep/load, cycle-override, and end-to-end template-start regressions.

  Gates: operations tests **425/425 PASS**; lint **PASS**; full suite **141/141 files, 2,313/2,313
  tests, unhandled=0 PASS**; production build and public-build check **PASS** (1,804 files / 1,746
  exercise images); `git diff --check` **PASS**.

- **Design-sync review — integrity and spec alignment (2026-09-26):** The current TypeScript domain
  fields, 14-group muscle mapping and 1.0/0.5 involvement weights, recovery/generator/strength
  formulas and tunable configs, and local-first scope match their design docs. No exercise-demo
  video or social/community feature implementation was found in `app/src` or `app/public`.
  - **P2 finding — resolved in the entry above:** `removeWorkoutExercise` deletes a `WorkoutExercise`, but
    `logSet` and `logGroupedSet` do not verify that slot before writing. Dexie does not enforce the
    documented FK; a reproduced stale call leaves an `ExerciseSet` attached to a missing slot.
    `ExerciseLogCard` leaves Remove outside its set-save lock, and `operations.test.ts` covers
    cascade deletion but not stale submissions. Recovery and strength then skip the orphan because
    its slot-to-exercise mapping is gone. JSON export includes the orphan, then restore rejects
    that app-generated backup for its missing workout exercise link (end-to-end reproduced). Check
    CSV export also substitutes `Unknown`; reimport reports it unmatched and imports zero sets
    (end-to-end reproduced). Check the slot inside each logger's read-write transaction; add
    sequential/concurrent coverage for both APIs and verify stale attempts cannot break either
    portable export path.
  - **P3 finding — resolved in the entry above:** The capacity-map comment now names owning
    `Workout.id`, matching the implementation and recovery spec; behavior already matched.
  - At the time of this read-only app-code review, neither finding had been changed. Verification on the reviewed
    app-code revision: full suite **141/141 files, 2,309/2,309 tests** (`unhandled=0`), lint,
    production build, public-build validation (**1,804 files; 1,746 exercise images**), and
    `git diff --check` passed.

- **P2 — Preserve the minimum block for new strength exercises (2026-09-25):** Stage 4 could start a new lift with one set when only one budget unit remained, despite `minSetsPerNewExercise = 2`. The selector now refuses undersized new blocks; it still deepens existing exercises first and leaves an unfillable residual unit unused. Activity and timed-interval one-set prescriptions remain intentional exceptions. Clarified this in `Workout-Generator-Spec.md`; strengthened the normal push-session assertion and added residual-budget regressions. Qwen3.6 second review found no concrete issue; its possible concerns were checked against the deepening/backfill and separate activity/timed paths.

  Gates on this slice:

  - Focused regression tests — **PASS**.
  - Generator tests — **PASS**, **89/89 tests**.
  - `npm --prefix app run lint` — **PASS**.
  - `npm --prefix app run test -- --run --maxWorkers=2` — **PASS**, **141/141 files** and
    **2,309/2,309 tests**; test integrity reported `unhandled=0`.
  - `npm --prefix app run build` — **PASS** (TypeScript, Vite, and public-build validation;
    **1,804 files; 1,746 exercise images**).
  - `git diff --check` — **PASS**.

- **P2 — Enforce the generator's per-muscle set floor after activity reservations (2026-09-25):** A 10-minute Pick Muscles workout with cardio could leave one strength-budget unit. Stage 3 still allocated the two-set minimum, while Stage 4 emitted a one-set strength slot, contradicting the documented floor. The allocator now omits strength targets when the remaining budget cannot fund the configured minimum; enabled activity slots remain. Clarified the boundary in `Workout-Generator-Spec.md` and added a regression for both the allocation and generated workout.

  Gates on this slice:

  - Targeted low-budget regression — **PASS**.
  - Generator tests — **PASS**, **87/87 tests**.
  - `npm --prefix app run lint` — **PASS**.
  - `npm --prefix app run test -- --run --maxWorkers=2` — **PASS**, **141/141 files** and
    **2,307/2,307 tests**; test integrity reported `unhandled=0`.
  - `npm --prefix app run build` — **PASS** (TypeScript, Vite, and public-build validation;
    **1,804 files; 1,746 exercise images**).
  - `git diff --check` — **PASS**.

- **P2/P3 — Key recovery capacity to actual workout sessions (2026-09-25):** The recovery spec
  defines capacity from per-session work, but the engine grouped that work by local calendar day,
  merging separate same-day workouts and splitting a workout that crossed midnight. Capacity now
  groups by the owning `Workout.id` from `WorkoutExercise.workout_id`; if that link is missing, the
  logged set still contributes fatigue but not personalized-capacity history. Updated
  `Recovery-Model-Spec.md` §4 to capture the 30% best-session qualification floor, two-session
  minimum, experience-level fallback, and the actual 42-day on-demand rolling recomputation (not a
  weekly snapshot).

  Added engine regressions for separate same-day workouts, one overnight workout spanning multiple
  exercise slots, and missing workout links. Updated generator, recovery-hook, and historical-report
  inputs to provide workout IDs; an integration test confirms same-day sessions remain separate.

  Gates on this slice:

  - Focused recovery/operations/report tests — **PASS**, **483/483 tests**.
  - Recovery-hook tests — **PASS**, **83/83 tests**.
  - `npm --prefix app run lint` — **PASS**.
  - `npm --prefix app run test -- --run --maxWorkers=2` — **PASS**, **141/141 files** and
    **2,306/2,306 tests**; test integrity reported `unhandled=0`.
  - `npm --prefix app run build` — **PASS** (TypeScript, Vite, and public-build validation;
    **1,804 files; 1,746 exercise images**).
  - `git diff --check` — **PASS**.

- **P4 — Hardened Exercise Detail async operations (2026-09-25):** reproduced two issues with
  rendered regression tests: rapid same-turn clicks started duplicate offline-photo cache requests,
  and an instruction-load failure after leaving the screen still surfaced a global error toast.
  Exercise Detail now acquires a synchronous photo-save guard, invalidates photo results/errors when
  the exercise changes or the screen unmounts, releases the guard on completion/failure, and only
  reports instruction-load failures while its effect remains active. Updated the selected-photo
  contract in `Offline-Content-Spec.md`; no persisted data, backup, or Dexie contract changed.

  Added coverage for rapid duplicate clicks, retry after a cache failure, overlapping saves across
  exercise navigation, and silent stale failures after unmount. The new race tests failed against the
  prior implementation, then passed with the fix. Focused `ExerciseDetail.test.tsx` passed **24/24**
  with no `act(...)` warning from its pending-save case.

  Gates:

  - `npm --prefix app run lint` — **PASS** (`oxlint`).
  - `npm --prefix app run test -- --run --maxWorkers=2` — **PASS**, **141/141 files** and
    **2,304/2,304 tests**; test integrity reported `unhandled=0`.
  - `npm --prefix app run build` — **PASS** (TypeScript, Vite, and public-build validation;
    **1,804 files; 1,746 exercise images**).
  - `git diff --check` — **PASS**.

- **P4 — Covered backup export and prescription-apply arms (2026-09-25):** Added public-entry-point
  tests for parsed backup JSON, including absent singleton settings/plan defaults, empty tables, and
  deterministic ordering for every exported array. Added prescription tests for timed/rep-based
  switching, incompatible-field clearing, timed warm-up plans, nullable bounds and load/RIR/rest
  clearing, and value-equal no-op patches. No production code or design-spec change was needed.

  The stable V8 focused coverage rerun (`operations.test.ts`, `backupSnapshot.test.ts`,
  `programDayHistory.test.ts`, and `regenerationConcurrency.test.ts`) changed the exact target
  branch-arm counts as follows:

  - `exportHypertrophyOSBackup` workout-order serialization callback: **3/8 -> 8/8**
  - `applyTemplateExercisePrescription`: **41/46 -> 46/46**

  Mutation-check: temporarily broke each of the five export-order arms (both started/completed
  fallbacks, both zero fallbacks, and the timestamp-tie ID comparison) and each of the five
  prescription arms (target sets, target weight, one-sided min/max rep handling, target RIR, and
  rest seconds); a new outcome assertion failed for every mutation, then all mutations were
  restored.

  Gates:

  - `npm --prefix app run lint` — **PASS** (`oxlint`).
  - `npm --prefix app run test -- --run --maxWorkers=2` — **PASS**, **141/141 files** and
    **2,248/2,248 tests**; test integrity reported `unhandled=0`.
  - `npm --prefix app run build` — **PASS** (TypeScript, Vite, and public-build validation;
    **1,804 files; 1,746 exercise images**).
  - `git diff --check` — **PASS**.

  Coverage output remains uncommitted.

- **P4 — Baseline for backup-export and prescription-apply arms (2026-09-25):** The requested
  `npm --prefix app run test:coverage` launcher run reached the full suite but exited before
  producing a merged report on this worker; a stable V8 database-focused run over the existing
  backup/program operation files produced the baseline report before any test edits. The export
  workout-order serialization callback covered **3/8** branch arms, and
  `applyTemplateExercisePrescription` covered **41/46** named-function arms.

  The exact zero-count arms recorded before adding tests were:

  - `exportHypertrophyOSBackup` workout sort callback: the fallback from `a.startedAt` to
    `a.completedAt`, the fallback from `a.completedAt` to `0`, the corresponding `b.startedAt`
    to `b.completedAt` fallback, the corresponding `b.completedAt` to `0` fallback, and the
    `a.id.localeCompare(b.id)` tie-break arm after the timestamp difference (`operations.ts`
    lines 7272–7274 at baseline; line numbers may drift with test-only edits).
  - `applyTemplateExercisePrescription`: the nullish fallback in `patch.targetSets ?? null`
    (2185), the nullish fallback in `patch.targetWeightKg ?? null` (2191), the false arm of
    `'minReps' in patch ? patch.minReps : next.minReps` when only `maxReps` is patched (2198),
    the nullish fallback in `patch.targetRir ?? null` (2211), and the nullish fallback in
    `patch.restSeconds ?? null` (2245).

  These are the pre-edit coverage targets for the public-entry-point tests below; coverage output
  remains uncommitted.

- **P4 — Covered program-flow operation arms (2026-09-25):** Added public-entry-point tests for
  replacement, next-day program starts, day duplication, and template-record building. The tests
  assert source rows, overlays, logged history, pointers, and outcome-specific errors before and
  after each operation; no production code or design-spec change was needed.

  Fresh focused V8 coverage changed the requested target branch-arm counts as follows:

  - `applyProgramReplacementFromWorkout` transaction callback: **8/16 -> 16/16**
  - `createWorkoutFromProgramNextDay`: **6/12 -> 12/12**
  - `duplicateProgramDay`: **5/10 -> 10/10**
  - `buildProgramRecordsFromTemplates`: **6/12 -> 12/12**

  The raw named-function totals are `28/28` for `applyProgramReplacementFromWorkout`, `15/16`
  for `createWorkoutFromProgramNextDay`, `18/20` for `duplicateProgramDay`, and `21/22` for
  `buildProgramRecordsFromTemplates`. The remaining raw arms are defensive guards unreachable
  through valid persisted records: the non-empty workout-exercise assertion, an impossible missing
  duplicated exercise, the empty duplicated-template assertion, and the missing template-id
  assertion.

  Mutation-check: temporarily broke all **25** requested target arms (8 + 6 + 5 + 6) and confirmed
  a focused outcome assertion failed for each mutation, then restored every mutation. The checked
  outcomes include missing/stale replacement provenance, unchanged and unknown replacements,
  logged-set protection, source-slot mismatch, rest/empty next-day pointers, cycle-compatible
  template starts, legacy overlays, timed warm-up clearing, missing current pointers, empty and
  duplicate source graphs, orphan exercises, and blank-name fallbacks.

  Gates:

  - `npm --prefix app run lint` — **PASS** (`oxlint`).
  - `npm --prefix app run test -- --run src/db/operations.test.ts --maxWorkers=2 --pool=forks` —
    **PASS**, **418/418 tests**, 1/1 file.
  - `npm --prefix app run build` — **PASS** (TypeScript, Vite, and public-build validation;
    **1,804 files; 1,746 exercise images**).
  - `git diff --check` — **PASS**.
  - Required `npm --prefix app run test -- --run --maxWorkers=2` — **environment-blocked**, not
    an assertion failure: **139/141 files** and **2,198 tests** passed, but two worker starts
    timed out, leaving `src/features/workout/ExerciseLogCard.test.tsx` and
    `src/lib/units.test.ts` unexecuted (unhandled=2). A `--pool=forks` retry reached **140/141
    files and 2,221 tests** before one `Library.test.tsx` worker timed out; a
    `--no-file-parallelism` retry reached **136/141 files and 2,223 tests** before five worker
    starts timed out. The launcher correctly rejected each incomplete suite. No assertion failure
    occurred in these full-suite attempts.

  Coverage output remains uncommitted. The exact baseline branch points and counts are retained in
  the following 2026-09-24 entry.

- **P4 — Baseline for program-flow operation arms (2026-09-24):** The requested fresh V8 run
  (`npm --prefix app run test:coverage`) generated `app/coverage/coverage-final.json` before the
  harness exited nonzero without a terminal report. Before adding tests, the named target subset
  was recorded as **8 missed of 16 arms** in the `applyProgramReplacementFromWorkout` transaction
  callback, **6 of 12** in `createWorkoutFromProgramNextDay`, **5 of 10** in `duplicateProgramDay`,
  and **6 of 12** in `buildProgramRecordsFromTemplates`.

  The exact partially-covered branch arms were:

  - `applyProgramReplacementFromWorkout`: missing `workoutExercise` (line 4884); the session slot
    still equals `cleanOriginalExerciseId` (4885); unknown replacement content (4888); existing
    logged sets (4893); non-program/missing-provenance workout (4898–4903); missing program
    (4908); missing/stale current program template (4910); and the no-overlay arm of
    `overrides.length > 0` (4934).
  - `createWorkoutFromProgramNextDay`: missing program (4643); non-active program (4644); current
    rest day (4653); current day with no exercises (4665); missing content in the loading-constraint
    lookup (the false arm of 4684); and the legacy missing `deloadMode` fallback at 4695.
  - `duplicateProgramDay`: missing program (4343); no current template id from the nullish lookup
    at 4346; a legacy overlay without its `warmupSets` property (false arm of 4380); a timed
    overlay that clears warm-ups (false arm of 4382); and the `currentTemplateId == null` pointer
    preservation arm at 4392.
  - `buildProgramRecordsFromTemplates`: empty source templates (1502); duplicate source day ids
    (1505); blank copied-day name fallback (false arm of 1522); an exercise pointing to a missing
    source template (1536); blank source-day name fallback in the empty-day error (false arm of
    1550); and timed-slot warm-up clearing (false arm of 1559).

  These are the baseline targets for the public-entry-point tests below; coverage output remains
  uncommitted.

- **P4 — Covered WorkoutDetail row-rendering branches (2026-09-24):** Added rendered
  `WorkoutDetail` coverage for the legacy exercise fallback, missing progression/selection arrays
  and the recommendation fallback, grouped drop/myo rows with child-bout-derived effective load,
  partial and missing reps, non-positive weight display, non-normal set labels, multiplier display,
  pound display, timed/activity rows, notes, and a completed workout with no report sections. All
  assertions use the rendered public component; no production or design-doc change was needed.

  Fresh focused V8 coverage (`npm --prefix app run test:coverage --
  src/features/history/WorkoutDetail.test.tsx --run --maxWorkers=1 --no-file-parallelism`) changed
  the named branch-arm counts as follows:

  - `WorkoutDetail.tsx` total: **139/192 -> 149/192**
  - row-rendering range (lines 494–561): **44/56 -> 54/56**

  The two remaining row-rendering arms are defensive repeated `?? []` fallbacks inside `.map()`
  calls; valid array-valued records cannot reach them after the preceding length checks.

  Mutation-check: temporarily broke each newly covered outcome and confirmed the focused rendered
  test failed, then restored every mutation: exercise-name fallback, outer progression-array
  fallback, recommendation label fallback, inner progression-array fallback, selection-array
  fallback, missing-reps placeholder, partial-reps suffix, positive-weight guard, non-normal set
  label, and non-unit multiplier suffix. Coverage output remains uncommitted.

  Gates: `npm --prefix app run lint` PASS (`oxlint`); `npm --prefix app run test -- --run
  --maxWorkers=2` PASS (**2,229/2,229 tests; 141/141 files; unhandled=0**); `npm --prefix app run
  build` PASS (TypeScript, Vite, and public-build validation; **1,804 files; 1,746 exercise
  images**); and `git diff --check` PASS.

- **Design/code sync — reconciled the two documented drifts (2026-09-24):** Both came from the
  2026-09-23 primary contract audit and were held for confirmation; the user confirmed rewording
  the design rather than adding runtime persistence. (1) `Data-Model.md` listed display `units` on
  `PlanConfig`; the field lives only on `Settings`, so the `PlanConfig` row is removed and the
  `Settings` row says it is the only home. (2) `Data-Model.md`, `Technical-Design-Document.md`, and
  `Strength-Scoring-Spec.md` described persisted `StrengthScore`/recovery/weekly-target caches and an
  `ExerciseSet.is_pr` flag. Verified against `types.ts` and the Dexie schema: none exists. Those
  views are now documented as computed on demand from source rows; PRs as the running est-1RM best
  from `findPRSetIds`, noting that only the est-1RM PR type is implemented (max-reps-at-weight and
  max-weight were described but never built). The stale recovery "model sketch, to be designed
  later" paragraph now points to `Recovery-Model-Spec.md`. Docs only; no source, schema, or backup
  change.

- **P4 — Covered planned report labels and content normalization (2026-09-24):** Added outcome
  assertions for open, singular, plural, and no-round timed prescriptions; singular-set and
  fixed-range rep labels; equal-bound target suppression; and target-reps-only slots. Added a
  public-entry-point normalization fixture for unknown levels, empty/absent/present instructions,
  equipment backfill and null fallback, absent images, and reuse of the in-flight instruction
  loading promise. No production behavior or design spec needed to change.

  Fresh V8 coverage (`npm --prefix app run test:coverage`) changed the named branch-arm counts as
  follows:

  - `plannedPrescriptionLabel`: **42/52 -> 51/52** (the remaining arm is the defensive `No
    prescription` fallback)
  - `normalize`: **21/26 -> 26/26**
  - `loadBundledInstructions`: **9/11 -> 10/11** (the remaining arm is the non-OK fetch response)

  Mutation-check: temporarily broke each targeted report and normalization arm, including timed
  open/singular/plural labels, singular sets, fixed ranges, equal-bound targets, target-only reps,
  open sets, enum fallback, instruction fallback/preservation, both equipment fallbacks, absent
  images, and cached-promise reuse; each focused assertion failed, then every mutation was restored.
  Coverage output remains uncommitted.

  Gates: `npm --prefix app run lint` PASS (`oxlint`); `npm --prefix app run test -- --run
  --maxWorkers=2` PASS (**2,222/2,222 tests; 141/141 files; unhandled=0**); `npm --prefix app run
  build` PASS (TypeScript, Vite, and public-build validation; **1,804 files; 1,746 exercise
  images**); and `git diff --check` PASS.

- **P4 — Covered generator selection reasons (2026-09-24):** Added public `generateWorkout`
  assertions for the exact single-primary, multi-primary, consistent/recent, recommend-more, and
  rating-above-three selection reasons, including deterministic repeated-input output and the
  neutral 3/5 rating omission. A real explainability defect was exposed: the bundled
  multi-primary movement was always labeled only for the currently allocated muscle, making the
  existing all-primary fallback unreachable. Generation now uses that fallback for multi-primary
  movements, and `Generator-Explainability-Spec.md` documents the exact `Primary movement for X
  and Y.` contract. No recovery, progression, logging, schema, or backup behavior changed.

  Fresh V8 coverage (`npm --prefix app run test:coverage`) changed `selectionReasonsFor` from
  **25/32 -> 31/32 branch arms**. The single remaining arm is the defensive no-primary outcome
  inside the fallback; valid generated strength selections always have at least one primary
  muscle. Coverage output remains uncommitted.

  Mutation-check: temporarily broke the multi-primary fallback, the single-primary reason,
  consistent/recent continuity, recommend-more feedback, the rating-above-three threshold, and
  the at-or-below-three omission; each focused assertion failed, then every mutation was
  restored. Gates: `npm --prefix app run lint` PASS (`oxlint`); `npm --prefix app run test -- --run
  --maxWorkers=2` PASS (**2,210/2,210 tests; 141/141 files; unhandled=0**); `npm --prefix app run
  build` PASS (TypeScript, Vite, and public-build validation; **1,804 files; 1,746 exercise
  images**); and `git diff --check` PASS.

- **P4 — Covered recovery engine edge arms (2026-09-24):** Added numeric public-entry assertions for
  missing/zero ordinary and grouped-parent multipliers, zero or absent ordinary weight, non-positive
  reps and non-finite/zero grouped-segment weight, missing `baseCapacity`/`experienceMult`/
  `halfLifeHours` entries, warm-up exclusion, and zero-capacity ratio handling. Production recovery
  behavior and the design docs remain unchanged. Focused `recovery.test.ts` passed **30/30 tests;
  1/1 file; unhandled=0**.

  Fresh V8 coverage (`npm --prefix app run test:coverage`) changed the named recovery branch-arm
  counts as follows:

  - `effectiveSetLoad`: **8/10 -> 10/10**
  - `effectiveSegmentLoad`: **8/11 -> 11/11**
  - `capacityFor`: **8/10 -> 10/10**
  - `computeRecovery`: **35/38 -> 38/38**
  - `recovery.ts` total: **63/73 -> 73/73** (including `decay`: **4/4 -> 4/4**)

  Mutation-check: each of the 10 newly covered arms was temporarily broken and made a focused
  recovery assertion fail, then restored: both multiplier fallbacks, ordinary invalid weight,
  grouped non-positive reps, grouped invalid weight, all three config defaults, warm-up skipping,
  and zero-capacity ratio handling. Coverage output remains uncommitted.

  Gates: `npm --prefix app run lint` PASS (`oxlint`); `npm --prefix app run test -- --run
  --maxWorkers=2` PASS (**2,206/2,206 tests; 141/141 files; unhandled=0**); `npm --prefix app run
  build` PASS (TypeScript, Vite, and public-build validation; **1,804 files; 1,746 exercise
  images**); and `git diff --check` PASS.

- **P4 — Covered remaining backup graph link outcomes (2026-09-24):** Added public
  `normalizeHypertrophyOSBackup` coverage for null saved-workout provenance, valid non-workout
  templates without provenance, missing workout template links, cross-program template and cycle
  override ownership, timed grouped parents, blank aliases, and omitted focus/station metadata on
  plan, program, and gym-profile records. Existing backup-path assertions already cover the custom
  id/name/alias validation and duplicate feedback outcomes, so those cases were extended only where
  needed. Valid backup graphs continue to normalize successfully. No production or design-doc change
  was needed: nine remaining `ensureBackupLinks` arms are defensive checks shadowed by earlier
  normalization (timed grouped-set rejection, deterministic feedback ids, custom id/name/alias
  sanitation, and normalized optional arrays), so changing runtime behavior solely to reach them would
  contradict the backup contract.

  Fresh V8 coverage (`npm --prefix app run test:coverage`) changed the counts as follows:

  - `ensureBackupLinks`: **127/139 -> 130/139** branch arms
  - overall branch arms: **7797/9183 -> 7800/9183**

  Mutation-check: disabling the saved-workout null-source guard, missing workout-template guard, and
  cross-program cycle-override ownership guard each made the focused backup test fail; all mutations
  were restored. The public normalization tests also assert the observable rejection/default behavior
  for the normalization-shadowed cases. Coverage output remains uncommitted.

  Gates: `npm --prefix app run lint` PASS (`oxlint`); `npm --prefix app run test -- --run
  --maxWorkers=2` PASS (**2191/2191 tests; 141/141 files; unhandled=0**); `npm --prefix app run build`
  PASS (TypeScript, Vite, and public-build validation; **1804 files; 1746 exercise images**); and
  `git diff --check` PASS.

- **P4 — Covered generator request normalization (2026-09-24):** Added public
  `generateAndCreateWorkout` coverage for string split-day shorthand, nullish options, supported and
  unsupported split days, the day/muscle-group conflict, malformed/blank/non-string/unavailable/
  duplicate/empty equipment, and a missing workout-exercise history lookup. Invalid requests assert
  that history is not read and that no workout or workout-exercise rows are written. Production
  `operations.ts` behavior and the design docs remain unchanged. The task-scoped 11/22 missed arms
  for each named normalization helper are now covered; the direct V8 `coverage-final.json`
  source-range counts were `normalizeGenerateWorkoutOptions` **37/52 -> 51/52** and
  `getCurrentGeneratorInput` **30/42 -> 33/42** (the remaining raw-map arms are outside the listed
  cases). Mutation checks made each listed arm fail and restored it: shorthand/nullish fallback,
  supported/unsupported day handling, the conflict guard, every equipment validation/deduplication
  arm, and the missing-row guard. Focused `operations.test.ts` passed **351/351 tests**. Gates:
  `npm --prefix app run lint` passed; `npm --prefix app run test -- --run --maxWorkers=2` passed
  (**2,132/2,132 tests; 141/141 files; unhandled=0**); `npm --prefix app run build` passed
  (TypeScript, Vite, and public-build validation; **1,804 files; 1,746 exercise images**); and
  `git diff --check` passed. No `app/coverage` output was committed.

- **P4 — Covered remaining history Log branch gaps (2026-09-24):** Added rendered-screen coverage for
  repeated set buckets and missing segment/content/timestamp fallbacks, the pending past-workout
  duplicate-submit guard, the resolved empty history action, the final partial capped-list reveal,
  blank dates, and zero-calorie omission. Production `Log.tsx` behavior remains unchanged. Focused
  `Log.test.tsx` passed **12/12 tests; 1/1 file; unhandled=0**. V8 branch-arm coverage for
  `Log.tsx` improved from **32/45 (71.11%)** to **42/45 (93.33%)**; the three remaining arms are
  the optional achievements/badge rendering block outside this task's specified gap range.
  Mutation checks were made red and restored for set-bucket creation and append, both authored-date
  fallbacks, missing segments, missing exercise names, the pending-save guard, the empty-history
  branch, blank-date display, zero-calorie display, and the final partial-window cap label. The
  reporting-only unfiltered coverage invocation stalled before Vitest startup in this environment;
  the filtered `test:coverage` run completed and produced the cited V8 count. No `app/coverage`
  output was committed. Gates: `npm --prefix app run lint` passed; `npm --prefix app run test --
  --run --maxWorkers=2` passed (**2,129/2,129 tests; 141/141 files; unhandled=0**);
  `npm --prefix app run build` passed (TypeScript, Vite, and public-build validation; **1,804 files;
  1,746 exercise images**); and `git diff --check` passed.


---

*Older entries (before 2026-09-24) were trimmed to keep this log readable. Full history: `git show 8920912:PROGRESS.md`.*
