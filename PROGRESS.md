# PROGRESS — Build Handoff Log

*Shared between Cowork (design) and Claude Code (build). Keep it current so either side can pick up the thread. Newest at top.*

- **Atomic first-run setup (2026-09-29):** The onboarding confirmation previously started independent plan and settings transactions; a plan failure could leave `onboardingCompletedAt` set and bypass setup with default training choices. `completeOnboarding` now saves both singleton rows in one Dexie transaction, normalizes them with the existing clamps, and writes the completion marker only with the selected plan. The UI retains its error and retry path. Data-model and feature-inventory contracts now state the all-or-nothing behavior. In-memory tests inject failures at either write; a real fake-IndexedDB/Dexie regression verifies that a failed settings write rolls the plan back and that retry preserves unrelated preferences. **Focused 3/3 files, 41/41 tests; full suite 153/153 files, 2,476/2,476 tests, unhandled=0; DST 39/39; lint, TypeScript/production build, and photo-free public-build check (74 files, 0 exercise images) pass.** No schema, backup format, logged source, kg, taxonomy, or hosted data changed. Real iPhone storage-failure behavior remains unverified.

- **Stale dispatcher task retired and erasure-storage review (2026-09-29):** Queued task `550-design-audit-rerun.md` duplicated the completed report-only audit in `cf3eb57e` and its later mobile remediation; the existing audit entry below records both viewport widths, real prescribed Drop/Myo states, planted-failure controls, measured findings, and gates. With the dispatcher **PAUSED / STOPPED** and 0 active tasks, moved the ignored task file intact from `queue/` to the recoverable `superseded/` folder; the queue now contains **0** tasks. A source scan of user-data persistence found the 16-table current IndexedDB database, the legacy database, and the rest-timer localStorage key handled by `eraseLocalUserData`; CacheStorage holds public app/instruction assets and, in older or local-development builds, catalog photos, and is explicitly outside the erase action. This was a contract review, not a real-origin erase test. No app code, user records, or PAUSE state changed. The unchanged app source tree has passed **152/152 files, 2,472/2,472 tests**, DST **39/39**, lint, and a photo-free public build (**74 files / 0 exercise images**).

- **GitHub/local reconciliation audit (2026-09-29):** At the start of this audit, `origin/main` pointed to `f8040051` and clean local `master` at `bfe36df2` was 19 commits ahead and 11 behind. The Dispatcher was **PAUSED / STOPPED** with 0 active and 1 queued task. A read-only `git merge-tree --write-tree master origin/main` found six conflicts, all in documentation: `AGENTS.md`, deleted-versus-modified `Feature-Inventory.md`, `LICENSES.md`, `PROGRESS.md`, and moved `docs/specs/Data-Model.md` / `docs/specs/Dataset-Profile.md`. Remote-only work moves most specs to `docs/specs/`, trims the handoff log, removes the duplicate root `exercises.json`, and changes a few app build/test files. The trial auto-merged app tree **retains the local photo-free production-worker and public-build checks**; comparing only branch tips misleadingly suggests the older remote photo policy would replace them. No merge, branch switch, push, source-record change, or app-code change was performed. A reviewed local reconciliation is awaiting the product owner's choice; preserve the current photo-rights and local-data contracts during any future merge.

- **iPhone first-run equipment clarity and contract spot-check (2026-09-29):** The setup flow now explains the existing equipment rules at each state: an empty selection permits any equipment, selected labels restrict recommendations to those labels, and bodyweight-only excludes equipment-based lifts. The final summary says **Any equipment** rather than implying a selected equipped mode when nothing is selected. No generator logic, stored plan, logged data, schema, units, or backup shape changed. A regression verifies the unrestricted empty payload and the three copy states. Production-preview smoke at **320px** covered Setup, Workout Home, Library, and Body; the rebuilt setup copy and summary fit with **no document-level horizontal overflow**. A targeted source/design spot-check found the current kg storage, 14-group 1.0/0.5 mapping, pure configured engines, derived-data tables, and video/social scope unchanged; no new contract drift confirmed. Focused onboarding **13/13**, full suite **152/152 files, 2,472/2,472 tests, unhandled=0**, DST **39/39**, lint, TypeScript/production/public build **74 files / 0 exercise images**, and diff check pass. Still open: real iPhone PWA validation, the cross-tab old-asset update race, and whether to untrack local-only exercise photos from future commits.

- **Photo-free update regression alignment and cross-tab repro (2026-09-29):** Corrected the service-worker integration test to exercise a public worker with photos disabled: a photo cached by an older build remains user-clearable in the runtime cache but is no longer served or fetched after activation (404). A temporary cross-tab assertion reproduced the separate PWA race: once the new worker deletes the old shell, a still-open old tab's offline request for its hashed lazy chunk rejects with `Error: offline` (1/8 focused tests failed as expected); the temporary assertion was removed pending the requested runtime-fix decision. The production worker is unchanged, and the existing update-race finding remains open. Final focused worker tests **8/8**; full suite **152/152 files, 2,471/2,471 tests, unhandled=0**; DST **39/39**; lint, TypeScript/production/public build **74 files / 0 exercise images**, and `git diff --check` pass. No user data or source record changed.

- **Exercise-photo rights and photo-free public build (2026-09-29):** Reviewed the pinned free-exercise-db source against its credited original `wrkout/exercises.json`; the original contribution guide says its exercise photos were scraped from the internet and the author did not own their copyright. The existing Unlicense/public-domain claim for photos was unsupported. After product-owner approval, production builds now omit all 1,746 inherited photos, inject an empty worker photo list, disable public photo rendering/preparation, and refuse old same-origin/CDN photo requests; the Vite development server still uses the checked-in photos for local review. The public deploy check rejects any image artifact and guards the photo-free worker and shipped notice. Source/attribution, offline, privacy, self-hosting, and launch docs now distinguish repository licensing from unverified image rights. **Focused 4/4 files and 22/22 tests; full suite 152/152 files and 2,471/2,471 tests, unhandled=0; DST 39/39; lint, TypeScript/production build, public artifact check (74 files, 0 exercise images), and `git diff --check` pass.** No logged data, schema, or backup format changed. The photos remain tracked in Git history (including `origin/main`); excluding new app packages does not remove existing repository or deployed copies. Whether to stop tracking future copies while preserving local files is awaiting a separate user choice. Public operator identity/contact and jurisdiction-specific policy remain unresolved.

- **P4 local data controls (2026-09-29):** Added a factual, same-origin data-handling notice reachable before onboarding and from Settings, included in the public build and offline shell. Settings now offers a separately confirmed erase action for all user-owned records in the current and legacy IndexedDB databases plus the rest-timer localStorage key; it deletes legacy first so old workouts cannot be reimported, reloads to first-run setup only after confirmed completion, and shows actionable waiting/error states without claiming success while another tab blocks deletion. Real fake-IndexedDB tests cover all 16 source tables, legacy deletion and blocked connections, storage and deletion failures, and backup restore after a fresh open; UI and service-worker tests cover cancellation, pending state, offline notice routing, and error/retry. **Full suite 151/151 files, 2,468/2,468 tests, unhandled=0; DST boundary suite 39/39 on rerun after one transient 5-second timeout; lint and production/public build pass (1,820 files, 1,746 exercise images).** No schema, backup version, or source-of-truth rule changed. This is a technical data notice, not a complete public legal policy: the hosting operator's identity/contact and host-specific practices remain unsupplied, and real-device PWA validation is still open.

- **Library mobile browse density (2026-09-28):** The iPhone-width Library now keeps search and sort visible while beginning with filters and optional offline-photo preparation collapsed; active filter chips and saved selections remain usable after closing either panel. Frequency ranking still runs over every match, but the screen renders **50 cards initially** and reveals further 50-card batches until all matches are reachable; search/filter/sort changes restart at the first batch. The offline-photo action still targets the first 50 ranked matching exercises, and revealing more cards no longer resets its saved/partial status. At 320px, the first card moved from **795px below the top** (past the 751px scroll-pane bottom) to **393px**; initial rendered DOM fell from **6,304 to 930 elements**, with no horizontal overflow at 320px or 375px. Focused Library tests **29/29**, full suite **150/150 files, 2,458/2,458 tests, unhandled=0**, lint, exact TypeScript/production/public build (**1,746 exercise images**), `git diff --check`, and live mobile browsing/sort/filter smoke passed. No logged data, schema, or app-shell cache behavior changed.

- **Progression signal-priority review (2026-09-28):** Source/design sync found one narrow mismatch in `Progression-Rules-Spec.md`: rule 8 says any working set at or above `highRirThreshold` holds the current target, but `recommendProgression` returns a severe-miss deload before it checks high RIR (`app/src/engines/progression.ts`). A rep count at or below the severe-miss edge combined with high reported RIR therefore deloads instead of holding. The pure-engine tests cover each boundary separately, not their combination. Focused progression, program-deload, and operations suites pass **493/493 tests**, unhandled=0. Review note only; no runtime change pending user approval.

- **PWA update-race revalidation (2026-09-28):** Rechecked the live route/update path and expanded the existing lazy-chunk finding to cross-tab clients. Layout navigation remains enabled while `AppStatus` is applying an update; only the initiating tab installs the activation reload callback, and that tab defers reload if it is on an active-workout route. The new worker's activation deletes every older build shell, while asset requests search only the current shell and shared runtime cache; an older tab can therefore lose offline access to a later lazy route chunk after another tab applies the update. The worker integration test verifies old-shell deletion and prepared-photo survival, but not old hashed app-asset survival or the cross-tab route sequence. Focused service-worker, update UI, and error-boundary tests pass **27/27 across 4 files**, unhandled=0. Code should change to keep old clients' hashed app assets loadable until they reload, without retaining duplicate photo catalogs; regression should exercise activation from one tab and a subsequent lazy route request from another. No runtime change pending user approval.

- **Primary review and weekly-target eligibility fix (2026-09-28):** The approved narrow fix now derives target credit from the shared positive-rep rule, excluding warm-ups, typed/legacy timed rows, and zero/negative/non-finite reps without mutating logged source. `Data-Model.md` now makes those eligibility rules and the grouped-parent-only credit explicit. Regressions cover target summaries and the generator's weekly-deficit input; the saved-duration contract remains **10–180 minutes** and Strength remains **4–6 reps**, matching the current UI/storage and design docs. The existing future-boundary History timer/re-arm behavior needed no duplicate patch; its focused tests pass. A four-lens review of the 11-commit primary delta found no additional confirmed code issue; the separately recorded lazy-chunk/update race remains pending approval. Focused targets/operations/History tests pass **498/498**; final full validation on this source delta passes **150/150 files, 2,456/2,456 tests, unhandled=0**, lint, TypeScript/production build, public-build safety (**1,819 files / 1,746 exercise images**), and `git diff --check`. Primary is the only registered worktree; port **5174** is not listening and there is no attached worktree artifact to archive. The dispatcher was asked to hold any push until the user explicitly approves; no remote change was made.

- **Core source/design sync review (2026-09-28):** Rechecked the core schema and unit ownership against `Data-Model.md`/`types.ts`/Dexie, the 14-group map and 1.0/0.5 muscle links, recovery and strength formulas/configuration, the generator's seven stages, derived-data storage, and out-of-scope features. Those reviewed contracts match. Found a separate code drift in weekly targets: `computeWeeklyTargets` counts any in-week row with `reps != null` unless `isWarmup`, even though current and legacy timed rows can retain stale reps/load and the established working-set helper rejects `setType: timed` or positive duration. Both the Targets loader and generator pass those historical rows to this function, so the drift can over-credit target progress and reduce generator emphasis. No code or source-record change made; approval requested for a narrow target-eligibility guard plus regression coverage. Core content/engine tests passed **236/236 across 7 files**, unhandled=0.

- **Grouped-set path review and contract sync (2026-09-28):** Traced atomic parent/child logging, corrections, ordering and rollback, slot defaults, and the derived volume/recovery versus parent-only strength/target/progression rules against the grouped-set spec and `Data-Model.md`. Found two stale grouped-spec statements that prohibited authored Drop/Myo defaults, contradicting the later Sep 16 product decision, current program/saved-workout specs, data model, plan editor, and passing seeding tests; updated `Grouped-Set-Logging-Spec.md` to match. No runtime code changed. Focused grouped logging/operations tests **480/480 across 4 files**; derived volume/recovery/strength/progression/target tests **162/162 across 5 files**; previously approved photo-timeout worker regression **7/7**; all passed with unhandled=0. The branch remains local and unpushed; physical-device PWA timing checks remain open.

- **JSON backup/restore integrity review (2026-09-28):** Traced v1–v9 compatibility, the 16-table export snapshot, normalization and graph validation before destructive replacement, the all-table restore transaction, and post-restore custom-content hydration against `Data-Model.md`. The operation suite covers each shipped version, malformed-current-backup preservation, duplicate/broken links, and rollback after a later-table write fails. Focused command `npm --prefix app run test -- src/db/operations.test.ts`: **444/444 tests**, integrity reporter **1/1 file**, unhandled=0. No new runtime or contract mismatch was found; this is code/IndexedDB evidence, not real cross-device restore validation. No runtime or schema change made.

- **Primary/worktree reconciliation (2026-09-28):** After this review note is committed, `master` is clean and nine commits ahead of `origin/main`; it is the only registered Git worktree. Before this review, it was clean at `c7df8b71`, eight commits ahead. The remaining Vite listeners on **4173** and **5176** both launch from this primary checkout; port **5174** is no longer listening. The dispatcher remains **PAUSED** with **0 active / 1 queued**; the queued job is preserved. No push or PR change was made, so all nine commits remain local pending approval. Real-device PWA checks remain outstanding.

- **PWA lifecycle / source-contract review (2026-09-28):** Targeted checks found no drift in the reviewed core contracts: logged load remains kg in source records, canonical mapping is 14 groups with primary/secondary weights 1.0/0.5, recovery/strength formulas and the seven generator stages match their specs, Dexie stores user source rows rather than derived analytics, and no exercise-video/social/mandatory-cloud feature was found. The PWA suite passes **24/24 tests across 3 files** (`serviceWorker`, `AppStatus`, and worker runtime). Read-only review found a **P2 route-chunk race** not covered by those tests: while an update is applying from Settings, navigation remains enabled (`App.tsx:9,32`; `Layout.tsx:123–137`); if the user enters `/workout/:id` while the old `ActiveWorkout` lazy chunk is still loading, `controllerchange` can make the new worker active before that chunk request resolves. Activation deletes the old build shell (`sw.js:126–138`); the new worker checks only its shell/runtime caches then falls back to network (`sw.js:158–176`). If the old hashed chunk is unavailable offline or on the new deployment, the import fails; AppStatus defers reload because the URL is now an active-workout route (`AppStatus.tsx:82–90`), and the error boundary asks for a manual reload (`AppErrorBoundary.tsx:23–42`). Dexie workout data remains intact, but entering/resuming the screen is interrupted. Recommended follow-up: retain old chunks for still-running old clients or prevent this navigation/activation race, with an integration regression. No runtime or contract edit was made during this review; physical-device PWA install/update testing remains open.

- **Primary/worktree reconciliation checkpoint (2026-09-28):** After the previous PWA review-note commit, `master` was clean and eight commits ahead of `origin/main`; it was the only registered Git worktree. Before that note, it was clean at `e42c1d38`, seven commits ahead. The remaining Vite listeners on **4173** and **5176** both launched from this primary checkout; port **5174** was no longer listening. The dispatcher was **PAUSED** with **0 active / 1 queued**; the queued job was preserved. No push or PR change was made; the eight commits remained local pending approval. Real-device PWA checks remained outstanding.

- **Mobile audit remediation (2026-09-28):** Added accessible names for both progress-photo pose selectors, all six Library filters, and the saved-workout weight-adaptation selector; removed narrow-width truncation from guided exercise titles, program-day titles, program focus muscles, and focus-exercise suggestions; changed achieved-load text to the accessible ink color. Added regressions for control names, title wrapping, and contrast. Live checks on the isolated preview at 320px and 375px confirmed readable guided titles and wrapping focus suggestions; no workout or template data was changed. The approved full-catalog photo policy already has a 15-second abortable timeout per image, and its worker regression confirms later images/batches are still attempted after one stalls, so no duplicate change was needed. Focused verification **7/7 files, 197/197 tests**; full suite **150/150 files, 2,455/2,455 tests, unhandled=0**; DST **38/38**; lint; exact production/public build in a temporary app copy (**1,819 emitted files, 1,746 exercise images**); and `git diff --check` passed. Physical-device PWA timing and visual validation remain open.

- **Mobile design audit rerun (2026-09-28, report only):** Rechecked the changed screens at 375px and 320px in an isolated, touch-emulated dev origin with a generated workout, a real program workout whose One-Arm Dumbbell Row slot was prescribed as a Drop set and persisted after reload, guided/standard follow-on bout editors, and saved/program prescription editors. The table shows **rendered elements / enabled controls**; “clear” means all six checks found zero defects in that state. No source or user data on the existing preview was changed.

  | Surface | 375px elements / controls | 320px elements / controls | Finding (measured value; required threshold) |
  |---|---:|---:|---|
  | Program workout logger, prescribed Drop set and standard Myo-reps bout editors | 317 / 113 | 317 / 113 | Clear at both widths; the follow-on bout fields rendered. |
  | Guided program logger, prescribed Drop set and Myo-reps bout editors | 150 / 50 | 150 / 50 | At 320px, `GuidedExerciseLogCard.tsx:402` truncates the One-Arm Dumbbell Row title: **211px client / 233px scroll** (must not clip). A longer generated-workout title, Barbell Bench Press - Medium Grip, clipped at **218/329px** (375) and **164/329px** (320) in the same element. |
  | Workout Home expanded dashboard, gym-profile card and insight CTAs | 465 / 24 | 465 / 24 | Clear at both widths. |
  | Body composition empty state | 127 / 24 | 127 / 24 | Clear at both widths. |
  | Body photos empty timeline and comparison | 75 / 19 | 75 / 19 | Two pose `<select>` controls lack accessible names at both widths (`Body.tsx:627,661`; each needs a programmatic label). |
  | Targets | 263 / 8 | 263 / 8 | Clear at both widths. |
  | Library, settled 400-exercise list | 6,221 / 421 | 6,221 / 421 | Six filter `<select>` controls lack programmatic names at both widths (`Library.tsx:408,424,440,456,472,488`; visible adjacent labels are not associated). The Sort By control is named. |
  | Exercise History empty route | 52 / 13 | 52 / 13 | Clear at both widths. |
  | Program-day prescription editor | 1,048 / 334 | 1,044 / 334 | Four exercise-name titles in `PlanScreen.tsx:2423` have only **12px** at 375px and **0px** at 320px against **53–156px** text scroll widths (must not clip); at 320px, six more labels clip: Hips / Adductors **77/104px**, four focus suggestions **166/173–195px**, and one repeated suggestion **192/195px**. The trailing actions consume the row width. |
  | Saved-workout prescription editor, Myo-reps default | 426 / 88 | 426 / 88 | Weight adaptation `<select>` lacks a programmatic name at both widths (`WorkoutHome.tsx:942–957`). |
  | Generated workout standard logger, normal/Drop/Myo set states | 290 / 94 | 290 / 94 | Three `PlateBreakdown.tsx:25` “loads 99.2 lb” text nodes on the focused `ActiveWorkout.tsx:697` card measure **3.75:1** contrast at both widths; normal-size text requires **≥4.5:1**. |

  Method: Re-planted and removed positive/negative controls for undefined color tokens, composited WCAG contrast, **44×44px** coarse-pointer targets, actual hidden-overflow clipping (`scrollWidth > clientWidth`), accessible names (including selects), and `:focus-visible` coverage before trusting the sweep. No horizontal page overflow was measured. A `tailwind.config.js` change requires restarting the dev server before a visual rerun. Verification: lint passed; full suite **150/150 files, 2,452/2,452 tests, unhandled=0**; the exact production build script passed from an isolated copy of `HEAD` to preserve the live preview's `app/dist`, including the public-build check (**1,819 files / 1,746 exercise images**); `git diff --check` passed. No app source changed. These are browser findings, not real iPhone/PWA install, quota, update, or eviction validation.

- **PWA photo-precache liveness (2026-09-27):** Preserved the full-catalog policy while bounding each bundled-photo request to 15 seconds. Timeout aborts the request and settles the per-photo attempt even if the cache promise never returns; install then continues with later photos and batches, while the atomic launch shell remains unaffected. Added a stalled-request regression that confirms abort, successful worker installation, and full later-batch attempts. `Offline-Content-Spec.md` records the timeout and clarifies it does not cap total install duration. Focused worker-runtime tests **7/7**; combined exact-tree suite **150/150 files, 2,452/2,452 tests, unhandled=0**; DST **38/38**, lint, TypeScript, isolated production/public-build checks (**1,819 files; 1,746 images**), and `git diff --check` passed. Real-device first-install timing, quota, and eviction remain unverified.

- **PWA late-activation recovery (2026-09-27):** Reproduced the old-page race after the 30-second update timeout: a later `controllerchange` was ignored even though activation retires the previous build-specific shell cache. The user-triggered update now releases its progress state at timeout while retaining one late-change listener; retry replaces the listener, and message failure still removes it. The app clears a stale update/failure prompt if control changes later, avoids reviving it from an in-flight waiting-worker recheck, and defers reload if the user has entered an active workout. `Offline-Content-Spec.md` records this contract. Focused UI/helper verification **2/2 files, 17/17 tests**; full combined shared-tree suite **150/150 files, 2,452/2,452 tests, unhandled=0**; DST **2/2 files, 38/38 tests**; lint, TypeScript, isolated production/public build (**1,819 files; 1,746 images**), and `git diff --check` passed. The isolated output avoided the live preview's build folder. A separate worker owns concurrent stalled-photo-request edits in `sw.js`, its runtime test, and the other offline-spec hunk; those edits are not part of this update-flow slice. Real iPhone late activation, quota, and old-chunk behavior during an active workout remain unverified.

- **Core design-sync and catalog review guard (2026-09-27):** Rechecked the live schema/types, 14-group raw-to-canonical mapping, primary/secondary **1.0/0.5** weights, recovery/strength formulas and generator stage/config values against their companion specs. The 16 Dexie tables hold user source records, not recovery/strength/target aggregates; no video, mandatory account sync, or social feature was found in the reviewed app source. With the product owner's approval, corrected `Data-Model.md` and the technical overview to describe Equipment as a label vocabulary and the equipment/secondary backfills as **app-authored**, not wger-derived. Corrected the stale recovery-spec claim that all 272 source-secondary gaps were still awaiting review. Added a regression proving the pinned source gaps exactly equal **199 conservative backfills + 73 reviewed primary-only outcomes**; this closes a coverage hole left by the prior per-rule validity tests. The product owner confirmed current local-only/Tailscale hosting is temporary iPhone testing, while the free public PWA remains the launch goal; the launch plan now states that no automatic Cloudflare deploy is enabled. This is a focused core-contract review, not completion of the queued 320/375px visual audits or real-device iPhone install/quota/update checks. Verification: focused new test file **7/7**; core catalog/engine sample **8/8 files, 212/212 tests** before the added guard; full suite **150/150 files, 2,447/2,447 tests, unhandled=0**; DST **2/2 files, 38/38 tests**; lint, TypeScript/production/public build (**1,819 files; 1,746 images**), and `git diff --check` passed. No runtime behavior, schema, or source catalog bytes changed.

- **PWA update retry and full-photo policy sync (2026-09-27):** Preserved the product owner's full-catalog choice: the worker still attempts all **1,746 bundled exercise photos** after caching the core shell, and waits for those best-effort attempts during install. Updated the older free-first plan and offline-content spec to state the actual sequence and the iPhone install/update latency and quota tradeoff; a successful install guarantees the shell, not every image. The update helper now resolves success only on `controllerchange`, removes its listener on message failure or a **30-second** activation timeout, and lets Settings recheck/retry a still-waiting update with a visible failure message. No Dexie, backup, logged-set, or photo-cache code changed. Focused UI/helper tests **13/13**; full suite **150/150 files, 2,446/2,446 tests, unhandled=0**; DST tests **2/2 files, 38/38 tests**; lint, TypeScript/production/public build (**1,819 files; 1,746 images**), and `git diff --check` passed. Real-device iPhone first-install duration, update activation, storage quota, and eviction remain unverified. Changes held local pending permission to publish.

- **Design-contract sync (2026-09-27):** Closed the two documentation drifts from the source/design review: generator Stage 7 now says “assemble & return,” and the Exercise model records `force`/`category` as text labels plus `equipment` as a direct nullable label; the misleading standalone Equipment pseudo-schema is removed. These align with the detailed generator spec and current runtime without changing behavior. Kept saved/program session duration at **10–180 minutes**: UI, validation, and spec already agree, and a broad optional time target supports both brief and extended sessions. Strength remains **4–6 reps** per the user's decision. The earlier source-sync entries below are historical findings and are superseded on these items; real-device PWA installation/quota/update validation remains open.

- **Exercise History coherent loading and time refresh (2026-09-27):** Replaced per-session set/workout reads and a separate child-bout query with one read-only Dexie source snapshot for the selected exercise. History and its 1RM chart now refresh at the next future workout, set, or child-bout boundary and on app focus/visibility; the timer re-arms after the browser's maximum delay, avoids repeated requests for one stale boundary, and scopes that guard to the exercise route. The snapshot keeps the inclusive as-of rule and existing missing-workout fallback. `Data-Model.md` records the read/refresh contract. Real IndexedDB regressions cover bulk reads, sorting, and exact visibility boundaries; component regressions cover timer, focus, and route behavior. A separate long Plan editor interaction test now has a test-specific 15-second timeout after the default 5-second limit failed both in the full suite and in isolation; its assertions are unchanged. Verification on the primary working tree: focused **4/4 files, 168/168 tests**; full suite **150/150 files, 2,443/2,443 tests, unhandled=0**; DST **2/2 files, 38/38 tests**; lint, TypeScript/production/public build (**1,819 files; 1,746 exercise images**), and `git diff --check` passed. Real-device iPhone/PWA install, storage quota, and update behavior remain unverified.

- **Legacy timed-row progression isolation (2026-09-27):** Generator and saved-plan history adapters now exclude duration-based rows, including legacy rows with stale reps/load, before choosing the latest eligible session or passing performance to the pure progression engine. Warm-ups remain non-working context. Added regressions for generator performance and saved-plan mixed/timed-only session ordering; `Progression-Rules-Spec.md` records the adapter contract. Verification on the combined primary: focused adapter/engine tests **477/477**, full suite **149/149 files, 2,435/2,435 tests** (two workers), DST tests **2/2 files, 38/38 tests**, lint, TypeScript/production/public build (**1,819 files; 1,746 exercise images**), and `git diff --check` passed.

- **Exercise History progression-preview integrity (2026-09-27):** The History page now derives its Next target from the latest eligible rep-based working session by logged-set time, not merely the newest displayed workout. It excludes legacy timed rows with stale reps/load from the recommendation and fallback weight, does not offer a rep target for timed-only history, and uses weight-first mode for a Strength plan. The session's top-weight emphasis likewise ignores timed rows. `Feature-Inventory.md` records the preview contract. New component regressions reproduced the timed-only/mixed-row failures before the fix. Verification on the shared working tree: focused History **18/18**, full suite **149/149 files, 2,435/2,435 tests, unhandled=0**, DST suite **2/2 files, 38/38 tests**, lint, TypeScript/production/public build (**1,819 files; 1,746 exercise images**), and `git diff --check` passed. The separately owned generator/saved-plan adapter slice was later committed with its spec and regressions as `35697fc8`; it is recorded below.

- **Source/design spot-check (2026-09-27; historical):** Rechecked the schema/types, 14-group mapping and 1.0/0.5 content links, core recovery/strength formulas and engine configs, source-of-truth derivations, and scope; no new runtime drift was confirmed in those paths. This review identified two documentation drifts—generator Stage 7 wording and Exercise field types—which were subsequently corrected by the **Design-contract sync** entry above. Real-device iPhone/PWA install, quota, and update behavior remain unverified.

- **Worktree consolidation update (2026-09-27):** With the user's approval, stopped the verified iPhone preview on port **5174**; the owning task then archived the clean iPhone/Body-map checkout. The primary is now the only registered local worktree. The `codex/iphone-train-home-ui` local and remote branch refs remain at `873a31c0`; the owning task reported PRs **#6/#7** retained/open, and neither PR was modified here. Primary remains `master` at `0da9b480` with existing unstaged tracked and untracked changes; nothing was staged, committed, or discarded during cleanup.

- **Source/design sync revalidated (2026-09-27; historical):** The 14 canonical groups, raw-label mapping, primary/secondary 1.0/0.5 weights, recovery and strength formulas/configs, local-first source-of-truth model, kg storage, and absence of video/social features matched the current code/specs. The two documentation drifts identified here were corrected by the later **Design-contract sync** entry above. The user confirmed Strength **4–6** as the intended rep band; code/spec remain unchanged on that contract.

- **Resolved review finding — legacy timed rows could contaminate progression (closed by `35697fc8`, 2026-09-27):** The history collector and generator adapter previously allowed stale reps/load from legacy timed rows to influence progression and latest-session selection. The fix now filters duration-based rows before choosing eligible saved-plan history or passing generator performance to the pure engine; regressions cover generated progression and saved-plan mixed/timed-only ordering, and `Progression-Rules-Spec.md` records the contract. The exact pre-fix operations/progression rerun passed **475/475**, which did not cover those cases; the committed regressions close that gap. See the newer **Legacy timed-row progression isolation** entry above for verification.

- **Generator fallback eligibility review (2026-09-27; historical):** Rechecked the shared primary delta against `Workout-Generator-Spec.md`: fallback history requires positive full-rep credit, a non-warm-up/non-timed row, and finite positive kg load; timed rows and weight-only CSV imports cannot seed either the last-weight fallback or detailed progression map. The import-to-generation regressions cover weight-only and malformed timed rows. `effectiveRepCredit` returns zero without positive full reps, so it remains a valid eligibility gate. Focused DB/generator/rep tests passed **539/539 across 3 files**. The separately noted legacy persisted timed-row gap was subsequently closed by `35697fc8`; the operation/spec changes described here are committed in the primary.

- **Primary review/consolidation (2026-09-27; historical state):** Primary contains the reviewed Body-map and Library-frequency changes from the iPhone and library branches (`873a31c0` and `9ca5f21c`), including the recovery legend, strength-athlete silhouette, derived completed-workout ranking, and timer refresh for future-dated log rows. The Library count/sorting contract is documented; saved-plan duration is 10–180 minutes as a generator time-budget target, not a promised elapsed duration. At that checkpoint, exact-primary verification passed focused integration **4/4 files, 39/39 tests**; full suite **149/149 files, 2,428/2,428 tests, unhandled=0**; DST **2/2 files, 38/38 tests**; lint, TypeScript/production/public build (**1,819 files; 1,746 exercise images**), and `git diff --check`. The clean Library worktree was archived by its owning task with its pushed branch and PR retained. The iPhone/Body-map worktree was still serving port 5174 at that time; the later **Worktree consolidation update** records its stop/archive. No PR merge/close was attempted. Real-device iPhone Safari and PWA install/update/quota behavior remain unverified. The completed generator-review checkout was retired with its branch ref retained.

- **Strength series default config (2026-09-26):** Committed as `293a9121`. The chart-series fallback remains 16 weeks by default and is now configurable through `STRENGTH_CONFIG.defaultSeriesWindowWeeks`; the strength spec documents the default and caller override. Focused strength tests pass **45/45**; the full suite passes **146/146 files, 2,406/2,406 tests, unhandled=0**; lint, `git diff --check`, TypeScript/production build, and public-build validation pass (**1,806 files; 1,746 images**).

- **Achievement milestone config (2026-09-26):** Committed as `74a41eab`. Badge thresholds and the minimum normalized weekly goal now live in `ACHIEVEMENTS_CONFIG`, preserving the shipped defaults; the technical-design overview documents those defaults and the current-week streak rule. Dispatcher verification: focused tests **16/16**; full suite **146/146 files, 2,405/2,405 tests, zero unhandled errors**; lint and TypeScript/production/public build pass, with public-build validation at **1,806 files / 1,746 images**. Other DB/progression changes remain untouched.

- **Target tuning defaults (2026-09-26):** Committed as `3168d276`. Weekly-target fallback base/multiplier and deficit floor/range now live in `TARGETS_CONFIG`; `Technical-Design-Document.md` records the formula. The dispatcher reports focused targets tests **27/27**, full suite **146/146 files, 2,404/2,404 tests, zero unhandled errors**, lint, TypeScript/production/public build, and diff check all passing; public-build safety check reports **1,806 files / 1,746 exercise images**. This entry records the owner-reported verification; unrelated dirty progression and DB work remains uncommitted.

- **Strength fallback configuration (2026-09-26):** Committed as `34033990`. Defensive reference-ratio and region-weight defaults are now centralized in `STRENGTH_CONFIG` and documented in `Strength-Scoring-Spec.md`; the regression verifies custom fallback values while retaining the complete default maps. Focused strength tests pass **44/44**; the full suite passes **146/146 files, 2,402/2,402 tests, zero unhandled errors**; lint and TypeScript/production/public builds pass, with public-build validation at **1,806 files / 1,746 images**. Existing unrelated DB, progression, and design edits remain untouched.

- **Recovery fallback configuration (2026-09-26):** Committed as `09dedc6d`. Defensive half-life, base-capacity, and experience-multiplier fallbacks are now centralized in `RECOVERY_CONFIG` and documented in `Recovery-Model-Spec.md`; a regression proves injected fallback values are honored. Focused recovery tests pass **31/31**; the full suite passes **146/146 files, 2,402/2,402 tests**, lint and TypeScript/production/public builds pass, and public-build validation reports **1,806 files / 1,746 images**. Existing unrelated dirty DB, progression, and design edits remain untouched.

- **PWA photo-cache update regression (2026-09-26):** committed as `64dc543f`. The service-worker integration test exercises preparing a bundled photo from the old shell, retaining its runtime-cache copy, evicting the old shell on activation, and serving the retained photo from the new worker without a network request. Focused service-worker tests pass **6/6**; the prior cross-cache/update integration-test gap is closed. Real-device install/quota/update validation remains outstanding.

- **Primary consolidation update (2026-09-26):** Integrated the verified startup catalog split, its onboarding hydration guard/test, the coverage-only 15-second timeout, and Vitest 4.1.11 into primary. `npm audit fix` also advanced compatible transitive dependencies; `npm --prefix app audit` now reports **0 vulnerabilities**. Exact primary tree passes **146/146 test files, 2,402/2,402 tests, unhandled=0**, lint, TypeScript/production/public build, public-build safety check (**1,806 files; 1,746 exercise images**), and `git diff --check`. Eager entry is **450.68 KB / 139.84 KB gzip** with exercise content emitted as its own **291.88 KB / 32.26 KB gzip** chunk. The side worktree remains clean at `9858bf1a`; its owner thread is active, so preserve it for now. This task has no attached worktree artifact and cannot archive it. Existing dirty design, DB, progression, PWA-test, and PROGRESS edits are preserved; only the package files and App bootstrap files are being committed from this pass.

- **Coverage rerun result (2026-09-26):** Running the coverage suite with a 15-second per-test timeout completed **145/145 files, 2,394/2,394 tests**; coverage is **94.97% lines, 91.78% statements, 88.68% branches, 87.42% functions**. The affected `PlanScreen` test had timed out at Vitest's default 5 seconds but passed in 5.57 seconds with the longer limit; the normal test command remains unchanged. The side worktree's `test:coverage` script now carries the longer timeout, and its owner is verifying that exact command. Lowest reviewed screen coverage is `WorkoutHome.tsx` at **70.1%** statements and `PlanScreen.tsx` at **71.3%**; these are review leads, not defects by themselves. Side branch remains active and unintegrated.

- **Coverage follow-up (2026-09-26):** The optional coverage run on the side worktree hit Vitest's default 5-second timeout in `PlanScreen.test.tsx` (`edits the future prescription for a program day`); the same scenario passed under coverage in 5.57 seconds when given a 15-second limit. This is a timeout, not an assertion failure, and the normal full suite remains green. The side owner is rerunning coverage with the longer timeout before deciding whether to adjust the coverage command; the owner task remains active.

- **Worktree consolidation update (2026-09-26):** Primary `master` is at `ab0c8fd` (7 commits ahead of `origin/main`); pre-existing dirty design/DB/progression changes remain untouched. Side `codex/body-time-boundary` is clean at `f0b52375`, with two additional commits: `eadcb4e9` (development-dependency security update) and `f0b52375` (defer the exercise catalog from the eager startup bundle). The side owner reports **145/145 test files, 2,394/2,394 tests, lint, zero-vulnerability audit, production build, and public-build check** (**1,806 files; 1,746 exercise images**) passing. Side `Body.tsx` and `Body.test.tsx` SHA-256 hashes match primary exactly, so its `16e2441d` Body commit is duplicate and does not need integration. The owner thread remains active and the worktree is not attached to this task; do not archive yet. Dispatcher `active/` is empty, 7 tasks remain queued, and recorded PID `1690` has no matching WSL process; the dispatcher and queue remain untouched.

- **Fix — future-dated Body history updates at its time boundary (2026-09-26):** body-composition entries and progress photos now refresh their evaluation time at the nearest future record boundary and when the app regains focus/visibility. Previously, future-dated rows could remain hidden in an open view until an unrelated render or database update. Added timer-driven regressions proving each row becomes visible without another write. Primary verification after consolidation: **146/146 test files, 2,400/2,400 tests PASS**, Body-related focus **36/36 across 3 files**, lint, TypeScript/production build, public-build check (**1,804 files; 1,746 exercise images**), and `git diff --check` PASS. The existing large entry-chunk warning remains.

- **Worktree/dispatcher consolidation (2026-09-26, ongoing):** Primary `master` is at `ab0c8fd` (seven commits ahead of `origin/main`) and contains the committed Body time-boundary fix; pre-existing dirty docs/DB/progression work remains untouched. Linked `codex/body-time-boundary` is at `eadcb4e9` with the Body fix and a development-dependency security patch; its working tree is currently clean, but its owner task remains active on bundle-size/startup analysis and verification, so preserve it. This task's artifact list is empty, so managed archive is unavailable here. The visible dispatcher is STOPPED with `active/` empty and 7 queued tasks (535, 537, 539, 547–550); no `PAUSE` marker. Leave the queue and stopped dispatcher unchanged while ownership is unresolved.

- **Source/design and offline-install review (2026-09-26, ongoing):** This pass checked the canonical schema, taxonomy, core engine contracts, scope, and PWA cache lifecycle. The root/app exercise JSON files have matching SHA-256 hashes and 875 rows; the 14-group map covers all 17 raw labels in `Dataset-Profile.md`. Reviewed recovery, generator, and strength formulas/config surfaces against their companion specs; Dexie holds source records rather than derived recovery/score/target tables, and no video/social feature implementation was found. Generator history inputs now use a documented read-only snapshot across plan/settings, logged sets, historical slots, and grouped bouts; feedback and named gym profile resolution remain separate. Verification on the current shared tree: **146/146 files, 2,398/2,398 tests PASS** with two Vitest workers; lint, TypeScript/production build, public-build check (**1,804 files; 1,746 images**), and `git diff --check` **PASS**. One default-parallel run hit a 5-second timeout in `PlanScreen.test.tsx`; that test passed alone and in both controlled full runs, so treat it as a load-sensitive flake rather than a reproduced failure.
  - Open documentation drift: `Technical-Design-Document.md` summarizes generator stage 7 as “assemble & trim,” while the detailed generator spec explicitly rejects post-hoc trimming and the current engine only estimates duration after generation.
  - The current dirty diff changes the generator Strength range from **3–6** to **4–6**, but the existing progress record says product intent is still unsettled. Treat that spec hunk as unapproved until the intended range is confirmed; do not let code/spec synchronization silently decide the product behavior.
  - Contract hygiene: `Data-Model.md` describes `Exercise.force` as an enum and `Exercise.equipment_id` as a relation; runtime types use an unrestricted force string and a direct equipment label. The current 875-row catalog contains only documented force values, so this is not a present catalog-data failure. Clarify the canonical storage/type contract before changing code or the model.
  - PWA tradeoff: install waits for best-effort caching of all **1,746 images (~94.1 MiB)** after the core shell, and activation deletes old build-specific shell caches. This preserves the documented “shell guaranteed, photos best-effort” contract but can delay install/update and repeat photo work on app-only builds; device latency/quota validation remains outstanding. A stable photo cache plus resumable, explicit preparation would require a separate product/spec decision.
  - **PWA image-cache interaction (design tradeoff; no defect confirmed):** `cacheImageUrls` checks the stable runtime cache, then fetches and writes selected images there. For a controlled page and a bundled image already in the current build shell, the service worker returns the shell response and the helper keeps an additional runtime copy. This matches the worker's stated purpose for the runtime cache—retaining explicit photo warm-ups when build-specific shell caches are replaced—and Settings explains that these optional copies can be cleared. The helper and worker layers now have a committed cross-cache/update integration regression (`app/scripts/service-worker-runtime.test.ts`, `64dc543f`); focused service-worker tests pass **6/6**, closing the previous test gap. This preserves current behavior; real-device quota/update/eviction validation remains.
  - **Grouped-set logging review (read-only):** operation transactions, correction/cascade behavior, and standard/guided save flows align with `Grouped-Set-Logging-Spec.md`; no functional defect was reproduced. Focused pure-helper, DB operation, real IndexedDB slot-race, segment-mutation, and component coverage passed **529/529 across 5 files**. Those component tests run in jsdom and do not cover the spec's browser smoke at 320/375px for horizontal overflow; retain that as unverified QA, not a confirmed layout bug.
  - **Progression/back-off contract review:** the runtime guard compares every positive-rep, non-warm-up set's actual load with one slot target, matching the new `Progression-Rules-Spec` rule. `Data-Model.md` treats `normal`, `backoff`, and `amrap` as working sets; `Programs-Spec.md` says a slot has one type default rather than a per-set target pattern, while actual logged row types remain editable. A differing-load back-off row therefore holds progression, but the docs do not say whether this is intended. The history mapper also drops `setType`; if back-off rows should be handled differently, that field and an explicit rule are needed. This is a design question, not a confirmed code defect; specify it before changing the engine.
  - **Code-review finding — generator fallback can advance from weight-only history (P2):** CSV parsing accepts a normal row with blank Reps and positive Weight, and `rowToSet` preserves both fields. `getCurrentGeneratorInput` excludes warm-ups and empty/non-positive weights from `lastWeightByExercise` but does not require positive reps; with no detailed progression entry for that row, `generator.ts` applies its fallback load increase to weight that has no completed-rep evidence. The independent saved-template fallback already filters rep-less rows, but this generator path does not. Proposed fix: require finite positive reps when collecting fallback loads and add an import-to-generation regression; no source change made in this review.
  - Migration race candidate (uncommitted): legacy rows are read after an initial empty-destination check, so another tab could create current data before the later copy and have singleton settings overwritten by `bulkPut`. The patch rechecks emptiness over all 16 user-data tables inside the same read-write transaction and table scope as the copy, so overlapping writes serialize before or after the guard+copy. The interleaving regression uses `MockDexie` (fixture typed as `Settings`); the generator-history deletion regression separately exercises real Dexie transactions over `fake-indexeddb`. Focused DB tests **24/24** and backup tests **153/153** pass; the exact shared tree also passes the controlled full suite (**146/146 files, 2,398/2,398 tests**), lint, TypeScript/production/public build (**1,804 files; 1,746 images**), and `git diff --check`. No changes were staged or committed.
  - **Dispatcher/worktree consolidation (read-only, revalidated 2026-09-26):** Git lists the primary `master` checkout plus linked `codex/body-time-boundary`, both at `5be3ecd`; the primary is six commits ahead of `origin/main`. The linked checkout now has uncommitted `app/src/features/body/Body.tsx` and `Body.test.tsx` changes. Its `codex-thread.json` identifies owner thread `01a07f79-9fa2-7492-ad2c-143d4d98b393`, whose current turn is active on local progress-photo storage/backup and rerunning gates after a strict-TypeScript fix. Preserve it; it is not attached to this task, so no archive was attempted. The dispatcher itself is **STOPPED, 0 active / 7 queued** (tasks 535, 537, 539, 547–550); its recorded PID `1690` is not running. Every queued task claims `PROGRESS.md`, and task 549 also overlaps the primary's dirty `app/src/db/db.ts` / `db.test.ts`. Leave queue/PID untouched until ownership is clear.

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

- **P4 — Deepened Library surface coverage (2026-09-23):** Added behavior-level coverage for all
  filter controls and removable chips, movement-pattern pressed state, filtered empty-state reset,
  inline search clearing, picker URL/callback behavior, custom-exercise navigation, and every
  filtered-photo cache outcome (saved, partial, unsupported, failed, thrown error with retry, and
  in-flight duplicate prevention). Production Library behavior remains unchanged. Focused
  `Library.test.tsx` passed **24/24 tests; 1/1 file; unhandled=0** and reached **98.54% statements,
  93.2% branches, 98.38% functions, and 100% lines** for `Library.tsx`; lint and `git diff --check`
  passed before the final full verification.

- **Design/code sync — primary contract audit (2026-09-23):** Re-read the current primary against
  `Data-Model.md`, `Dataset-Profile.md`, `Recovery-Model-Spec.md`, `Workout-Generator-Spec.md`,
  `Strength-Scoring-Spec.md`, and the local-first scope/invariant rules. Runtime schema fields,
  kg-internal storage, normalized 1.0/0.5 muscle links, the 14-group taxonomy, grouped-set
  recovery/volume handling, future-row boundaries, generator stages/configuration, parent-only
  strength/PR math, and the no-video/no-social boundary match the shipped code. Two previously
  identified documentation-only drifts remain: `Data-Model.md` lists display `units` on
  `PlanConfig` even though the source record is `Settings`, and the design summaries still model
  persisted `StrengthScore`/weekly/recovery caches plus an `ExerciseSet.is_pr` field while the
  implementation derives those views from logged source rows on demand. The recommended change
  is to reconcile the design wording, not add runtime persistence; no design document was changed
  without confirmation. No source behavior changed. The primary remained clean, the dispatcher
  remained paused with an empty queue, and the last full gates remain green at **2,111/2,111 tests;
  141/141 files; unhandled=0**, lint, TypeScript, production build/public-output validation, and
  `git diff --check`.

- **P4 — Covered grouped-set draft editing actions (2026-09-23):** Added a dedicated public-entry
  component test for adding a bout from an existing draft, removing drafts, editing a non-selected
  bout (including failure state), removing to an empty list, and adding again with the parent-load
  fallback. Production grouped-set behavior remains unchanged. Focused
  `GroupedSetDraftEditor.test.tsx` passed **1/1 test; 1/1 file; unhandled=0** and reached **100%
  statements, branches, and functions** for `GroupedSetDraftEditor.tsx`. The full suite passed
  **2,111/2,111 tests; 141/141 files; unhandled=0**; lint, TypeScript, production build, and
  public-output validation passed (**1,804 files / 1,746 exercise images**); and `git diff --check`
  passed.

- **P4 — Covered legacy database migration guards (2026-09-23):** Added isolated-module tests for
  no legacy database, current-data preservation, an existing but empty legacy database, all
  populated legacy tables, and sparse-table write guards. The tests also explicitly remove the
  mock legacy database object so the no-database case cannot be mistaken for an empty database.
  Production migration behavior remains unchanged. Focused `db.test.ts` passed **23/23 tests; 1/1
  file; unhandled=0**; focused `db.ts` coverage reached **95.33% statements / 89.28% branches**,
  with all migration branches covered. The full suite passed **2,110/2,110 tests; 140/140 files;
  unhandled=0**; lint, TypeScript, production build, and public-output validation passed (**1,804
  files / 1,746 exercise images**); and `git diff --check` passed.

- **P4 — Covered legacy program-pack defaults (2026-09-23):** Added a compatibility test proving
  that a portable program export with no `programCycleOverrides` collection normalizes to an empty
  override list before import. Production import behavior remains unchanged. Focused
  `operations.test.ts` passed **348/348 tests; 1/1 file; unhandled=0**, with both arms of the
  optional-collection branch exercised. The full suite passed **2,105/2,105 tests; 140/140 files;
  unhandled=0**; lint, TypeScript, production build, and public-output validation passed (**1,804
  files / 1,746 exercise images**); and `git diff --check` passed.

- **P4 — Closed progression-history tie-break coverage (2026-09-23):** Added a behavior-level test
  for the empty exercise-id defensive mapping, equal-timestamp session selection, and equal-index
  set ordering by logged time in `latestProgressionPerformanceByExerciseAt`. Production progression
  behavior remains unchanged. Focused `operations.test.ts` passed **347/347 tests; 1/1 file;
  unhandled=0**, and the helper's previously uncovered branch arms are now exercised. The full suite
  passed **2,104/2,104 tests; 140/140 files; unhandled=0**; lint, TypeScript, production build, and
  public-output validation passed (**1,804 files / 1,746 exercise images**); and `git diff --check`
  passed.

- **P4 — Added a real Dexie schema-upgrade guard (2026-09-23):** Added a fake-IndexedDB test that
  opens a v1 database through the current v11 schema, verifies all 16 current tables and the
  compound set-segment index, and confirms legacy workout/set rows survive the upgrade. Production
  schema behavior remains unchanged. Focused `dbSchema.test.ts` passed **1/1 test; 1/1 file;
  unhandled=0**. The full suite passed **2,103/2,103 tests; 140/140 files; unhandled=0**; lint,
  TypeScript, production build, and public-output validation passed (**1,804 files / 1,746 exercise
  images**); and `git diff --check` passed.

- **P4 — Deepened generator exact-load fallback coverage (2026-09-23):** Added behavior-level tests
  for kettlebell and cable checkpoints, machine inventories when a mapped station has no loads, and
  generic inventory fallback when no equipment-specific list applies. Production generator behavior
  remains unchanged. Focused `generator.test.ts` passed **82/82 tests; 1/1 file; unhandled=0**. The
  full suite passed **2,102/2,102 tests; 139/139 files; unhandled=0**; lint, TypeScript, production
  build, and public-output validation passed (**1,804 files / 1,746 exercise images**); and `git diff
  --check` passed.

- **P4 — Deepened recent personal-record boundary coverage (2026-09-23):** Added tests for
  negative multipliers and negative/non-finite display limits while preserving the existing running
  all-time record semantics. Production PR aggregation behavior remains unchanged. Focused
  `recentPRs.test.ts` passed **11/11 tests; 1/1 file; unhandled=0**. The full suite passed
  **2,101/2,101 tests; 139/139 files; unhandled=0**; lint, TypeScript, production build, and
  public-output validation passed (**1,804 files / 1,746 exercise images**); and `git diff --check`
  passed.

- **P4 — Deepened enhanced workout-report coverage (2026-09-23):** Added behavior-level tests for
  missing workouts, explicit bodyweight/experience/goal precedence, invalid duration fallback,
  target and recovery status thresholds, combined next-session advisories, non-finite PR estimates,
  and optional text serialization branches. Production report behavior remains unchanged. Focused
  `enhancedWorkoutReport.test.ts` passed **19/19 tests; 1/1 file; unhandled=0**; focused coverage
  reached **98.85% statements / 88.68% branches**. The full suite passed **2,100/2,100 tests;
  139/139 files; unhandled=0**; lint, TypeScript, production build, and public-output validation
  passed (**1,804 files / 1,746 exercise images**); and `git diff --check` passed.

- **P4 — Deepened replacement reason coverage (2026-09-23):** Added behavior-level tests for
  “recommended less” feedback, metadata-free current movements, familiar consistent recency,
  novel varied recency, and exact mechanic/equipment reason matching. Production replacement
  behavior remains unchanged. Focused `replacement.test.ts` passed **11/11 tests; 1/1 file;
  unhandled=0**. The full suite passed **2,096/2,096 tests; 139/139 files; unhandled=0**;
  lint, TypeScript, production build, and public-output validation passed (**1,804 files /
  1,746 exercise images**); and `git diff --check` passed.

- **P4 — Deepened backup logged-set normalization coverage (2026-09-23):** Added restore-path tests
  for timed logged sets clearing reps, load, partial reps, and RIR; and for rejecting drop/myo rows
  that are also warm-ups or timed. Production normalization behavior remains unchanged. Focused
  `operations.test.ts` passed **346/346 tests; 1/1 file; unhandled=0**. The full suite passed
  **2,093/2,093 tests; 139/139 files; unhandled=0**; lint, TypeScript, production build, and
  public-output validation passed (**1,804 files / 1,746 exercise images**); and `git diff --check`
  passed.

- **P4 — Deepened cycle-overlay schedule equality coverage (2026-09-23):** Added behavior-level tests
  through `updateProgramTemplateExercisePrescription` for null-versus-populated timed schedules,
  unequal legacy-shaped schedule lengths, unequal schedule elements, and equal-but-distinct arrays
  that should remove a redundant overlay. Production overlay behavior remains unchanged. Focused
  `operations.test.ts` passed **341/341 tests; 1/1 file; unhandled=0**. The full suite passed
  **2,088/2,088 tests; 139/139 files; unhandled=0**; lint, TypeScript, production build, and
  public-output validation passed (**1,804 files / 1,746 exercise images**); and `git diff --check`
  passed.

- **P4 — Deepened analytics scope selection coverage (2026-09-23):** Expanded pure selector coverage
  for undefined all-workouts scope (including orphan rows), null unavailable active-program scope,
  selected-program workout-to-slot filtering, missing parents, repeated parent ids and duplicate
  parent rows without duplicated output, empty inputs, and source-array immutability across all
  scope branches. The selector implementation remains unchanged. Focused
  `npm --prefix app run test -- --run src/lib/analyticsScope.test.ts --maxWorkers=2 --reporter=verbose`
  passed **8/8 tests; 1/1 file; unhandled=0**. Required gates: `npm --prefix app run lint` passed;
  `npm --prefix app run test` passed **2,085/2,085 tests; 139/139 files; unhandled=0**;
  `npm --prefix app run build` passed (TypeScript, Vite, and public-build validation; **1,804 files;
  1,746 exercise images**); and `git diff --check` passed.

- **P4 — Deepened backup-graph validation coverage (2026-09-23):** Added behavior-level tests for
  missing workout parents and program gym profiles, exercises under rest days, grouped-set segment
  parent/index ownership, invalid or duplicate cycle overrides, and missing custom links on template,
  feedback, and cycle rows. Production validation behavior remains unchanged. Focused
  `operations.test.ts` passed **338/338 tests; 1/1 file; unhandled=0**. The full suite passed
  **2,085/2,085 tests; 139/139 files; unhandled=0**; lint, TypeScript, production build, and
  public-output validation passed (**1,804 files / 1,746 exercise images**); and `git diff --check`
  passed.

- **P4 — Deepened portable program-export validation coverage (2026-09-23):** Added behavior-level
  tests for malformed child collections, mismatched program revisions, foreign program links,
  invalid cycles, missing template-exercise links, and missing focus-lift custom definitions before
  additive import. Production validation behavior remains unchanged. Focused `operations.test.ts`
  passed **325/325 tests; 1/1 file; unhandled=0**. The post-consolidation full suite passed
  **2,070/2,070 tests; 139/139 files; unhandled=0**; lint, TypeScript, production build, and
  public-output validation passed (**1,804 files / 1,746 exercise images**); and `git diff --check`
  passed. Dispatcher intake remains paused and the primary is the only worktree.

- **P4 — Hardened top-exercise insight boundaries (2026-09-23):** Expanded the pure derived-ranking
  coverage for non-finite as-of/bodyweight/limit inputs, exact inclusive as-of rows, invalid reps,
  weights, multipliers, and partial-rep combinations, zero-volume and unresolved metadata, shared
  effective volume, unilateral sides, deterministic ties, bounded output, finite summaries, and
  frozen source-array/map immutability. The existing pure implementation remains unchanged. Focused
  `npm --prefix app run test -- --run src/lib/exerciseInsights.test.ts --maxWorkers=2 --reporter=verbose`
  passed **17/17 tests; 1/1 file; unhandled=0**. Required gates: `npm --prefix app run lint` passed;
  full `npm --prefix app run test -- --run --maxWorkers=2` passed **2,070/2,070 tests; 139/139
  files; unhandled=0**; `npm --prefix app run build` passed (TypeScript, Vite, and public-build
  validation; 1,804 files; 1,746 exercise images); and `git diff --check` passed.

- **P4 — Deepened progression-session boundary coverage (2026-09-23):** Added behavior-level tests
  for the live current-recommendation history selector: empty requested exercise sets, unrelated
  workout slots, warm-up-only sessions, zero/repless sessions, older-session rejection,
  equal-timestamp tie rejection, and deterministic set ordering while preserving effort fields.
  Production progression behavior remains unchanged. Focused `operations.test.ts` passed
  **320/320 tests** with zero unhandled errors; lint passed; the full suite passed **2,054 tests /
  139 files** with zero unhandled errors; TypeScript, production build, and public-output
  validation passed (**1,804 files / 1,746 exercise images**); and `git diff --check` passed.
  The local missing Windows Rolldown optional binding was repaired from the existing lockfile
  without changing tracked dependencies. Dispatcher intake remains paused and primary is the only
  worktree.

- **P4 — Deepened workout-schedule boundary coverage (2026-09-23):** Expanded the pure schedule
  tests for direct Saturday-to-Sunday and Sunday-to-Monday wrapping, the exact local-midnight
  boundary with offset-bearing timestamps, invalid/duplicate schedule days, zero and negative
  durations, empty or missing schedules, finite duration output, and frozen source-array
  immutability. The helper implementation remains unchanged and pure. Focused
  `npm --prefix app run test -- workoutSchedule.test.ts --run` passed (11/11 tests; 1/1 file;
  unhandled=0). Required gates: `npm --prefix app run lint` (passed); `npm --prefix app run test`
  passed (139/139 files; 2,051/2,051 tests; unhandled=0); `npm --prefix app run build` passed
  (TypeScript, Vite, and public-build validation; 1,804 files; 1,746 exercise images);
  `git diff --check` (passed).

- **P4 — Verified body-metric trend boundaries (2026-09-23):** Added focused pure-helper coverage for
  empty and all-invalid snapshots, snapshot count/latest-timestamp semantics without numeric values,
  independent bodyweight/body-fat null gaps and chronological point bounds, stable latest/previous
  selection across gaps and tied timestamps, unusual finite and non-finite point limits, and frozen
  query-result arrays. Production trend behavior is unchanged. Focused
  `npm --prefix app run test -- --run src/lib/bodyMetricTrend.test.ts` passed (14/14 tests; 1/1 file;
  unhandled=0). Required gates: `npm --prefix app run lint` (passed); `npm --prefix app run test`
  passed (139/139 files; 2,045/2,045 tests; unhandled=0); `npm --prefix app run build` passed
  (TypeScript, Vite, and public-build validation; 1,804 files; 1,746 exercise images);
  `git diff --check` (passed).

- **Dispatcher — commit messages come only from a task's `## On success` section (2026-09-23):**
  commit `ffc6b2c` (task 516) landed with the message `done/`. `extract_commit_message` in the
  local, untracked `.agents/dispatch/dispatch.sh` took the first backticked span on any line
  containing "commit", so prose like "…arrived in `done/`" won. Replaying the old and new
  extraction over all 344 completed task files: the old logic had produced three other wrong
  messages (`PlanScreen.tsx` for 434, a bare hash `ecccd16` for 505, `createProgram` for 509), and
  only 516 lacked an `On success` message at all. Extraction now reads only that section; a task
  without one gets the existing default `dispatcher: complete <task>`. Validated inside WSL
  (`bash -n`, LF endings, the five affected tasks). The script was edited only after pausing
  intake, letting task 438 land (`dfb0083`), and stopping both WSL loops — including a stale
  second `dispatch.sh` left from an earlier run. The past `done/` commit is left as history.
  Separately, tasks 438/439/442/443/444 had failed on the local Ollama tier with request
  timeouts (not task defects); they were moved to `tier: codex` and requeued, and 438 has since
  landed.

- **P4 — Deepened history as-of boundary coverage (2026-09-23):** Expanded the pure history-time
  contract tests across every null/present authored-timestamp combination, exact inclusive
  boundaries, future authored and logged rows, finite negative and non-finite as-of values,
  non-finite row timestamps, frozen readonly source arrays, generic non-set timestamp fields, and
  completed-versus-live report boundaries. The source-of-truth helpers remain unchanged; filters
  return new arrays without mutating their inputs. Focused `historyTime.test.ts` passed (20/20).
  Required gates: `npm --prefix app run lint` (passed); `npm --prefix app run test` passed
  (139/139 files; 2,042/2,042 tests; unhandled=0); `npm --prefix app run build` passed
  (TypeScript, Vite, and public-build validation; 1,804 files; 1,746 exercise images);
  `git diff --check` (passed).

- **Dispatch workflow — stop completed tasks being requeued as orphans (2026-09-23):** Documented
  the verified `active/` → `done/` completion hand-off in `.agents/dispatch/README.md`. The rule is
  explicit: never suppress the move error with `2>/dev/null`; use a no-clobber move and assert that
  the source is gone and the destination is a regular file before calling the task complete.
  Startup orphan recovery sees only a task file left in `active/`, so it cannot distinguish a finished
  commit from an abandoned worker. This was observed with `505-exercise-detail-contracts`, already
  committed as `ecccd16` on 2026-09-09, and `479-max-effort-prompt-boundaries` on 2026-09-07; both
  were requeued and would have caused duplicate work. This is documentation-only because the live
  dispatcher already verifies automatic completion through `finish_task`/`move_task` and pauses on a
  failed move; changing the running orphan-recovery script is unnecessary for this convention.

- **Toolchain — add V8 coverage and branch-gap report (2026-09-23):** Added the deliberate,
  easily-reverted dev dependency `@vitest/coverage-v8@4.1.9`, matched to Vitest 4.1.9. The direct
  package is **24,663 bytes installed**; the lockfile adds 16 package entries (212 changed lines).
  Added `npm --prefix app run test:coverage` and explicit V8 text/JSON reporting in `vite.config.ts`.
  This is a reporting tool, not a gate: no threshold was added, and the four existing gates are
  unchanged. The generated `app/coverage` report is intentionally not committed; rerun the script
  to regenerate it.

  The full run passed **2,029 tests across 139 files**. Branch-arm coverage was **7,561/9,159
  (82.6%)** for `app/src` and **4,435/5,275 (84.1%)** for `app/src/lib`, `app/src/engines`, and
  `app/src/db`. The queue below ranks concrete branch points where at least one arm ran and at
  least one arm did not; rates are branch arms, not statements.

  | priority | location | result worth queuing |
  | --- | --- | --- |
  | P1 | `db/operations.ts:2045-2052`, `sameNumberArray` — **1/5** | Exercise the null-vs-array, length-mismatch, and element-mismatch arms used by cycle-overlay no-op detection; only the identity/equal path ran. |
  | P1 | `db/operations.ts:2476-2534`, `latestProgressionPerformanceByExerciseAt` — **6/14** | Add cases for empty requested ids, unrelated slots, warm-up/repless-only sessions, and older/equal-timestamp session rejection. |
  | P1 | `db/operations.ts:6755-6875`, `normalizeProgramExport` — **12/24** | Cover malformed arrays plus missing/revision-mismatched templates, rest-day exercises, duplicate overrides, and missing custom references. |
  | P1 | `db/operations.ts:6894-7147`, `ensureBackupLinks` — **27/54** | Exercise the backup graph failures for missing provenance/parents, grouped-set segment ownership, custom-exercise references, rest-day exercises, and invalid cycle overrides. |
  | P1 | `db/operations.ts:6176-6228`, `normalizeBackupSet` — **5/10** | Cover timed-set normalization and nullish multiplier/default-field arms, in addition to the already-covered ordinary strength rows. |
  | P1 | `db/db.ts:273-368`, `doMigrateLegacyDatabase` — **3/6** | Add migration cases for absent legacy DB, existing current-user data, empty legacy data, and empty-vs-populated table writes. |
  | P1 | `lib/enhancedWorkoutReport.ts:184-400`, `buildEnhancedWorkoutReport` — **8/16** | Cover missing workout, option/settings fallbacks for bodyweight/experience/goal/units, and the non-default report sections. |
  | P1 | `engines/replacement.ts:90-120`, `movementReasons` — **6/12** | Add recommendation `less`/`exclude`, consistent/varied recency, and equipment/mechanic reason combinations; current tests hit only the positive/shared cases. |
  | P1 | `lib/recentPRs.ts:21-76`, `findRecentPersonalRecords` — **5/10** | Cover non-positive estimates, first-vs-existing record replacement, default/zero limits, and timestamp/id tie-break sorting. |
  | P2 | `engines/generator.ts:421-432`, `exactLoadsForExercise` — **4/8** | Exercise kettlebell, cable, and machine inventories plus the empty-inventory fallback. |
  | P2 | `features/workout/GroupedSetDraftEditor.tsx:64,69` — **3/6** | Click Add/Remove and edit a non-selected bout so both the draft-array update arm and empty-draft action run. |
  | P2 | `features/history/ExerciseHistory.tsx:39-61,249-269` — **62/91** | Add loader fixtures for missing/empty/hidden sessions and display rows with partial reps, timed/activity fields, notes, and non-normal set types. |
  | P2 | `features/library/Library.tsx:65-117` — **113/162** | Exercise each filter exclusion and pick/offline-image action outcome; the current UI fixture covers the happy catalog path. |
  | P2 | `features/history/Log.tsx:56-113,247-271` — **32/45** | Cover missing map buckets, past-workout duplicate-save guard, empty history, and capped-list/date/calorie display alternatives. |

- **P4 — Verify app routing contracts (2026-09-23):** Added an explicit wildcard route that redirects
  unknown paths to `/`, keeping a malformed or stale URL actionable on Workout Home instead of
  leaving the lifter at React Router's generic route error. Added route-tree tests that render and
  assert the Layout shell, default Workout Home landing route, and each tab destination separately:
  Body, Targets, and Log. The wildcard's target and replace behavior are pinned as well. No data
  or engine behavior changed.

  Mutation checks (each mutation was made red, then restored): removing the wildcard, changing its
  destination, changing the default landing screen, and swapping each tab's screen all failed the
  corresponding routing assertion.

  Verification: `npm --prefix app run lint` passed; full suite passed (2,029/2,029 tests; 139/139
  files; unhandled=0); `npm --prefix app run build` passed, including the public-build check (1,804
  files; 1,746 exercise images); and `git diff --check` passed.

- **P4 — Verify the date and category helpers (2026-09-23):** Added direct `dayKeyYMD` coverage
  at a local-midnight boundary, for a late local evening whose UTC date is already tomorrow, and
  on both sides of the US spring-forward transition. Existing custom-record tests already covered
  the accepted category outcomes indirectly; added individual direct assertions for `strength`,
  `cardio`, and `stretching`, plus missing/null, unsupported, wrong-case, and JSON-compatible
  wrong-type stored/imported values for `isCustomExerciseCategory`. No production change was
  needed. Month-conversion and category-guard mutations each reddened their focused tests and were
  restored.

  Verification: focused helper suite passed (28/28); `npm --prefix app run lint` passed; full
  suite passed (2,023/2,023 tests; 139/139 files; unhandled=0); `npm --prefix app run build`
  passed, including the public-build check (1,804 files; 1,746 exercise images); and
  `git diff --check` passed.

- **P4 — Verify the volume primitives (2026-09-23):** Added direct boundary coverage for
  `isWorkingSet` (warm-up, timed, zero-rep, and valid null-weight/bodyweight rows),
  `segmentsForSet` (foreign-parent and post-`asOf` children), and
  `effectiveSegmentRepCredit` (full reps plus half-credit partial reps). Existing higher-level
  tests already implied the observable warm-up/timed/null-weight volume behavior, grouped-child
  filtering, and segment arithmetic; the three exported primitive names themselves were
  genuinely unguarded, with zero-rep working-set eligibility now pinned directly as well. No
  production change was needed. Each boundary mutation was made red and restored.

  Verification: focused volume suite passed (20/20); `npm --prefix app run lint` passed; full
  suite passed (2,007/2,007 tests; 139/139 files; unhandled=0); `npm --prefix app run build`
  passed, including the public-build check (1,804 files; 1,746 exercise images); and
  `git diff --check` passed.

- **P4 — Make the PlanScreen focus-budget fixture stateful (2026-09-23):** The mocked plan now
  applies every `updatePlanConfig` patch and notifies a mounted external-store hook, so repeated
  global focus-point edits accumulate and re-render like the app. Added the missing global-editor
  clamp guard against the deliberately mocked three-point limit; the prior note saying this area
  was unguarded is removed. No production change was needed.

  Mutation check: restoring the global clamp's literal `5` made the new guard fail with five stored
  points instead of the mocked limit of three, then the production line was restored. Focused
  PlanScreen suite passed (49/49). Final verification: `npm --prefix app run lint` passed; full
  suite passed (2,000/2,000 tests; 139/139 files; unhandled=0); `npm --prefix app run build` passed,
  including the public-build check (1,804 files; 1,746 exercise images); and `git diff --check`
  passed.

- **P4 — Verify non-guided log-card set-entry boundaries (2026-09-22; task 506):** Added focused
  blur-edit coverage for blank, explicit-zero, and non-numeric weight input. Blank and invalid text
  become `null`; an intentional `0` remains `0`, so an invalid entry cannot become a zero-weight set.
  A rejected weight write is sent through the shared error surface with the retry action, and the
  uncontrolled field keeps the lifter's typed value (`85`) because there is no edit form to reopen.
  Warm-up and working rows are edited by their own source-set ids while their `W`/working markers
  remain visible. `parseNonNegative`'s lexical rules are already covered by `num.test.ts`; this
  change tests the reachable non-guided card event path. No production change was needed.

  Mutation checks (each mutation was made red, then restored):

  | mutation | caught by |
  | --- | --- |
  | change the blank/invalid weight fallback from `null` to `0` | blank and non-numeric weight edits |
  | change the shared failure context from `Could not save set` | failed blurred weight edit |
  | treat explicit `0` as empty | explicit-zero weight edit |
  | update the parent workout exercise instead of the edited set id | warm-up/working row mapping (also surfaced an unhandled `ReferenceError`) |
  | remove the warm-up `W` marker | warm-up/working row distinction |
  | clear the input during blur | failed-write typed-value retention |

  Verification: focused card suite passed (43/43); `npm --prefix app run lint` passed; full
  `npm --prefix app run test` passed (1,999/1,999 tests; 139/139 files; unhandled=0);
  `npm --prefix app run build` passed, including the public-build check (1,804 files; 1,746
  exercise images); and `git diff --check` passed.

- **P4 — Verify dashboard widget empty and partial states (2026-09-22):** expanded the first-screen
  Volume Mix, Top Exercises, and Recent PR widget coverage so unresolved loading, resolved empty,
  one-row/one-sided, and producer-capped states remain visibly distinct. Top Exercises and Recent
  PRs now say when their documented three-row producer cap can omit additional rows. Recent PRs
  also resolves a missing exercise link to its empty state instead of attempting to render a
  nameless record. Existing producer filtering for unresolved Top Exercise links remains the
  source contract; no defensive fallback row was added.

  Mutation checks (each mutation was made red, then restored):

  | mutation | caught by |
  | --- | --- |
  | remove the Volume Mix unresolved guard | `renders a visible loading state while the volume summary is unresolved` |
  | change the Volume Mix zero-working-set branch | `explains the empty current-week state` |
  | remove the Top Exercises unresolved guard | `renders a visible loading state while the ranked exercise result is unresolved` |
  | change the Top Exercises empty branch | `explains the empty current-week state` |
  | remove the Top Exercises three-row notice | `labels the producer-capped three-row list as incomplete` |
  | remove Recent PR exercise-link filtering | `resolves a missing exercise link to the empty state instead of rendering a nameless record` |
  | remove the Recent PR three-row notice | `labels the three-record result when older records may be omitted` |

  Verification: focused widget suite passed (17/17); `npm --prefix app run lint` passed; full
  `npm --prefix app run test` passed (1,994/1,994 tests; 139/139 files; unhandled=0);
  `npm --prefix app run build` passed, including the public-build check (1,804 files; 1,746
  exercise images); and `git diff --check` passed.

- **P4 — Verify shipped exercise alias resolution (2026-09-22):** Added catalog-backed guards for
  all 69 curated aliases. Every target must identify exactly one bundled catalog exercise and the
  bundled resolver must return that target; no alias may exact-match or normalize to a different
  bundled exercise's canonical name. This is test-only alias coverage; set-type resolution remains
  covered by its existing boundary suite and was intentionally left out of this alias-only task.

  Mutation checks (each mutation made its named guard fail, then was restored):

  | mutation | caught by |
  | --- | --- |
  | replace `bayesian curl`'s target with `__missing_catalog_exercise__` | `resolves every alias to exactly one shipped catalog exercise` |
  | rename `bayesian curl` to the canonical `barbell bench press - medium grip` while retaining the curl target | `does not let an alias shadow a different exercise canonical name` |

  Verification: focused alias suite passed (5/5); `npm --prefix app run lint` passed; full
  `npm --prefix app test` passed (1,987/1,987 tests; 139/139 files; unhandled=0);
  `npm --prefix app run build` passed, including the public-build check (1,804 files; 1,746
  exercise images); and `git diff --check` passed.

- **P4 — Verify shared data hook contracts (2026-09-22):** expanded `hooks.test.ts` from the
  existing boundary/config checks to cover every timestamped analytics hook and the
  `useRecovery` projection. Each now distinguishes unresolved `undefined` from its real
  resolved zero-history state and from a populated current-row state; the settings and plan
  singleton hooks retain their documented usable-default contract while unresolved. Pinned the
  inclusive recovery/strength/week/chart windows, captured as-of filtering for logged sets,
  previous performance, and achievements, plus every hook dependency that must invalidate a
  query when bodyweight, goal, scope, chart window, muscle, exercise, or plan input changes.
  No production hook change was needed: the existing producer guarantees already match the
  design contract.

  Mutation checks (each mutation made its named guard fail, then was restored):

  | mutation | caught by |
  | --- | --- |
  | coalesce `useTopExercises` unresolved output to `[]` | unresolved-vs-empty top-exercises state guard |
  | return `undefined` for an actually empty top-exercise result | resolved-empty top-exercises state guard |
  | remove `filterSetsAt` from `loadAnalyticsSets` | current/future analytics boundary guard |
  | drop the recency lookback from `useStrengthSeries` | strength-series inclusive window guard |
  | pass `now + 2` to previous-performance selection | future previous-set guard |
  | pass `now + 1` to achievement derivation | future completed-workout guard |
  | omit `weeks` from the strength-series dependency array | dependency-identity guard |
  | return `[]` for the all-workout analytics scope | populated top-exercise row guard |

  Verification: focused hook suite passed (82/82); `npm --prefix app run lint` passed; full
  `npm --prefix app run test` passed (1,985/1,985 tests; 139/139 files; unhandled=0);
  `npm --prefix app run build` passed, including the public-build check (1,804 files; 1,746
  exercise images); and `git diff --check` passed.

- **P4 — Deepen achievement and streak boundary coverage (2026-09-22):** expanded pure achievement
  coverage for completed-at-or-before-now filtering, planned/in-progress exclusion, repeated
  workouts in one week, zero/negative weekly-goal normalization, Monday/Sunday boundary behavior,
  current-week grace, exact workout/streak milestone thresholds, deterministic unique badge rows,
  and optional positive-count PR badges. The streak cursor now advances by local calendar days so
  Monday-based weeks remain stable across daylight-offset changes; no schema, backup, logged-set,
  or persisted-derived-data contract changed. Verification: focused achievement gate
  `npm --prefix app test -- --run src/engines/achievements.test.ts` passed (15/15 tests; 1/1 file);
  `npm --prefix app run lint` passed; full `npm --prefix app run test -- --run` passed
  (1,922/1,922 tests; 139/139 files; unhandled=0); `npm --prefix app run build` passed,
  including `[public-build-check] deploy artifact looks safe and installable (1804 files; 1746
  exercise images)`; and `git diff --check` passed. The build retains the known large-chunk warning.

- **P4 — Verify calorie-estimation boundaries (2026-09-22):** expanded calorie-engine coverage for
  invalid bodyweights and duration overrides, exact rounding, custom configuration values, and
  filtering of warm-up, timed, repless, and invalid-rep rows. The pure engine now uses the shared
  effective-rep contract, rejects non-finite inputs, and returns a finite non-negative result
  without moving any tunable values out of `CALORIES_CONFIG`. The referenced `Calories-Spec.md`
  is not present in the repository; the existing Technical Design and Data Model contracts were
  used, with no new behavior invented beyond their valid-working-set and derived-calorie rules.
  Verification: focused `npm --prefix app run test -- calories.test.ts --run` passed (**17/17
  tests; 1/1 file**); `npm --prefix app run lint` passed; `npm --prefix app run test` passed
  (**1,913/1,913 tests; 139/139 files; unhandled=0**); `npm --prefix app run build` passed,
  including `[public-build-check] deploy artifact looks safe and installable (1804 files; 1746
  exercise images)`; and `git diff --check` passed. The build retains the known large-chunk
  warning.

- **P4 — Deep custom-exercise validation coverage (2026-09-22):** expanded the pure custom-row
  contract tests for trimmed and blank optional text, invalid runtime level/mechanic/category/
  tracking/laterality values, strength-only metadata combinations, alias casing/whitespace,
  unsorted and capped canonical secondary links, inclusive `0..1.25` bodyweight-fraction
  boundaries, optional-field omission, and caller/output-array independence. The builder now
  omits `bodyweightLoadFraction` for cardio and stretching rows while retaining the existing
  numeric validation and strength fallback semantics. No schema, backup-format, logged-set, or
  derived-engine contract changed. Verification: `npm --prefix app run lint` passed; `npm --prefix
  app run test` passed (**1,901/1,901 tests; 139/139 files; unhandled=0**); `npm --prefix app run
  build` passed, including `[public-build-check] deploy artifact looks safe and installable (1804
  files; 1746 exercise images)`; and `git diff --check` passed.

- **P4 — Add-only workout CSV import and first cycle overrides (2026-09-22):** Continued the
  add-only audit across every remaining `put`/`bulkPut` in `app/src`. Two creation paths were still
  overwrite-capable. Workout CSV import mints fresh `Workout`/`WorkoutExercise`/`ExerciseSet` ids
  on every run, so its `bulkPut` was never giving idempotent re-import; it now uses `bulkAdd` in the
  same single transaction, and a collision rejects the whole import. The first current-cycle
  `ProgramCycleOverride` for a slot (created by a `current_cycle` prescription edit or a cycle-only
  exercise replacement) used `put` with a fresh `pco` id when no overlay existed; it now uses `add`,
  while a composing edit still updates the existing overlay in place with its original id and
  `createdAt`. Every other remaining `put`/`bulkPut` is a spread of an existing record (rename,
  status, pointer, reorder), a singleton, a keyed upsert (`ExerciseFeedback`), the legacy
  migration, or backup restore — intentional update/replace semantics, left unchanged. Added
  forced-collision regressions for both paths and pinned the create/compose branches in
  `replaceWorkoutExercise.test.ts`. A mutation check restored the old writes and confirmed all three
  new or updated `operations.test.ts` cases fail. Updated `Data-Model.md` (CSV import contract) and
  `Programs-Spec.md` (overlay create vs compose). No schema, backup-format, logged-set, or engine
  change. Verification: full suite **1,897 / 139 files** (`unhandled=0`), lint clean, production
  build plus public-output check (**1,804 files / 1,746 exercise images**), and `git diff --check`.
  Dispatcher intake remains paused.

- **P4 — Add-only custom exercise creation (2026-09-18):** Code review found that custom exercise
  creation validated names transactionally but still used an overwrite-capable `put` for the fresh
  `custom_` row. Creation now uses `add`, so a generated-id collision rejects without replacing
  local content; updates and additive imports retain their intentional write semantics. Added a
  forced collision regression and aligned the custom-exercise contract. No schema, backup-format,
  logged-set, or derived-engine change was made. Focused coverage passes **319 tests / 2 files**;
  the full suite passes **1,895 tests / 139 files** with zero unhandled errors, lint and TypeScript
  pass, and production build plus public-output validation pass (**1,804 files / 1,746 exercise
  images**). Dispatcher intake remains paused and primary is the only worktree.

- **P4 — Add-only local snapshot graphs (2026-09-18):** Code review found that newly created body
  metrics, progress photos, and saved gym profiles still used overwrite-capable writes even though
  their ids are generated as fresh local source records. Parent and child creation now uses
  `add`/`bulkAdd`, while body-metric/settings synchronization, profile application, and backup
  restore keep their intentional update/replace semantics. Added forced-collision and late-child
  rollback coverage and aligned the data-model/profile contracts. No schema, backup-format,
  logged-set, or derived-engine change was made. Focused coverage passes **314 tests / 1 file**;
  the full suite passes **1,894 tests / 139 files** with zero unhandled errors, lint and TypeScript
  pass, and production build plus public-output validation pass (**1,804 files / 1,746 exercise
  images**). Dispatcher intake remains paused and primary is the only worktree.

- **P4 — Add-only manual workout and logging rows (2026-09-18):** Code review found that manual
  and past-workout shells, manually added workout slots, and ordinary/grouped logged-set parents
  minted fresh ids but still used overwrite-capable `put` writes. Those creation paths now use
  `add`, so an id collision rejects without replacing a workout, slot, or logged source row;
  existing edits and reordering remain update-capable. Added forced-collision and late-write
  rollback coverage and aligned the execution/logging specs. No schema, backup-format, or
  derived-engine change was made. Focused coverage passes **310 tests / 1 file**; the full suite
  passes **1,890 tests / 139 files** with zero unhandled errors, lint and TypeScript pass, and
  production build plus public-output validation pass (**1,804 files / 1,746 exercise images**).
  Dispatcher intake remains paused and primary is the only worktree.

- **P4 — Add-only structured program graphs (2026-09-18):** Code review found that fresh
  program/template/slot/workout rows in program creation, duplication, day-copy, regeneration,
  and program-session start still used overwrite-capable `put`/`bulkPut`. New rows now use
  `add`/`bulkAdd`; duplicate-day order rows that already exist remain intentional `bulkPut` updates.
  Added forced duplicate-program collision coverage, updated late-write rollback seams, and
  documented the structured-program contract. No schema, backup-format, logged-set, or
  derived-engine change was made. Focused coverage passes **342 tests / 3 files**; the full suite
  passes **1,888 tests / 139 files** with zero unhandled errors, lint and TypeScript pass, and
  production build plus public-output validation pass (**1,804 files / 1,746 exercise images**).
  Dispatcher intake remains paused and primary is the only worktree.

- **P4 — Add-only fresh workout/template graphs (2026-09-18):** Code review found that generated,
  on-demand, saved-template, and saved-template-duplicate paths minted fresh ids but used
  overwrite-capable `put`/`bulkPut`. Those paths now use `add`/`bulkAdd`, so an id collision rejects
  and rolls back instead of replacing an existing workout or saved template. Added forced
  collision and late-write rollback coverage and updated the Saved Workouts contract. No schema,
  backup-format, logged-set, or derived-engine change was made. Focused coverage passes **307
  tests / 1 file**; the full suite passes **1,887 tests / 139 files** with zero unhandled errors,
  lint and TypeScript pass, and production build plus public-output validation pass (**1,804 files /
  1,746 exercise images**). Dispatcher intake remains paused and primary is the only worktree.

- **P4 — Atomic body-metric/settings synchronization (2026-09-18):** Code review found that
  body-metric create/update/delete wrote the snapshot and synchronized `Settings.bodyweightKg` in
  separate transactions, so a failed settings write or concurrent edit could split the source
  snapshot from the bodyweight consumed by recovery and strength. All three operations now share
  one `bodyMetrics` + `settings` read-write transaction; added transaction-boundary and late-write
  rollback coverage. No schema, backup-format, logged-set, or derived-engine change was made.
  Focused coverage passes **306 tests / 1 file**; the full suite passes **1,886 tests / 139 files**
  with zero unhandled errors, lint and TypeScript pass, and production build plus public-output
  validation pass (**1,804 files / 1,746 exercise images**). Dispatcher intake remains paused and
  primary is the only worktree.

- **P4 — Add-only portable template imports (2026-09-18):** Code review found that portable
  program imports rejected generated-id collisions, but template imports used overwrite-capable
  `put`/`bulkPut` despite the fresh-id/additive contract. Template imports now use `add`/`bulkAdd`
  for the template, slots, and custom definitions; generated-id collisions roll back without
  changing existing saved workouts. Added operation-suite regression for a forced template-id
  collision and updated late-write rollback coverage. No schema, backup-format, logged-set, or
  derived-engine change was made. Focused coverage passes **322 tests / 3 files**; the full suite
  passes **1,884 tests / 139 files** with zero unhandled errors, lint and TypeScript pass, and
  production build plus public-output validation pass (**1,804 files / 1,746 exercise images**).
  Dispatcher intake remains paused and primary is the only worktree.

- **P4 — Transactional portable custom-name validation (2026-09-18):** Code review found that
  additive template/program imports checked custom canonical and alternate names only through the
  hydrated cache, so a stale tab could import a persisted local alias and make name lookup
  ambiguous. Portable imports now validate the whole custom pack against persisted rows and earlier
  pack rows inside the existing insertion transaction; collisions reject before any program,
  template, slot, or custom row is committed. Added a real-Dexie rollback regression for a stale-cache
  alias collision. No schema, backup-format, logged-set, or derived-engine change was made. Focused
  coverage passes **321 tests / 3 files**; the full suite passes **1,883 tests / 139 files** with zero
  unhandled errors, lint and TypeScript pass, and production build plus public-output validation pass
  (**1,804 files / 1,746 exercise images**). Dispatcher intake remains paused and primary is the only
  worktree.

- **P4 — Transactional custom-exercise name uniqueness (2026-09-18):** Code review found that
  custom canonical/alternate-name validation consulted only the in-memory content cache before
  writing, so concurrent saves or a stale tab could persist duplicate names. The Custom Exercise
  contract now reads persisted custom rows, validates canonical and normalized alternate-name keys,
  and writes inside one `customExercises` read-write transaction; the cache hydrates only after a
  successful commit. Added real-Dexie coverage for stale-cache collisions, concurrent creates, and
  update-time alias collisions. No schema, backup-format, logged-set, or derived-engine change was
  made. Focused coverage passes **306 tests / 2 files**; the full suite passes **1,882 tests / 139
  files** with zero unhandled errors, lint and TypeScript pass, and production build plus
  public-output validation pass (**1,804 files / 1,746 exercise images**). Dispatcher intake remains
  paused and primary is the only worktree.

- **P4 — Atomic gym-profile source snapshots (2026-09-18):** Code review found that profile
  application, profile summaries, and explicit generated-program context read `GymProfile` and
  `GymEquipment` separately, while saving a profile built records from a plan read before its write
  transaction. The Gym Profile and Data Model contracts now keep those parent/child reads together;
  apply/save operations include `PlanConfig` in the same transaction, and generation captures the
  selected profile source in one read-only transaction. Added transaction-boundary coverage for
  apply/save/summary and a real generation-path snapshot regression; updated the regeneration mock
  contract for the additional source read. No schema, backup-format, logged-set, or derived-engine
  change was made. Focused coverage passes **304 tests / 2 files**; the full suite passes **1,879
  tests / 138 files** with zero unhandled errors, lint and TypeScript pass, and production build plus
  public-output validation pass (**1,804 files / 1,746 exercise images**). Dispatcher intake remains
  paused and primary is the only worktree.

- **P4 — Atomic exercise-feedback read-modify-write (2026-09-18):** Code review found that
  `saveExerciseFeedback` read the current preference and wrote its merged record outside a
  transaction, so nearby partial edits could erase fields supplied by another control. The
  Exercise Feedback contract now performs the merge and empty-record deletion inside one
  `exerciseFeedback` read-write transaction. Added regression coverage for partial-field
  preservation and the transaction boundary. No schema, backup-format, logged-set, or derived-engine
  change was made. Focused coverage passes **300 tests / 1 file**; the full suite passes **1,875
  tests / 137 files** with zero unhandled errors, lint and TypeScript pass, and production build plus
  public-output validation pass (**1,804 files / 1,746 exercise images**). Dispatcher intake remains
  paused and primary is the only worktree.

- **P4 — Atomic saved-workout duplication snapshots (2026-09-18):** Code review found that
  `duplicateTemplate` read a saved-workout parent and its slots in separate operations, allowing a
  cross-tab edit to produce a copy with mixed metadata and prescriptions. The Saved Workouts and
  Data Model contracts now require one read-only `WorkoutTemplate` + `TemplateExercise` snapshot
  before building the fresh standalone copy; copy writes remain one read-write transaction. Added a
  real-Dexie cross-connection regression covering the parent name and slot prescription together.
  No schema, backup-format, logged-set, or derived-engine change was made. Focused coverage passes
  **302 tests / 3 files**; the full suite passes **1,874 tests / 137 files** with zero unhandled
  errors, lint and TypeScript pass, and production build plus public-output validation pass
  (**1,804 files / 1,746 exercise images**). Dispatcher intake remains paused and primary is the
  only worktree.

- **P4 — Transactional workout-slot append ordering (2026-09-18):** Code review found that
  `addExerciseToWorkout` derived `orderIndex` from a row count outside a write transaction, so a
  deletion gap or concurrent add could reuse an existing position. The Workout Execution and Data
  Model contracts now preserve stable existing positions and append new manual slots after the
  current maximum inside one `workoutExercises` read-write transaction. Added a real-Dexie
  regression covering deletion gaps and concurrent additions. No schema, backup-format, logged-set,
  or derived-engine change was made. Focused coverage passes **300 tests / 2 files**; the full suite
  passes **1,873 tests / 136 files** with zero unhandled errors, lint and TypeScript pass, and
  production build plus public-output validation pass (**1,804 files / 1,746 exercise images**).
  Dispatcher intake remains paused and primary is the only worktree.

- **P4 — Atomic program creation from saved-workout sources (2026-09-18):** Code review found that
  `createProgramFromTemplates` bulk-read selected `WorkoutTemplate` parents and then loaded all
  child prescriptions separately, allowing a new program day to mix cross-tab revisions. The
  Programs and Data Model contracts now require one read-only parent/child snapshot before building
  program days; fresh program writes remain atomic and original saved workouts are unchanged. Added
  a real-Dexie cross-connection regression for the day name and prescription together. No schema,
  logged-set, or backup-format change was made. Focused coverage passes **301 tests / 3 files**; the
  full suite passes **1,872 tests / 135 files** with zero unhandled errors, lint and TypeScript pass,
  and production build plus public-output validation pass (**1,804 files / 1,746 exercise images**).
  Dispatcher intake remains paused and primary is the only worktree.

- **P4 — Atomic program-duplication source snapshots (2026-09-18):** Code review found that
  `duplicateProgram` read the program, current-revision days, slots, and cycle overlays in separate
  operations, allowing a copied plan to combine cross-tab revisions. The Programs and Data Model
  contracts now require one read-only snapshot over the complete current source block before fresh
  records are built; copy writes remain one read-write transaction and source/history rows are never
  changed. Added a real-Dexie cross-connection regression covering program metadata, day metadata,
  slot prescription, and cycle overlay together. No schema, logged-set, or backup-format change was
  made. Focused coverage passes **300 tests / 2 files**; the full suite passes **1,871 tests / 134
  files** with zero unhandled errors, lint and TypeScript pass, and production build plus public-output
  validation pass (**1,804 files / 1,746 exercise images**). Dispatcher intake remains paused and
  primary is the only worktree.

- **P4 — Atomic template-save source snapshots (2026-09-18):** Code review found the matching
  parent/child consistency gap in `saveWorkoutAsTemplate`: it could read a workout name and its
  exercise prescriptions from different cross-tab revisions. The Saved Workouts and Data Model
  contracts now require one read-only `Workout` + `WorkoutExercise` snapshot before building the
  reusable template; template and slot writes remain one read-write transaction, and the source
  workout/logs are untouched. Added a real-Dexie cross-connection regression proving an atomic source
  edit lands wholly after the saved template snapshot. No schema, logged-set, or backup-format
  change was made. Focused coverage passes **302 tests / 3 files**; the full suite passes **1,870
  tests / 133 files** with zero unhandled errors, lint and TypeScript pass, and production build plus
  public-output validation pass (**1,804 files / 1,746 exercise images**). Dispatcher intake remains
  paused and primary is the only worktree.

- **P4 — Atomic saved-workout instantiation snapshots (2026-09-18):** Code review identified a
  cross-tab consistency gap in saved-workout starts: reading the template parent and its prescription
  rows separately could mix metadata from one saved version with slots from another. The Saved
  Workouts and Data Model contracts now require one read-only parent/child snapshot before standard
  or adapted instantiation; the existing workout and slot writes remain one read-write transaction,
  and regeneration keeps its live generator path after the snapshot validates template existence.
  Added a real-Dexie cross-connection regression covering both start paths, including parent and slot
  edits that commit atomically after the source snapshot. No schema, logged-set, or backup-format
  change was made. Focused coverage passes **329 tests / 4 files**; the full suite passes **1,869
  tests / 132 files** with zero unhandled errors, lint and TypeScript pass, and production build plus
  public-output validation pass (**1,804 files / 1,746 exercise images**). Dispatcher intake remains
  paused and primary is the only worktree.

- **P4 — Atomic paused-workout resume (2026-09-18):** Code review found that `resumeWorkout` read a
  planned row and updated it outside a transaction, so a concurrent finish could be overwritten back
  to `in_progress` (or a concurrent delete could be reported as a successful resume). The transition
  now re-reads and validates the paused state inside one `workouts` read-write transaction, preserving
  all child rows and provenance. Added rollback and completed-row regressions; no schema, backup, or
  design-contract change was needed because the existing Workout Execution contract already requires
  resume to accept only `planned` rows. Focused operations coverage passes **299 tests**; the full
  suite passes **1,867 tests / 131 files** with zero unhandled errors, lint and TypeScript pass, and
  production build plus public-output validation pass (**1,804 files / 1,746 exercise images**).
  Dispatcher intake remains paused and primary is the only worktree.

- **P4 — Isolated waiting service-worker shells (2026-09-18):** Reproduced the update race in the
  current worker model: a waiting build wrote its root and future asset paths into the shared
  `hypertrophyos-shell-v1` cache before activation, so an offline navigation handled by the active
  worker could receive a mixed new shell. The production build now derives a deterministic 12-digit
  content id from emitted bundles, allowlisted shell bytes, and bundled exercise-image bytes; it injects
  that id plus every emitted `assets/` path into the worker. Each worker reads navigation, bundled
  instructions/images, and generated app assets from its own versioned shell, while explicit runtime
  photo warm-ups stay in the stable runtime cache. Activation removes only older HypertrophyOS shell
  caches and preserves unrelated CacheStorage entries, IndexedDB, backups, and logged sets. Added a
  real VM lifecycle regression for an old active worker plus a waiting worker, including offline
  navigation and instruction fetches, and build checks for the complete generated-asset list and
  content-derived id. Updated Offline-Content, Free-First-Launch, and self-hosting contracts before
  implementation. Focused worker/content/UI coverage passes **25 tests / 4 files**, lint and
  TypeScript pass; the full release ladder runs on the final tree with exact counts recorded in the
  commit. No user browser database was touched; dispatcher intake stays paused and primary remains the
  only worktree. Real-device install/storage/update validation remains open.

- **P4 — Regeneration rejects stale source snapshots (2026-09-17):** Reproduced four lost-update
  races against primary in real Dexie: same-timestamp program rename, prescription save, existing
  cycle-overlay edit, and a second regeneration all let the older rebuild commit. Regeneration now
  captures program/current-revision days/slots/overlays plus program-workout existence in one five-table
  read-only transaction. Its replacement transaction compares that complete source snapshot before
  writing; conflicting saves reject with the existing reload/retry error. Canonical object-key order
  avoids false conflicts while array order remains meaningful. Live generator context/computation stays
  outside both transactions. No persisted field, migration, or backup version changed; unrelated
  programs, old source revisions, and history-only corrections do not invalidate the current source.
  Nineteen new isolated database regressions cover source changes, first workout/overlay, deletion,
  parallel regeneration, cross-connection snapshot isolation, equivalent reordered properties,
  unrelated/history-only edits, grouped-log/provenance preservation, read failure, and write rollback.
  Existing regeneration tests now distinguish the read-only capture from a replacement transaction.
  Updated Programs/Data-Model contracts before implementation and completed four-pass review of
  transaction ordering, compatibility, source invariants, and error/retry behavior. Focused verification
  passed **346 tests / 4 files**, zero unhandled errors. The full lint/test/build/public-output/diff
  ladder runs on this final tree, with final counts recorded in the commit. No user browser database
  was touched; dispatcher intake stays paused and primary remains the only worktree. Real-device PWA
  install/storage/update validation remains open.

- **P4 — Atomic portable program and saved-workout exports (2026-09-17):** Reproduced mixed
  snapshots with two real IndexedDB connections: program export combined old metadata with a newly
  shortened day block, while saved-workout export combined an old template with newly edited reps.
  Concurrent custom-definition/overlay edits reproduced the same gap. An isolated 12-test review
  failed six checks against primary and passed all twelve with a read-only snapshot wrapper; that
  wrapper was removed when the tests were promoted into the application suite. Production exports
  now capture saved-workout/template-slot/custom rows in one three-table read-only transaction, and
  program/current-revision-day/slot/overlay/custom rows in one five-table read-only transaction.
  JSON serialization follows transaction completion. Existing normalization, ordering, errors, v1
  portable shapes, and current-revision filtering remain intact; no schema or backup-format change.
  Fourteen real-Dexie regressions cover concurrent saves, source/cache non-mutation, exact transaction
  scope, serialization outside the transaction, failed/missing reads, missing custom definitions,
  and fresh-device import with remapped focus/slot/cycle-only custom ids. Round trips explicitly
  retain authored drop/myo defaults from the intervening `2923b13` commit. Updated `Data-Model.md`,
  `Programs-Spec.md`, and `Saved-Workouts-Spec.md` before implementation. Four-pass review covered
  concurrency/transaction scope, portable compatibility, logged-source invariants, and export/import
  behavior. Focused verification passed **333 tests / 4 files**, zero unhandled errors, and TypeScript;
  the full release ladder runs again after this entry and its final counts are recorded in the
  accompanying commit. No user browser database was accessed.
  Preserved the completed starter-resolution, native-binding tooling, and grouped-default commits.
  The lone `analyticsScope.test.ts.bak` leftover was byte-for-byte content-identical to the committed
  test (Git blob `d8d7bbd23673a25d7b529067555d099825d2b269`) and was archived intact under
  `.agents/review/analytics-scope-recovery-2026-09-17/`; no backup was deleted. Its creation falls within
  stopped Ollama task 444's attempt, with no live owner. Dispatcher intake remains paused, active is
  empty, and primary is the only worktree. Real-device PWA install/storage/update validation is open.

- **P4 — Authored drop-set/myo-rep defaults for program and template slots (2026-09-16):**
  `WorkoutExercise`/`TemplateExercise`/`ProgramCycleOverride.setType` now accept `drop` and `myo`
  alongside the existing `normal`/`backoff`/`amrap`, closing a gap `Programs-Spec.md` had marked
  "remain deferred until a normalized set-segment model exists" — that model (grouped-set logging)
  shipped 2026-09-09, but the prescription layer was never widened to use it. `TemplatePrescriptionForm`
  (shared by saved workouts and programs) now offers "Drop set"/"Myo-reps" alongside "Back-off"/"AMRAP".
  A slot prescribed this way seeds one empty follow-on bout and opens the grouped-set editor
  immediately when a fresh workout starts, in both the standard and guided loggers — reusing the
  exact same seeding `chooseSetType` already used for a manual mid-session switch, so there is no
  new interaction to learn. Added `normalizePlannedSetType`/`parsePlannedSetType` in `groupedSet.ts`
  (validates against the existing `LOGGABLE_SET_TYPE_VALUES`) and pointed the three prescription
  validators in `operations.ts` at it, replacing the narrower `normalizeWorkingSetType`. An authored
  default still does not prescribe how many follow-on bouts to log — that stays a per-session
  decision — and the actual logged `ExerciseSet`/`SetSegment` rows remain the source of truth. No
  Dexie schema or JSON backup version change. Updated `Data-Model.md`, `Programs-Spec.md`, and
  `Saved-Workouts-Spec.md`. Verification: full suite (1832/1832 across 129 files, 11 new), lint
  clean, production build plus `check:public-build`, and a live browser check — created a program,
  authored Barbell Bench Press as a Drop set default, activated the program, and confirmed a fresh
  workout opened directly into a seeded "Bout 1" with "Drop set" preselected.

- **Tooling — re-landed and generalized the shared-`node_modules` native-binding self-heal
  (2026-09-16):** `app/node_modules` is shared between Windows (`npm run dev`/preview, needs win32
  bindings) and WSL (the dispatcher's build gate, needs linux bindings); any `npm install` from
  either OS prunes the other platform's optional native binding. A narrower fix scoped to only
  `@rolldown/*` landed once as commit `839e754` but was lost when its branch was retired during a
  worktree consolidation and never reached `master` — a plain `npm install` from Windows (run while
  recovering a rate-limited dispatcher task's interrupted diff) then pruned the linux `@rolldown`,
  `@oxlint`, and `lightningcss` bindings the dispatcher's build gate needs, exactly the failure mode
  that commit had already fixed once. Replaced it with `app/scripts/ensure-native-bindings.mjs`,
  generalized to all three binding pairs, wired as `predev` so `npm run dev`/preview self-heals.
  Restores a missing binding via `npm pack` + extract (never `npm install`, so it never prunes the
  other platform's) and invokes the platform npm binary directly instead of `shell: true`. Ran it to
  restore the linux bindings this session's `npm install` had just pruned. No schema, backup, or
  application behavior change. Verification: lint clean, production build plus `check:public-build`,
  and a re-run of the script confirming a clean no-op once every binding is present.



- **P4 — Verified starter program resolution invariants (2026-09-16, task 441):** hardened
  `resolveStarterProgramDefinition`/`resolveStarterProgram`/`listStarterPrograms` against malformed
  input (`null`/`undefined` definitions, days, and prescriptions; non-string slugs) with explicit
  guards before property access, and added coverage proving resolved catalog copies are deterministic,
  independent per call, and cannot mutate the authored `STARTER_PROGRAMS` source through nested
  arrays. Unknown, blank, and non-string slugs return the documented empty/undefined result without
  throwing. No schema, backup, or generator behavior change. Verification: focused suite (8/8), full
  `npm --prefix app run test -- --maxWorkers=2` (1821/1821 across 129 files), lint clean, production
  build plus `check:public-build`, and `git diff --check`.

- **Design — converged every empty-state CTA onto the Button primitive (2026-09-15):** found 12
  call sites (`Body.tsx` x5, `Targets.tsx`, `WorkoutHome.tsx` x2, `BodyCompositionWidget.tsx`,
  `NextWorkoutWidget.tsx` x2, `ProgramAdherenceWidget.tsx`) that hand-styled a `Link`/`NavLink`/`<a>`
  to look like a primary `Button`, each an independent copy of the same Tailwind class string —
  exactly the drift the Button primitive exists to prevent, just one abstraction level up (a
  component that can't be a `<button>` still needs the same visual contract). `Button.tsx`'s
  variant/size/radius logic moved to a new pure `buttonStyle.ts` (oxlint's fast-refresh rule flags a
  component file exporting a non-component function), and two new components share it: `LinkButton`
  (wraps `react-router`'s `Link`, for internal navigation) and `AnchorButton` (wraps a plain `<a>`,
  for in-page `#id` jumps). All 12 call sites migrated; `WorkoutHome.test.tsx`'s `react-router` mock
  gained a `Link` stub alongside its existing `NavLink` one. No behavior change — this is pure
  visual-consistency debt reduction, verified live in the browser at 375px on the Workout Home gym-
  profile card and the Body composition/photos empty states. Verification: full suite (1819/1819
  across 129 files), lint clean, production build plus `check:public-build`, and `git diff --check`.

- **P4 — Preserve program history when removing a used day (2026-09-15):** Reproduced a real
  source-integrity defect with Dexie over in-memory IndexedDB: deleting a started program day
  removed its template while workouts still referenced it, so full-backup parsing/restore failed.
  Deletion now retains the complete old block and overlays when any workout references that day,
  including unfinished workouts without sets. A pure, injected-id/time builder copies only the
  surviving days, slots, and overlays into a fresh current revision. Cycle-specific replacements,
  optional warm-up inheritance, timed rounds, rest days, source provenance, status, and cycle
  progress survive; the next-day pointer follows the surviving identity. Unused days retain the
  in-place deletion behavior. Logs, including grouped child bouts, are never rewritten.
  The provenance read and all plan writes share a transaction including workouts; add-only copies
  reject id collisions without overwriting retained source. No schema or backup-version change.
  `Programs-Spec.md` and `Data-Model.md` define the reviewed contract. Confirmation explains that
  workouts/logs are kept, and the UI regression verifies editing continues against fresh day ids.
  Four-pass review covered transaction ordering/rollback, legacy revision zero and portable/full
  backup boundaries, logged-source invariants, and the visible deletion/editor flow. Fourteen new
  real-Dexie tests cover lossless restore, complete prescription/overlay copies, repeated revisions,
  pointer edges, empty-log provenance, both concurrent start/delete orders, late failures, id
  collisions, final/stale/foreign-day guards, and deterministic independent copies. The operation
  suite's in-memory table gained the missing Dexie `filter` method rather than changing real query
  behavior to suit its mock. Verification: focused operations, program history, and Plan-screen
  checks passed **359 tests / 3 files**, zero unhandled errors, using the normal test deadlines and
  `--reporter=dot --maxWorkers=2`. Earlier attempts exposed a worker-start timeout and a fluctuating
  existing long UI-test timeout; no assertions or repository deadlines were weakened. The release
  ladder (lint, full suite, TypeScript/production/public build, diff check) runs after this entry;
  the accompanying commit records its final counts. No user browser database was opened. Primary
  remains the only worktree, dispatcher intake stays paused, and real-device PWA validation is open.

- **P4 — Recovered the failed activity-boundary task and reviewed primary (2026-09-14):**
  Traced the remaining `activity.ts`/`.bak` dirt to stopped Ollama task 440, not a live writer.
  Preserved its exact proposal and original backup under
  `.agents/review/activity-recovery-2026-09-14/` before replacing the unverified edit. Its new
  24-hour display cap truncated imported history; regression tests caught that failure. Display
  now retains all finite elapsed seconds and uses integer division to keep even very large values
  in decimal minute/second form. Timer entry still floors and clamps to its existing 24-hour cap;
  invalid-input handling and explicit cardio/stretching routing retain their established behavior.
  `Activity-Logging-Spec.md` now distinguishes entry bounds from source-faithful history display.
  Targeted backup, DB, operation, CSV, activity, activity-card, and history checks passed 412 tests
  in seven files, with zero unhandled errors. The recovery commit records final full-suite counts;
  its release gates are lint, `test -- --reporter=dot --maxWorkers=2`, TypeScript, production/public
  build, and `git diff --check`, all run after this handoff entry. No user workout database was
  opened or modified. Dispatcher intake remains paused; failed task 440 is marked recovered only
  after the verified commit. Real-device PWA install/storage/update validation remains open.

- **P4 — Reconciled the atomic full-backup handoff (2026-09-14):** The reviewed snapshot fix is
  already on primary as `3a3f6f5`. Export reads all 16 source tables in one read-only transaction,
  with missing singleton defaults returned without creating rows. Sorting and serialization stay
  outside that snapshot; Dexie v11 and JSON v9 remain unchanged. The seven real-Dexie/in-memory
  IndexedDB regressions cover concurrent grouped-set insertion/deletion, empty databases, legacy
  singletons, failed reads, and lossless grouped-log restoration. All seven passed again during
  the current focused primary audit. The later program-revision and CSV-guard commits were retained.

- **P4 — Verified program emphasis normalization boundaries (2026-09-10):** Expanded the pure
  helper coverage for fractional and non-finite muscle ids/points, canonical-id filtering,
  first-valid duplicate handling, deterministic numeric ordering, focus-over-deprioritized
  conflicts, point-budget truncation, and the independent five-item deprioritized cap. Legacy
  null/omitted and malformed array entries are skipped without inventing settings. Copy coverage
  now proves normalization sorts fresh output arrays and that mutating the returned emphasis cannot
  change the unsorted plan or input arrays. Review retained an explicit different-override check
  so merely copying global emphasis cannot satisfy the test. No source behavior change was needed.
  The worker stopped at a usage limit before committing; the preserved changes were reviewed and
  recovery validation repeats the full ladder with `--reporter=dot --maxWorkers=2`. Focused gate:
  `npm --prefix app run test -- src/lib/programEmphasis.test.ts` (7 tests / 1 file passed).
  Required gates: `npm --prefix app run lint` (passed); `npm --prefix app run test` (127 files /
  1,778 tests passed); `npm --prefix app run build` (passed: TypeScript, Vite, public-build check;
  1,806 files / 1,746 exercise images); `git diff --check` (passed).

- **Consolidated reviewed grouped-set work onto primary (2026-09-09):** Recovered the stopped
  reference-protection worker as `e3141f6`, then fast-forwarded the reviewed grouped-set design
  (`f5ec42a`) and implementation (`86b017e`) onto `master`. The tested tree was checked for exact
  identity across the rebase and landing. The fully merged `codex/grouped-set-logging` branch and
  its isolated worktree were retired; only the dependency junction was unlinked, and primary's
  dependencies remained intact. One local branch and one registered worktree remain, with no stale
  worktree metadata or missing reachable Git objects. The separate Ollama clone was left untouched.
  Task 436 moved from the queue to `done/` only after its reviewed commit and fresh gates passed.
  Dispatcher intake remains paused, the supervisor is stopped, and no task is active. Combined
  verification passed all 1,775 tests in 127 files, lint, TypeScript, production/public build checks,
  and diff checks. The final primary handoff reruns the full ladder with `--maxWorkers=2`; real-device
  PWA installation, storage, and update validation remains a separate open launch requirement.

- **P4 — Completed drop-set and myo-rep entry (2026-09-09):** Standard and guided strength
  loggers now author a parent plus ordered follow-on bouts in one transaction over the existing
  SetSegment source model. Both expose saved-bout add/edit/confirmed-delete controls, preserve
  drafts after failed writes, and guard pending submissions. Copy Last carries ordered child bouts
  and retains the selected unilateral side; guided quick buttons prefill grouped parents without
  saving early. Ordinary rest starts once after the full group saves; child corrections do not
  restart rest or advance guided mode. Guided logging now exposes the parent multiplier, and its
  saved rows stack on phones. Field-validation errors identify the correction needed, while storage
  exceptions stay private. Parent type changes cannot hide or delete existing children.
  `Grouped-Set-Logging-Spec.md` supplies the reviewed entry contract; planned defaults, derived
  strength/PR/progression counts, Dexie v11, JSON backup v9, and parent-only CSV remain intact.
  Review also fixed parent index reuse after deletion: ordinary and grouped creation now allocate
  indexes inside their write transaction, and grouped saves capture inputs before yielding.
  Verification: focused operation, parsing, logger, and error tests (381 passed); live standard and
  guided entry/correction/Copy Last at 320px and 375px with no horizontal overflow and 44px touch
  controls; saved groups and edits survived reload, derived volume matched the parent plus children,
  and the final prescribed grouped set advanced guided mode exactly once. Primary's newer logger
  tests and saved-weight accessibility labels were retained; the combined logger checks passed
  (113 tests across four files). Release gates passed:
  `npm --prefix app run lint`, `npm --prefix app run test -- --maxWorkers=2`,
  `npm --prefix app run build` (TypeScript, Vite, public-build validation), and `git diff --check`.
  A default-concurrency integration run ended in a native process crash; the complete two-worker
  rerun passed without any application change.

- **P4 — Hardened custom-exercise reference protection coverage (2026-09-09):** Expanded the pure
  reference-snapshot tests across workout-use counts, template slots, cycle replacements, Plan and
  GymProfile station maps, and program focus references. Added zero/negative count boundaries,
  undefined-versus-null Plan handling, missing/empty optionals, unrelated ids, repeated nested
  station ids, and source-snapshot immutability assertions. No database/history loading or helper
  mutation was introduced. The worker's initial checks passed (14 focused tests and 1,736 full-suite
  tests), but it hit its account limit before committing. The stopped worker's exact test diff was
  reviewed and preserved after the independent library/body-metric commits landed. Recovery gates:
  focused reference tests, `npm --prefix app run lint`,
  `npm --prefix app run test -- --maxWorkers=2`, `npm --prefix app run build`
  (TypeScript, Vite, public-build check), and `git diff --check`; the recovery commit records the
  final suite totals. No reset, stash, or source change was needed.

- **Consolidated the primary checkout and stopped competing owners (2026-09-07):** `master` at
  `d83bf90` is now the only local branch and the only registered Git worktree. The older dispatcher
  review task was interrupted after it duplicated task 435's verification, its redundant progress
  hunk was removed, and its clean temporary Codex worktree and fully merged branch were retired only
  after all refs were proven identical. The dispatcher completed its graceful close, `PAUSE` remains
  present, no task or worker is active, and completed queue records 435 and 500 are in `done/`.
  The standalone `HypertrophyOS-ollama-clone` is not a registered worktree and remains preserved for
  deliberate follow-up; it is behind `master` and contains two untracked dependency-install artifacts.
  Existing stashes and recoverable dangling Git objects were not deleted. Verification: clean primary
  status and diff check, one-worktree inventory, no merged or unmerged side branches, no stale
  worktree metadata, and `git fsck` reported no repository corruption.

- **P4 — Deepened set-type normalization boundary coverage (2026-09-07):** Added focused contract
  tests for every exported set-type parser, normalizer, and inference helper. Coverage now locks
  supported values, non-string/empty handling, exact custom-label validation errors, working-set-only
  categories, explicit-type and warm-up precedence, strictly positive duration inference with
  zero/negative/NaN fallback, canonical legacy fallback, and input/catalog immutability. No source
  change was needed. Verification: focused set-type tests (10/10), `npm --prefix app run lint`
  (passed), `npm --prefix app run test` (124 files / 1,594 tests passed), `npm --prefix app run build`
  (passed: tsc, Vite, public-build check; 1,808 files / 1,746 exercise images), and
  `git diff --check` (passed).

- **P4 — Completed dashboard snapshot integration and malformed-state hardening (2026-09-07):**
  Reviewed task 423's first pass against the rendered widget consumers and closed the integration
  gaps rather than leaving new snapshot hooks unused. Strength Trend now derives its current score
  and series from one query; Controlled Top Set shares Recovery's captured boundary; Recent PR
  labels use the query boundary; Body Composition and Program Adherence capture time before their
  reads, with adherence also reading program/workout rows in one live-query pipeline; Achievements
  and historical report fallback likewise avoid a second or post-read clock sample. Resolved-empty
  recovery now renders an actionable empty state instead of loading forever. Next Workout
  normalizes imported day cursors once for selection, numbering, totals, and progress, preventing
  `Infinity`/`NaN` output. Volume Mix excludes unresolved/unknown exercises and sanitizes invalid
  bodyweight before proxy-load math, so persisted malformed rows cannot poison totals. Added
  widget-level and helper regressions, including query-clock ordering, shared-boundary assertions,
  resolved loading/empty distinctions, and malformed numeric inputs; mutation checks proved the
  cycle-comparison clock and bodyweight guards. `Data-Model.md` now records the per-pipeline
  snapshot rule and the authored-state exceptions. Final combined gates: 1,587 tests / 124 files,
  lint, production build, public-build validation, and `git diff --check` green.

- **P4 — Reconciled PlanScreen Button migration (2026-09-07, task 434):** Reduced
  PlanScreen's raw `<button>` count from 17 to 10. Seven ordinary controls moved to the shared
  `Button`: three duplicated schedule-day grids now use one local `DayToggleGrid`, and both
  muscle-priority +/- pairs use the matching shared variants. The remaining 10 raw controls are
  documented shape exceptions: one full-row switch, two selectable exercise-card groups, one
  multi-line replacement-card group, and six fixed-geometry reorder/remove controls. With all
  three grids rendered in the running Plan screen under an emulated coarse pointer, 375 visible
  controls measured at least 44 x 44 px at both 375px and 320px; horizontal metrics were 375/375
  and 320/320 respectively. The worker staged PlanScreen but exited before its own commit, so a
  later dispatcher commit accidentally included the file in `8242691` alongside offline-cache
  tests. History was preserved rather than rewritten; the resulting source diff was reviewed and
  the stale task marker was reconciled manually. Final combined gates: 1,587 tests / 124 files,
  lint, production build, public-build validation, and `git diff --check` green.

- **P4 — Verified deload scheduling (2026-09-07, task 468):** the task paired deload with cycle
  comparison, but `programCycleComparison` turned out to already cover what the criteria asked for -
  a missing prior cycle returning one latest cycle rather than a zero, unequal session and set
  counts, skipped empty gaps, future rows excluded at an exact boundary, and malformed timestamps,
  rep counts and loads. Nothing was added there rather than restate it.
  `programDeload` was the real gap. Its five tests covered well-formed positions; none covered the
  clamping that runs first. `safeCycleCount` and `safeCycleIndex` normalise the cycle position
  before the boundary is decided, and that clamping is the difference between a corrupt cycle index
  producing a rest week and producing another heavy one. A deload is an instruction to back off, so
  the safe direction for malformed input is to deload - and measured, every malformed input does
  clamp that way: an index past the end counts as the last cycle, a negative index as the first, a
  fractional index rounds, a NaN index falls back to the first, and a NaN, zero or negative cycle
  count becomes a single-cycle program. A one-cycle program is simultaneously its own first and last
  cycle, so both modes deload it - now pinned rather than discovered later.
  Eleven cases added, plus a check that the clamp is not cosmetic: an out-of-range index actually
  produces the reduced sets and the scheduled-deload reason, not merely a `true` from the predicate.
  Mutation-tested: removing the index clamp reddens three cases and removing the cycle-count floor
  reddens two.
  Gates: 1581 tests / 124 files, typecheck green, lint 0.

- **P4 — Verified PR detection boundaries, and queued a determinism bug (2026-09-07, task 469):**
  `recentPRs` was already well covered - the running record seeing older sets while the window only
  filters display, an explicit as-of boundary, warm-ups, unknown slots, malformed rows, deterministic
  tie-breaks. The open criterion was equalling versus exceeding a previous best, which matters
  because telling a lifter they hit a record is a claim about their training: a false positive is a
  lie, a false negative withholds the thing the feature exists for.
  `findPRSetIds` uses `e1 > best`, so matching a best is deliberately **not** a record - without
  that, repeating your best would congratulate you every session until you got worse. Now pinned,
  along with the smallest genuine improvement counting, a lighter set not counting, and the
  comparison being on estimated 1RM rather than weight alone (so a rep PR at a lighter load is not
  silently discarded). Mutation-tested: changing `>` to `>=` reddens exactly the equalling case.
  **A real defect was found and deliberately not fixed here.** `findPRSetIds` sorts by `loggedAt`
  alone, and `Array.prototype.sort` is stable, so for sets sharing an identical millisecond the
  comparator is a no-op and the input array order decides the answer. Measured with 90kg and 100kg
  at the same instant: lighter-first marks **both** as PRs, heavier-first marks only the heavier.
  Same data, different order, different answer - the lighter set earns a badge it did not deserve,
  having beaten a running best of 0 before the heavier set in that same instant raised it. Identical
  timestamps are reachable through CSV import, the sample export and `createPastWorkout`.
  `strength.ts` sits outside this task's `commit_paths`, so rather than widen the change it is
  queued as **472-pr-detection-tie-ordering** with the measurement, the reachability argument and
  the acceptance criteria written down.
  Gates: 1570 tests / 124 files, typecheck green, lint 0.

- **P4 — Chart rendering with degenerate series, and a real bug fixed (2026-09-07, task 470):**
  `Sparkline` guarded a zero-range series (`max - min || 1`) but nothing else. Measured, not
  imagined: a series of `[1, NaN, 3]` emitted `"4.0,NaN 140.0,NaN 276.0,NaN"` - because
  `Math.min(m, NaN)` is NaN, one bad value poisoned min, then range, then **every** coordinate. An
  SVG polyline with NaN coordinates draws nothing, so a single unusable point silently blanked the
  entire chart with no error anywhere to explain the empty box. An infinity poisoned its own point
  the same way.
  Fixed at the leaf rather than by auditing callers. This is a shared primitive with **eight call
  sites** feeding it from different engines, and while the two paths spot-checked (`metricSeries`
  in Body, which filters through `Number.isFinite`) look safe today, proving all eight stay safe is
  both expensive and fragile against a silent, total failure. The current behaviour was also simply
  wrong regardless of reachability: one bad point should cost one point, not the whole series. The
  component now drops non-finite values first and falls back to the existing "fewer than two points"
  rule when too few survive, rather than inventing a second empty state.
  Ten cases added: NaN mid-series, both infinities, negatives, a billion-fold outlier, all-identical
  values, a tiny spread, every plotted coordinate inside the viewBox, and the good points either
  side of a bad one still being drawn.
  Mutation-tested by reverting the fix - the original behaviour - which reddens five of them,
  so these would have caught the bug that was there.
  Gates: 1566 tests / 124 files, typecheck green, lint 0.

- **P4 — Verified max-effort boundaries (2026-09-07, task 462):** this engine asks a lifter to load
  a bar heavily, so each of its five gates is now asserted at its exact value and one step either
  side rather than by an example sitting comfortably inside the allowed region. Bounds read from
  `MAX_EFFORT_CONFIG`. Working sets, sessions, recovery percentage, the PR cooldown (where exactly
  the cooldown is no longer "recent", since the check is a strict `<`) and a set taken to failure.
  **Mutation testing earned its keep twice here.** Shifting four of the five comparisons by one
  reddened exactly the test naming each. The fifth - the performance-ratio floor - **reddened
  nothing**, which exposed that the test pinned nothing at all: a fixture built from a 0.95 *weight*
  ratio actually produces a 0.967 *performance* ratio, because `setEst1RM` carries a bodyweight term
  as well as the lifted load, so the case sat well above the floor while looking like a boundary.
  Two further attempts were needed and both were wrong in instructive ways. Blaming floating point
  was wrong (`100 * 0.95` is exactly 95). Deriving the exact boundary weight by inverting est-1RM
  put the ratio a hair *below* the floor, so the at-floor case returned null - a ratio bit-exactly
  equal to 0.95 is not constructible through the public API, which means `>=` versus `>` is simply
  not observable here. The test now brackets the floor to a thousandth either side and **states in
  the file what it cannot pin**, so the next reader treats that as a known limit rather than a gap.
  One more correction worth recording: the first version of that comment claimed the test catches
  the floor being "retuned or dropped". Only the second half is true. Because the probes derive from
  the config, moving the constant from 0.95 to 0.90 moves them too and nothing fails; removing the
  gate does redden. That is the intended trade-off for config-derived bounds - a retune is a
  decision, not a regression - and it was verified rather than assumed before the comment was fixed.
  Also: `tsc` caught an orphaned helper left behind by the rewrite that vitest happily ignored. That
  is the second time this session the build gate, not the test gate, caught the real problem.
  Gates: 1535 tests / 124 files, typecheck green, lint 0.

- **P4 — Verified bodyweight load contracts (2026-09-07, task 461):** 246 source lines against 47
  test lines, the thinnest ratio in the repo, and it feeds volume, estimated 1RM and every strength
  signal - so a silent change here moves the numbers a lifter uses to decide next week's load. Two
  exported functions had **no tests at all**: `normalizeBodyweightLoadFraction`, which is the
  validation entry point for a user-supplied custom fraction, and `isBodyweightExercise`.
  Thirteen cases added, bounds derived from the exported constants rather than literals. The
  validator: blank passes through as null (no custom fraction, which is not the same as a custom
  fraction of zero), both ends of the documented range are accepted, and over-ceiling, negative, NaN
  and Infinity are each rejected with a message naming the bound. `isBodyweightExercise`: missing
  equipment counts as bodyweight rather than unknown, which matters because the dataset ships rows
  with null equipment - `equipmentBackfill` exists for exactly that - and an unloaded row must earn
  a proxy load rather than scoring zero work.
  Three boundaries in the load calculation were probed before being characterised rather than
  assumed. Zero or negative bodyweight credits nothing at all, so external weight cannot leak
  through on an invalid bodyweight. Negative added load is **floored, not subtracted**: assistance is
  not representable, and this is a defensive floor rather than an assisted-rep feature - negative
  weights are unreachable from the UI because the inputs go through `parseNonNegative`. A zero
  multiplier reads as one, which is the same `multiplier || 1` convention `volume.ts` uses in
  `normalizedMultiplier`, so a legacy or blank zero behaves identically in both places instead of
  zeroing the set in one of them. And the multiplier scales only the added load, never the
  bodyweight share.
  One deliberate asymmetry is now pinned in both directions: the write path throws on an
  out-of-range fraction while the read path clamps, so bad user input is rejected at entry and a
  corrupt stored row still renders a bounded number instead of an absurd one.
  Mutation-tested: relaxing the zero-bodyweight guard, letting negative assistance subtract,
  removing the read-time clamp, and dropping the validator's finite/ceiling checks each redden
  exactly the guard that names them.
  Gates: 1528 tests / 124 files, typecheck green, lint 0.

- **P4 — Content backfill: pinned the double-count hazards (2026-09-07, task 449):** the task was
  written off a coverage survey that ranked files by source lines against test COUNT, and on this
  file that proxy was wrong. `contentBackfill.ts` is 528 lines against 3 tests, but those 3 tests are
  167 dense lines and already pin most of what matters: every curated id resolves to a bundled
  exercise, no duplicates, values inside their unions, every rule fills a genuine source gap rather
  than overriding real data, review lists do not overlap the positive tables, and reviewed ids really
  do remain gaps. **No defect was found and none was manufactured.**
  What those tests do not cover is whether a rule can make one muscle count twice. Secondary muscles
  are credited at 0.5 and primaries at 1.0, keyed by canonical id, so a rule that repeats a label,
  names two labels normalizing to the same canonical muscle, or names a muscle the source row
  already lists as primary silently inflates that muscle's weekly volume by crediting the exercise
  1.5x. Nothing throws and nothing renders wrongly; the number is just quietly too high. All 199
  shipped rules satisfy all three today; they are pinned because nothing was stopping them drifting.
  Mutation-tested, and the second guard needed a second attempt to prove itself: `['shoulders',
  'delts']` was caught by the pre-existing canonicality test rather than the new one, because
  `delts` is not a valid label at all. The real hazard needs two VALID labels that collapse -
  `['lats', 'middle back']`, both of which normalize to Upper Back - and that does redden the new
  guard. A mutation that fails for the wrong reason proves nothing about the test it was aimed at.
  Also worth recording: the new test passed vitest while failing `tsc`. `canonicalMuscleId` returns
  `number | null` and `Set<number>.has` wants `number`, and vitest does not typecheck - so the build
  gate, not the test gate, is what caught it.
  Gates: typecheck green, contentBackfill 6/6, full suite green at the time of commit.

- **P4 — PlanScreen Button migration and weekday-grid deduplication (2026-09-07):** Reduced
  PlanScreen's raw `<button>` count from 17 to 10. Migrated 7 ordinary controls: the three
  schedule-day grids now use one shared `DayToggleGrid` with Button state variants, and both
  muscle-priority +/- pairs now use the matching Button treatments. Documented 10 deliberate raw
  exceptions: the full-row custom switch; two selectable exercise-card groups; one multi-line
  replacement-candidate card group; and six fixed-geometry icon-only reorder/remove controls
  (three h-7/w-7 exercise-day controls and three h-8/w-8 program-day controls). The three
  duplicated weekday maps are now exactly one implementation used at all three call sites.
  With all three grids expanded in the running Plan screen at emulated coarse-pointer 375px,
  375 visible interactive controls measured a minimum of 44 x 44 px, zero controls under 44 px,
  and document scrollWidth/clientWidth was 375/375. The same 320px check was 320/320 with the
  same 44 x 44 px minimum and zero controls under 44 px. Focused PlanScreen tests passed 36/36;
  lint, production build, public-build check, and diff check passed. The full suite currently has
  one unrelated failure in the unstaged historyTime workstream (1508/1509 tests passed).

- **P4 — Aligned dashboard as-of boundaries and malformed-row safety (2026-09-07, task 423):**
  The dashboard set loader now accepts a caller-captured inclusive `asOf` timestamp, so recovery,
  strength, target, volume, top-exercise, PR, max-effort, and cycle-comparison pipelines evaluate
  one consistent source snapshot. Strength trend and recovery snapshot hooks expose that boundary
  alongside their derived values for consumers that need to render paired results. Future-dated
  sets and body snapshots remain local/exportable source data but cannot affect current derived
  cards; exact-boundary rows remain eligible. Shared time, volume, program-progress, recent-PR,
  and cycle-comparison helpers now reject non-finite imported timestamps and numeric inputs instead
  of leaking NaN/Infinity into counts, totals, or labels. Regression coverage includes loading/empty
  widget behavior, future rows, explicit as-of reuse, malformed source rows, and all changed helper
  contracts. Gates: 124 test files / 1,503 tests passed, lint 0, build green, public-build check
  green, `git diff --check` clean.

- **P4 — Verified composed body states (2026-09-07, task 424):** `Body` already had 12 tests
  (unresolved hooks for recovery/composition/strength, opening straight onto composition from the
  dashboard, drilling into muscle detail and back, the no-weighted-sets explanation, blank and
  malformed metric forms) and `MuscleStrengthDetail` 6, including an unknown muscle in the route.
  The gap was the criterion that the map is *complete*.
  `BodyMap` positions its muscles as two hand-written literal tables, FRONT and BACK, and nothing
  checked them against the canonical set. A muscle group added to `muscleMap.ts` is silently absent
  from the figures, and a typo'd id silently paints a muscle that does not exist - both invisible in
  a screenshot, because the silhouette still renders either way. The union of the two tables does
  currently cover all 14, and that is now asserted in both directions, with the failure naming the
  offender rather than reporting a bare false.
  Two further properties: every rect belonging to one muscle carries the same tint, so a per-rect
  lookup bug cannot make the left and right side of the same muscle report different recovery; and
  **zero is distinguishable from missing** - 0% paints the red endpoint while a muscle absent from
  the recovery input paints fresh green, because a muscle that was never trained is rested rather
  than wrecked.
  Mutation-tested: removing the abdominals region fails with `[ '14 Abdominals' ]`, and typo'ing
  that id to a non-canonical 15 fails with `[ 15 ]`.
  Gates: 1489 tests / 124 files, lint 0, build green.

- **P4 — Verified target progress contracts (2026-09-07, task 425):** the engine already had 14
  tests and the Targets screen 7, covering weighting, week anchoring, goal scaling, capped
  completion, over-complete at 100%, zero-target regions and clamped displays. The gap was the
  criterion about unknown and duplicate muscle ids, and it was worth probing rather than assuming.
  Probed directly: hand `summarizeTargets` a non-canonical muscle id and it counts the row, while
  `summarizeTargetsByRegion` filters it out - so the overall total and the region rollup disagree
  (overall 10/5 at 50%, regions 0/0). A duplicate id is double counted in both, inflating `goalsHit`
  and `muscleCount` for one muscle.
  Neither is reachable today, and that is the point: `computeWeeklyTargets` builds its rows from
  `MUSCLE_GROUPS.map(...)`, so the ids are canonical, unique and complete by construction. Rather
  than add defensive normalization for an input the app cannot produce, the **producer's guarantee**
  is now pinned - it emits every canonical muscle exactly once in canonical order, for a normal
  week, for an empty week, for a set whose slot has no exercise mapping, and for a set pointing at
  an exercise id that does not exist.
  The divergence does become reachable through a plausible edit: add a muscle group whose region is
  missing from `REGION_ORDER` and the overall summary counts it while no region does. A partition
  test now asserts the regions cover all 14 muscles and that their targets and completions sum to
  the overall totals. Boundary behaviour is pinned alongside it - zero, one short, exactly on
  target, and over target - including that raw completion is retained beside the capped percentage
  (the UI shows "25 / 10" at 100%, never a percentage above 100 or a rewritten count) and that a
  zero target yields 0% rather than Infinity.
  Mutation-tested: dropping `core` from `REGION_ORDER` reddens the partition test, and removing the
  unknown-exercise guard reddens exactly the test naming that case.
  Gates: 1485 tests / 124 files, lint 0, build green.

- **P4 — Deepened history calendar boundary coverage (2026-09-07, task 426):** `ExerciseHistory`
  already had nine tests (loading, empty, warm-up distinction, timed chips, trimmed notes, PR
  labelling, rep-max projections, derived metrics, next-progression reasons) and `Log` five,
  including the inclusive local-today boundary and the render window. The `Calendar` had four, and
  the two pieces of date arithmetic its whole grid is built from were unpinned: `new Date(y, m + 1,
  0).getDate()` for the day count, and `first.getDay()` for the leading blanks.
  Thirteen cases added, each fixing the system clock to the month under test rather than clicking
  there, so a case states the date it depends on instead of depending on where a sequence of clicks
  lands. Day counts for a leap February, a common February, a 30-day and a 31-day month, and **the
  2100 century non-leap February** - divisible by 4 but not 400, the case a naive `%4` rule gets
  wrong. Leading-blank offsets for months starting Thursday, Monday and Wednesday. Key isolation:
  a workout marked in January must not mark the same date in February, nor the same date in another
  year, which is what carrying year and month in the day key buys. Today's ring appearing only while
  the current month is on screen. A full twelve-month cycle forward and back landing on the same
  month. And a March grid spanning a DST spring-forward without dropping or duplicating a day.
  Mutation-tested: swapping in a naive `%4` leap rule reddens only the 2100 case, removing the
  leading-blank loop reddens only the three offset cases, and ignoring the displayed year in the day
  key reddens only the cross-year case - each mutation caught by exactly the test that names it.
  Gates: 1474 tests / 124 files, lint 0, build green.

- **P4 — Verified PWA install and quota safety (2026-09-07, task 427):** `storagePersistence` was
  already well covered - 12 tests including the zero, 80%-warning, exact-quota and invalid-quota
  boundaries, each missing optional manager method treated as unsupported, and API failures treated
  as advisory. `pwaInstall` had **one** test, covering only the happy path: capture the deferred
  prompt, replay it to a subscriber, accept. Ten tests added for everything else it does.
  What was untested: dismissal (clears the spent prompt but must NOT mark the app installed); a
  browser `prompt()` that rejects (best-effort - resolves null, discards the dead prompt, surfaces no
  exception); prompting with nothing deferred; a malformed `beforeinstallprompt` missing `prompt` or
  `userChoice`, which must be ignored *and* not `preventDefault()`ed, since suppressing the browser's
  own banner in exchange for a prompt the app cannot show is worse than doing nothing; the
  `appinstalled` event; standalone detection through both `(display-mode: standalone)` and the iOS
  `navigator.standalone` flag, plus a plain browser tab reporting not-installed; unsubscribe; and
  `initializePwaInstall()` registering its two window listeners once however often it is called.
  The module keeps `state`, `initialized` and `listeners` at module scope, so each test takes a
  fresh instance via `vi.resetModules()` + dynamic import. That is also the only way standalone
  detection is testable at all: `isStandaloneDisplayMode()` runs once at module init, so the globals
  it reads must be in place *before* the import, not before the call. `matchMedia` and
  `navigator.standalone` are restored in `afterEach`, and no test shows a real prompt or reloads.
  Mutation-tested: making dismissal mark the app installed, removing the malformed-event guard, and
  removing the initialize-once guard each redden exactly the test that names that behaviour.
  Gates: 1461 tests / 124 files, lint 0, build green.

- **P4 — Verified app error recovery (2026-09-07, task 428):** the four shared error surfaces
  already had 18 tests covering each behaviour individually. What was pinned by a single sampled
  context was the criterion that matters most: **no raw stack, class name or unbounded exception
  text reaches the user.** That holds today by construction - `err` reaches only the boolean
  predicates (`isStorageFailure`, `isFileReadFailure`, the laterality check) and is never
  interpolated - and construction is exactly the kind of property that survives right up until
  someone appends `${err.message}` "to help debugging".
  It is now asserted as a property over the cross-product of every context the app can raise
  (`STATIC_FAILURE_COPY` is exported so a newly added context is covered automatically, rather than
  relying on whoever adds it to also add a test) and eight adversarial error shapes: an Error with a
  real stack and absolute file path, a DOMException-shaped error with a `name`, a 5,600-character
  message, a bare string, a plain object, `null`, a number, and a nested `cause`. Three properties:
  the message never echoes the exception's text/name/stack/path, it stays under 400 characters so a
  toast can hold it, and it always ends in a next step - "Try again." alone, or "Tap <label>." when
  an action is offered.
  Mutation-tested: appending `diagnosticText(err)` to the generic message reddens both leak
  properties, and dropping the actionless next step reddens the third.
  **A fourth test was written and deliberately deleted.** It tried to assert that every shipped
  message reassures the user about their existing data, but "reassuring" is semantic and the regex
  had to be widened twice for legitimate copy ("is still on this device", "No workouts were
  changed"). Tuning a pattern until it passes produces a test that cannot fail, which is worse than
  no test; the objective properties were kept and the subjective one dropped.
  Gates: 1451 tests / 124 files, lint 0, build green.

- **Design — five audits run against the running app, 15 defects fixed (2026-09-07):** after finding
  the same kinds of problem one screen at a time, the remainder of this pass was done by auditing
  *classes* of defect in the live DOM at 375px. **Every audit was validated against planted failures
  before its result was believed** - the point being that a sweep returning zero and a sweep that
  cannot detect anything look identical. Method and results, so this can be re-run rather than
  rediscovered:

  | audit | how it detects | validation | found |
  | --- | --- | --- | --- |
  | undefined colour token | class emits no rule, so the property computes to `rgba(0,0,0,0)` | a real token resolves, a made-up one does not | `surface-muted`, `bg-canvas`, `bg-surface-1` - 13 elements with no background |
  | contrast | walk text nodes, composite the effective background through transparent ancestors, apply the WCAG threshold for the element's real size/weight | plant two known-bad pairs and one known-good | 8 failures, worst 1.74:1 |
  | touch target | measure every interactive element against the 44px floor | plant a 20x20 and a 48x48 control | `<summary>` at 16-20px |
  | clipped text | `scrollWidth > clientWidth` on boxes that actually clip | plant a narrow `overflow:hidden` box, a short one, and a scrollable one | 0 remaining (2 had been fixed by eye) |
  | accessible name | aria-label / labelledby / title / text / wrapping label / label[for] / placeholder | plant a named and an unnamed control | 3 unnamed Body form inputs |
  | focus-ring coverage | focusable elements not matched by the `:focus-visible` selector list | plant a `tabindex` div and a `role=button` | 0 uncovered (after the `<summary>` fix) |

  Final state, swept at 375px and 320px across six screens, the three Body tabs and the set logger:
  7,482 elements and 575 focusable controls; **zero** contrast failures, zero touch violations, zero
  clipped text, zero unnamed controls, zero uncovered focusables, and `scrollWidth === clientWidth`
  everywhere - which also confirms the no-horizontal-overflow claim `index.css` makes for 320px.

  Two root causes are worth remembering because both are "a list that looks complete until you set it
  beside the list next to it". `brand` (#E85D00) clears 4.5:1 only barely on a plain background
  (4.67 on surface, 5.13 on base), so *any* tint behind it or `/80` on it drops it under - five
  separate failures, one cause. And the focus-ring rule named seven selectors while the touch-target
  rule beside it named six; the missing one was `summary`, so seven disclosure triangles were
  keyboard-focusable with a proper ring and 16px tall to a thumb.

  Two audit controls initially "failed" and were wrong in the same way: a planted undersized control
  came back 44x44 because the app's own coarse-pointer floor had resized it. The audits were right
  and the assertions were stale. A separate reading was taken against styles that had not been
  applied at all, because a `tailwind.config.js` change needs a dev-server restart to take effect -
  a verification that silently measures nothing looks exactly like a passing one.

  A seventh pass, content resilience, found **nothing** - recorded so it is not redone. Driven with
  the catalog's own worst case rather than invented strings: the longest exercise name is 58
  characters ("Lying Close-Grip Barbell Triceps Extension Behind The Head"). It wraps to four lines
  in the Library's 129px column and two lines inside a workout card, with no clipping and no
  horizontal overflow; a 68-character workout name scrolls inside its own input, which is correct
  input behaviour rather than a defect; and every set-grid field has 82-191px of text width against
  the 56px that `99999.5` needs at the 16px touch floor.

  That pass did surface one piece of misinformation, now corrected in `index.css`: the spinner-hiding
  rules were captioned "for a cleaner log grid", but the log grid renders 24 inputs and **none** is
  `type='number'` - they are bare `<input>`s with `inputMode="numeric"`, which have no spinners. The
  rules still earn their place on the genuine `type='number'` fields elsewhere, so only the reason
  was wrong. The same investigation re-confirmed the trap the touch-target comment records: those
  grid inputs carry no `type` attribute, so `input[type='text']` does not match them while the
  `.type` property still reads "text".

  Commits: `3a51a18`, `688cb2c`, `ff6e966`, `fdbbc56`, `533fa36` (and the earlier `7bc9115`,
  `9382c2c`, `45d1b01`). Gates on the last full run: 1419 tests / 124 files, lint 0, build green.

- **P4 — Verified starter-program and portable program-pack contracts (2026-09-07, task 422):**
  authored starter entries now resolve only against the bundled exercise library and fail closed as
  one catalog item when their slug, cadence, schedule, day count, labels, prescriptions, or any
  exercise reference is malformed. Repeated starter creation produces independent program-owned
  template graphs with explicit revision links while preserving the saved plan and all workout/set
  history. Portable program import now requires at least one day and one exercise in every non-rest
  day, clears the exporting device's local-only gym profile link, remaps internal ownership, and uses
  add-only writes so generated-id collisions reject instead of overwriting existing rows. Late
  starter/import failures roll back the entire graph, while omitted optional fields receive current
  defaults and unknown fields remain inert without mutating the source object. Updated
  `Programs-Spec.md`; no schema or backup-version change was needed. Added 9 regressions. Eight
  mutation checks proved the foreign-gym clearing, add-only program collision, empty-pack,
  incomplete-day, starter revision, bundled-resolution, imported-override rollback, and starter-slot
  rollback guards each fail when removed. Verification: focused paths 286/286 across 3 files, lint
  0, full suite 1448/1448 across 124 files (`unhandled=0`), production build green, public artifact
  check green (1808 files; 1746 exercise images), generated outputs byte-stable, four-pass diff
  review found no confirmed issue, and `git diff --check` green.

- **P4 — Verified on-demand and Pick Muscles workout boundaries (2026-09-05, task 421):**
  transient generation requests now reject empty/non-canonical muscle selections, unsupported split,
  duration, equipment, and contradictory bodyweight controls before history reads or writes. A
  generator result with no eligible selected-muscle exercise—including an activity-only result when
  every selected muscle is fatigued—fails without leaving a phantom workout. Session duration,
  equipment, and bodyweight overrides remain one-workout copies and preserve the saved plan. The
  authored on-demand catalog now resolves atomically: malformed prescriptions or one missing exercise
  hide the whole entry instead of creating a partial session, while successful starts preserve plan,
  program, template, catalog, and logged-set state. Workout Home coordinates blank, generated,
  template, program, on-demand, and resumed starts; the on-demand section now has unique accessible
  controls plus explicit busy, empty, and retryable error states. Updated
  `On-Demand-Workouts-Spec.md` and `Workout-Generator-Spec.md`; no schema or backup-version change was
  needed. Added 19 regressions. Seven mutation checks proved the empty-result, empty-selection,
  selected-muscle, atomic-catalog, duplicate-start, inline-error, and duration-boundary guards each
  fail when removed. Verification: focused paths 309/309 across 4 files, lint 0, full suite 1439/1439
  across 124 files (`unhandled=0`), production build green, public artifact check green (1808 files;
  1746 exercise images), first-run browser review confirmed all 15 cards and unique start controls,
  generated outputs byte-stable, and `git diff --check` green.

- **P4 — Verified exercise-replacement safety (2026-09-02, task 419):**
  replacement ranking now treats missing equipment metadata as ineligible whenever an explicit
  equipment allow-list is active, while unrestricted plans retain the existing fallback. Session
  mutation coverage proves exact structural-field preservation, exercise-specific prescription
  clearing, unknown/current/missing-slot rejection, the logged-set guard (including unilateral
  side), source non-mutation, and transaction scope. Approved future-program replacement now
  requires exactly one source slot instead of silently selecting the first duplicate, removes only
  that slot's cycle overlays, preserves unrelated program rows and all workout history, and rolls
  back every source write after a late failure. Card coverage pins honest empty results, exact-candidate
  retry, session-first confirmation ordering, session-only decline, and retrying only a failed
  future-program update. The four-pass review also exposed a separate cold-start safety defect: 133
  bundled limitation classifications changed after lazy instructions hydrated. The content split
  now derives a deterministic 21 KB positive-tag index (426 classified exercises) through one shared
  browser/build matcher; all 875 exercises across all six tags are identical before and after
  hydration. The same audit fixed `Dip through your knees` being mistaken for parallel-bar dips.
  Updated `Exercise-Replacement-Spec.md` and `Movement-Limitations-Spec.md`; no schema or backup-version
  change was needed. Added 11 regressions. Mutation checks proved the equipment, duplicate-source,
  stale-selection-advice, approval-order, generated-index, and Olympic-dip tests each fail when its
  guard is removed. Verification: focused replacement path 350/350 across 4 files, lint 0, full suite
  1420/1420 across 124 files (`unhandled=0`), production build green, public artifact check green
  (1808 files; 1746 exercise images), generated outputs byte-stable, and `git diff --check` green.

- **P4 — Verified per-set note history round trips (2026-09-01, task 418):**
  set-note edits now have atomic coverage for trimming, blank-to-null clearing, long multiline text,
  failed writes, retrying the exact saved row, and preservation of every unrelated logged-set field.
  CSV and full-backup exports canonicalize notes on copied records without mutating local source
  rows, while restore/import coverage proves warm-up, working-set, and cross-exercise notes remain
  attached to their exact sets. That round-trip exposed and fixed a real CSV defect: the importer
  split quoted multiline fields at physical newlines and silently dropped the affected set; it now
  parses logical records across LF/CRLF content and escaped quotes without merging adjacent rows.
  Workout Detail and Exercise History trim legacy note whitespace, omit blank notes, preserve line
  breaks, and wrap long text. Existing `Set-Notes-Spec.md` and `Data-Model.md` already define these
  contracts, so no schema, backup-version, or design-doc change was needed. Added 5 regressions.
  Mutation checks: restoring physical-line CSV splitting, bypassing export normalization, or
  rendering untrimmed notes each reddened the relevant regressions. Verification: focused note-path
  tests 348/348 across 5 files, lint 0, full suite 1409/1409 across 124 files (`unhandled=0`),
  production build green, public artifact check green (1808 files; 1746 exercise images), four-pass
  diff review found no confirmed issue, and `git diff --check` green.

- **P4 — Deepened saved-workout template contracts (2026-09-01, task 415):**
  made positive finite duration the single timed-prescription boundary across save-from-workout,
  template start, duplicate, portable export/import, and full-backup normalization. Timed slots now
  consistently clear rep/load, set type, rep bounds, progression, tempo, RIR, and warm-up advice
  while preserving valid round duration/rest schedules; non-positive legacy duration is treated as
  absent without erasing compatible rep advice. Portable export canonicalizes a copied row rather
  than mutating the saved source. Standalone rename/delete/move/remove/prescription/replace operations
  now reject program-owned days inside their write transactions, and regression coverage proves that
  template edits affect only future workouts while completed workouts and logged sets remain
  byte-stable. Failed saves/imports roll back atomically, and the saved-workout import UI exposes a
  retry while restoring its control. Empty saved workouts remain visible but cannot be selected as
  program days; duplicate display names remain independently selectable by id. Existing
  `Saved-Workouts-Spec.md`, `Programs-Spec.md`, and `Data-Model.md` already define these contracts, so
  no schema, backup-version, or design-doc change was needed. Mutation checks: disabling timed
  canonicalization, bypassing standalone ownership, or re-enabling empty-template selection each
  reddened its regression. Verification: focused template/program tests 342/342, lint 0, full suite
  1404/1404 across 124 files (`unhandled=0`), production build green, public artifact check green
  (1808 files; 1746 exercise images), and `git diff --check` green.

- **P4 — Closed primary-checkout design follow-ups (2026-09-01):**
  the phone set logger now stacks `WARM-UP`/`FAILURE` labels above their checkboxes so the labels do
  not break mid-word in the narrow mobile columns (`3a51a18`). A source-wide token audit also
  replaced the undefined `bg-canvas` input well and `bg-surface-1` replacement-card classes with the
  palette's defined `bg-base-deep` and `bg-surface-2` roles (`688cb2c`). Both commits are integrated
  on primary and covered by the same 1404-test, lint, production-build, and public-artifact gates;
  the development server remained running throughout.

- **P4 — Consolidated status/danger tokens and retired the design worktree (2026-08-30):**
  reviewed and fast-forwarded the design pass after rebasing it onto the normalization
  work. Added palette-owned `danger`, `danger-ink`, `danger-surface`, and `warning` roles; migrated
  destructive controls, error surfaces, recovery/target/adherence states, PR accents, and volume
  indicators away from raw Tailwind colors. The discard-workout warning now uses a dark danger well,
  the exercise-history tiles use the defined raised-surface token instead of the nonexistent
  `surface-muted`, and low-contrast history/strength captions now use `muted-deep`. The Library title
  and custom-exercise action wrap as separate units at narrow phone widths, bodyweight labels use the
  same parenthetical-unit pattern as the rest of Settings, and the active-workout rest override has
  enough width for its placeholder at the iOS 16px input floor without horizontal overflow. Review
  found no data, engine, or schema changes. The design branch was clean, its rebased patches were
  preserved byte-for-byte, and the final phone follow-up was committed directly on primary at
  `45d1b01`; the preview process was stopped and the design checkout was removed from Git's worktree
  registry while its branch remains available. Verification: full suite 1396/1396 across 124 files
  (`unhandled=0`), lint 0, production build green, public artifact check green (1808 files; 1746
  exercise images), raw legacy color scan empty, and `git diff --check` green.

- **P4 — Verified runtime type-normalization contracts (2026-08-30, task 430):**
  audited every persisted `Settings`, `PlanConfig`, workout, slot, set, body, photo, gym, program,
  template, override, feedback, and custom-exercise field against `Data-Model.md`. Live settings and
  plan reads now default malformed numeric values and every unsupported enum before engine/UI use;
  equipment labels are trimmed, deduplicated, and restricted to strings. Full-backup normalization
  now requires the two singleton ids and every source-table primary id, rejects non-string equipment,
  clears non-positive timed targets without erasing compatible rep prescriptions, and validates all
  persisted enum/status fields. Template provenance now requires an id for `from_workout`, forbids it
  on manual/generated sources, keeps a dangling id valid after an unfinished source workout is
  discarded, and rejects standalone program order/rest metadata or program-owned days without an
  order index. Existing logged rows—including kg values and unilateral side metadata—remain source
  truth. A current normalized backup is byte-stable under a second normalization pass and input
  objects are not mutated. The existing types/design already specified these contracts, so no schema,
  backup-version, or design-doc change was needed. Added 43 runtime regressions. Mutation checks:
  bypassing live plan-enum fallback, admitting zero-duration targets, skipping feedback ids, or
  accepting an unordered program day each reddened its regression. Verification: focused DB/backup
  tests 264/264, lint 0, full suite 1396/1396 across 124 files (`unhandled=0`), production build green,
  public artifact check green (1808 files; 1746 exercise images), and `git diff --check` green.

- **P4 — Verified exercise-history and previous-performance boundaries (2026-08-30, task 408):**
  made evaluation time an explicit required input for Exercise History metrics, current-week Top
  Exercises, and previous-performance lookup. Exact-boundary rows remain eligible while future and
  non-finite timestamps stay inert. Rep-derived history now excludes warm-ups, timed/cardio rows,
  fractional/non-positive full reps, unresolved exercise metadata, and corrupt load/multiplier
  values before they can produce `NaN`, `Infinity`, or misleading rankings. Custom bodyweight
  exercises retain their hydrated metadata, and each unilateral side remains one independent atomic
  logged row; all derived loads stay kg-internal until the existing display conversion. Previous
  performance now carries and rechecks the exercise id, rejects mismatched workout/set associations,
  preserves exact warm-up/timed/unilateral source rows for display, and orders rows plus equal-time
  sessions deterministically without mutating caller arrays. Existing `Data-Model.md` and
  `Workout-Execution-Spec.md` contracts already specify these semantics, so no schema, backup, or
  design-doc change was needed. Mutation checks: admitting future rows, removing same-exercise
  selection, removing the equal-time id tie-break, or dropping timed-set classification each
  reddened its regression. Verification: focused helper tests 28/28, focused history/logging/widget
  UI tests 64/64, lint 0, full suite 1353/1353 across 124 files (`unhandled=0`), production build
  green, public artifact check green (1808 files; 1746 exercise images), and `git diff --check`
  green.

- **P4 — Verified workout-report aggregation boundaries (2026-08-29, task 407):**
  corrected a long-standing PR semantic defect: the enhanced report passed only the selected
  session's sets to the running-max engine, so the first loaded set for every exercise could be
  labeled a personal record even when prior history was heavier. Report PR candidates still come
  only from the selected workout, but qualification now uses targeted indexed same-exercise history
  through the report completion boundary; future rows cannot rewrite an older report and the prior
  whole-log performance regression remains avoided. A shared report predicate now keeps warm-ups
  and timed/cardio rows visible as source detail while excluding them from rep/load PR, target, and
  calorie inputs. Completed-exercise totals count distinct slots with non-warm-up logged work (timed
  activity counts; empty and warm-up-only slots do not) without hiding partial detail, and the same
  count plus timed-row handling now drives text, SVG, and PNG-card source summaries. Reports now
  normalize non-finite/negative legacy metrics, return 100% rather than `NaN` for an empty recovery
  state, use calendar-safe local week bounds, choose the most-behind muscle deterministically, sort
  duplicate/malformed source indexes with id tie-breaks, and refuse malformed superset group ids
  instead of merging unrelated rows. `Workout-Reports-Spec.md` now pins PR qualification and the
  completed-count contract; no schema or backup version changed. Mutation checks: removing prior
  PR history, admitting timed rows, or accepting malformed group ids each reddened its regression.
  Verification: focused report/card/UI tests 70/70, lint 0, full suite 1339/1339 across 124 files
  (`unhandled=0`), production build green, public artifact
  check green (1808 files; 1746 exercise images), and `git diff --check` green.

- **P4 — Verified schedule and adherence boundaries (2026-08-29, task 406):**
  hardened the two read-only schedule summaries against malformed local records: missing schedule-day
  arrays now behave as an empty schedule, duplicate/out-of-range/fractional day indexes are ignored,
  non-finite session durations resolve to zero, and non-finite or extreme weekly cadence resolves to
  the supported 1-14 range instead of leaking `NaN` or an unbounded goal. Explicit offset-bearing
  regressions now pin the local-midnight rotation, the inclusive four-week start and as-of edges, the
  first excluded future millisecond, Sunday week rows across an offset-change date, completed versus
  planned/in-progress rows, skipped versus upcoming scheduled days, local rest days, prior-week streak
  grace, cycle transitions, duplicate/missing schedules, and empty history. Existing program specs
  already define Sunday-based local weeks and inclusive as-of visibility, so no schema, backup, or
  design-doc change was needed. Mutation check: removing the finite/array guards reddened both the
  malformed-cadence and missing-schedule regressions. Verification: focused schedule/adherence/widget
  tests 17/17, lint 0, full suite 1324/1324 across 124 files (`unhandled=0`), production build green,
  public artifact check green (1808 files; 1746 exercise images), and `git diff --check` green.

- **P4 — Verified program-cycle override scope and comparison boundaries (2026-08-28, task 405):**
  closed a nondeterministic local-data path where duplicate overlays for the same program/cycle/slot
  silently used whichever row was returned last. Effective-cycle reads, current-cycle prescription
  edits, and cycle-only exercise replacements now reject the ambiguous rows before any write; direct
  cycle reads also reject negative, fractional, and out-of-range indexes instead of silently reading
  a different cycle. Transaction-level coverage now proves missing-overlay creation and composition,
  exact prior/current/future isolation, redundant current-row deletion, cycle-only replacement and
  source-movement return, selected-day and all-matching-slot behavior, invalid day/slot inputs, and
  byte-stable completed workouts/logged sets. Cycle comparison coverage proves that empty cycle gaps
  are skipped, unequal session/set counts aggregate correctly, active logged work counts, and the
  existing inclusive as-of boundary keeps future workout/set rows out. The documented model already
  required unique valid cycle overlays, so no schema, backup, or design-doc change was needed.
  Mutation check: disabling the duplicate guard reddened both the pure merge and database-level
  regression. Verification: focused operations/comparison/widget tests 218/218, lint 0, full suite
  1317/1317 across 124 files (`unhandled=0`), production build green, public artifact check green
  (1808 files; 1746 exercise images), and `git diff --check` green.

- **P4 — Corrected generated-program context resolution (2026-08-28, task 404 review):**
  independent review found that stored cadence/goal/gym fields reached the final generation plan, but
  live My Plan still supplied two earlier inputs: weekly-target deficits plus progression rep ranges
  and mode. Stored `gymProfileId` also changed only the id while silently retaining the live gym's
  equipment/loading fields. Program creation and regeneration now resolve their effective plan before
  any goal- or equipment-sensitive generator context is derived. A non-null selected/stored gym id
  rehydrates the named profile's equipment, exact load inventories, machine stations, bar, and plates;
  a missing profile rejects before generation/transaction, while null deliberately keeps live inline
  equipment without attaching a profile. The normal Apply Gym Profile action shares the same
  normalized field mapping. Updated `Data-Model.md` and `Workout-Generator-Spec.md`; no schema or backup
  version change. Verification: focused regeneration + operations tests 219/219, lint 0, full suite
  1310/1310 across 124 files, production build green, and public artifact check green (1808 files;
  1746 exercise images).

- **P4 — Backup version compatibility matrix (2026-08-28, task 411):** replaced the
  self-referential, parser-only matrix with an explicit copy of the documented v1-v8 format history.
  Each historical fixture now passes through the real database restore and current re-export path,
  then proves that the records introduced in that version survive: v1 core logs/body metrics, v2
  templates, v3 gym profiles/equipment, v4 photos/programs/cycle overrides, v5 feedback, v6 custom
  exercises, v7 generator explanations, and v8 cycle-only exercise replacements. The current export
  asserts its exact top-level and source-table key shape, version 8 stamp, replacement field, and
  ability to restore its own output. Duplicate ids and program/template ownership mismatches are also
  sent through restore prevalidation; both preserve a full local source-table snapshot and open no
  replacement transaction. Backup constants remain private so the documented test matrix cannot
  silently copy an implementation mistake. Mutation check: dropping v4 from restore support made the
  explicit v4 restore row fail as intended. Verification: focused operations tests 204/204, lint 0,
  full suite 1305/1305 across 124 files, production build green, and public artifact check green
  (1808 files; 1746 exercise images).

- **P4 — Proved the superset ordering and grouping invariants (2026-08-27, task 417):** the pure
  section builder was already well covered, and `ActiveWorkout` already tested the alternating
  block, the circuit label, group/ungroup, warm-up exclusion and guided traversal. What was NOT
  enforced was the spec's requirement that grouping **"assigns a fresh group id"**: only the caller
  guaranteed it (`operations.ts` uses `max(existing) + 1`), and a reused id fails silently rather
  than loudly - it merges the new block into the existing group of that number, so the rendered
  superset would contain slots the user never selected. Since the entire contract of that function
  is "a block holds exactly the selected exercises", the precondition now lives in the function.
  Ten tests added for the acceptance criteria that had no coverage: a block never absorbing the
  exercise sitting between two selected slots, block placement when the selection spans the whole
  list or the final two slots, empty selections, `orderIndex` gaps being compacted, ungrouping an id
  that is not present, repeated group/ungroup/regroup cycles, and - the important one - that
  grouping changes ONLY `supersetGroup` and `orderIndex`, leaving the slot id, exercise id, target
  sets/reps/weight and rest prescription byte-identical, with the input array never mutated.
  Mutation-tested: removing the freshness guard reddens one test, and making grouping rewrite
  `restSeconds` reddens the preservation test. Gates: 1292 tests / 124 files, lint 0, build green.

- **P4 — Hardened gym equipment + limitation filtering (2026-08-27, task 420):** the limitation
  guard matched raw instruction text, and instructions are prose - prose uses movement words in
  senses that are not the movement. Measured across the shipped 875-exercise catalog, this removed
  a great deal of work that is safe for exactly the person who selected the limitation, and in one
  case inverted the feature outright: **selecting "High impact" removed every low-impact cardio
  machine in the app** (treadmill walking, elliptical, recumbent bike, stairmaster, step mill),
  because their shared console boilerplate reads *"you can select a program to run"*, with the
  Stairmaster additionally blocked by the sentence saying it has *"less impact than running
  outside"*. Also found: 11 exercises blocked as knee-dominant for hanging on *"a squat rack"*
  (Barbell Shoulder Press, Ankle Circles); 21 blocked as a hip hinge for *"swing your arms"*; 6
  blocked by the NEGATIVE cue *"do not swing the weight"*; 17 blocked as horizontal pressing for the
  Olympic *"dip under the bar"*; seated stretches blocked as spinal flexion for *"sit up straight"*;
  and a rear-delt row blocked as a bench press because its notes say it *"should resemble a bench
  press in reverse"*. Instructions now pass through a non-movement-prose strip. Each pattern is a
  word SENSE rather than a per-exercise patch, and **the exercise name is never stripped**, so every
  name-based match is untouched and remains the backstop when a strip goes too far.
  Auditing the reverse direction found the more dangerous half. Seven overhead presses (Arnold,
  Anti-Gravity, Seesaw and the standing dumbbell presses) and five back-extension movements
  (Reverse Hyperextension, Superman, Hip Extension with Bands...) were guarded by **nothing at
  all**, and `Jogging, Treadmill` / `Rope Jumping` matched only through their instructions because
  `\bjogs?\b` does not match "Jogging". Those markers are now complete, with the overhead addition
  anchored on "standing" so an incline or flat dumbbell press is not mistaken for overhead work.
  23 tests added, each named after the catalog sentence that produced it, plus catalog-level tests
  asserting the user-facing outcome (low-impact cardio survives "High impact"; genuinely
  high-impact work does not; every limitation leaves at least one usable cardio option) - the
  synthetic fixtures alone would never have surfaced this. Mutation-tested: disabling the strip
  reddens 15 tests, reverting the -ing markers 1, the hyperextension markers 1, and loosening the
  overhead marker fails in BOTH directions. **One of the new tests was itself vacuous on the first
  attempt** - its fixture kept a second marker, so it stayed green while the thing it guarded was
  broken - and was rewritten until it went red.
  The equipment half was audited and needed no change: the backfill already asserts every curated
  id maps to a genuinely null row inside the equipment vocabulary, and the generator already covers
  unknown/missing equipment under an allow-list, mapped machine stations, and transient overrides
  not mutating the saved plan. The one real gap there was that the station normalizer's two SILENT
  truncations (a 13th station, a 21st exercise per station) were unpinned; both are now asserted
  through the exported constants, along with the 80-character name truncation and malformed input.
  Gates: 1292 tests / 124 files, lint 0, build green.

- **P4 — Verified generated-program regeneration provenance (2026-08-27, task 404):** explicit
  regeneration now normalizes omitted legacy focus/deprioritization/focus-lift intent to empty
  stored intent instead of inheriting the current My Plan, while retaining the existing pure
  generator contract and revision-safe transaction. Added focused coverage for stored cadence/goal
  settings versus live context, missing intent, invalid split/goal rejection, empty generation,
  repeated revision creation, prior template/slot/workout provenance, current-cycle overlays,
  prior performance, and future-dated history. The tests assert that failures before commit leave
  an active program unchanged and that regeneration never mutates workout, workout-exercise, set,
  or overlay rows. Verification: focused regeneration suite **10/10**, lint **0 warnings / 0
  errors**, production/public build passed (**1,808 deploy files and 1,746 exercise images**),
  `git diff --check` passed, and the required full suite passed (**1,282/1,282 tests across
  124/124 files**, `unhandled=0`).

- **Body metrics and local progress-photo boundaries hardened (2026-08-27, task 402):** the Body
  surfaces now match the `BodyMetric` and `ProgressPhoto` history contracts instead of relying on
  browser-native constraints or query order. Blank, malformed, zero, negative, decimal, and lb/kg
  metric inputs are covered; a date-only snapshot entered before local noon is stamped at the
  current instant so today's row is visible immediately; and future rows are excluded before
  latest-value, trend, count, gallery, or same-pose comparison selection. Photo selection accepts
  only PNG/JPEG/WebP/GIF, clears stale valid files after a rejected replacement, preserves a stable
  timestamp through retry, and reports read failures without exposing raw errors or writing a row.
  The UI and database now share the exact **6,000,000-byte** limit. Database validation checks the
  decoded base64 size, rejects empty/internal/excess-padding payloads in constant time, and accepts
  the exact boundary while rejecting the first byte over it before local mutation. Before/after
  comparison is explicitly sorted by `takenAt`, `createdAt`, and id, then chooses the oldest and
  newest visible rows for the selected pose.
  Final gates: focused body/operations coverage **211/211**; full suite **1,247/1,247 tests across
  124/124 scheduled files** with `unhandled=0`; lint **0 warnings / 0 errors**; production/public
  build **1,808 deploy files and 1,746 exercise images**; and `git diff --check` passed. The full
  suite still emits the pre-existing React `act(...)` warnings in WorkoutDetail/Settings tests;
  they are outside this slice and did not produce unhandled runner errors.

- **Primary closeout review fixed four gate-level defects (2026-08-27):** final review of the
  consolidated primary found and fixed issues that narrower task assertions had missed:
    - `dd2f923` makes catalog search Unicode-aware, lets unaccented input match Latin diacritics,
      preserves non-Latin names, and treats a nonblank punctuation-only query as no matches instead
      of silently revealing the full catalog. Library tests now import the production normalizer
      rather than duplicating its implementation.
    - `d2aa07c` moves the failure/zero-RIR guard ahead of both progression paths. A completed set at
      zero RIR or with `hitFailure` now holds the prescription and cannot earn added reps or load;
      severe rep misses still outrank that guard and deload as specified.
    - `3dc861a` keeps deploy-relative image paths POSIX-style inside the public-build verifier. The
      previous native `path.join` produced backslashes on Windows, then the safety gate rejected its
      own generated path before checking the artifact.
    - `d6543bd` removes a Settings focus-test race exposed only by an exact-state full-suite rerun.
      The production restore path already returned focus in a React effect, but the success test
      asserted before that effect while the cancellation test correctly waited. The corrected test
      passed five consecutive focused runs before the full suite was repeated.
  Final primary gates: **1,226/1,226 tests across 124/124 scheduled files** with
  `unhandled=0`; lint **0 warnings / 0 errors**; production/public build **1,808 deploy files and
  1,746 exercise images**; and `git diff --check` passed.

- **Primary consolidation and gate/dispatcher integrity (2026-08-27):** the repository is back to a
  single clean `master` worktree; the old button-migration worktree had no unique commits and was
  removed, and the isolated test-runner worktree was integrated and retired. Commit `46ca657`
  replaces Vitest's per-file process pool with worker threads on WSL/DrvFS and injects independent
  scheduled-module accounting, so a zero exit can no longer hide omitted files or unhandled runner
  errors. The exact current primary passed **1,221/1,221 tests across 124/124 files**, with the
  reporter confirming `files=124/124 unhandled=0`; lint reported **0 warnings / 0 errors**; the
  production/public build passed with **1,808 deploy files and 1,746 exercise images**; and
  `git diff --check` passed.

  Integration exposed a separate local dispatcher bug: task 401 inspected `dispatch.sh`, putting the
  detector's own `401 Unauthorized` literal into a successful transcript; the old whole-transcript
  scan disabled healthy `codex-a` and requeued the already-committed task. The ignored local
  `.agents/dispatch` control plane now requires both a non-zero worker exit and an auth phrase in the
  final 40 lines. Five shell regressions pass, including the exact self-match shape; `codex-a` was
  re-enabled against a fresh successful usage snapshot, and task 401 was reconciled to `done` at
  commit `8431fcc`. A no-assertion metadata token probe left by interrupted work was executed once,
  then preserved byte-for-byte under `.agents/dispatch/recovered-probes/` instead of being deleted.

- **Progression safety boundaries pinned at the exact edge (2026-08-27, task 410):** the engine had
  20 tests covering each decision, but none at the precise edge where a decision flips - and these
  are the edges that matter physically. One rep either side of `severeMissReps` decides whether a
  lifter is told to hold or to strip 10% off the bar; one RIR either side of `highRirThreshold`
  decides whether their effort counted at all.
  Nine tests now cover these boundaries, expressed **through `PROGRESSION_CONFIG` rather than
  literals**, so tuning the config moves the tests with it instead of silently invalidating them:
    - hold one rep above the severe-miss edge, deload exactly at it (7 vs 6 with lo=8);
    - the single worst set decides a severe miss - two strong sets must not mask one failed set;
    - one RIR below the threshold earns the expected rep step, while the threshold holds (2 vs 3);
    - `rir: 0` and explicit `hitFailure` both hold, including at the top of the range where load
      would otherwise increase;
    - a severe miss outranks the incomplete-session guard (order in the engine matters);
    - an incomplete session with no severe miss holds and never increases load.
  **Mutation-tested at both edges**: shifting `severeMiss` from `<=` to `<` reddens three tests,
  and shifting the RIR compare from `>=` to `>` reddens one - each with an exact assertion. Final
  primary review found that task 410's original zero-RIR assertion only excluded the high-RIR hold
  and therefore allowed both progression actions despite the spec. The production guard and exact
  no-increase assertions were corrected in `d2aa07c`.

- **Exercise metadata audit: no gaps to fill (2026-08-27, task 414):** measured inventory of the
  875-row catalog before touching anything, as the task required. Raw-source gaps and how each is
  accounted for after normalization:

  | field | raw nulls | filled by rule | reviewed null | unaccounted |
  | --- | --- | --- | --- | --- |
  | secondaryMuscles | 272 | 199 | 73 | **0** |
  | mechanic | 87 | 6 | 81 | **0** |
  | equipment | 77 | 77 | 0 | **0** |
  | force | 30 | 8 | 22 | **0** |
  | instructions | 5 | 5 | 0 | **0** |
  | images | 2 | - | 2 | **0** |

  **Nothing was changed, because nothing is missing.** Every null is either filled by an explicit
  per-id rule carrying its own rationale, or recorded in a `*_NO_LINK_REVIEW` list as a deliberate
  reviewed-null outcome - and existing tests already pin each invariant, including
  `records every remaining force and mechanic gap as a reviewed null outcome` and
  `backfills equipment for every normalized exercise`.
  Worth recording for the next auditor: the raw counts are misleading in two ways. First, 83 of 87
  mechanic nulls and 71 of 77 equipment nulls are stretching/cardio/plyometrics rows, where
  compound-vs-isolation is not a meaningful classification. Second - **an error I made mid-audit** -
  cross-referencing only `contentBackfill.ts` (the file this task names) showed equipment as 77
  *unreviewed* gaps, and I nearly reported that. The equipment rules live in a separate
  `equipmentBackfill.ts`: exactly 77 entries for exactly 77 nulls. A `null` in the raw JSON is also
  not "needs no equipment" - that case is already spelled `body only` (111 rows).
  Gates: 1213 tests across 124 files, lint 0, build incl. `check:public-build`.

- **Catalog search missed exercises when punctuation was typed differently (2026-08-27, task 413):**
  the task asked for a baseline before optimizing, so the catalog was measured in the running app
  against the real 875-exercise library first. **Rendering is not a problem**: toggling a filter
  re-renders 400 -> 298 rows in **17 ms**, and the search debounce is 300 ms.
  *An earlier reading of ~1000 ms per keystroke was my own instrument*: the automation tab is
  backgrounded (`document.hidden === true`), where browsers clamp `setTimeout` to ~1 s - a
  `setTimeout(50)` measured 855 ms. No optimization was made, because there is no measured issue.
  What the baseline *did* expose is a correctness bug. Search lowercased and trimmed but never
  equalized separators between query and stored name, so punctuation typed differently found
  nothing:

  | query | before | after |
  | --- | --- | --- |
  | `close grip` | **0** | 15 |
  | `Close-Grip` | 15 | 15 |
  | `bench-press` | **0** | 21 |
  | `  bench   press  ` | **0** | 21 |
  | `qqzzxx` | 0 | 0 |

  A user typing "close grip bench press" - the natural spelling - saw an empty library while 15
  matching exercises existed. Fixed with `normalizeSearchText`, applied to both sides of the
  comparison. It is deliberately **not** `normalizeExerciseName`: that one sorts its tokens, which
  makes a multi-word query impossible to match as a contiguous phrase, and a test pins that
  distinction (`press bench` must not match `Barbell Bench Press`). Final primary review found two
  more edge cases in the first fix: its ASCII-only character class erased non-Latin names, while a
  punctuation-only query normalized to empty and displayed everything. It also found that the
  Library test duplicated the normalizer rather than importing the production function. `dd2f923`
  fixes all three and adds exact UI/content regressions for punctuation-only, diacritic, and
  non-Latin input.

- **Recovery model validated against real history, not fixtures (2026-08-27):** the earlier audit
  confirmed the recovery constants matched `Recovery-Model-Spec.md` (all 14 half-lives, the decay
  formula, `k`, both windows) but could not confirm the *behaviour*. With ~2 years seeded through
  the app's own CSV import - 419 sessions of bench / deadlift / squat / curl, last one 2 days prior
  - the engine produces a picture that matches what those four lifts would actually do:

  | muscle | recovered | expected from that programme |
  | --- | --- | --- |
  | Lower Back | **12%** | deadlift + squat, and the longest half-life in the table (60 h) |
  | Quads / Hamstrings / Glutes | **32%** | squat + deadlift, equally loaded |
  | Chest | 44% | bench, primary |
  | Upper Back | 47% | deadlift, secondary |
  | Triceps / Biceps | 64 / 66% | secondary only; curl is just 3 sets |
  | Forearms / Calves | 77% | light secondary involvement |
  | Hips / Adductors, Abdominals | **100%** | never trained by those four lifts |

  The primary/secondary weighting, the per-muscle half-lives and the capacity model therefore agree
  with each other on real data, not just on fixtures. Lower Back being *both* the most-loaded and
  the slowest-decaying muscle landing lowest is the half-life table doing its job.
  **Update - the hand-off into generation is now verified too.** The earlier entry recorded this as
  unverified because forcing a generate meant editing the plan; that caution was misplaced on a
  throwaway instance holding only seeded data. Enabling today as a training day and generating gave:

  ```
  Built for Leg Day using the split and current recovery.
    Quadriceps skipped - only 33% recovered
    Hamstrings skipped - only 32% recovered
    Glutes     skipped - only 32% recovered
  Recovery kept these muscles eligible:
    Calves 77%, Hips / Adductors 100%, Abdominals 100%
  ```

  The whole chain therefore holds on real data: 419 imported sessions -> genuine per-muscle fatigue
  -> the generator drops everything under the 35% `recoveryDropThreshold`, names each one with its
  exact percentage, and builds a 4-exercise session from the muscles that programme never trains.
  Two setup notes for the next person: writing `scheduleDays` and closing a stale in-progress
  workout directly in IndexedDB (then reloading so React re-reads) took one step each after the UI
  route had cost many; and `window.confirm` is auto-dismissed in the automation browser, so any
  confirm-gated action looks inert until it is stubbed.

- **Measured the query batching that was previously only claimed structurally (2026-08-27):** the
  two performance commits earlier today (`a3a41a4`, `ab5efe8`) each carried the caveat that the
  improvement was structural and the wall-clock gain unmeasured, because the test environment has
  no fake-indexeddb. That caveat was too pessimistic: the **browser has real IndexedDB**, so the
  measurement was possible all along.
  Seeded ~2 years of realistic training through the app's own CSV import - **4,997 sets / 1,669
  workout-exercises / 419 workouts** - giving 418 historical slots for a single exercise. Timing the
  two query shapes against that real database:

  | query shape | time |
  | --- | --- |
  | old: one `workouts.get` + one `exerciseSets` index query per occurrence | **142 ms** |
  | new: batched key lookups + batched index reads | **36 ms** |

  ~4x faster - and that cost is paid *per exercise card, on every logged set*, so a 5-card screen
  was spending most of a second re-reading history between sets.
  End-to-end on the real screen with that data: the previous-performance block renders in **506 ms**
  and correctly surfaces the most recent of 418 candidate sessions (63 kg).
  **Stated limits:** the A/B is a raw-IndexedDB approximation of the two access patterns rather than
  Dexie itself, and both numbers come from this machine's WSL/DrvFs checkout. The ratio is the
  meaningful part, not the absolute milliseconds.

- **Pinned the CSV date round-trip after a false alarm (2026-08-27):** importing a hand-written CSV
  dated `2026-08-20` displayed the session as **8/19/2026** in the running app at UTC-7. That looked
  like the UTC-vs-local class this project has already fixed twice (recovery day buckets, export
  filenames) - but it is **not a bug in the app**. `formatExportDate` writes an explicit
  `YYYY-MM-DD HH:MM:SS +0000` stamp, the parser reads that exactly, and the shipped sample export
  uses the same helper, so the app's own export -> import round-trip is lossless. The day shift came
  from *my* bare `YYYY-MM-DD`, which ECMAScript mandates parsing as UTC midnight.
  The investigation did surface a genuine gap: the existing `round-trips through serialize/parse`
  test asserts the exercise and note columns but **never asserted that the logged instant survives**
  - the one column that is the user's actual training history. Two tests now pin it.
  **Mutation testing caught a flaw in my own first attempt.** Making `formatExportDate` emit a bare
  date failed the format guard but *passed* the round-trip test, because I had used UTC midnight -
  an instant that survives even the ambiguous form. The test could not have failed for the reason it
  existed. Rewritten against `14:37:05Z`, both tests now go red, the round-trip one reporting the
  exact 14h37m loss (`1787184000000` vs `1787236625000`).
  Product note, deliberately not changed: a third-party CSV using bare dates will still shift a day
  west of UTC, since the lenient fallback accepts that form. Interpreting a bare date as *local*
  midnight would match intent better, but it would reinterpret existing imports and is a product
  decision rather than a defect.

- **The active workout screen re-queried your whole training history on every logged set
  (2026-08-27):** `usePreviousExercisePerformance` renders the "last time you did this" line on
  every `ExerciseLogCard`, so an active workout runs it once per exercise. It loaded every
  historical slot for that exercise and then **looped, issuing a `workouts.get` and an
  `exerciseSets.where(...)` for each one** - `2N` round-trips per card, where N grows with every
  session ever logged. Worse, it is a `useLiveQuery` over `exerciseSets`, so it re-ran on **every
  logged set**. Someone who has benched 200 times paid roughly 400 round-trips per card, per set,
  to display one line of history.
  Now three queries regardless of history: `workouts.bulkGet`, one `exerciseSets.anyOf`, and
  in-memory grouping. Found by sweeping for the same `N x query-in-a-loop` shape as the
  `latest_logged` fix earlier the same day - that pattern rarely appears only once.
  **The hook's DB logic had no coverage** (every caller mocks the hook), so the assembly was
  extracted as pure `buildPreviousExerciseCandidates` and pinned with six tests: the viewed slot,
  its whole workout, non-completed workouts, slots that were not fetched, empty-set slots,
  same-session merging, and input immutability. **Mutation-tested** - dropping the completed-status
  guard reddens the exclusion test.
  **Two candidates from the same sweep were rejected rather than "fixed":** a `db.settings.get`
  that only looked in-loop because the search window straddled the loop's closing brace, and the
  CSV export loop, which already caches per distinct workout-exercise. Only genuine cases changed.
  **Honest limit:** as with the earlier fix, the improvement is structural (2N+1 queries -> 3) and
  no wall-clock figure is claimed; there is no fake-indexeddb in the test environment to measure
  Dexie round-trips.

- **Starting a saved workout got slower the longer you used the app (2026-08-27):** the
  `latest_logged` weight-adaptation branch looped over the template's slots and called a helper
  that materialised **all of `exerciseSets` and all of `workoutExercises` on every call**. An
  N-slot template therefore cost `N x (entire logging history)` reads, so the delay grew with every
  workout ever logged - worst precisely for the committed users with the most history.
  The `current_recommendation` branch ten lines below already did it correctly: read once, resolve
  per exercise. This now matches it, reusing the same pure `latestLoggedWeightAt` helper so the
  selection rules (warm-up exclusion, the `asOf` boundary) are untouched. The dead per-exercise
  helper was deleted rather than left to be reused.
  **The path had no test coverage at all**, which is how it survived. Rather than ship an unverified
  rewrite, the mapping was extracted as a pure `adaptTemplateExercisesToLatestLogged` - matching how
  this file already exposes `latestLoggedWeightAt` and `latestProgressionPerformanceByExerciseAt` -
  and pinned with four tests: most-recent working weight wins, future sets stay out, a slot with
  only warm-ups keeps its authored target, and the input is not mutated. **Mutation-tested**:
  blanking the no-history fallback turns two of them red with exact assertions.
  **Honest limit:** the improvement is structural and certain (N full table reads -> 1), but the
  wall-clock gain is *unmeasured*. The test environment has no fake-indexeddb, so Dexie read cost
  could not be benchmarked there, and no number is claimed.

- **P4 — Activity timer-boundary verification hardening (2026-08-26):** expanded the activity-card
  regressions to drive all three authored timed rounds with distinct actual durations, per-round
  rest targets, target-duration carry-forward, final progress, and guided auto-advance. The timer
  coverage also checks the one-second deadline boundary before a delayed callback overshoots to zero;
  helper coverage rejects non-positive/non-finite interval targets and formats negative/infinite
  remaining values safely. Fake timers are restored after each card test, browser globals are
  unstubbed, and no notification APIs or real waits are used. No schema, backup, or design contract
  changed.
  Verification: focused activity helper/card coverage (**24/24 tests across 2 files**); full
  constrained Vitest coverage (**1,187/1,187 tests across 123 files**) in a clean temporary copy;
  the project `npm test` launcher exited 0 there; `npm --prefix app run lint`; `npm --prefix app run
  build` including `check:public-build` (**1,808 deploy files; 1,746 exercise images**); and
  `git diff --check` passed. The exact mounted-workspace `npm --prefix app run test` attempt reached
  the Vitest banner but was stopped after the known WSL/DrvFs worker-startup stall (exit 130); no
  test assertion failure occurred.

- **Test infrastructure — complete-suite execution is now enforced, not inferred (2026-08-26):**
  closed the remaining DrvFS/Vitest integrity gap documented below. Vitest 4.1.9's default `forks`
  pool starts a fresh child process for every isolated test file; on this `/mnt/c` checkout those
  processes can exceed Vitest's fixed worker handshake timeout and leave files unexecuted. The test
  config now uses worker threads, preserving per-file isolation without the cross-filesystem process
  startup path. In a sequential isolated-worktree control, threads completed **1,186/1,186 across
  123 files in 439.35s**; forks also completed that particular control but took **653.54s**. Runtime
  varies with cache/load, so speed is not the acceptance claim—the prior three truncated fork runs
  remain the reliability evidence.

  The launcher now also injects a machine-checkable reporter that records every scheduled module and
  every `onTestModuleEnd`; any missing module, unexpected module, or unhandled runner error sets a
  failing process exit even if Vitest reports zero. Its rolling output fallback is pool-independent,
  detects markers split across stream chunks, and keeps the failure sticky after the marker leaves
  the bounded tail. Machine-readable JSON/TAP stdout remains valid because integrity evidence goes
  to stderr; a real JSON reporter run was parsed successfully. Focused integrity coverage passed
  **10/10**; the final full thread-pool gate passed **1,196/1,196 across 124/124 files** with the
  reporter independently confirming `files=124/124 unhandled=0`; lint, production build including
  `check:public-build`, and `git diff --check` passed. No application runtime, persistence, or design
  contract changed.

- **UI refactor — migrated Workout screens to the shared Button primitive (2026-08-26):** migrated
  57 eligible action and chip call sites across `features/workout`, reducing production raw
  `<button>` call sites from **71 to 14** (`ActiveWorkout` 15→3, `ActivityLogCard` 8→1,
  `ExerciseLogCard` 6→2, `GuidedExerciseLogCard` 13→0, `RestTimer` 7→0,
  `WarmupVisibilityToggle` 1→0, and `WorkoutHome` 21→8). Migrated controls now express visual
  differences through Button variants, sizes, radii, and alignment; their `className` overrides are
  limited to layout or non-conflicting presentation concerns. The seven raw buttons in
  `ActiveWorkout.test.tsx` remain test-only mocked child controls and are not production screen
  call sites.

  Deliberate raw production exceptions are: the ActiveWorkout guided-mode switch (fixed
  track-and-knob geometry); the ActiveWorkout superset-editor disclosure (full-width card row); the
  ActiveWorkout superset-selection exercise cards (custom border, padding, and row layout); the
  ActivityLogCard and ExerciseLogCard dense-grid `x` delete controls; WorkoutHome's in-progress,
  saved-workout starter, and recent-history card rows; the WorkoutHome and ExerciseLogCard
  multi-line replacement-candidate cards; WorkoutHome's three fixed `h-8 w-8` icon-only
  reorder/remove controls; and the WorkoutHome full-row custom switch. These account for all 14
  remaining production raw call sites.

  Live verification used an actual generated three-exercise workout with a coarse pointer at both
  phone widths. At **375px** and **320px**, each measured **92 interactive controls**, minimum
  width/height **44×44px**, **0** controls below 44px, **0** horizontally offscreen controls, and
  no horizontal overflow (`scrollWidth/clientWidth` **375/375** and **320/320**). Each had **20
  text-entry inputs** with minimum computed font-size **16px**, and **0** below 16px. The RestTimer
  tests passed unchanged. Focused workout tests passed **156/156 across 9 files**; the exact required
  `npm --prefix app run test -- --run` gate passed **1,186/1,186 across 123 files**; lint and
  production build including `check:public-build` passed.

- **UI refactor — migrated PlanScreen to the shared Button primitive (2026-08-25):** migrated 21
  eligible action and chip call sites in `features/plan`, reducing raw `<button>` call sites from
  **38 to 17** and leaving 39 primitive-backed call sites. Visual differences now use the primitive's
  `primary`/`secondary`/`subtle`/`danger`/`selected` variants plus its `xs`/`sm` sizes and explicit
  radii; no migrated Button passes conflicting color, padding, or radius utilities through
  `className` (the only Button class overrides are layout margins/alignment).

  Deliberate raw exceptions remain: the custom full-row `Toggle` switch (its fixed switch geometry
  and `justify-between` layout); the three Plan/program-settings/program-creator seven-cell
  training-day grids (grid-cell geometry); the Plan and program focus-exercise choice grids (their
  `justify-between` card rows and custom border/padding); the two focus-muscle `+`/`−` stepper pairs
  (fixed `h-7 w-7` controls); the three program-day exercise reorder/remove icon controls (fixed
  `h-7 w-7` geometry); the multi-line replacement-candidate card buttons (custom surface, border,
  padding, and text layout); and the three program-day reorder/delete icon controls (fixed
  `h-8 w-8` geometry). These account for all 17 remaining raw call sites.

  Live Vite/Chrome verification at 375px and 320px with a coarse pointer measured 263 visible
  interactive controls at each width: minimum width and height **44px**, zero controls below 44px,
  zero offscreen controls, and `documentElement.scrollWidth === clientWidth` (**375/375** and
  **320/320**). Focused Plan tests passed **35/35**; the constrained full suite passed **1,186/1,186
  across 123 files**; lint and production build including `check:public-build` passed. The required
  exact `npm --prefix app run test -- --run` invocation was also attempted but its unconstrained WSL
  worker pool stalled at the Vitest banner after about five minutes; the constrained worker gate is
  the completed full-suite result.

- **P4 — Activity timer-boundary verification (2026-08-23):** expanded timed/cardio activity
  coverage for fake-timer start/pause/resume/reset and elapsed callbacks, wall-clock deadline
  catch-up after a throttling-style jump, blank/zero/negative duration rejection, scheduled
  per-round durations and rest, actual-duration logging versus timed prescriptions, repeated-round
  final auto-advance, cardio metadata, and failed-save preservation of the current form and prior
  rows. Activity timers restore fake timers/browser globals after each test and do not exercise
  notification behavior. Positive sub-second inputs now normalize to one second instead of
  becoming a zero-second activity record. No schema, backup, or design contract changed.
  Verification: focused activity helper/card coverage (**23/23 tests across 2 files**),
  `npm --prefix app run lint`, constrained `npm --prefix app test -- --maxWorkers=4 --reporter=dot`
  (**122 files / 1,175 tests**), `npm --prefix app run build` including `check:public-build`
  (**1,807 deploy files; 1,746 exercise images**), and `git diff --check` passed. The build
  retains the known large exercise-content chunk warning.

- **The test gate could pass a suite that never ran (2026-08-26):** chasing a suspicious
  "59 passed" showed vitest had failed to start forks workers for **64 of the 123 test files**
  (`[vitest-pool]: Failed to start forks worker ... Timeout waiting for worker to respond`), printed
  *"Vitest caught 64 unhandled errors ... This might cause false positive tests"*, and then
  **exited 0**. That exit code is what the dispatcher gates every task on, so a run where half the
  suite never executed would be accepted as green.
  It reproduces, and it is not only a load artefact - in every case `passed + errors = 123`, i.e.
  the missing files never ran at all:

  | run | files passed | errors | exit |
  | --- | --- | --- | --- |
  | under load, 8 workers | 59 | 64 | 0 |
  | quiet, 8 workers | 116 | 7 | 0 |
  | quiet, 4 workers | 110 | 13 | 0 |

  **A hypothesis was tested and discarded rather than shipped:** worker-count contention. Lowering
  `maxWorkers` to 4 made it *worse* (13 errors vs 7), so no worker-count change was made. The
  machine has 32 CPUs and 23 GB free; the cost is DrvFs I/O latency loading modules across `/mnt/c`
  during per-worker startup, which is why the dispatcher already carries worker-startup retry logic.
  `run-tests.mjs` now streams vitest's output instead of inheriting it, scans for the worker-startup
  and unhandled-error markers across a rolling 4 KB tail (so a marker split across two writes still
  registers), and turns a "successful" truncated run into a failure with an explanatory message.
  Verified on all three paths: unhandled-errors -> exit 1, worker-startup -> exit 1, healthy run ->
  exit 0 (no false positive), plus an in-situ run through the real launcher.
  This makes the flakiness **visible**, it does not cure it. The underlying DrvFs latency remains,
  and a genuinely complete run is still the bar for gating a change.

- **Touch targets were only half fixed - width was missed (2026-08-23):** the 2026-08-14 work put a
  44px floor on control HEIGHT and reported "0 controls under 44px". That claim was height-only, and
  it was mine. WCAG 2.5.5 and Apple's HIG specify a target **area**. Re-measuring width on the built
  artifact found **71 controls narrower than 44px on `/plan`** alone - including the 28px `+`/`-`
  steppers, which sit directly beside each other, so a near-miss on one hits the other and changes
  the wrong number. Every other route carried 1-3 as well (a 36px header control, 32px calendar
  days).
  Fixed with `min-width: 44px` alongside the existing height floor in the same coarse-pointer block.
  **Tested before committing rather than assumed**, because dense stepper rows were the obvious risk:
  applied the rule live first and measured, then implemented it. Verified against the built artifact
  at **375px and 320px**, across all seven routes plus an active workout (26 inputs, the densest
  layout in the app): every control reaches 44px in both dimensions, zero horizontal overflow, zero
  controls pushed offscreen.
  Gates: 1186 tests across 123 files, lint 0 warnings, build incl. `check:public-build`.

- **Workout report reads a history window, not the whole log (2026-08-23):** the second instance of
  the pattern found on the History screen. `buildEnhancedWorkoutReport` loaded **every**
  `workoutExercise` and **every** `exerciseSet` on each workout-detail view - 132-238 ms for 19,379
  rows at three-year scale, against ~16 ms for an indexed window.
  Safe to window because both consumers are bounded: the target section looks at the week containing
  the report, and the recovery section at the capacity window ending there. `detectPRs` uses the
  workout's OWN sets and is untouched. The window is anchored to **`reportAt`, not now**, which is
  what preserves the existing guarantee that opening an old report neither applies later workouts to
  its recovery state nor loses the sessions before it. The slot lookup now `bulkGet`s only the slots
  those sets reference instead of reading the whole table.
  **Two unfaithful mocks were hiding behind the old full-table reads**, and both had to be fixed
  before the change could even be evaluated: `where()` was modelled with only `.equals()`, so the
  source's `.between()` did not exist in tests; and `RECOVERY_CONFIG` was mocked as `{}`, so
  `capacityWindowDays` was `undefined` and the derived window silently became `NaN` - a query that
  would have returned nothing at all. A mock that cannot answer like the real table is not a test of
  the real behaviour.
  Added a contract test pinning what the window actually promises: exactly one range query, upper
  bound at or before the report time, and a span at least as wide as the capacity window. The
  pre-existing test named "uses complete logged history through the report time" still passes - its
  fixture sits inside the window - but the new test is the one that documents the real bound.
  Also hoisted the History screen's `VISIBLE_STEP` to module scope: it seeds the initial state AND
  sizes each reveal, and a local constant let the two drift.
  Gates: 1186 tests across 123 files, lint 0 warnings, build incl. `check:public-build`.

- **History screen renders a capped window (2026-08-23):** seeded three years of training into the
  running app (625 workouts / 3,753 slots / 15,000 sets) and measured what the History screen does.
  It reads **all** workouts, **all** workoutExercises and **all** sets unfiltered, then mounted every
  row: **4,559 DOM nodes**, growing linearly with training history, on the one screen a long-term
  lifter opens most. Now capped at 50 with a "Show more", the same idiom the Library already uses
  for its 875-exercise catalog. **537 nodes** after. Header stats and the calendar deliberately keep
  using the full list, so counts, streaks and marked days stay correct.
  **Correcting a claim made mid-investigation:** the first measurement appeared to show ~1,070 ms to
  render History at that scale, and that number is wrong. Running the control - the same measurement
  with an EMPTY database - also returned ~1,005 ms, and so did `/targets`, `/body` and `/library`.
  The ~1 s is a fixed artifact of the measurement harness (synthetic `popstate` plus a polling
  loop), not a property of the screen or of the dataset. **The windowing is justified by DOM weight
  and memory, not by a latency fix**, and no latency improvement should be claimed for it.
  What IS measured and real: reading the whole log at three-year scale costs **132-238 ms** for
  19,379 rows, against **16 ms** for the 42-day indexed window the engines use. The engines and the
  generator were checked and are already windowed with indexed range queries (`useRecovery` and
  `getCurrentGeneratorInput`), so this pattern is confined to the History screen.
  Guarded by tests that assert only the first 50 mount, the count line is honest about the total,
  and the next window appears on request.

- **P4 — Hardened active-workout lifecycle recovery (2026-08-21):** active sessions now distinguish
  an unresolved live query from a resolved missing workout, wait for exercise/set source rows before

- **Service worker — one flaky photo could cost the user offline support entirely (2026-08-23):**
  the install precached the app shell and all **1,746 bundled exercise images (99 MB)** in a single
  `cache.addAll()`. That call is **atomic**: one failed image request, or an origin quota refusal on
  99 MB, rejected the whole install, so the user lost offline support for the ENTIRE app - including
  the few kilobytes of shell that are what actually let it launch without a network. The optional
  was holding the essential hostage.
  `Offline-Content-Spec.md` does intend the images to be precached (§ "generated image list into the
  service worker's shell precache"), and it already flags that "install, quota, update, and eviction
  testing remains separate launch work" - so the blanket precache is deliberate and was left in
  place. What was NOT intended is coupling it atomically to the shell.
  Install is now two-tier: the launch-critical shell stays atomic (if it cannot be cached there is
  genuinely no offline app, and the install should fail so the browser retries), then images are
  added individually with `Promise.allSettled` and a count of failures warned. Nothing is lost when
  one fails - `cacheFirst` already fetches and caches a missing photo the first time that exercise
  is opened online.
  **The first version of this guard was fake, and the mutation run is the only reason that was
  caught.** `public/sw.js` ships `const EXERCISE_IMAGE_SHELL = []`, the marker vite replaces at
  build time, so running the source as-is made every image assertion vacuously true - the test
  passed against both the fixed AND the broken implementation. The harness now injects a stand-in
  image list and throws if the marker is missing, so it can never go vacuous again. Re-mutated:
  restoring the atomic `addAll` turns both install tests red.
  Gates: 1178 tests across 123 files, lint 0 warnings, build incl. `check:public-build`.

- **Perf — 78% of the cold-start catalog was instruction text nobody had asked for (2026-08-23):**
  measured the built artifact, which had never been checked. The largest chunk was **983 KB raw /
  202 KB gzip**, three times the entry bundle, and `modulepreload`ed from `index.html` - so every
  cold start paid for it before the app was usable. Its name (`LoadingState-*.js`) is a red herring:
  Rollup names a shared chunk after one of its members. What it actually held was the exercise
  catalog.
  `src/data/exercises.json` is 980 KB over 875 records, and `instructions` is **571 KB of the 737 KB
  of field data (77.6%)**. Exactly one screen renders it - Exercise Detail. Deferring the import in
  `App.tsx` would not have helped: `WorkoutHome.tsx`, `ui/hooks.ts` and two home widgets all reach
  `db/content`, so the catalog loads to render the first route regardless. The split had to happen
  in the data.
  `scripts/split-exercise-instructions.mjs` now derives a lean catalog and an on-demand instructions
  file from the single source, runs in `prebuild` so they cannot drift, and emits stable key order so
  a rebuild is byte-identical. `content.ts` fills steps **in place** on first use, so `EXERCISES`,
  `getExercise()` and the copy helpers used by custom-exercise duplication and portable export all
  see them afterwards - **no engine accessor became async**.
  **Result: the preloaded chunk went 202 KB gzip -> 70 KB.** Note this is a critical-path saving,
  not a pure byte saving: the 127 KB gzip instructions file is still fetched, by the service worker
  during precache and on demand by Exercise Detail, just not before first paint.
  **The offline promise was the hard part, and two guards caught me building it.** `sw.js` precaches
  with `cache.addAll()`, which is ATOMIC - one missing asset rejects the entire shell precache and
  the app loses offline support completely, not just instructions. The asset was missing from
  vite's `PUBLIC_ASSETS` allowlist (a deliberate anti-leak list) and then from
  `check-public-build.mjs`'s expected artifacts. Both now include it, and a new test asserts every
  same-origin path in `APP_SHELL` appears in both lists - mutation-tested by removing the asset from
  the allowlist, which turns it red with the precise diagnostic. That class of mistake cannot recur
  silently.
  The `content.test.ts` completeness guard ("no exercise reaches a user with nothing to read") was
  preserved rather than dropped: it now asserts coverage across the eager `INSTRUCTION_BACKFILL`
  rows plus the on-demand dataset. Verified in the built app: Exercise Detail renders all 5 steps of
  Barbell Bench Press. Gates: 1176 tests across 123 files, lint 0 warnings, build incl.
  `check:public-build` (1808 files).
  exposing lifecycle actions, update guided mode from newly logged source rows, and guard pause
  against double submission. Finish coverage now includes empty sessions, warm-ups only, mixed
  strength/activity rows, and completed edit mode; template-save failures leave the session available
  with a retry action. Completed workouts are terminal at the operation boundary and cannot be
  finished, paused, or discarded; unfinished discard remains atomic, while explicit imported-history
  cleanup retains its completed-row path. Superset grouping/ungrouping tests verify order changes do
  not rewrite logged sets. No design or schema change was needed. Focused verification: **208/208
  tests across 2 files**; isolated Settings verification **17/17 tests**. The unconstrained
  `npm --prefix app run test` invocation reproduced the existing WSL worker hang and was stopped;
  an initial constrained run exposed one unrelated parallel-suite focus flake in
  `Settings.test.tsx`, while the final constrained gate passed (**122/122 files; 1,154/1,154
  tests**) with `--maxWorkers=4 --reporter=dot`. `npm --prefix app run lint` passed with the
  existing `RestTimer.tsx` exhaustive-deps warning; `npm --prefix app run build` including
  `check:public-build` passed (**1,807 deploy files; 1,746 exercise images**); and
  `git diff --check` passed.

- **P4 — Re-verified structured program lifecycle boundaries (2026-08-19):** added status-matrix
  coverage for rejected activation/restart/restore transitions, independent copies from completed

- **Generator — report the binding constraint, not every constraint (2026-08-21):** checking my own
  previous change for side effects, by printing what a user actually reads. A standard 4x45min
  push/pull/legs plan produced **two overlapping warnings** that said the same thing, the second a
  400-character wall enumerating ten muscles:

  > Weekly volume warning: 4 sessions of 45 minutes provide about 48 working sets … (~46% short)
  > Weekly target warning: Push/Pull/Legs … can only provide Upper Back (1 x 9 = 9 max vs 17 target),
  > Lower Back (…), Traps (…), Biceps (…), Quadriceps (…) … under the 9-set per-muscle session cap.

  The second is worse than silence. A 12-set session shared across several muscles never hands any
  one of them the 9 sets that cap allows, so the cap was never what stopped the user — and its advice
  ("choose a split that trains them more often") points away from the real fix, which is more or
  longer sessions. The per-muscle cap warning is now emitted only when nothing else already explains
  the shortfall. A typical user goes from 6 reasons to 5, with one actionable warning.
  **Care taken not to make the cap warning unreachable:** it still fires when the cap genuinely binds
  (ample time, low frequency — 3 x 180min, where a once-weekly muscle cannot reach a 17-set target).
  The pre-existing test for it broke, because at 45 minutes time was also the constraint; it was
  given ample session length so it still tests the cap rather than being deleted or loosened.

- **Rest timer — recorded why `startCountdown` must not join the effect deps (2026-08-21):** the
  `exhaustive-deps` warning there is a false positive, but acting on it would break the timer.
  `startCountdown` is redefined every render, so listing it re-runs the effect on every render and
  restarts the rest period continuously; `useCallback` is not a fix either, since its identity would
  then change with `workoutId` and restart a rest period on a workout switch. Staleness is already
  handled — `secondsRef` is resynced each render and `workoutId` is captured fresh in the render where
  `startToken` changes. Documented in place with a scoped disable so the next reader does not "fix"
  it. Lint is now clean at **0 warnings**.

  Also checked and deliberately left alone: progression returns `blocked` when an increase is earned
  but no heavier load exists, leaving the user on the same weight and reps indefinitely.
  `Progression-Rules-Spec.md` line 77 specifies exactly that ("if no heavier load exists when an
  increase is earned, return `blocked`"), so it is intended behaviour, not a defect. Whether a
  fixed-equipment lifter should instead progress by adding a set is a product decision and is not
  mine to make unilaterally.


- **Generator — the app's own workouts cannot fill the app's own weekly targets (2026-08-20):**
  follow-up to the session-duration fix, and a check on whether that fix made something else worse.
  Simulated a full week (4 sessions, warm-up-aware budget of 12 working sets) and compared delivered
  weighted sets against the Targets tab goal:

  | split | muscles under target |
  | --- | --- |
  | push / pull / legs | 12 of 14 |
  | upper / lower | **14 of 14** |
  | full body | 13 of 14 |

  The shortfall is **capacity, not distribution**: 4 x 12 = 48 working sets, ~86 after secondary
  credit, against ~178 weighted target sets. The weekly-deficit emphasis redistributes which muscles
  receive sets; it cannot create sets the clock has no room for. That is why this survives the
  obvious objection that the simulation does not model the `targetDeficit` feedback loop.
  **This predates the duration fix and was widened by it** (the budget fell 16 -> 12), which is worth
  stating plainly: the targets engine and the generator budget were never reconciled with each other.
  `targetReachabilityReasons` was supposed to catch exactly this, but it measured the wrong
  constraint — `maxSetsPerMuscle` (9) x frequency, i.e. "could this muscle receive enough sets if the
  session had room", never "does the session have room". So a user whose targets need far more
  training time than their schedule provides was told nothing, and simply watched the Targets tab
  never fill.
  Added a time-capacity warning that compares `sessions x setBudget` against the summed weekly
  target. `weightedCreditPerSet` is deliberately generous (2.0 against the ~1.8 measured) so it fires
  only on real, structural shortfalls. Guarded both ways: it warns on 4x45min, and stays silent on
  6x180min so it cannot cry wolf. **Mutation-tested** — inflating the credit per set turns the
  warning test red.
  Deliberately NOT changed: the target numbers themselves (they are evidence-based) and the budget
  (it is time-based and now honest). The right resolution is to tell the user the truth about their
  schedule, which is what this does.
  Also audited and found **clean**, so they are not re-investigated: warm-up policy (attaches only to
  the first compound per primary muscle, exactly as specified — the 19 minutes of warm-ups in a
  full-body session is legitimate, not a bug), recovery constants (all 14 half-lives, decay formula,
  `k` = 1.5 inside the specified 1.3–1.8, experience scaling, and both the 10-day fatigue and 42-day
  capacity windows), and exercise replacement (clears all five spec-mandated fields plus four more).
  Gates: 1147 tests across 122 files, lint 0 errors (one pre-existing `exhaustive-deps` warning in
  `RestTimer.tsx`, present on master and untouched).

  and archived sources, multi-cycle completion pointers, and Plan-screen controls after activation
  failure. Existing assertions continue to verify blank-name normalization, duplicate names, active
  selection demotion, archive/restore source and log preservation, restart revision/provenance, and
  historical-delete refusal. No lifecycle rule or design doc changed. Verification: focused
  lifecycle suites (**204/204 tests across 2 files**); `npm --prefix app run lint` passed with the
  existing RestTimer exhaustive-deps warning; constrained `npm --prefix app run test --
  --maxWorkers=4 --reporter=dot` passed (**121 files / 1,139 tests**); `npm --prefix app run build`
  including `check:public-build` passed (**1,807 deploy files; 1,746 exercise images**) with the
  known large exercise-content chunk warning; and `git diff --check` passed.
- **P4 — Verified structured program lifecycle boundaries (2026-08-18):** added operation and
  Plan-screen coverage for active/library/completed/archived transitions: one-active activation,

- **Generator — sessions ran up to 54% longer than the user asked for (2026-08-18):** the app takes a
  session length and promises a workout that fits it. It did not. `setBudget` priced a session in
  **working sets only**, while the real session also spends time on warm-up rungs and on compound
  rest (base × 1.25). Swept across the full experience × duration × day matrix (72 configurations),
  **71 of 72 ran over**, the worst — intermediate / 45 min / full body — at **154%**: a 69-minute
  session for a 45-minute request. For a lifter with a fixed lunch window that is the difference
  between finishing and abandoning the session.
  This is a **spec-conformance defect**, the same class as the est-1RM guard: `Workout-Generator-Spec.md`
  already required the missing step twice — Stage 2 ("trimmed if the estimate overshoots `duration`")
  and the output stage ("Re-estimate total time; if over `duration`, trim …"). Neither existed.
  **Fixed by pricing warm-up time into the budget up front** rather than trimming afterwards: a
  working set now also carries its share of the warm-up rungs its exercise drags along,
  `(2 rungs / 3 sets) × (25s + 45s) ≈ 46.7s`. Worst case **154% → 102%**, every configuration now
  83–102%. Charged only when `warmupSetsEnabled`, so turning warm-ups off returns the time.
  **The post-hoc trim was built first, measured, and then deliberately rejected** — worth recording
  so it is not re-attempted. Running after allocation, it necessarily fights the allocation: it
  broke the equal-emphasis guarantee between two Pick Muscles targets (8 vs 7 sets where the test
  demands symmetry) and collapsed the per-activity budget reservation on short sessions. Both are
  real invariants with their own tests, and both survive intact under the budget fix. Prevention
  beat correction.
  `estimateSessionSeconds()` is kept and exported as the measurement of record — working sets +
  rest, warm-up rungs, and activity slots priced at the `activityBudgetUnits` rate Stage 2 already
  reserved for them, so the re-estimate cannot silently hand cardio's time back to strength work.
  New guard `sessionDuration.test.ts` asserts the promise across all 72 configurations at a 1.10
  tolerance (the slack `utilization` exists to absorb, since the budget cannot know the
  compound/isolation mix before Stage 4). **Mutation-tested:** making warm-ups free again turns 4 of
  its 5 tests red and names every offending configuration with its overrun.
  Three tests hardcoded the old budget (16, 3, 66 → 12, 2, 48) and were updated with written
  justification: they described a session that did not fit, so these are corrected expectations,
  not loosened ones. A new test pins that disabling warm-ups returns the budget to 16.
  Spec updated in the same change. Gates: 1141 tests across 122 files, build incl.
  `check:public-build`. Lint reports one pre-existing `exhaustive-deps` warning in `RestTimer.tsx`
  that is present on master and untouched here.

  empty-shell and missing-day guards, blank-name and duplicate-copy normalization, final-day
  completion, archive/restore source and log preservation, same-revision restart provenance,
  historical-delete refusal, and rollback of failed lifecycle mutations. Restart assertions
  preserve prior `Workout`/`WorkoutExercise`/`ExerciseSet` rows and reuse the same
  program/template provenance for new starts. Hardened activation to keep empty build-from-scratch
  shells in the library and included `workoutTemplates` in that Dexie transaction; missing-program
  deletion now fails explicitly. Verification: focused lifecycle suite (**203/203 tests across 3
  files**); the default `npm --prefix app run test` worker invocation was stopped after hanging in
  this WSL environment, while `npm --prefix app run test -- --maxWorkers=4 --reporter=dot` passed
  (**120 files / 1,130 tests**); `npm --prefix app run lint` passed with the existing RestTimer
  exhaustive-deps warning; `npm --prefix app run build` including `check:public-build` passed
  (**1,807 deploy files; 1,746 exercise images**), with the known large exercise-content chunk
  warning; and `git diff --check` passed.
- **Test environment — `localStorage` repaired for Node 25 (2026-08-18):** three rest-timer
  recovery tests were failing on master, so the dispatcher's full-suite gate was red for every task

- **iOS — every text field zoomed the viewport on focus (2026-08-18):** the most-used surface in the
  app was unusable one-handed. Mobile Safari zooms the entire viewport when a text-entry field is
  focused with a computed `font-size` below 16px, and it does **not** zoom back out. Measured live at
  375px, the active-workout logging grid renders **34 inputs**, and reps, weight, rest-override and
  set-note were all 14px - so every tap into a reps box mid-set threw the layout into a zoomed state
  the lifter then had to pinch out of. `/settings`, `/library` and `/plan` had the same defect.
  Fixed once in `index.css` under `@media (pointer: coarse)`. **`!important` is load-bearing here,
  not laziness:** 90 form controls carry an explicit `text-sm`/`text-xs`, and a Tailwind utility
  (0,1,0) beats a bare element selector (0,0,1) - the same trap that already defeated the 44px
  touch-target floor and the focus ring. Overriding them is safe because this is a platform
  constraint with an exact threshold rather than a style preference: below 16px iOS zooms, full
  stop, so there is nothing legitimate to override. `select` is excluded (iOS opens a picker instead
  of zooming, and enlarging it would widen dense filter rows for no benefit).
  Verified on the **production build** across all seven routes plus the logging grid, at 375px and
  again at 320px: zero fields below 16px, zero horizontal overflow, zero elements outside the
  viewport. The dense grid absorbed 14px -> 16px without reflowing.

- **iOS — screen titles now match the mockup's large title (2026-08-18):** `design/HypertrophyOS.html`
  renders an iPhone frame (392x812, 54px corner radius) whose screen title measures **34px** with
  -0.68px tracking - the iOS Large Title convention. The app's `screen-title` token was 30px.
  Raised to `2.125rem` with the line box widened to 40px so descenders are not clipped. Verified on
  the built artifact: all seven screen titles render at 34px, none clipped, none overflowing.
  ("Exercise library" wraps to two lines, but it already did at 30px - not a regression.)
  **Process note worth keeping:** the dev server kept serving a stale compilation of
  `tailwind.config.js` across a restart, so the change appeared to do nothing. Three separate
  measurements said 30px while the file said 34px. The production build was the arbiter - check the
  built CSS before concluding a token change failed. A dev server that had lost port 5199 to a
  surviving instance (`--strictPort` made the new one exit) was part of that confusion.

  Checked and found already correct, so deliberately unchanged: `-webkit-tap-highlight-color` is
  already transparent, `text-size-adjust` is pinned at 100%, the sticky rest bar clears the tab bar
  (625-743 vs 751-812), and the manifest locks `orientation: portrait` so landscape side-insets
  cannot apply. Top and bottom safe-area insets were already handled in `Layout.tsx`.

  it ran. Not a flake and not a feature regression. **Node 25 ships Web Storage as a built-in
  global**, and started without a valid `--localstorage-file` it still defines
  `globalThis.localStorage` — as a bare object with no `setItem`. That global shadows jsdom's, so
  the failure read `localStorage.setItem is not a function`, blaming the test rather than the
  runtime. Reproducible with no test runner involved:

  ```
  $ node -e "console.log(typeof localStorage, typeof localStorage.setItem)"
  object undefined
  Warning: `--localstorage-file` was provided without a valid path
  ```

  Setting jsdom's `url` was tried first and does not help, because the broken global never came
  from jsdom. `app/src/testSetup.ts` (wired via `setupFiles`) now installs an in-memory Storage for
  `localStorage`/`sessionStorage` **only when the ambient one is unusable**, so a correctly
  configured runtime or a real browser keeps its own.

  **That was the symptom fix, and it was replaced by a cause fix in the same session.** Swapping in
  a hand-rolled Storage meant tests exercised a stand-in rather than the real thing. `npm test` now
  runs through `app/scripts/run-tests.mjs`, which disables Node's implementation with
  `--no-experimental-webstorage` and hands storage back to jsdom. Getting that flag to the worker
  processes took measuring three routes, only one of which works:

  | route | result |
  | --- | --- |
  | `poolOptions.forks.execArgv` | never arrives — vitest sets worker execArgv itself |
  | `node --no-experimental-webstorage ./node_modules/vitest/vitest.mjs` | flag stays in the parent |
  | `NODE_OPTIONS` | **works** — an env var, so every spawned child inherits it |

  Inline `NODE_OPTIONS=` in the npm script is not portable to Windows `cmd`, hence the launcher.
  It forwards arguments and re-raises the runner's exit code, verified both ways — a passing run
  exits 0 and a deliberately failing test exits 1, under `npm test` and the dispatcher's
  `npm --prefix app run test -- --run` form. Without that check a swallowed exit code would have
  made every gate pass falsely, which is worse than the bug being fixed. `testSetup.ts` remains an
  inert safety net for anyone bypassing the launcher with `npx vitest`. Suite 1147/1147 across 122
  files.

  **If a storage-touching test ever fails this way again, check the runtime before the test.**

- **P4 — Verified structured program-day editor invariants (2026-08-18):** added focused
  operation coverage for empty-day and rest-slot creation/toggling, starter-slot addition,
  last-slot removal, first/last day copy and reorder boundaries, renaming, future prescription
  edits, replacement, deletion, current-day pointer preservation, program/revision ownership,
  and cycle-overlay copying/removal. Historical `Workout`, `WorkoutExercise`, and `ExerciseSet`
  rows are compared byte-for-byte after the future-plan edits. Rejected non-empty rest toggles,
  final-day deletion, wrong-owner mutations, and injected transaction failures verify that no
  partially edited source day remains. Plan-screen coverage keeps the selected day open by
  identity through reorder/copy/rename/rest-toggle/delete interactions and pins existing
  accessible labels and boundary controls. Fixed one demonstrated defect: duplicating a legacy
  training day now materializes the documented `isRestDay: false` default.
  Verification: focused editor gate (**188/188 tests across 2 files**); full Vitest gate with
  `npm --prefix app run test -- --reporter=dot` (**1118/1118 tests across 120 files**);
  `npm --prefix app run lint` passed with the existing RestTimer exhaustive-deps warning;
  `npm --prefix app run build` including `check:public-build` passed (**1,807 deploy files;
  1,746 exercise images**), with the known large exercise-content chunk warning; and
  `git diff --check` passed.

- **P4 — Deepened local backup/restore contract coverage (2026-08-18):** tightened backup
  validation so required settings and plan fields fail closed, while additive table arrays remain
  backward-compatible when omitted and reject malformed present values. Restore validation happens
  before any source rows are cleared, and newest-as-of bodyweight synchronization now stays inside
  the restore transaction. Added regression coverage for wrong-format and malformed files, missing
  required fields, older backups with omitted arrays, future source rows retained in exports but
  excluded from current body views, transactional CSV-import failure, and deterministic CSV
  downloads.
  Settings now clears stale import success state and keeps rejected imports/restores actionable.
  Verification: focused Settings/operations gate (**172/172 tests across 2 files**); full Vitest
  gate with `--run --maxWorkers=1 --reporter=dot` (**1115/1115 tests across 120 files**);
  `npm --prefix app run lint` passed with the existing RestTimer exhaustive-deps warning;
  `npm --prefix app run build` including `check:public-build` passed (**1,807 deploy files;
  1,746 exercise images**), with the known large exercise-content chunk warning; and
  `git diff --check` passed.

- **P3 — Strength-score reference-ratio audit (2026-08-18):** made the score's
  calibration transparent in `Strength-Scoring-Spec.md` §2.1 and §3.1. The
  complete `refRatio` and `regionWeight` tables now record the representative
  lift, bundled-catalogue evidence, basis, and verdict for every canonical
  muscle. No numeric value changed. The chest ratio (1.10) is derived from the
  spec's existing 80 kg × 5 at 85 kg bodyweight example; **no ratio has a
  public strength-standard citation**, and ratios 2–14 remain explicitly
  provisional/not yet sourced. All 14 groups have at least one lift-like
  primary catalogue candidate. Hamstrings has both hinge and curl primaries,
  so 1.10 is not called a leg-curl or RDL standard; Forearms and Hips /
  Adductors have real candidates but no uniquely defensible bodyweight-ratio
  standard. The Traps, Calves, and Glutes values are retained but explicitly
  marked unvalidated rather than justified by the similar/copy-looking
  numbers. Region weights 1–14 remain provisional product influence
  heuristics, not physiological standards. The existing chest calibration
  test is unchanged. Verification: required `npm --prefix app run test --
  strength.test.ts --run` (**23/23 tests**) and full `npm --prefix app run
  test` (**1106/1106 tests across 120 files**); `git diff --check` passes.

---

- **UI refactor — finished Button migration in the small directories (2026-08-18):** re-counted
  the current source before editing because the earlier census was stale, then migrated the
  remaining action controls in `features/library` (**24 → 0**), `ui` root call sites outside the
  primitive/widgets (**9 → 0**), `features/settings` (**10 → 0**), `features/history` (**5 → 2**),
  and `features/body` (**4 → 0**). The onboarding count remains **1 → 1** deliberately: its
  "Bodyweight only" control is a `justify-between`/`p-4` card row containing a toggle, not a
  centred Button action. The two remaining history buttons are Calendar's fixed `h-8 w-8`
  previous/next icon controls; the Button primitive's own native `<button>` remains by design.
  Added the real `align="left"` primitive prop for compound library result cards, so no migrated
  call site uses conflicting colour, padding, border, or radius utilities in `className`.
  Live-checked onboarding goal/schedule/equipment/start states, Home (`/`), Body recovery
  (`/body`), muscle detail (`/body/muscle/1`), History (`/log`), Library (`/library`), exercise
  detail, exercise history, Settings, and the Plan shell at 375px with coarse pointer: every
  report measured `scrollWidth === clientWidth === 375`, and every visible interactive control
  had height **≥44px**. Verification: focused UI suite **144/144**, exact
  `npm --prefix app run test -- --run` **1106/1106 tests across 120 files**, lint passed with
  the existing RestTimer exhaustive-deps warning, production build including
  `check:public-build` passed, and `git diff --check` passed. The build retains the known large
  exercise-content chunk warning.

- **P4 — Hardened the public-build artifact safety gate (2026-08-18):** audited the complete
  deploy tree under `app/dist/` after production build, the source image manifest at
  `app/src/data/exercises.json`, the allowlisted public inputs in `app/public/`, and the gate
  itself at `app/scripts/check-public-build.mjs`. The prior check proved required PWA files and
  that bundled exercise images existed, but it did not reject extra artifacts, source maps,
  filesystem paths, credential-shaped literals, development-only files, or arbitrary remote URL
  literals. The gate now walks the output deterministically, rejects those classes plus symlinks,
  compares the deployed exercise-image set exactly to the dataset, and scans emitted text assets
  without reading the 1,746 legitimate JPEGs as text. The current audit found **1,807 deploy files**
  (**1,746 exercise images**) and no source maps, local paths, credential-shaped values,
  development artifacts, unexpected remote resource references, or extra exercise assets. The
  only allowed runtime remote path is the documented pinned jsDelivr exercise-photo migration
  path; React/Dexie diagnostic and SVG namespace URLs are non-fetch literals. The check remains
  offline and is still invoked by the production `build` script. Mutation probes for a source map,
  local path, API-key-shaped value, arbitrary remote URL, and `__design.html` each failed closed;
  the clean artifact passed again afterward. Verification: `npm --prefix app run lint` passed with
  the existing RestTimer exhaustive-deps warning, full `npm --prefix app run test` passed (**1105
  tests across 120 files**), production `npm --prefix app run build` including `check:public-build`
  passed, and `git diff --check` passed. The build retains the known large exercise-content chunk
  warning.


- **P4 — Guided workout execution-state verification (2026-08-18):** added a pure source-row cursor
  derivation for guided mode. It selects the first incomplete ordered workout slot, excludes warm-ups
  and orphan set rows, handles empty/completed/malformed prescriptions, and leaves manual previous/next
  navigation transient. Active-workout coverage now verifies skipped untouched slots, mixed strength and
  activity execution, superset flattening, route reload, pause/resume, completed-session editing, and
  retention of prior logged-set history after remount. Guided-card coverage also verifies source rows are
  re-read when returning to an earlier exercise. No persisted cursor or schema change was introduced.
  Verification: focused guided suite (**62/62 tests across 3 files**), `npm --prefix app run lint`, full
  Vitest suite (**1088/1088 tests across 119 files**), `npm --prefix app run build` including
  `check:public-build`, and `git diff --check` pass. Build retains the known large exercise-content
  chunk warning.
- **P4 — the rest timer now survives app termination (2026-08-18):** closes the open P4 item
  "reliable background timer delivery after page termination", and is explicit about the part that
  is not deliverable.
  The countdown was already correct while the page lived: it stores an absolute deadline and derives
  the display from `Date.now()`, so background throttling cannot make it drift. **But the deadline
  lived only in a React ref.** iOS routinely kills a backgrounded PWA, so locking the phone during a
  3-minute rest destroyed the rest period outright - on relaunch the timer was simply absent, with no
  sign it had ever run.
  New `lib/restTimerPersistence.ts` persists `{deadlineMs, totalSeconds, workoutId}` and interprets
  it on mount: resume with the true remaining time, or report that rest finished while the app was
  closed. Verified live in the running app by seeding a record and performing a real page reload -
  a running rest came back as `0:36 remaining`, and an elapsed one reported "Rest finished 3 minutes
  ago while the app was closed" and consumed the record so it cannot repeat.
  Decisions worth keeping: records are **scoped by `workoutId`** so an abandoned rest cannot
  resurrect in a later session; a rest that ended more than 30 minutes ago is dropped rather than
  reported; a deadline further out than the rest length is **clamped**, because that means the device
  clock moved backwards (travel/DST) and trusting it would strand the user on an endless countdown;
  the alarm is **not** replayed on restore, since buzzing about a rest that ended minutes ago is a
  false cue; and every storage call is guarded because Safari private mode throws on access.
  **What is NOT possible, documented rather than faked** (`Rest-Timer-Durability.md`): delivering an
  alert while the app is terminated. No JS runs, so timers are irrelevant. The only two mechanisms
  are Notification Triggers (`showTrigger`), which WebKit does not implement, and Web Push, which
  needs a server and VAPID keys - and this app is local-first with no backend by design. Restoring on
  relaunch is the honest ceiling. A "background notification" that silently worked only on Chromium
  would be worse than a documented limit, because the user would learn to trust it.
  Mutation-tested: disabling the restore turns both recovery tests red. 17 new tests (14 pure + 3
  component). Lint 0 errors, production build incl. `check:public-build` green.


- **Fix — a true 1-rep max was credited 3.3% heavier than it was lifted (2026-08-18):** found by
  checking the strength engine against its own spec rather than against its tests.
  `Strength-Scoring-Spec.md` §1 states, and `est1RM`'s own doc comment promises, a **low-rep guard**:
  *"For `reps = 1`, est_1rm = weight (correct)."* It was never implemented - `repCap` is a HIGH-rep
  cap, a different thing. Raw Epley is `w x (1 + r/30)`, which at r = 1 returns `1.033w`, so a
  100 kg single was recorded as a 103.3 kg estimate.
  **The existing test had the right name and the wrong assertion**: `it('reps of 1 returns the
  weight')` asserted `103.33`, with a comment excusing the drift. A test can document a bug as
  though it were the contract; the name is what gave it away.
  Nothing downstream persists est-1RM, which is why one function mattered in five places at once:
  PR detection (`recentPRs`, `enhancedWorkoutReport`), the max-effort prompt, the Body-tab exercise
  history, and the generator's weight seeding. The user was shown a PR they never hit, and had
  prescriptions seeded off it. No data migration is needed - every value is derived and recomputes.
  `workingWeightFromEst1RM` got the mirrored guard so the two remain exact inverses at 1 rep;
  without it, seeding a single-rep target would prescribe 3.2% BELOW the estimate it came from.
  **Who this actually affected, stated honestly:** the app never *prompts* a single - the max-effort
  prompt suggests 3-5 reps (`MAX_EFFORT_CONFIG.suggestedRepMin/Max`) and the generator's `strength`
  band is [4,6] - so no generated or suggested work hit this path. It affected users who manually
  log a true 1RM attempt, which is exactly the powerlifting / olympic / strongman audience the app
  supports as first-class disciplines, and for whom that single IS the benchmark lift. Narrow
  audience, maximum importance to that audience.
  Added coverage for the guard, the inverse round-trip at every rep count, monotonicity in reps, and
  "never estimates below the weight actually lifted". Mutation-tested: removing the guard turns two
  tests red. Gates: 1072 tests across 119 files, lint 0 errors, build incl. `check:public-build`.

## 2026-08-18

- **P4 — Keyboard focus and modal return-path verification (2026-08-18):** audited Plan, Settings,
  and Active Workout dialogs/confirmations, hidden file pickers, disclosure controls, and route
  transitions. Added deterministic Testing Library keyboard coverage for visible labels,
  Enter/Escape entry and cancellation, disabled-confirmation busy states, hidden file-input reset
  and focus return, guided/superset disclosure state, and route-content focus. Fixed focus return to
  file-picker triggers (including canceled backup re-selection), finish/discard Escape handling and
  focus return, busy-dialog focus, guided-mode accessible name/state, and main-content focus on
  route changes. Native browser prompt/confirm behavior remains browser-owned. No manual browser
  check was run in this headless pass, so no browser-only behavior was changed. Verification:
  focused UI suite (**81/81 tests across 4 files**), `npm --prefix app run lint`, full Vitest suite
  (**1075/1075 tests across 119 files**), `npm --prefix app run build` including
  `check:public-build`, and `git diff --check` pass. Build retains the known large
  exercise-content chunk warning.

- **P4 — Workout-generator constraint matrix verification (2026-08-18):** expanded worked-example
  and boundary coverage across supported duration budgets, all split/goal/experience paths,
  equipment and movement limitations, recovery thresholds, focus/deprioritized muscles, exercise
  feedback, variability, deterministic duplicate prevention, and history-aware loading. The new
  fixtures verify that generated set/reps/load prescriptions stay within the budget and goal
  contracts, with kg-only targets and exact equipment inventories. The audit found two explicit
  generator/spec mismatches and fixed them: an active equipment allow-list no longer admits
  unclassified (`null`) equipment rows, and initial/last-weight fallback targets now use the
  configured exact load inventory before generic kg rounding. No design-doc change was needed;
  the existing `Workout-Generator-Spec.md` already states both constraints. Verification: focused
  generator/custom suites (**83/83 tests across 2 files**), `npm --prefix app run lint`, full
  `npm --prefix app run test` (**1059/1059 tests across 119 files**), `npm --prefix app run build`
  including `check:public-build`, and `git diff --check` pass. Build retains the known large
  exercise-content chunk warning.

- **P4 — Database mutation atomicity verification (2026-08-18):** audited the highest-risk
  Dexie mutation boundaries for generated/manual workout creation, set logging and completion,
  workout deletion, template save, program-day creation/reordering, archived-program restore, and
  full JSON backup replacement. Added deterministic one-shot failure injection with transactional
  snapshots to the database operation tests and the Dexie test double. Failed writes now prove that
  workouts, slots, sets, templates, programs, and the prior backup remain intact with no orphan
  rows. The tests also rebuild recovery, strength, and weekly targets directly from surviving
  `ExerciseSet` source rows; no persisted derived-row table was introduced. No production atomicity
  defect was reproduced, so `operations.ts` and `db.ts` behavior remain unchanged. Verification:
  `npm --prefix app run lint`, `npm --prefix app run test` (**1037/1037 tests across 119 files**),
  `npm --prefix app run build`, and `git diff --check` pass. Build retains the known large
  exercise-content chunk warning.
- **UI refactor — accent action button converged on `size="sm"` (2026-08-18):** grouping every
  remaining raw `<button>` by style signature *with pure-layout utilities ignored* exposed the
  single largest cluster left in the codebase: `bg-accent px-3 py-2 rounded-lg text-xs
  font-semibold text-accent-ink` — 15 sites across 6 files, plus a `px-3 py-1.5` sibling in 4 more.

  **The size scale could not express it.** `sm` matched the padding but not the type (0.875rem vs
  0.75rem); `xs` matched the type but not the padding. That is a genuine gap, not an oversight in
  the call sites, so the migration was blocked on a design decision rather than on effort. The
  options were a fourth size sharing `sm`'s padding and differing only in type (pixel-exact, but
  the scale stops being a progression), a separate type axis (most expressive, third prop on every
  call site), or converging. **Sean chose to converge**, accepting the 0.75rem → 0.875rem label.
  Converging is the point of the primitive and the larger action label is the better default.

  20 call sites across 9 files now read `<Button size="sm">` — `variant="primary"` and
  `radius="lg"` are already the defaults, so only genuine layout utilities remain in `className`.
  Per-site `disabled:opacity-*` was dropped in favour of the component's, since two conflicting
  opacity utilities on one element resolve by stylesheet order with no `tailwind-merge` present.
  `AppStatus` imports from `./Button` rather than `../../ui`, being inside `ui/` itself.

  Non-test raw `<button>` count: 192 → 172. Verified: `tsc -b` clean, `oxlint` clean, 1069/1069
  tests pass. `PlanScreen.test.tsx` was re-run 5x in isolation after a single timeout failure, to
  confirm it was contention from the dispatcher's concurrent full-suite gate and not a regression.

- **UI refactor — Button primitive extended and migrated further (2026-08-18):** continues the
  2026-08-14 work, which had migrated only `app/src/ui/widgets/` and listed eight directories still
  holding raw buttons. Done in a separate git worktree so it could run alongside the dispatcher
  without its `git reset --hard` / `git clean -fd app/` colliding with in-flight edits.
  **The variants were derived from the codebase, not invented.** A parser over all 222 raw
  `<button>` elements grouped them by style signature:

  | count | signature | maps to |
  | --- | --- | --- |
  | 38 | `bg-accent` + `text-accent-ink` | `primary` (existed) |
  | 29 | `text-muted hover:text-ink`, no background | `ghost` (existed) |
  | 24 | `bg-base-deep` + `text-muted` | `subtle` (new) |
  | 24 | `bg-surface-2` + `text-muted hover:text-ink` | `secondary` (existed) |
  | 22 | `border border-ink/10` + `text-muted` | `outline` (new) |
  | 6 | `bg-accent/15` + `ring-accent/40` | `selected` (new) |

  Added `outline`, `subtle`, `selected` variants, a `radius` axis (`md`/`lg`/`card`/`full`), and an
  `xs` size. `selected` is deliberately distinct from `primary`: it is the "on" state of a filter
  chip - a tint with a ring - and a test asserts it never renders as the filled accent action, or
  an active filter would be indistinguishable from the screen's main CTA.

  **Why radius and size are real props rather than `className` overrides — measured, not assumed.**
  This project has no `tailwind-merge`. Probed in the running app: an element with
  `class="bg-accent bg-surface-2"` and one with the classes reversed *both* compute to
  `rgb(44,38,35)`. Attribute order is irrelevant; the generated stylesheet's order decides. So a
  per-call-site `className="px-2"` would silently lose to the size's `px-3` some of the time. Every
  visual difference therefore has to live inside the primitive.

  Migrated 21 buttons across onboarding, history, settings and body. Verified live at 375px: zero
  controls under 44px, no horizontal overflow, and the 7-across weekday grid renders exactly 44x44
  per cell with its right edge at 359px of 375 - which is what the new `xs` size was added for.

  **One scare worth recording so it is not re-investigated:** a weekday button appeared to keep its
  old background after toggling - class list said `bg-accent`, computed style said `bg-surface-2`,
  2.5s after the click, with only two matching background rules in the CSSOM and no inline style.
  Cloning that node and measuring the clone returned the correct accent colour from *identical*
  classes, which proves it was a stale style recalculation in the headless browser, not an app or
  CSS defect. Its six siblings were correct throughout.

  Deliberately NOT migrated, with reasons: the onboarding "Bodyweight only" control is a card row
  (`justify-between`, `p-4`, containing a toggle switch), not a centred action; `Calendar.tsx` uses
  fixed `h-8 w-8` icon buttons whose geometry the primitive would fight. Remaining raw buttons:
  `features/plan` 56, `features/workout` 85, `features/library` 27, `ui` 12, `settings` 10,
  `history` 6, `body` 5, `onboarding` 1.
  Gates: 1039 tests across 119 files, lint 0 errors on 240 files, production build incl.
  `check:public-build`.


## 2026-08-15

- **A11y — 18 controls had an invisible focus ring (2026-08-15):** follow-up verification of the
  keyboard-focus work (`baceacb`) found it was being silently defeated. `index.css` styles focus via
  `:where(button, select, textarea, input, [role=button], a[href], summary):focus-visible`, and
  `:where()` contributes **zero specificity**. Tailwind's `outline-none` compiles to
  `outline: transparent solid 2px` at specificity (0,1,0), so every control carrying it resolved its
  focus ring to *transparent*. 18 inputs shipped in that state; **four had no focus affordance of any
  kind** (`Body.tsx` 210/389/570 and the workout card title), while the other 14 fell back to a
  colour-only 1px `focus:border-accent`.
  This was confirmed empirically, not inferred: the compiled rule was read out of the live CSSOM
  (`.outline-none { outline: transparent solid 2px }`) alongside the global rule, and a probe element
  carrying the class resolved to `outline-color: rgba(0,0,0,0)`.
  `outline-none` was a workaround for the browser default ring, which the app now handles properly,
  so it is obsolete: all 18 were removed and the global rule now supplies a consistent ring. Verified
  afterwards that the inputs are targeted by the global rule and that no transparent-outline rule
  matches them any more. *Caveat: real `:focus-visible` could not be triggered in this headless
  automation, so the final step is cascade analysis rather than a visual confirmation of the ring.*
  A guard (`ui/focusAffordance.test.ts`) now scans all `.tsx` via `import.meta.glob` and fails if
  `outline-none` returns — mutation-tested (reintroducing it on `Body.tsx` turns the suite red and
  names the file). It also asserts the glob matched >50 files, so the guard cannot go vacuously
  green if the pattern ever stops matching.

- **Verified the 2026-08-14 batch rather than trusting it (2026-08-15):** re-measured contrast in the
  running app across all seven routes. `muted-deep` went **4.15:1 → 6.24:1**, and all seven routes
  now report zero failures. Two apparent failures during that sweep were artefacts of my own
  measurement, not app defects, and are recorded so the next pass does not chase them: resolving the
  background to the nearest non-transparent ancestor treats a 5%-alpha tint as opaque, and passing
  `el.parentElement` skips a button's own accent background. Both were corrected by compositing the
  full ancestor chain with alpha. Tap targets re-confirmed at 0 controls under 44px after the Button
  primitive refactor.


- **P4 — Content lookup and image URL edge coverage (2026-08-15):** added deterministic test-only
  coverage for whitespace/punctuation-normalized exercise names, same-origin bundled image URL
  resolution including remote-looking inputs kept inside the bundled boundary, and removal of
  hydrated custom canonical/alias indexes while bundled lookup remains available. The 875-row
  catalog, curated aliases, source JSON, and content implementation are unchanged. Verification:
  `npm --prefix app run lint`, `npm --prefix app run test` (**1027/1027 tests across 118 files**),
  `npm --prefix app run build`, and `git diff --check` pass. Build retains the known large
  exercise-content chunk warning.

- **P4 — Database normalization edge coverage (2026-08-15):** added deterministic test-only
  coverage for idempotent legacy migration across named in-memory stores, malformed optional
  `PlanConfig` arrays, persisted/default singleton preservation, and bounded muscle/exercise focus
  selections. No schema versions or production behavior changed. Verification: `npm --prefix app
  run lint`, `npm --prefix app run test` (**1025/1025 tests across 118 files**), `npm --prefix app
  run build`, and `git diff --check` pass. Build retains the known large exercise-content chunk
  warning.

- **P4 — Body dashboard edge coverage (2026-08-15):** added test-only coverage for unresolved
  composition and strength data, the existing composition empty-history and derived trend copy,
  and returning from canonical Chest strength detail to the recovery body map. Hooks and live
  queries remain mocked; no route contract, kg-internal value, or production behavior changed.
  Verification: `npm --prefix app run lint`, `npm --prefix app run test` (**1017/1017 tests across
  118 files**), `npm --prefix app run build`, and `git diff --check` pass. Build retains the known
  large exercise-content chunk warning.

- **P4 — Targets screen history edge coverage (2026-08-15):** added test-only coverage for
  unresolved weekly target data, unresolved target history, and the actionable empty history
  state. Existing canonical muscle names, target math, scope labels, and the over-complete
  display guard remain unchanged. Verification: `npm --prefix app run lint`, `npm --prefix app
  run test` (**1020/1020 tests across 118 files**), `npm --prefix app run build`, and `git diff
  --check` pass. Build retains the known large exercise-content chunk warning.

- **P4 — Past-workout log date boundary coverage (2026-08-14):** added deterministic test-only UI
  coverage for the inclusive local-today date boundary, whitespace-padded workout naming, the
  existing invalid-date guard, and rejected creation retaining a recoverable form/error surface.
  Time and persistence operations are mocked; no IndexedDB data is written. Verification: `npm
  --prefix app run lint`, `npm --prefix app run test` (**1014/1014 tests across 118 files**), `npm
  --prefix app run build`, and `git diff --check` pass. Build retains the known large
  exercise-content chunk warning.

- **P4 — Onboarding defaults and validation coverage (2026-08-14):** added test-only UI coverage
  for persisted first-run defaults, the required non-empty schedule guard, and preservation of
  selected goal, experience, and training days in the complete completion payload. Operation
  mocks remain local and no IndexedDB is accessed. Verification: `npm --prefix app run lint`,
  `npm --prefix app run test` (**1013/1013 tests across 118 files**), `npm --prefix app run build`,
  and `git diff --check` pass. Build retains the known large exercise-content chunk warning.

- **P4 — Icon accessibility contract coverage (2026-08-14):** added test-only coverage for all
  nine exported icons as decorative SVG elements with the shared 24×24 viewBox, default `h-4
  w-4` sizing, and exact class override behavior without asserting path geometry. Verification:
  `npm --prefix app run lint`, `npm --prefix app run test` (**1010/1010 tests across 118 files**),
  `npm --prefix app run build`, and `git diff --check` pass. Build retains the known large
  exercise-content chunk warning.

- **P4 — Storage-persistence edge coverage (2026-08-14):** added test-only coverage for
  idempotent persistence requests, independently missing optional storage-manager methods, and
  zero/80%/exact-quota/invalid estimate boundaries. Browser storage is not accessed; advisory and
  no-throw behavior plus the explicit 80% warning constant are unchanged. Verification: `npm
  --prefix app run lint`, `npm --prefix app run test` (**1008/1008 tests across 117 files**),
  `npm --prefix app run build`, and `git diff --check` pass. Build retains the known large
  exercise-content chunk warning.

- **P4 — Service-worker registration lifecycle coverage (2026-08-14):** added isolated tests for
  load-time registration success and failure, updatefound-to-installed waiting-worker
  announcements, and rejected pending-registration queries. Navigator/window event stubs are
  restored after every test; no real worker or reload is used. Verification: `npm --prefix app run
  lint`, `npm --prefix app run test` (**1005/1005 tests across 117 files**), `npm --prefix app run
  build`, and `git diff --check` pass. Build retains the known large exercise-content chunk
  warning.

- **P4 — Browser-notification failure fallback coverage (2026-08-14):** added deterministic
  tests for permission-request rejection, service-worker notification failure falling back to a
  page notification, and page-notification constructor failure returning `false`. The tests stub
  and restore browser globals per test; notification behavior remains best-effort and no
  permission request occurs during module import. Verification: `npm --prefix app run lint`,
  `npm --prefix app run test` (**1001/1001 tests across 117 files**), `npm --prefix app run build`,
  and `git diff --check` pass.

- **P4 — Numeric sanitization boundary coverage (2026-08-14):** added direct test coverage for
  signed-zero preservation, finite decimal exponent underflow/overflow, nullish numeric guards,
  strictly positive multipliers, and inclusive clamp endpoints. Strict decimal parsing and the
  no-NaN/Infinity persistence boundary are unchanged. Verification: `npm --prefix app run lint`,
  `npm --prefix app run test` (**998/998 tests across 117 files**), `npm --prefix app run build`,
  and `git diff --check` pass.

- **P4 — Movement-limitation marker-family regression coverage (2026-08-14):** added test-only
  positive and negative cases for all six documented movement families, including impact detection
  from a plyometrics category, generic equipment/muscle metadata that must remain non-blocking, and
  true/false `exerciseMatchesAnyLimitation` decisions. Production matching behavior is unchanged.
  Verification: `npm --prefix app run lint`, `npm --prefix app run test` (**995/995 tests across
  117 files**), `npm --prefix app run build`, and `git diff --check` pass.

- **P4 — Custom-exercise normalization edge coverage (2026-08-14):** added deterministic pure
  tests for alias whitespace/case trimming and canonical-name deduplication, the canonical
  secondary-muscle bound and deduplication with primary/invalid ids ignored, additive legacy
  optional-field omission, and finite/non-finite bodyweight-load rejection. Existing custom id,
  category, tracking-metric, laterality, and 1.0/0.5 weighted-muscle contracts remain covered.
  Verification: `npm --prefix app run lint`, `npm --prefix app run test` (**986/986 tests across
  117 files**), `npm --prefix app run build`, and `git diff --check` pass.

- **P4 — CSV quoting and grouping edge coverage (2026-08-14):** added focused tests for
  embedded commas, escaped quotes, multiline export quoting, empty optional fields, and
  deterministic interleaved day/session grouping. CSV production behavior, legacy
  11/12-column compatibility, and formula-injection guards are unchanged. Verification:
  `npm --prefix app run lint`, `npm --prefix app run test` (**985/985 tests across 117 files**),
  `npm --prefix app run build`, and `git diff --check` pass.

## 2026-08-14

- **P4 — Plate inventory edge coverage (2026-08-14):** added focused pure tests for empty,
  duplicate, zero, unsorted, and all-invalid plate inventories, exact bar-only targets, and
  kg-to-lb display conversion boundaries. The tests document the existing greedy breakdown,
  kg-internal storage, and separate loading-increment fallback contracts without changing
  production behavior. Verification: `npm --prefix app run lint`, `npm --prefix app run test`
  (**981/981 tests across 117 files**), `npm --prefix app run build`, and `git diff --check`
  pass.

- **P4 — Recovery-engine boundary coverage (2026-08-14):** added focused tests for zero/negative
  half-life decay, inclusive lookback and capacity cutoffs, unresolved exercise links, and
  non-mutating source inputs. Production recovery math and tunables are unchanged. Verification:
  `npm --prefix app run lint`, `npm --prefix app run test`, `npm --prefix app run build`, and
  `git diff --check` pass.

- **Weekly target engine boundary coverage (2026-08-14):** added deterministic pure tests for
  Monday/Sunday local week bounds, empty regional rollups, zero-target deficit multipliers, and
  capped over-completion using canonical muscle ids; summary and multiplier inputs are asserted
  unchanged. Verification: `npm --prefix app run lint`, `npm --prefix app run test`,
  `npm --prefix app run build`, and `git diff --check` pass.

- **Export filename dates (2026-08-14):** changed JSON backup, program, and saved-template
  downloads to stamp the user's local calendar date through `localDayKey`; the CSV interchange
  format remains explicitly UTC. Added a timezone-pinned export test covering an evening local
  timestamp so the old UTC filename behavior cannot regress.

- **Exercise imagery coverage, fallbacks, and alt semantics (2026-08-14):** audited the bundled
  `app/src/data/exercises.json` catalog against `app/public/exercise-images/`. There are **875
  bundled exercises**; **873 resolve an image** (99.77%) and **2 intentionally fall back** (0.23%
  text-only rows). All 1,746 declared JPGs exist and resolve through the same-origin
  `/exercise-images/` path, so no remote image dependency was added and the production service
  worker's bundled offline-image contract remains intact. Library thumbnails now pass `alt=""`
  because the same card already names the exercise and repeating that name is screen-reader noise;
  Exercise Detail keeps distinct descriptive `start`/`end` alts because those two positions add
  information not otherwise labeled. `ExerciseImage` applies the same decision to its fallback:
  decorative placeholders are `aria-hidden`, while non-empty alts retain an accessible image role.
  Library thumbnails explicitly reserve a square `64x64` box with `aspect-square h-16 w-16`.
  Runtime observation at 375x812 showed the first eight row heights unchanged while scrolling
  through 5,000px and after lazy images loaded; a forced failed request replaced the `<img>` with
  the styled cross placeholder at the same 64x64 coordinates, never a browser broken-image icon.
  No exercise data definitions were changed. Verification: the required gate
  `npm --prefix app run test -- --run` passes (**964/964 tests across 117 files**); production build
  including the public-build check and lint also pass.

- **PWA status visibility and safe updates (2026-08-14):** verified that later service-worker
  versions wait for an explicit `SKIP_WAITING` message and that the old Settings-only control could
  reload an active workout route, losing unsubmitted form drafts. Added a shell-level status surface
  that reports `Working offline — your data is saved on this device.`, listens for waiting-worker
  events on every route, and offers a dismissible `Later` action. Applying an update is unavailable
  on `/workout/:id`; if activation races with navigation into a workout, reload is deferred until
  that workout route is left. The service-worker caching and activation strategy is unchanged. The
  only page-side network action remains the optional user-triggered exercise-photo cache; logging,
  settings, history, and backup remain local-first. Verification: Vite dev server shell and
  `/sw.js` smoke-fetched on localhost; the waiting-worker event was simulated in `AppStatus.test.tsx`;
  `npm --prefix app run test -- --run` passes (**963/963 tests across 117 files**), build, lint, and
  public-build checks pass.

- **Responsive viewport audit and layout fixes (2026-08-14):** measured every production route at
  the requested phone, tablet, and landscape sizes with a coarse-pointer Playwright context. Each
  cell below includes document `scrollWidth === clientWidth`, out-of-viewport element checks,
  clipped-content checks, control overlap checks, bottom-nav clearance, and tap-target checks;
  `active workout` is the generated session `w_mstjswgf_1_49en`.

  | Width x route | `/` | `/body` | `/targets` | `/log` | `/plan` | `/library` | `/settings` | Active workout | What was fixed / verified |
  |---|---|---|---|---|---|---|---|---|---|
  | 320x812 | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS | Reflowed the logging form into a 3-column mobile grid; Reps, Weight, and RIR stay side by side, with partial reps/multiplier and checkbox/actions below. |
  | 375x812 | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS | Confirmed the phone layout and wrapped long exercise/recovery labels without clipping. |
  | 390x844 | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS | Confirmed current-phone width with the same fluid layout and no document overflow. |
  | 430x932 | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS | Confirmed the wide-phone layout and preserved 44px coarse-pointer targets. |
  | 768x1024 | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS | Made the app shell fluid on tablet; the logging grid becomes an aligned table without assuming a phone-width column. |
  | 1024x768 | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS | Confirmed the wider tablet layout, aligned logging columns, and bottom-nav clearance. |
  | 812x375 landscape phone | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS | Confirmed the short viewport: the scrollable main area ends at the fixed nav top with no content/control overlap. |

  The 320px active logger measured a 286px grid with `scrollWidth === clientWidth` (286px); Reps,
  Weight, and RIR occupied the same row at x=29–111, 119–201, and 209–291 respectively, while
  notes and working-set type reflowed below. The baseline failure screenshot was captured at
  `/tmp/hyos-a11y-browser/active-320-grid.png`; the final evidence screenshot is
  `/tmp/hyos-a11y-browser/active-320-grid-final.png`. The fixes were semantic responsive CSS for
  the logging grid, a fluid `max-w-6xl` shell, wrapping instead of truncating library/recovery
  labels, and a 44px inline My plan target. Final measurement found zero horizontal overflow,
  clipped-content findings, control overlaps, nav coverage, or short coarse-pointer targets in
  all 56 route/viewport checks.

- **Aesthetics — role-keyed typography scale (2026-08-14):** defined and applied the following
  semantic tokens in `app/tailwind.config.js`, exposed through shared classes in
  `app/src/index.css`:

  | Role | Token | Size / line height |
  |---|---|---|
  | Screen title | `ol-screen-title` | 30px / 36px |
  | Card title | `ol-card-title` | 20px / 28px |
  | Row label | `ol-row-label` | 14px / 20px |
  | Secondary metadata | `ol-secondary` | 12px / 20px |
  | Eyebrow | `.eyebrow` / `text-eyebrow` | 11px / 16px |
  | Numeric readout | `ol-numeric-readout` | 32px / 40px |
  | Button label | `ol-button-label` | 14px / 20px |

  Screen headings, card headings, form labels, metadata, large stats, timers, and shared button
  labels now use the role classes rather than choosing a pixel utility at each call site. The
  existing `.eyebrow`, `.ol-card`, and `.ol-pill` classes remain in place. Numeric readouts use
  `tabular-nums`; the missing treatment was added to the aligned rows in `ExerciseLogCard`,
  `GuidedExerciseLogCard`, `ActivityLogCard`, and `PreviousPerformance`, including their numeric
  inputs. After the change, `app/src` has **0** arbitrary text-size usages (baseline: 96
  arbitrary text-size usages across the tree, 62 in features).

  Runtime smoke check at the 375px mobile target covered `/`, `/body`, `/targets`, `/log`,
  `/library`, `/settings`, and `/plan`; the viewport meta and generated role CSS were served
  correctly by Vite. No browser executable or Playwright installation is available in this
  environment, so pixel-level screenshot inspection was not possible. Verification: required
  `npm --prefix app run test -- --run` passes (**960/960 tests across 116 files**),
  `npm --prefix app run build` including `check:public-build` passes, `npm --prefix app run lint`
  passes, and `git diff --check` passes.

- **UX audit — typography baseline (2026-08-14):** measured `app/src/features/` before the
  role-scale change. There were **11 distinct text-size utilities**: `text-xs` (394 uses),
  `text-sm` (283), `text-[11px]` (50), `text-2xl` (19), `text-3xl` (10), `text-lg` (6),
  `text-xl` (5), `text-[10px]` (12), `text-base` (2), `text-4xl` (2), and `text-5xl` (2).
  The two arbitrary values accounted for **62 feature call sites** (12 at 10px and 50 at 11px),
  while the whole `app/src/` tree had **96 arbitrary text-size usages** (17 at 10px and 79 at
  11px); no `text-[13px]` usage was present. The one- or two-use size steps were `text-base`,
  `text-4xl`, and `text-5xl`.

  Semantic roles were inconsistent: screen titles used `text-2xl`, `text-3xl`, and `text-4xl`;
  card titles used `text-sm`, `text-xl`, and `text-2xl`; secondary metadata mixed `text-xs`,
  `text-[11px]`, and `text-sm`; and numeric readouts ranged from `text-lg` through `text-5xl`.
  Only 39 `tabular-nums`/`font-variant-numeric` occurrences existed in `app/src/`; the
  column-aligned numeric grids in `ExerciseLogCard`, `GuidedExerciseLogCard`, `ActivityLogCard`,
  and `PreviousPerformance` did not apply the treatment to their shared rows/inputs.

- **UX — actionable error vocabulary (2026-08-14):** audited every production `reportError(...)`
  and `surface(...)` context, plus the inline failure/status copy that a user can see beside those
  operations. The reporter now logs the original exception only to the console and sends a
  context-specific human sentence to the UI. The shared toast can carry a `Retry` action and stays
  visible until the user acts on or dismisses a retryable failure. No database throw, engine error
  type, persisted field, or export header changed.

  The table is exhaustive by production error context. In the new-copy column, `Tap Retry.` is
  appended when that call site can safely replay the operation; otherwise the reporter appends
  `Try again.`. Import and restore intentionally have separate validation, file-read, and storage
  branches. For setup, `Promise.all` can leave one of the two settings writes committed, so the
  copy says setup did not finish and does not falsely promise that no write occurred.

  | Trigger / user-reachable surface | Old copy | New copy |
  |---|---|---|
  | `Unexpected error` from an unhandled rejection | `Unexpected error: <raw reason>` | `The app hit an unexpected problem. Your last confirmed data remains on this device; reload the app.` |
  | `Could not enable offline mode` from service-worker setup | `Could not enable offline mode: <raw exception message>` | `Offline mode could not be enabled. Your saved workouts remain on this device.` |
  | `Import failed` — malformed or wrong CSV | `Import failed: <raw exception message>` | `This CSV is not a valid HypertrophyOS workout export. No workouts were added. Choose a HypertrophyOS CSV export.` |
  | `Import failed` — storage rejection | `Import failed: <raw exception message>` | `The file could not be imported because device storage rejected the write. No new records were added. Free space and check device storage.` |
  | `Could not read file` while selecting a CSV | `Could not read file: <raw exception message>` | `The CSV file could not be read. No workouts were changed.` |
  | `Restore failed` — wrong/corrupt/non-JSON backup | `Restore failed: <raw exception message>` | `This file is not a valid HypertrophyOS backup. Nothing was replaced. Choose a JSON backup exported by HypertrophyOS.` |
  | `Restore failed` — file read failure | `Restore failed: <raw exception message>` | `The backup file could not be read. Your existing data is still on this device; nothing was replaced.` |
  | `Restore failed` — device/storage failure | `Restore failed: <raw exception message>` | `The backup could not be restored because device storage rejected the write. Your existing data is still on this device; nothing was replaced. Free space and check device storage.` |
  | `Could not import template` — wrong/corrupt saved-workout JSON | `Could not import template: <raw exception message>` | `This file is not a valid HypertrophyOS saved-workout file. Nothing was imported. Choose a saved-workout JSON export.` |
  | `Could not import program` — wrong/corrupt program JSON | `Could not import program: <raw exception message>` | `This file is not a valid HypertrophyOS program file. Nothing was imported. Choose a program JSON export.` |
  | `Could not import template` / `Could not import program` / `Import failed` — storage rejection | `<context>: <raw exception message>` | `The file could not be imported because device storage rejected the write. No new records were added. Free space and check device storage.` |
  | `Could not start workout`, `Could not generate workout`, `Could not resume workout` | `<context>: <raw exception message>` | `The new workout was not created. Your existing workouts are safe.` / `The generated workout was not created. Your existing workouts and plan are safe.` / `The workout was not resumed. Its saved sets and current state are unchanged.` |
  | `Could not switch gym profile`, `Could not apply gym profile` | `<context>: <raw exception message>` | `The gym profile was not changed. Your plan and workouts are unchanged.` / `The gym profile was not applied. Your plan and workouts are unchanged.` |
  | `Could not start from template`, `Could not start program workout`, `Could not skip program rest day`, `Could not start on-demand workout` | `<context>: <raw exception message>` | `The workout was not created from the saved workout. The template and existing workouts are safe.` / `The program workout was not created. The program and existing workouts are unchanged.` / `The program rest day was not skipped. Program progress is unchanged.` / `The on-demand workout was not created. Your existing workouts are safe.` |
  | `Could not rename template`, `Could not delete template`, `Could not duplicate template`, `Could not export template`, `Could not move exercise` in a saved workout | `<context>: <raw exception message>` | `The saved workout name was not changed. The existing template is unchanged.` / `The saved workout was not deleted. Your existing template data is unchanged.` / `The saved workout was not duplicated. The original template is unchanged.` / `The saved workout was not exported. Your templates are safe; check browser downloads.` / `The saved workout exercise was not moved. The saved workout is unchanged.` |
  | `Could not replace saved exercise`, `Could not save exercise prescription` | `<context>: <raw exception message>` | `The saved workout exercise was not replaced. The saved workout is unchanged.` / `The exercise prescription was not saved. The existing saved workout is unchanged. Check the fields.` |
  | `Could not pause workout`, `Could not finish workout`, `Could not discard workout` | `<context>: <raw exception message>` | `The workout was not paused. Its saved sets remain on this device.` / `The workout was not marked complete. Its saved sets remain on this device.` / `The workout was not discarded. Its saved sets remain on this device.` |
  | `Could not save template`, `Could not group exercises`, `Could not ungroup exercises`, `Could not rename workout`, `Could not remove exercise` | `<context>: <raw exception message>` | `The saved workout template was not created. Your workout and existing templates are safe.` / `The superset was not saved. Exercise order and logged sets are unchanged.` / `The superset was not removed. Exercise order and logged sets are unchanged.` / `The workout name was not changed. The workout and its logged sets are unchanged.` / `The exercise was not removed. Its logged data and the rest of the workout are unchanged.` |
  | `Could not log activity`, `Could not save activity`, `Could not delete activity` | `<context>: <raw exception message>` | `That activity was not saved. Your existing workout data is safe.` / `That activity edit was not saved. The previously saved activity is unchanged.` / `The activity was not deleted. Your logged workout data is unchanged.` |
  | `Could not log set`, `Could not log warm-up`, `Could not replace exercise`, `Could not save set`, `Could not delete set` in standard/guided logging | `<context>: <raw exception message>` | `That set was not saved. Your existing workout data is safe.` / `That warm-up was not saved. Your existing workout data is safe.` / `The exercise was not replaced. This workout is unchanged.` / `That set edit was not saved. The previously saved set is unchanged.` / `The set was not deleted. Your logged workout data is unchanged.` |
  | `Exercise replaced for this workout, but the program day was not updated` | `<raw exception message>` (the partial-success context was previously flattened) | `The exercise was replaced for this workout, but the program day was not updated. The logged workout is safe; retry the program update from My plan.` |
  | `Could not save body metric`, `Could not delete body metric` | `<context>: <raw exception message>` | `That body snapshot was not saved. Your existing body data is safe.` / `The body snapshot was not deleted. Your existing body data is unchanged.` |
  | `Could not save progress photo`, `Could not delete progress photo` | `<context>: <raw exception message>` | `That progress photo was not saved. Existing photos and workout data are safe.` / `The progress photo was not deleted. Your existing photos are unchanged.` |
  | `Could not save custom exercise`, `Could not delete custom exercise`, `Could not save exercise feedback` | `<context>: <raw exception message>` or the raw `err.message` in the custom-exercise form | `The custom exercise was not saved. Existing exercises are unchanged.` / `The custom exercise was not deleted. Your existing exercise data is unchanged.` / `That exercise feedback was not saved. Existing feedback is unchanged.` |
  | `Could not save exercise photos offline`, `Could not save filtered exercise photos offline`, and their inline partial/error statuses | `<context>: <raw exception message>`; `Some photos were saved; retry when online.`; `Could not save the photos. Check your connection and retry.` | `The exercise photos were not saved for offline use. Workouts and backups are safe.` / `The filtered exercise photos were not saved for offline use. Workouts and backups are safe.`; partial results say `Some exercise photos were saved; the rest were not. Workouts and backups are safe. Retry when online.`; confirmed zero-save errors say `No exercise photos were saved. Workouts and backups are safe. Check your connection and retry.` |
  | `Could not build workout report`, `Could not prepare workout report`, `Could not share workout report` | `<context>: <raw exception message>`; inline labels were `Report unavailable...`, `Copy failed`, and `Share failed` | `The workout report could not be built. Your workout and logged sets are safe.` / `The workout report could not be prepared. Your workout and logged sets are safe.` / `The workout report was not shared. Your workout and logged sets are safe; try another share method.`; inline status now says the report/workout is safe and how to retry or use another method. |
  | `Could not export PNG workout card`, `Could not export workout card`, `Could not export backup`, `Could not export workout CSV` | `<context>: <raw exception message>`; inline card/backup status was `... export failed` | `The PNG workout card was not exported. Your workout and logged sets are safe; check browser downloads.` / `The workout card was not exported. Your workout and logged sets are safe; check browser downloads.` / `The backup was not exported. Your local data is still on this device; check browser downloads.` / `The workout CSV was not exported. Your local data is still on this device; check browser downloads.` |
  | `Could not add past workout` | `Could not add past workout: <raw exception message>` and `Could not add past workout. Try again.` | `The past workout was not added. Your existing history is safe.` |
  | `Could not create program`, `Could not generate program`, `Could not create starter program` | `<context>: <raw exception message>` | `The program was not created. Your existing programs and workouts are unchanged.` / `The generated program was not created. Your existing programs and workouts are unchanged.` / `The starter program was not created. Your existing programs and workouts are unchanged.` |
  | `Could not replace program exercise`, `Could not add program exercise`, `Could not move program exercise`, `Could not remove program exercise` | `<context>: <raw exception message>` | `The program exercise was not replaced. The program and workout history are unchanged.` / `The exercise was not added to the program. The program and workout history are unchanged.` / `The program exercise was not moved. The program is unchanged.` / `The program exercise was not removed. The program and workout history are unchanged.` |
  | `Could not move program day`, `Could not duplicate program day`, `Could not rename program day`, `Could not add program day`, `Could not add blank program day` | `<context>: <raw exception message>` | `The program day was not moved. The program is unchanged.` / `The program day was not duplicated. The original program is unchanged.` / `The program day name was not changed. The program is unchanged.` / `The program day was not added. The program is unchanged.` / `The blank program day was not added. The program is unchanged.` |
  | `Could not add rest day`, `Could not mark program day as training`, `Could not mark program day as rest`, `Could not delete program day` | `<context>: <raw exception message>` | `The rest day was not added. The program is unchanged.` / `The program day was not changed to training. The program is unchanged.` / `The program day was not changed to rest. The program is unchanged.` / `The program day was not deleted. The program is unchanged.` |
  | `Could not activate program`, `Could not restart program`, `Could not export program`, `Could not update scheduled deload`, `Could not update program settings` | `<context>: <raw exception message>` | `The program was not activated. Existing programs and workout history are unchanged.` / `The program was not restarted. Its history and current plan are unchanged.` / `The program was not exported. Your programs and workout history are safe; check browser downloads.` / `The scheduled deload was not changed. The program is unchanged.` / `The program settings were not saved. The program and workout history are unchanged.` |
  | `Could not regenerate program`, `Could not duplicate program`, `Could not rename program`, `Could not archive program`, `Could not restore program`, `Could not delete program` | `<context>: <raw exception message>` | `The program was not regenerated. Its existing plan and workout history are unchanged.` / `The program was not duplicated. The original program and history are unchanged.` / `The program name was not changed. The program is unchanged.` / `The program was not archived. Its history and plan are unchanged.` / `The program was not restored. Its archived state is unchanged.` / `The program was not deleted. Its workout history is safe.` |
  | `Could not save plan`, `Could not save gym profile`, `Could not delete gym profile` | `<context>: <raw exception message>` | `That plan change was not saved. Your existing plan and workouts are unchanged.` / `The gym profile was not saved. Existing gym profiles are unchanged.` / `The gym profile was not deleted. Your plan and existing profiles are unchanged.` |
  | `Could not save setting`, `Could not restart setup` | `<context>: <raw exception message>` | `That setting was not saved. Your existing settings are unchanged.` / `Setup was not restarted. Your current plan and data are unchanged.` |
  | `Could not finish setup` and the onboarding inline error | raw `err.message` or `String(err)` | `Setup did not finish. Your existing data remains on this device; review the choices and start setup again.` |
  | `Could not load sample`, `Could not clear imported workouts`, `Could not clear saved exercise photos` | `<context>: <raw exception message>`; offline-photo panel previously showed the same raw detail | `The sample workout was not loaded. Your existing history is unchanged.` / `Imported workouts were not cleared. Your history is unchanged.` / `Saved exercise photos were not cleared. Workouts and backups are unchanged.` |
  | Unilateral set/warm-up validation (`Choose left or right`) | `Could not log set: Choose left or right...` or `Could not log warm-up: Choose left or right...` | `Choose left or right before logging this set. No set was saved.` / `Choose left or right before logging this warm-up. No warm-up was saved.` |
  | Inline validation: session duration/equipment, session rest, activity duration, past-workout date, progress-photo file, and feedback rest | Input-specific copy did not say whether a write happened | Each now names the correction and says `No workout was started`, `The workout is unchanged`, `No activity was saved`, `No workout was added`, `No photo was saved`, or `Nothing was saved.` |
  | Prescription validation from `TemplatePrescriptionForm` | The validation exception was sent through as `<context>: <raw exception message>` | `The exercise prescription was not saved. The existing saved workout is unchanged. Check the fields. Try again.` Persistence failures use the same safe saved-workout copy and `Retry`. |
  | `AppErrorBoundary` render/lazy-chunk failure | Already safe: `This screen failed to load cleanly. Your local workout data is still stored in the browser. Reload the app and try again.` | Unchanged; it already states data safety and offers `Reload app`. |

  Verification: required `npm --prefix app run test -- --run` passes (**960/960 tests across
  116 files**), production `npm --prefix app run build` including `check:public-build` passes,
  and `git diff --check` passes.

- **UX — one consistent empty and loading state pattern (2026-08-14):** defined and applied two
  shared presentation contracts. `EmptyState` is a dashed, card-shaped state with a clear title
  naming what is missing, a description explaining why it is empty or what will fill it, and one
  real action control when a safe filling action exists. `LoadingState` uses the same card shape;
  its `skeleton` variant is used for predictable widgets/list content, while its plain `message`
  variant is used for route-level or otherwise unpredictable work. Skeletons expose an accessible
  `role="status"` name without duplicating visible loading copy; message labels do not use bare
  ellipses. Both components have focused tests. No engine, schema, or source-data behavior changed.

  First-run pass: cleared the local-data test fixture, completed the existing onboarding path, and
  walked the no-logged-workout state through every app route and reachable child surface. This
  workspace has no installed browser executable, so the walk was deterministic route/component
  coverage rather than a live visual browser session; the table records the audited before/after
  copy. `/log/:workoutId` was checked through its invalid-id fallback and the empty report path was
  covered by the existing empty-workout fixture.

  | Screen / surface | Before this pass | After this pass |
  |---|---|---|
  | Onboarding | No empty state; setup fields are the first-run task. | Unchanged; onboarding remains the first-run task. |
  | Workout Home — recent workouts | `No workouts yet. Start one above, or import your history from Settings.` | **No completed workouts yet** — `Generate a workout to create your first completed session.` + **Generate a workout**. |
  | Workout Home — saved workouts | `Save a finished workout as a template, or import one from another HypertrophyOS device.`; unresolved data also fell through to the empty copy. | Unresolved data uses a shared skeleton; resolved empty state is **No saved workouts yet** — `Import a template to add your first reusable workout.` + **Import a template**. |
  | Workout Home — recovery / analytics widgets | Mixed bare loading messages such as `Loading recovery data...`, plus sentence-only empty cards for strength trend, PRs, volume, and top exercises. Fresh recovery already correctly says `All muscles fresh` after the earlier duplicate-muscle fix. | Predictable widget loads use shared skeletons; empty cards name the missing result and next step, including **No strength trend yet**, **No recent personal records**, **No working-set volume this week**, and **No rep-based exercise work this week**. Fresh recovery remains **All muscles fresh**. |
  | Workout Home — program widgets | `No active program. Create or activate one in My plan ...` and `No upcoming program day` were prose inside bespoke cards. | Shared empty cards explain the missing program/day and provide **Open My plan** or **Edit program**. |
  | Workout Home — body composition | `Add a body snapshot in Body to track weight and body-fat trends.` | **No body snapshot yet** — same reason plus **Add snapshot**. |
  | Body — Recovery and Strength tabs | Recovery metric said `No workouts yet — log a workout to start recovery tracking.`; zero strength score said `Log some weighted sets to build your score.` | Recovery says `No workout has been logged yet. Log one to start recovery tracking.`; zero score says **No strength score yet. Log weighted sets to build it.** Route loads use the shared message state. |
  | Body — Composition tab | `No snapshots yet`, `Not enough weight history yet.`, `Not enough body-fat history yet.`, and `No body snapshots yet. Add a snapshot above to start tracking.` | Standard empty cards: **Not enough weight history**, **Not enough body-fat history**, and **No body snapshots yet**, each explaining that another snapshot is needed and offering **Add snapshot**. |
  | Body — Progress photos tab | `No photos yet`, `Add two front photos to compare.`, and `No progress photos yet. Add a photo above to start tracking.` | Standard empty cards: **No front comparison yet** and **No progress photos yet**, with the reason and **Add photo** action. |
  | Body — muscle strength detail | Invalid route and trend used bare sentences: `Muscle not found`, `Loading...`, and `Not enough history in this range yet. Log more workouts to see a trend.` | Invalid route uses **Muscle not found** + **Open Body**; trend uses shared skeleton/message loading and **Not enough history for this trend** with the logging next step. |
  | Targets | Current zero-set targets were a valid derived view; `Recent weeks` rendered blank when history was empty. | Valid zero-set target view remains; empty recent history now says **No target history yet** — complete working sets, with **Start a workout**. |
  | Log | `No completed workouts yet. Start a workout or add a past workout to build your history.` | **No completed workouts yet** — `History stays empty until a workout is completed.` + **Add past workout**. |
  | My plan | Sentence-only states for `No structured programs yet`, `No saved gym profiles yet`, `No saved workouts available`, empty program days, and empty program-day exercises; mixed loading sentences. | Shared empty cards explain each missing plan object; predictable saved-workout/day loads use skeletons, and each state points to the adjacent create/add control. |
  | Exercise library | `No exercises match your search. Adjust the search or filters to find an exercise.` | **No exercises match these filters** — `Try a different search or clear the filters...` + **Clear search and filters**. |
  | Exercise detail | Missing exercise route used a bare `Exercise not found` sentence; missing equipment is a content field, not an empty screen. | **Exercise not found** — the record is unavailable + **Open exercise library**. |
  | Exercise history | `Loading...` and `No history yet for this exercise. Log it in a workout to start building history.` | Shared message loading; **No history for this exercise yet** — log it in a workout + **Open Workout**. |
  | Active workout | `Loading...`; the no-set finish/discard confirmations intentionally explain the consequence of acting on an empty workout. | Shared **Loading active workout** message; confirmation copy retained because it is a destructive-action guard, not a collection empty state. |
  | Workout detail / report | Invalid route said `Workout not found.`; empty report sections used sentence-only PR/target/recovery fallbacks. | Invalid route uses **Workout not found** with **Open history**; report sections use shared empty cards such as **No new personal records**, **No weekly target data yet**, and **No dominant recovery impact**. |
  | Settings | No empty state; local-storage, backup, install, and data-management controls are available on first run. | Unchanged. |

  The recovery hook still expects the engine to return the canonical muscle list and the widget
  keeps `undefined`/empty results in its loading branch; that contract was not papered over here.
  A fresh no-history result with the expected list renders one honest `All muscles fresh` summary,
  never the same muscle twice. If an empty array appears in a live build, it remains an engine/data
  investigation rather than a view-level workaround.
  Verification: required `npm --prefix app run test -- --run` (**956/956 across 116 files**),
  `npm --prefix app run lint`, and production `npm --prefix app run build` including
  `check:public-build` all pass.

- **A11y — raised secondary text tokens to meet AA contrast (2026-08-14):** changed the shared
  `muted-deep` token from `#8A7E76` to the smallest practical warm-neutral lift that clears 4.5:1
  on every observed background, `#A2968E`. The four named surfaces alone would clear with
  `#978C84`, but the live sweep also found `muted-deep` on opaque `bg-focus` and on `bg-ink/5`
  chips; those would remain at 4.00:1 and 4.38:1 respectively. `#A2968E` gives those actual
  uses 4.56:1 and 4.98:1, with enough rounding margin to avoid shipping a threshold-edge token.
  The hierarchy remains intact: `muted-deep` is still darker than `muted` (`#B8ADA4`), with a
  **1.31:1** token-to-token contrast after the change. The four-surface before/after ratios use
  the WCAG 2.x relative-luminance formula:

  | token / state | value | `bg-base` | `bg-base-deep` | `bg-surface` | `bg-surface-2` |
  |---|---|---:|---:|---:|---:|
  | `muted` before/after | `#B8ADA4` | 8.17:1 | 8.54:1 | 7.44:1 | 6.78:1 |
  | `muted-deep` before | `#8A7E76` | 4.56:1 | 4.76:1 | **4.15:1 FAIL** | **3.78:1 FAIL** |
  | `muted-deep` after | `#A2968E` | 6.24:1 | 6.51:1 | 5.68:1 | 5.17:1 |

  Additional observed backgrounds also pass after the change: `bg-focus` (`#2F3037`) is
  **4.56:1**, and `bg-ink/5` composited over `bg-surface` is **4.98:1**.

  The `↑↓` strength-trend glyph was re-measured in the running app rather than against its
  translucent CSS declaration: `bg-ink/5` (`rgba(242,237,232,0.05)`) over its `bg-surface`
  card composites to approximately `rgb(45.35, 41.30, 38.20)`. `muted` on that true backdrop is
  **6.53:1**, so the earlier approximate **1.89:1** result is dismissed as a non-composited
  measurement. A post-change Chromium sweep across `/`, `/body`, `/targets`, `/log`, `/plan`,
  `/library`, and `/settings` found a minimum rendered `muted-deep` ratio of **4.56:1** (the
  `bg-focus` copy on `/plan`); the 36 visible `muted` nodes on `/` had a minimum of **6.53:1**.
  The `↑↓` glyph's true composited backdrop remains `rgb(45.35, 41.30, 38.20)`, and its
  `muted` foreground remains **6.53:1**.
  Verification: required `npm --prefix app run test -- --run` (**952/952 across 114 files**),
  `npm --prefix app run lint`, production `npm --prefix app run build` including
  `check:public-build`, and the live rendered contrast sweep all passed.

- **Evidence — reconcile weekly volume targets with achievable frequency (2026-08-14):** reviewed
  the generator's actual split expansion, direct muscle candidates, 1–14 supported
  `workoutsPerWeek` values, and the Targets calculation. No evidence-based volume target or
  per-session-cap tuning was made. The existing `maxSetsPerMuscle: 9` is a hard ceiling, so this
  review treats `frequency × 9` as a reachability upper bound—not as a recommendation to
  concentrate a week's work into one session.

  The direct candidate sets in `generator.ts` are: Push = ids 1/2/3 (Chest/Shoulders/Triceps),
  Pull = ids 4/7/6/8/5 (Upper Back/Biceps/Traps/Forearms/Lower Back), Legs/Lower = ids 9–14
  (Quadriceps/Hamstrings/Glutes/Calves/Hips-Adductors/Abdominals), Upper = ids 1/2/3/4/7/6/8,
  and Full = ids 1/2/4/7/9/10/11/14. Therefore Full Body currently omits direct candidates
  for Triceps, Lower Back, Traps, Forearms, Calves, and Hips/Adductors; Upper/Lower omits
  Lower Back. Secondary exercise involvement can still give those omitted groups target credit,
  so the matrix below is the split's explicit programming frequency, not a claim that secondary
  credit is zero.

  Frequency matrix (each cell is `count/week`; `F/O` = Full Body listed/omitted muscle ids,
  `U/L/5` = Upper ids / Lower ids / Lower Back id 5, and `P/Pu/L` = Push / Pull / Legs):

  | Workouts/week | Full Body `F/O` | Upper/Lower `U/L/5` | Push/Pull/Legs `P/Pu/L` |
  |---:|---:|---:|---:|
  | 1 | 1 / 0 | 1 / 0 / 0 | 1 / 0 / 0 |
  | 2 | 2 / 0 | 1 / 1 / 0 | 1 / 1 / 0 |
  | 3 | 3 / 0 | 2 / 1 / 0 | 1 / 1 / 1 |
  | 4 | 4 / 0 | 2 / 2 / 0 | 2 / 1 / 1 |
  | 5 | 5 / 0 | 3 / 2 / 0 | 2 / 2 / 1 |
  | 6 | 6 / 0 | 3 / 3 / 0 | 2 / 2 / 2 |
  | 7 | 7 / 0 | 4 / 3 / 0 | 3 / 2 / 2 |
  | 8 | 8 / 0 | 4 / 4 / 0 | 3 / 3 / 2 |
  | 9 | 9 / 0 | 5 / 4 / 0 | 3 / 3 / 3 |
  | 10 | 10 / 0 | 5 / 5 / 0 | 4 / 3 / 3 |
  | 11 | 11 / 0 | 6 / 5 / 0 | 4 / 4 / 3 |
  | 12 | 12 / 0 | 6 / 6 / 0 | 4 / 4 / 4 |
  | 13 | 13 / 0 | 7 / 6 / 0 | 5 / 4 / 4 |
  | 14 | 14 / 0 | 7 / 7 / 0 | 5 / 5 / 4 |

  For the current `build_muscle` goal, rounded targets are: 17 sets for Chest/Upper Back/
  Quadriceps; 14 for Shoulders/Hamstrings; 12 for Triceps/Biceps/Glutes/Calves/Abdominals;
  10 for Lower Back/Traps/Hips-Adductors; and 7 for Forearms. With the 9-set cap, each
  target of 10–17 requires at least two direct sessions: `1 × 9 = 9 < target`, while
  `2 × 9 = 18 >= target`; Forearms' 7-set target is cap-reachable in one session because
  `1 × 9 = 9 >= 7`. Applying that arithmetic to every matrix row: Full Body's listed groups
  are cap-unreachable at 1 workout/week and cap-reachable from 2 onward; Upper/Lower's
  upper group is cap-unreachable at 1 and lower at 1–2, with both cap-reachable from 4 onward;
  Push/Pull/Legs has all three groups cap-unreachable at 3 days, Push/Pull cap-reachable by
  5 days, and all three cap-reachable from 6 days. A zero-frequency group cannot receive
  direct allocation in the split; any credit is secondary-only. These are ceilings: Stage 2's
  default 45-minute intermediate budget is `floor(45 × 60 × 0.8 / (40 + 90)) = 16` total
  working sets before allocation, so actual generated volume can be lower (for example,
  a fresh 3-muscle Push day proportionally allocates `round(16 / 3) = 5` sets to each).

  Before this change, neither `targets.ts` nor the generated-workout explanation reported this
  mismatch; the Targets calculations continued to show the evidence-based target indefinitely.
  The new pure `weeklyMuscleFrequencyForSplit` and `maxWeeklySetsForFrequency` helpers make the
  arithmetic testable. Normal split-generated workouts now add a visible “Weekly target warning”
  with exact `frequency × 9` versus target arithmetic for cap-limited muscles, plus a separate
  “Split coverage warning” for groups not directly scheduled. These reasons are shown in the
  existing Active Workout and Workout Detail “Why this workout?” surfaces. Explicit Pick Muscles
  sessions are excluded because their selected muscles intentionally bypass the split schedule.
  The regression was written first and failed on the unchanged implementation (72 passing,
  1 failing); the required gate now passes at 75/75 across 4 test files. No config, target
  numbers, schema, backup, or logged-set contract changed.

- **A11y — reduced-motion support and rest-timer finding (2026-08-14):** added a single
  `@media (prefers-reduced-motion: reduce)` block to `app/src/index.css` that removes the
  indefinite `animate-pulse` animation and reduces transition/animation duration while preserving
  the existing color, status, and loading surfaces. Inspection confirmed that rest completion is
  already announced to assistive technology: `app/src/features/workout/RestTimer.tsx:164-171`
  uses a `role="status"` live region whose transition text changes from **Resting** / **Rest
  paused** to **Rest complete.**; the countdown value at `:209-211` is outside that live region,
  so per-second ticks are not announced. No timer code or test change was needed. The required
  `npm --prefix app run test -- --run` gate passed with 949/949 tests across 114 files. Runtime
  verification used temporary Playwright Chromium against the local Vite app with
  `page.emulateMedia({ reducedMotion: 'reduce' })`: the browser matched the media query, computed
  `.animate-pulse` to `animation-name: none`, and reduced the transition to `1e-05s`; switching to
  `no-preference` restored `pulse 2s infinite` and the normal `0.15s` transition.

- **Evidence — review proximity-to-failure targets (2026-08-14):** Question 3 found a real
  progression defect. Before this change, `ProgressionConfig.highRirThreshold` was `3`
  (`app/src/engines/progression.ts:16-26`), and `recommendProgression` averaged logged RIR,
  marked `avgRir >= 3` as `aggressive`, then passed that flag through the top-of-range and
  weight-first branches (`app/src/engines/progression.ts:360-379` before this change) to a 5%
  load increase (`:217-243` before this change). Thus three sets at 12 reps with RIR 4 could
  earn `increase_weight` to 105 kg. That rewards an effort report showing work too far from
  failure, precisely where the widened 8–15 hypertrophy band needs an effort guard.
  The new regression was written first and failed against the unchanged code (19 passed, 1
  failed); the fixed focused gate is 20/20.

  1. **Threshold and experience:** a single global threshold is not defensible as a
  personalized accuracy model. The progression prescription has no `targetRir` field
  (`app/src/engines/progression.ts:28-33`); this engine is reacting to logged RIR, not applying
  the separate template/UI target. The progression input contains performance RIR but no
  `experience` (`app/src/engines/progression.ts:35-56`), while the plan does know beginner,
  intermediate, and advanced experience (`app/src/types.ts:351-392`); the current generator
  and template callers do not pass that context into this pure function
  (`app/src/engines/generator.ts:1100-1108`, `app/src/db/operations.ts:2304-2321`). The evidence
  supports caution rather than a confident per-level numeric table: Steele et al. found that
  lifters generally underpredicted reps to failure, with accuracy tending to improve with
  experience ([Steele et al., 2017](https://pubmed.ncbi.nlm.nih.gov/29204323/)), while a later
  machine-based single-joint study found no significant experience effect and better accuracy
  closer to failure ([Refalo et al., 2023](https://pubmed.ncbi.nlm.nih.gov/37036795/)). This
  change therefore keeps `3` as a documented, shared safety ceiling—not as a claim that RIR
  accuracy is identical across training ages—and records experience-aware thresholds as a
  future contract change rather than inventing unsupported constants.

  2. **Compound versus isolation:** yes, the current model treats them the same. The pure
  input has no exercise mechanic field (`app/src/engines/progression.ts:50-56`), and the
  callers pass only prescription, performance, mode, and loading. That is a known limitation,
  not evidence that failure has equal fatigue cost: a full-squat failure protocol produced
  greater velocity loss, peripheral fatigue, and muscle-damage markers than a non-failure
  protocol ([González-Hernández et al., 2021](https://pubmed.ncbi.nlm.nih.gov/33306589/)), and
  a multijoint session produced more creatine-kinase elevation than a single-joint session
  ([Barbosa et al., 2024](https://pubmed.ncbi.nlm.nih.gov/38662882/)). The shared high-RIR
  hold is conservative for both; a future context-aware change should be stricter for
  compounds and allow carefully scoped last-set isolation failure.

  3. **High-RIR load increase:** yes, before the fix; it was the defect described above. It is
  now no: any working set with `rir >= highRirThreshold` is detected using the maximum reported
  RIR and returns `hold` before either progression branch
  (`app/src/engines/progression.ts:348-375`). The larger increase configuration and code path
  were removed (`app/src/engines/progression.ts:9-25`, `:197-233`); earned load increases now
  use only the standard step. The new tests at `app/src/engines/progression.test.ts:149-171`
  cover both a top-of-range set and a below-top set, and the updated contract is recorded in
  `Progression-Rules-Spec.md:57-70`.

  Evidence weighed: proximity-to-failure is relevant to hypertrophy but momentary failure is
  not required and the optimal distance remains uncertain ([Refalo et al., systematic review
  and meta-analysis](https://pubmed.ncbi.nlm.nih.gov/36334240/)); failure can increase fatigue
  and impair subsequent performance, so the app should not make high-RIR or failure behavior
  more aggressive. This review changes only the verified high-RIR defect; it does not claim
  unsupported experience- or mechanic-specific precision.

- **UI copy audit — one consistent voice (2026-08-14):** read every screen under
  `app/src/features/` and every shared surface under `app/src/ui/`. The derived guide is:
  short, plain, sentence-case labels, buttons, and descriptions; no marketing language or
  exclamation marks; an em dash (`—`) for an absent value; and a middle dot (`·`) for compact
  metadata separators. Form labels spell out units (`seconds`, `minutes`, `meters`, `kilograms`,
  `pounds`, `centimeters`, and `percent`). Dense data rows may use the consistent compact forms
  `s`, `m`, `min`, `kg`, `lb`, `cm`, `%`, and `kcal` when space genuinely requires them. Every
  number in prose is paired with its meaning, and empty states explain the next useful action.
  The glossary is: **workout** = an active, paused, completed, saved, generated, or on-demand
  training event; **program day** = a scheduled program/template slot; **training day** = a
  day selected in the general schedule; **exercise**, **set**, **program**, and **template** keep
  their literal meanings. User-facing UI avoids using “session” for a workout. Implementation and
  data-contract names such as `sessionDurationMin` and `nextSessionHints`, plus CSV/JSON backup
  fields and engine/report output strings, were not renamed or changed.

  Changed feature screens: `Body`, `MuscleStrengthDetail`, `ExerciseHistory`, `Log`,
  `WorkoutDetail`, `WorkoutReportSections`, `Library`, `ExerciseDetail`, `CustomExerciseForm`,
  `ExerciseFeedbackControl`, `Onboarding`, `PlanScreen`, `Settings`, `Targets`, `ActiveWorkout`,
  `ActivityLogCard`, `ExerciseLogCard`, `GuidedExerciseLogCard`, `PlateBreakdown`,
  `PreviousPerformance`, `RestTimer`, and `WorkoutHome`. Read and found correct: `BodyMap`,
  `Calendar`, and `WarmupVisibilityToggle`.

  Changed shared UI: `TemplatePrescriptionForm`, `TrendChart`, `BodyCompositionWidget`,
  `NextWorkoutWidget`, `OnDemandWorkoutSection`, `ProgramAdherenceWidget`,
  `ProgramCycleComparisonWidget`, `RecentPRsWidget`, `RecoveryStatusWidget`,
  `StrengthTrendWidget`, `TopExercisesWidget`, `VolumeMixWidget`, `WeeklyTargetWidget`, and
  `MaxEffortPromptWidget`. Read and found correct: `AppErrorBoundary`, `Button`, `ErrorToast`,
  `ExerciseImage`, `Layout`, `MuscleTags`, `Sparkline`, `errors`, `hooks`, `icons`, `index`,
  `pwaInstall`, `serviceWorker`, `storagePersistence`, and `widgets/index`.
  Verification: required `npm --prefix app run test -- --run` passed (948/948 across 114 files),
  `npm --prefix app run build` passed, and `git diff --check` passed.

- **Evidence review — rest-period defaults (2026-08-14):** reviewed the generator's
  experience × movement rest profile against [Schoenfeld et al. 2016](https://pubmed.ncbi.nlm.nih.gov/26605807/),
  [Grgic et al. 2017 hypertrophy review](https://pubmed.ncbi.nlm.nih.gov/28641044/),
  [Grgic et al. 2018 strength review](https://pubmed.ncbi.nlm.nih.gov/28933024/), and the
  newer [Singer et al. 2024 Bayesian systematic review/meta-analysis](https://pubmed.ncbi.nlm.nih.gov/39205815/).
  (The Grgic paper specifically about hypertrophy is the 2017 review; the 2018 paper is the
  related strength review.) The code computes `round((base × movement multiplier) / 15) × 15`,
  so the verified full matrix is:

  | Experience | Compound (×1.25) | Isolation (×0.75) | Other (×1.0) |
  |---|---:|---:|---:|
  | Beginner (base 75s) | 93.75 → **90s** | 56.25 → **60s** | **75s** |
  | Intermediate (base 90s) | 112.5 → **120s** | 67.5 → **75s** | **90s** |
  | Advanced (base 120s) | **150s** | **90s** | **120s** |

  **Conclusion: no behavior change.** Schoenfeld's small trained-lifter trial found 3 minutes
  better than 1 minute for strength and some hypertrophy outcomes, supporting longer rest when
  multi-joint performance is the priority. Grgic's hypertrophy review found both ≤60s and >60s
  useful, with only a possible longer-rest advantage in trained participants and too few similar
  studies for a firm cutoff. The 2018 strength review supports >2 minutes for maximizing strength
  in resistance-trained people but says 60–120s is sufficient for untrained people. The 2024
  Bayesian review found a small benefit for >60s versus shorter rest, but no appreciable
  hypertrophy difference above 90s, substantial uncertainty/heterogeneity, and insufficient
  trained-participant data for a stronger experience-specific rule.

  Therefore 90s for beginner compounds is defensible: it is below the commonly cited 2-minute
  heuristic, but above 60s and within the review's 60–120s untrained range. The technique-under-
  fatigue concern is real, so this is a default rather than a universal optimum; the app already
  permits an exercise-specific rest preference. Beginner isolation at 60s is the time-efficient
  boundary for a lower-systemic-demand movement. The evidence suggests that >60s may have a small
  average benefit, but does not establish a movement- or experience-specific minimum that would
  justify changing only this cell. The existing profile still ascends with experience and with
  compound-ness: 90/120/150s for compounds and 60/75/90s for isolations.

  The new 8–15 hypertrophy band exposes a legitimate future personalization gap: higher-rep,
  near-failure sets can need more recovery, but the reviewed meta-analysis did not establish a
  validated rep-specific rest multiplier and did not find a meaningful failure-endpoint
  interaction. Adding a static rep adjustment now would therefore create false precision; effort,
  load, and readiness are better candidates for a future autoregulated rest surface. No change was
  made to `generator.ts`, `generator.test.ts`, `Workout-Generator-Spec.md`, the multiplier
  structure, or the 15-second granularity. Required focused tests remain the gate for this review.

- **UI refactor — shared Button primitive (2026-08-14):** added and exported `Button` with
  `primary`/`secondary`/`ghost`/`danger` variants, `sm`/`md` sizes, ref forwarding, native button
  props, default `type="button"`, merged `className`, shared radius/focus/disabled treatment, and
  a primitive-owned 44px default/coarse-pointer touch target. Fully migrated `app/src/ui/widgets/`
  (the buttons in `OnDemandWorkoutSection.tsx` and `NextWorkoutWidget.tsx`); the circular start
  action keeps its existing shape through a documented one-off class override. Follow-up directories
  still containing raw buttons are `app/src/ui/` (root files outside widgets),
  `app/src/features/body/`, `app/src/features/history/`, `app/src/features/library/`,
  `app/src/features/onboarding/`, `app/src/features/plan/`, `app/src/features/settings/`, and
  `app/src/features/workout/`. Desktop widget sizing/classes remain unchanged; compact buttons own
  the coarse-pointer floor and the global rule remains a legacy safety net. Verification: required
  `npm --prefix app run test -- --run` (948/948 across 114 files), focused Button/widget tests
  (52/52), `npm --prefix app run lint`, production build with `check:public-build`, and a live Vite
  smoke check serving `/` plus the migrated widget module.

- **A11y — keyboard focus now has a visible affordance (2026-08-14):** added one global
  `:focus-visible` rule in `app/src/index.css` for native controls, links, role buttons, and
  disclosure summaries. It uses a 2px `#F2EDE8` outline at 3px offset plus a 5px `#15110F`
  keyline; outlines and shadows do not change layout dimensions, and pointer focus does not match
  the rule. Existing `focus:` border treatments were left in place where they provide field editing
  feedback; the global keyboard affordance is additive.
  Browser verification at 375x812 in Chromium tabbed every visible enabled control on `/` (31/31),
  `/plan` (234/234), and `/settings` (21/21): every focused control matched `:focus-visible` and
  computed to a solid 2px outline with a 3px offset. Accent-filled buttons (including Generate
  Workout) showed the same outline plus the dark keyline; a mouse click on the header button left
  `:focus-visible` false with `outline: 0px` / `none` and no focus box-shadow. Each route measured
  375px document and body widths, with no horizontal overflow.
  WCAG 1.4.11 contrast measurements: the light outline is **15.45:1** against `bg-base`,
  **14.06:1** against `bg-surface`, and **12.82:1** against `bg-surface-2`; the dark keyline is
  **8.64:1** against `bg-accent`. The minimum high-contrast edge is therefore 8.64:1, above 3:1.
  Verification: required `npm --prefix app run test -- --run` (940/940), production build with
  `check:public-build`, and browser route checks passed.

- **P4 — Workout detail empty-report coverage (2026-08-14):** added focused UI coverage for a
  missing workout id, a completed workout with no logged sets and safe empty report sections, and
  report-generation/copy failures that preserve the basic detail view. Existing share, backup, and
  non-empty report-section cases remain separate; the tests use mocked report/data boundaries and
  never invoke browser downloads. Verification: focused WorkoutDetail suite (16/16),
  `npm --prefix app run lint`, full `npm --prefix app run test` (940/940 across 113 files),
  `npm --prefix app run build` including `check:public-build`, and `git diff --check` passed.

- **Aesthetics — touch tap targets now meet the 44px minimum (2026-08-14):** measured in the running
  app at 375px, **every one of the 21 interactive controls on the onboarding screen was under the
  44px Apple HIG / WCAG 2.5.5 minimum** — filter chips at 24px, and even the primary "Next" button
  at 36px. This is a phone app used mid-set, one-handed, with chalky hands.
  There is no shared Button primitive (sizing is inline Tailwind across ~105 call sites), so the
  floor is enforced once in `index.css` under `@media (pointer: coarse)` rather than by editing each
  site, which would drift again immediately. Gating on coarse pointers keeps the denser desktop
  layout exactly as designed. `min-height` was chosen over an expanded `::after` hit area because an
  invisible 44px overlay on every button would overlap neighbours in the app's tight chip rows and
  silently steal their taps.
  **Two things this pass got wrong before the live re-measure caught them, both worth remembering:**
    1. The first selector list enumerated `input[type='text']` and friends. An attribute selector
       only matches when the attribute is literally *present*, and much of the log grid renders bare
       `<input>` with the type implicit — so it missed every one of them. Now
       `input:not([type='hidden'])`.
    2. A bare element selector loses to a Tailwind utility class, so any control already carrying an
       explicit `min-h-*` **overrode the floor**. An inventory found only 12 such sites: the 8
       `min-h-9` and 1 `min-h-10` interactive controls moved to `min-h-11`, which is the 44px size
       `WorkoutHome.tsx` had already established — an existing convention, not a new one. The 2
       `min-h-4` sites are non-interactive `aria-live` status lines reserving a text row, and were
       correctly left alone.
  Verified live at 375px across all seven real routes (`/`, `/body`, `/targets`, `/log`, `/plan`,
  `/library`, `/settings`) plus the dense active-workout logging grid: 0 controls under 44px and no
  horizontal overflow anywhere; desktop re-checked at 1280px with no overflow.
  **No unit test accompanies this**: a CSS media query is not meaningfully assertable in jsdom, and
  per this project's own rule a green test that cannot go red is worse than none. The verification
  is the live measurement above.
  *(An earlier sweep in this pass mistakenly probed `/history`, which is not a route — it measured a
  404 page. The real history route is `/log`; the numbers above are from the corrected sweep.)*

- **Recovered — interrupted dispatcher work (2026-08-14):** task 375's `WorkoutHome.test.tsx` work
  was complete and green but left uncommitted when the dispatcher was interrupted; the next
  `clean_worktree` would have discarded it. Verified (16/16) and committed. Task 346 was also
  reconciled: it "failed" with *no new commit produced*, but only because its fix was already
  committed as `564eb90` on 2026-08-12 — it was a duplicate requeued during orphan recovery, and has
  been moved to `done/` rather than retried.

## 2026-08-13

- **P4 — Custom exercise form failure coverage (2026-08-13):** added isolated jsdom coverage for
  native required-name validation, cancel behavior, rejected saves through the shared error
  reporter and inline alert, and canonical-id retention during edits. Existing create, cardio,
  bodyweight, and edit-success cases remain focused without changing form validation or persistence.
  Verification: focused form suite (7/7), `npm --prefix app run lint`, full `npm --prefix app run test`
  (936/936 across 113 files), `npm --prefix app run build` including `check:public-build`, and
  `git diff --check` passed.

- **P4 — Library empty and filter-state coverage (2026-08-13):** added focused jsdom coverage for
  unresolved custom-content queries, the accessible no-match search state and clear action, and
  combined equipment/category filtering with representative results. Existing alternate-name
  search coverage remains in place; content, live-query, and image URL dependencies are mocked so
  the suite performs no real database or network work. Verification: `npm --prefix app run lint`,
  full `npm --prefix app run test` (933/933 across 113 files), `npm --prefix app run build`
  including `check:public-build`, and `git diff --check` passed.

- **P4 — Layout navigation coverage (2026-08-13):** added focused jsdom coverage for the Library
  and Settings route labels, destinations, active styling, and inactive bottom-tab state. The
  active-workout return link is also checked for its accessible label, root destination, and
  preserved non-active styling before navigation. Verification: required `lint`, full `test`,
  `build`, and `git diff --check` gates passed.

- **P4 — App bootstrap state coverage (2026-08-13):** added isolated jsdom tests for the shell
  loading fallback, incomplete-onboarding branch, and completed-settings router branch. Dexie,
  live-query, lazy route components, and router plumbing are mocked; the captured loader callback
  also verifies legacy migration, custom-exercise hydration, and singleton settings lookup without
  opening IndexedDB or navigating browser history. Verification: `npm --prefix app run lint`, full
  `npm --prefix app run test` (928/928 across 113 files), `npm --prefix app run build` including
  `check:public-build`, and `git diff --check` passed.

- **P4 — Progression-base selection edge coverage (2026-08-13):** added deterministic pure tests for
  empty history, unavailable latest/current progression sources, fallback precedence and reason
  strings, and explicit inventory-over-increment versus increment fallback. No progression logic,
  config, deload, or bar-floor behavior changed. Verification: `npm --prefix app run lint`, full
  `npm --prefix app run test` (925/925 across 112 files), `npm --prefix app run build` including
  `check:public-build`, and `git diff --check` passed.

- **P4 — Local-day recovery capacity buckets (2026-08-13):** fixed capacity history to group load by
  the user's local calendar day through the shared `localDayKey` helper instead of UTC epoch-day
  division. Because `computeRecovery` currently receives only the workout-exercise → exercise
  mapping, the code documents the intentional approximation: separate workouts on one local day
  merge, while a workout spanning local midnight splits. Added clock-time regression coverage for
  the Mon/Tue 9am and 6pm/3pm cases plus the same-local-day behavior. The new regression failed
  before the implementation (2 failures); required recovery gate now passes (17/17).

- **Evidence — hypertrophy rep band widened to 8–15 (2026-08-13):** this is a deliberate
  *prescription change*, not a bug fix. `repRanges.build_muscle` moved from `[8, 12]` to `[8, 15]`
  in `generator.ts`, with `Workout-Generator-Spec.md` updated in the same change per the
  docs-and-code-together invariant. Rationale: the 8–12 "hypertrophy zone" is a legacy heuristic;
  current consensus is that hypertrophy is comparable across roughly 5–30 reps *provided sets are
  taken close to failure*, with weekly hard-set volume the dominant driver (Schoenfeld & Grgic
  low- vs high-load meta-analyses; Lopez et al. 2021; Refalo et al. 2023 on proximity to failure).
  The app already models effort directly via RIR in `progression.ts`, so the narrow band was doing
  work the effort model does better while shrinking the usable load range — which matters with
  coarse dumbbell jumps and limited plate sets. `strength: [4, 6]` is unchanged because strength
  genuinely is load-dependent.
  **`[6, 15]` was tried first and rejected on evidence from the app itself:** generated
  prescriptions all landed at the floor (compounds skew low), so hypertrophy days became
  indistinguishable from strength days. `[8, 15]` keeps the goals separable.
  Seven test assertions were updated, each with a written justification rather than a silent
  loosening — 4 in `generator.test.ts`, 3 in `operations.test.ts`. The `operations` cases pin the
  `increase_weight` branch by sitting at the top of the band, so their fixtures were moved 12 → 15
  to keep testing weight advancement instead of flipping the expectation to the reps branch. Two
  generator cases changed `blocked` → `add_reps`, which is a genuine improvement: a user already at
  their heaviest available load can now progress by reps instead of dead-ending.
  Gates: full suite 914/914 across 112 files, `lint` 0/0, `build` incl. `check:public-build`.

- **Polish — aesthetics and verbiage pass (2026-08-13):** `RecoveryStatusWidget` used to render the
  same muscle twice on a fresh install — presenting one muscle as simultaneously the most fatigued
  *and* the most recovered, which is the first thing a new user sees. It now shows a single honest
  summary ("All muscles fresh") unless the two ends of the spread genuinely differ; verified live in
  the running app. Typography: 8 bare hyphens in `Body.tsx` replaced with proper em dashes.
  Clarity: `Default rest (sec)` → `Default rest (seconds)` in Settings; `Library` result and photo
  copy rewritten so every number is labelled rather than left as a bare count.

## 2026-08-12

- **P4 — Barbell warm-up implement floor (2026-08-12):** warm-up ramp generation now reuses the
  shared `LoadingConstraints.barWeightKg` floor for barbell-loaded exercises. Rounded rungs are
  clamped to the bar and duplicate collapsed rungs are dropped; a working target at or below the
  bar receives no impossible lighter rung, while heavy lifts retain a non-empty ladder. Dumbbell
  warm-ups remain unchanged because they receive no bar floor. The regression sweep was written
  first and failed on the pre-fix implementation (1 failed / 58 passed); after the fix, the
  required `npm --prefix app run test -- generator.test.ts --run` gate passed (59/59).

- **P4 — Error-boundary recovery tests (2026-08-12):** extended `AppErrorBoundary` coverage for
  unknown thrown values and the reload action, suppressing expected React error output and using an
  isolated reload stub. Existing render-failure coverage remains intact. Verification: focused
  `AppErrorBoundary` suite (3/3), `npm --prefix app run lint`, full `npm --prefix app run test`
  (912/912 across 112 files), `npm --prefix app run build` including `check:public-build`, and
  `git diff --check` all passed.

- **P4 — Body metric trend boundary tests (2026-08-12):** extended pure trend-summary coverage for
  finite-value filtering of `NaN`/`Infinity` snapshots, deterministic id ordering for tied
  timestamps without input mutation, and point-limit normalization for zero, negative, fractional,
  and non-finite limits. Production behavior is unchanged. Verification: focused body metric trend
  suite (11/11), `npm --prefix app run lint`, full `npm --prefix app run test`,
  `npm --prefix app run build`, and `git diff --check` all passed.

- **P4 — Offline image cache failure-boundary tests (2026-08-12):** added focused
  coverage proving empty URL input is a zero-count no-op and CacheStorage `open`
  rejection returns the documented unsupported result without fetching or
  throwing. Existing successful partial-cache and cleanup behavior remains
  covered. Verification: focused offline-image suite (7/7), `npm --prefix app run
  lint`, full `npm --prefix app run test` (902/902 across 112 files),
  `npm --prefix app run build` including `check:public-build`, and `git diff
  --check` all passed.

- **P4 — Analytics scope relationship boundary tests (2026-08-12):** extended pure selector
  coverage for orphaned sets and slots, complete rows from unrelated programs, repeated parent
  references, and source-array immutability. Existing `undefined` all-workouts and `null`
  empty-active-scope semantics remain covered; selector behavior is unchanged. Verification:
  focused analytics-scope suite (6/6), `npm --prefix app run lint`, full
  `npm --prefix app run test` (900/900 across 112 files), `npm --prefix app run build` including
  `check:public-build`, and `git diff --check` all passed.

- **P4 — Activity helper boundary test coverage (2026-08-12):** added deterministic unit cases
  for explicit stretching/cardio routing without a generated duration target, rejection of
  negative and non-finite input, and flooring around the configured 24-hour cap. No runtime
  tunables changed. Verification: focused activity suite (6/6), `npm --prefix app run lint`,
  full `npm --prefix app run test`, `npm --prefix app run build`, and `git diff --check` all
  passed.

- **P4 — Dependency-free Sparkline rendering coverage (2026-08-12):** added focused jsdom SVG
  coverage for empty and one-point series, normal-series polylines with terminal markers,
  finite constant-value coordinates, and configured dimensions/colors. Verification: focused
  Sparkline suite (4/4), `npm --prefix app run lint`, full `npm --prefix app run test` (894/894
  across 112 files), `npm --prefix app run build` including `check:public-build`, and
  `git diff --check` all passed.

- **P4 — Test canonical muscle tag rendering (2026-08-12):** added a focused jsdom component
  test that uses ids from `MUSCLE_GROUPS` to prove primary and secondary links render canonical
  labels in source order with visible text and distinct role classes, rejecting raw numeric ids.
  Verification: focused MuscleTags suite (1/1), `npm --prefix app run lint`, full
  `npm --prefix app run test` (890/890 across 111 files), `npm --prefix app run build` including
  `check:public-build`, and `git diff --check` all passed.

- **P4 — Exercise image fallback test coverage (2026-08-12):** added jsdom Testing Library
  coverage for the missing-path placeholder, lazy bundled-image attributes, and replacement by
  the accessible placeholder after a runtime image error. The tests mock only the content URL
  helper, so they load no real image assets and make no network calls.
  Verification: focused ExerciseImage suite (3/3), `npm --prefix app run lint`, full
  `npm --prefix app run test` (889/889 across 110 files), `npm --prefix app run build` including
  `check:public-build`, and `git diff --check` all passed.

- **P4 — Test app-wide error surface helpers (2026-08-12):** added compact deterministic unit
  coverage for `reportError`, `subscribeError`, and `surface`, including Error/non-Error formatting,
  optional context, listener removal, rejected-promise reporting, and non-rethrowing resolution.
  Tests clean up every listener and restore console spies; no production behavior changed.
  Verification: focused error-surface suite (3/3), `npm --prefix app run lint`, full
  `npm --prefix app run test` (886/886 across 109 files), `npm --prefix app run build` including
  `check:public-build`, and `git diff --check` all passed.

- **P4 — Curated exercise alias invariants (2026-08-12):** added focused read-only Vitest
  coverage for the hand-curated import alias map. The tests require every key to be non-empty,
  lowercase, trimmed, and normalizable; verify every target id exists in bundled exercise content;
  and lock representative high-confidence alias resolutions without changing lookup behavior.
  Verification: `npm --prefix app run lint`, full `npm --prefix app run test`,
  `npm --prefix app run build` including `check:public-build`, and `git diff --check` all passed.

- **P4 — Equipment backfill invariants (2026-08-12):** added focused read-only Vitest coverage for
  the curated equipment backfill map. The tests assert all 77 mapped ids exist in the 875-row
  bundled source, each source equipment value is missing, every mapped value is non-empty and in
  both the source and normalized equipment vocabularies, and representative body-only mappings
  remain stable. Verification: focused equipment-backfill suite (3/3), `npm --prefix app run lint`,
  full `npm --prefix app run test` (880/880 across 107 files), `npm --prefix app run build` including
  `check:public-build`, and `git diff --check` all passed.

- **P4 — Legacy JSON backup optional-array regression (2026-08-12):** added a focused v1 backup
  case showing omitted optional source arrays normalize to documented empty defaults without
  mutating the fixture or breaking workout → exercise → set parent links. Verification: focused
  legacy-backup case (1/1), `npm --prefix app run lint`, full `npm --prefix app run test` (877/877
  across 106 files), `npm --prefix app run build` including `check:public-build`, and
  `git diff --check` all passed.

- **P4 — Weekly target widget state and finite-percentage coverage (2026-08-12):** added
  component regression coverage for unresolved loading, all-workouts and active-program scope
  labels, completion summaries, canonical muscle names, representative top/attention rows, and
  zero-target rows. Added the smallest widget-local zero-target percentage guard so ranking and
  indicator classes stay finite without changing target calculations or ranking rules.
  Verification: focused WeeklyTargetWidget suite (4/4), `npm --prefix app run lint`, full
  `npm --prefix app run test` (876/876 across 106 files), `npm --prefix app run build` including
  `check:public-build`, and `git diff --check` all passed.

- **P4 — Recovery status widget muscle labels (2026-08-12):** added component regression coverage
  for unresolved/empty loading, overall recovery, most-fatigued and most-recovered summaries,
  threshold colors, and all seven visible canonical chart labels. Corrected the invalid negative
  `substring` bound that made valid chart labels fall back to raw numeric muscle ids; recovery math
  and the 14-group taxonomy are unchanged. Verification: focused RecoveryStatusWidget suite (3/3),
  `npm --prefix app run lint`, full `npm --prefix app run test`, `npm --prefix app run build`, and
  `git diff --check` all passed.

- **P4 — Trend chart state regression coverage (2026-08-12):** added focused jsdom coverage for
  unresolved loading, one-point insufficient history, mocked chart rendering, exact Current /
  Average / Personal record calculations, custom value formatting, selected timeframe styling,
  and all four timeframe callback values. Verification: focused TrendChart suite (4/4),
  `npm --prefix app run lint`, full `npm --prefix app run test`, `npm --prefix app run build`,
  and `git diff --check` all passed.

- **P4 — Barbell progression floor (2026-08-12):** threaded the configured bar weight into
  progression constraints for barbell and E-Z-bar exercises, filtered impossible below-bar
  inventory entries, and blocks downward increment rounding when it would prescribe less than
  the physical bar. Scheduled deloads now keep the existing no-lighter-load explanation at the
  floor while still rounding satisfiable deloads normally; dumbbell and other non-barbell loads
  remain unchanged. Added a randomized floor sweep, explicit-inventory coverage, normal-deload,
  non-barbell, and generator-threading regressions. Verification: focused progression/generator
  gate (69/69), full `npm --prefix app run test -- --run` (865/865 across 103 files),
  `npm --prefix app run lint`, production build plus `check:public-build`, and `git diff --check`
  all passed. The build retains the known large-chunk warning.

- **P4 — Generator block-sized backfill and near-duplicate suppression (2026-08-12):** fixed
  Stage 4 selection so remaining working-set budget deepens already-selected exercise blocks
  before opening new exercises, with configurable `minSetsPerNewExercise` and deterministic
  movement-family deduplication. The balanced real-dataset push plan now still fills its 16-set
  Stage 2 budget, preserves direct chest/shoulder/triceps work, avoids scattered singleton
  filler, and keeps barbell horizontal-press variants to the configured cap; higher-variety
  plans can relax the movement-family guard, while constrained pools retain an eligible fallback.
  Circuit grouping now occurs before warm-up attachment so grouped rows remain outside warm-up
  prescriptions. Added real-dataset regressions for budget/block sizing and movement signatures.
  Verification: `npm --prefix app run test -- generator.test.ts --run` (56/56), full
  `npm --prefix app run test -- --run` (859/859 across 103 files), `npm --prefix app run lint`,
  production build plus `check:public-build`, and `git diff --check` all passed. The build retains
  the known large-chunk warning.

## 2026-08-09

- **Dispatcher — live per-account Codex quota telemetry:** added a read-only app-server status refresher that caches primary/secondary rate-limit windows, remaining percentages, plan, and reset times per account; the Admin tab refreshes the cache every five minutes and marks failed reads stale. The dispatcher now uses the configured native Linux Codex binary so each WSL `CODEX_HOME` remains isolated instead of silently falling back to the Windows default profile. Verified against both account homes without starting a model turn; account A reported 3% used in a 7-day window and account B reported 100% used in a 30-day window. Queue state was left unchanged.

## Completed
- **P4 — Error toast lifecycle regression coverage (2026-08-11):** added jsdom Testing Library
  coverage for the initially hidden toast, contextual errors surfaced through `reportError`,
  accessible alert rendering, dismiss-button removal, six-second automatic expiry, and no
  visible surfacing after unmount. Console output from `reportError` is mocked and fake timers
  are restored after each test. Verification: focused ErrorToast test, `npm --prefix app run lint`,
  `npm --prefix app run test`, `npm --prefix app run build`, and `git diff --check` all passed.
- **Design/code sync — isolate remaining schema/persistence wording drift (2026-08-08):**
  re-audited the clean primary against `Data-Model.md`, `Dataset-Profile.md`, the three engine
  specs, local-first scope, and the logged-set invariant. Runtime schema, kg-internal units,
  canonical 14-group taxonomy, recovery/generator/strength calculations, out-of-scope boundaries,
  and rebuildable derived paths match the implementation. Two design-only mismatches remain for
  confirmation: `Data-Model.md` lists display `units` under `PlanConfig` even though the source
  record is `Settings`, and `Strength-Scoring-Spec.md`/the TDD summary describe persisted
  `StrengthScore` time-series and `ExerciseSet.is_pr` flags while the shipped app derives those
  views from logged sets on demand. Proposed reconciliation is documentation-only; no runtime
  schema or persistence change was applied. The primary remains clean and consolidated while this
  design decision is pending.
- **Design/code sync — use normalized muscle-link weights in generator credit (2026-08-08):**
  reviewed the current schema, canonical taxonomy, recovery/generator/strength boundaries,
  local-first scope, and logged-set source-of-truth invariant against their companion specs. The
  primary implementation matched those contracts except for one generator compound-credit path
  that hard-coded secondary credit at `0.5`; it now consumes the normalized
  `ExerciseMuscle.weight`, keeping the generator aligned with the same source content used by
  recovery, targets, and strength. Updated the regression helper to derive credit from the link
  weight. The sync also identified a design-layer decision still pending: `Strength-Scoring-Spec.md`
  and the Technical Design summary describe persisted strength time-series/PR flags, while the
  current implementation intentionally derives those views from logged sets on demand. No design
  edit was applied without confirmation. Verification: focused generator suite (52/52) passed;
  full gates and the final primary commit follow.
- **P4 — Reject dangling custom metadata links on full backup restore (2026-08-08):** closed a
  restore-integrity gap found during primary review. Full-backup validation now rejects missing
  `custom_*` references in PlanConfig focus lifts, PlanConfig machine-station mappings, Program
  focus intent, and saved GymProfile machine-station mappings, in addition to the existing
  workout, template, feedback, and cycle links. Unknown non-custom exercise IDs remain preserved
  for legacy source-history compatibility. Generalized the shared custom-reference validator,
  added parameterized backup regressions, and documented the boundary in `Custom-Exercise-Spec.md`.
  Verification: focused operations suite (143/143), full `npm --prefix app run test -- --run`
  (852/852 across 102 files), lint, production build including `check:public-build`, and
  `git diff --check` passed. The build retains the known large generated-chunk warning.
- **P4 — Refresh mounted plan selectors after custom-library changes (2026-08-08):** closed a
  live-content invalidation gap in the Plan surface. Focus-lift, machine-station, and program-day
  selectors already read the hydrated synchronous exercise view, but the mounted screen did not
  subscribe to the `customExercises` source table; a custom row restored or edited in another live
  surface could therefore wait until navigation before appearing. Plan now keeps that table as a
  reactive invalidation signal without creating a second content source or changing any plan,
  program, workout, or logged-set records. Added a PlanScreen regression for the subscription.
  Verification: focused PlanScreen suite (29/29), full `npm --prefix app run test -- --run`
  (848/848 across 102 files), lint, production build including `check:public-build`, and
  `git diff --check` passed. The build retains the known large generated-chunk warning.
- **P4 — Wall-clock activity countdown (2026-08-08):** aligned the optional cardio/timed-round
  countdown with the already-hardened rest timer. Activity timers now derive remaining seconds from
  a wall-clock deadline, so delayed background-tab callbacks catch up instead of decrementing only
  once per callback; pause and reset remain transient UI actions, and logging still writes only the
  entered/actual duration to `ExerciseSet`. Added a delayed-callback regression and documented the
  boundary in `Activity-Logging-Spec.md`. No schema, backup, logged-set, or derived-engine contract
  changed. Verification: focused ActivityLogCard suite (13/13), full `npm --prefix app run test -- --run`
  (847/847 across 102 files), lint, production build including `check:public-build`, and
  `git diff --check` passed. The build retains the known large generated-chunk warning.
- **Design/code sync — include hydrated custom rows in replacement (2026-08-08):** reconciled
  `Exercise-Replacement-Spec.md` with the shipped normalized content model. The pure replacement
  ranker already consumes the live `EXERCISES` view, so bundled and hydrated local custom rows use
  the same category, experience, equipment, bodyweight, limitation, and muscle-overlap rules;
  the spec no longer describes replacement as bundled-only or treats custom CRUD as part of this
  slice. Marked the behavior with an explicit custom-candidate ranking regression. No runtime,
  schema, backup, logged-set, or derived-engine contract changed. Verification: focused replacement
  suite (5/5), full `npm --prefix app run test -- --run` (846/846 across 102 files), lint,
  production build including `check:public-build`, and `git diff --check` passed. The build retains
  the known large generated-chunk warning.
- **P4 — Preserve custom-exercise source links through deletion and refresh transient equipment choices (2026-08-08):** closed two local-content lifecycle gaps found during primary review. Custom exercise deletion now checks workout/template slots, current-cycle replacements, Plan/program focus intent, and Plan/GymProfile machine-station mappings inside one read/write transaction before removing the row; a pure reference helper and regression matrix cover every source-link class. Workout Home's one-session equipment picker now reads the live in-memory equipment list each render, so a new custom equipment label is available without a module reload. Updated `Custom-Exercise-Spec.md` and `Data-Model.md`; no backup version, logged-set, or derived-engine contract changed.
- **P4 — Keep hydrated custom exercises visible in plan selectors (2026-08-08):** reconciled the
  focus-lift and machine-station contracts with the custom-exercise library. Plan and structured
  program focus selectors, plus machine-station mapping, now derive options from the current
  hydrated in-memory exercise view on each render instead of a module-load snapshot, so newly
  created, restored, or edited custom rows are available without a full module reload. Updated
  `Focus-Exercise-Spec.md`, `Machine-Inventory-Spec.md`, `Custom-Exercise-Spec.md`, and the
  `PlanConfig` type comment; added a visible Plan regression for post-mount hydration. No schema,
  backup, logged-set, workout, or derived-engine contract changed.
- **P4 — Make portable template/program exports self-contained for custom exercises (2026-08-08):** closed a content-link gap in the portable JSON path. Template exports now carry referenced custom exercise definitions; program exports carry definitions referenced by focus intent, template slots, and cycle-only replacements. Portable normalization rejects duplicate custom definitions and unresolved `custom_*` references, while additive imports mint fresh custom ids, rewrite every local link, persist the rows in the same transaction, and hydrate the in-memory content view. Older files without `customExercises` remain valid, and existing custom-name collisions are rejected before any import write. Updated `Data-Model.md`, `Programs-Spec.md`, and `Saved-Workouts-Spec.md`, with pure regressions for template/program slot, override, focus, fresh-id, and missing-definition behavior. Verification: focused operations suite (139/139), full `npm --prefix app run test -- --run` (833/833 across 100 files), `npm --prefix app run lint`, production build including `check:public-build`, and `git diff --check` passed. The build retains the known large generated-chunk warning.
- **P4 — Reject duplicate portable source ids before program/template remapping (2026-08-08):** closed the portable-import counterpart to the full-backup source-integrity guard. Template JSON now rejects duplicate slot ids; program JSON rejects duplicate day-template, template-slot, and cycle-override ids before import maps source ids to fresh local records. This prevents malformed files from silently collapsing map keys and misrouting imported slots or overrides. Updated the saved-workout/program specs and added parser regressions. No valid portable format, schema, logged-set, workout, program, template, or derived-engine behavior changed. Verification: focused operations suite (135/135), full `npm --prefix app run test -- --run` (829/829 across 100 files), `npm --prefix app run lint`, production build including `check:public-build`, and `git diff --check` passed. The build retains the known large generated-chunk warning.
- **P4 — Enforce source-scoped program provenance on backup restore (2026-08-08):** aligned full-backup link validation with the `Workout.source` contract: program-derived rows must carry both their program and day-template links, while manual/generated/template/import rows cannot carry program provenance fields. This prevents a malformed backup from restoring a misleading source row that later appears as program history or blocks safe program deletion. Added focused normalization regressions and documented nullable legacy-cycle behavior in `Data-Model.md`. No schema, backup-version, logged-set, workout, program, template, or derived-engine behavior changed for valid v1–v8 data. Verification: focused operations suite (133/133), full `npm --prefix app run test -- --run` (847/847 across 102 files), lint, production build including `check:public-build`, and `git diff --check` passed.
- **P4 — Surface empty program-day startability (2026-08-08):** aligned both Workout surfaces with the existing program-start guard: a training day with zero exercise prescriptions no longer exposes a start action that can only fail. The Next Workout widget and active-program card now explain that the user must add an exercise in My Plan first, while explicit rest slots retain their skip action and complete days retain their start flow. Added visible regressions for both surfaces and clarified the UI contract in `Programs-Spec.md`. No schema, backup, CSV, logged-set, program source, or derived-engine behavior changed. Verification: focused Workout Home/widget suites (20/20), full `npm --prefix app run test -- --run` (827/827 across 100 files), `npm --prefix app run lint`, production build including `check:public-build`, and `git diff --check` passed. The build retains the known large generated-chunk warning.
- **P4 — Harden backup source-record integrity (2026-08-08):** closed two restore-integrity gaps: malformed backups with duplicate primary ids could pass link validation and let Dexie `bulkPut` silently overwrite a source row, and a program workout could claim a day template owned by another program or by no program. Normalization now rejects duplicate ids across every restored source table and mismatched workout program/template ownership before the replacement transaction, while preserving the existing feedback, custom-alias, and program-cycle semantic duplicate checks. Added backup regression coverage and documented the guard in `Data-Model.md`. No valid v1–v8 backup defaults, schema, logged-set, workout, program, template, or derived-engine behavior changed. Verification: focused operations suite (133/133), full `npm --prefix app run test -- --run` (825/825 across 100 files), `npm --prefix app run lint`, production build including `check:public-build`, and `git diff --check` passed. The build retains the known large generated-chunk warning.
- **P4 — Keep empty saved-workout starts valid (2026-08-08):** guarded template instantiation so zero-exercise legacy/imported saved workouts cannot create an invalid in-progress workout shell. Workout Home keeps those rows visible for recovery actions such as export/delete, but disables the start control with an explanation; non-empty saved workouts retain the existing start path. Added pure operation and visible Workout Home regressions and documented the boundary in `Saved-Workouts-Spec.md`. No schema, backup, CSV, logged-set, workout, or derived-engine contract changed. Verification: focused operations/Workout Home suites (143/143 across 2 files), full `npm --prefix app run test -- --run` (824/824 across 100 files), `npm --prefix app run lint`, production build including `check:public-build`, and `git diff --check` passed. The build retains the known large generated-chunk warning.
- **P4 — Keep empty saved templates out of the program-day picker (2026-08-08):** aligned `ProgramDayList` with the existing `addProgramDayFromTemplate` guard by offering only standalone saved templates with at least one exercise; zero-exercise legacy/imported templates now produce an explanatory state instead of an action that can only fail. Added a visible Plan-screen regression and documented the UI contract in `Programs-Spec.md`. No schema, backup, CSV, logged-set, workout, or derived-engine behavior changed. Verification: focused PlanScreen suite (27/27), full `npm --prefix app run test -- --run` (822/822 across 100 files), `npm --prefix app run lint`, production build including `check:public-build`, and `git diff --check` passed. The build retains the known large generated-chunk warning.
- **Design/code sync — document program focus-lift settings field (2026-08-08):** corrected `Programs-Spec.md` so the supported `updateProgramSettings` field list and normalization rules include the already-shipped `focusExerciseIds` editor field. The operations layer, portable/full JSON path, and program tests already matched this contract; no runtime, schema, backup, logged-set, workout, or derived-engine behavior changed. Verification: focused operations suite (131/131), full `npm --prefix app run test -- --run` (822/822 across 100 files), `npm --prefix app run lint`, production build including `check:public-build`, and `git diff --check` passed. The build retains the known large generated-chunk warning.
- **P4 — Reconcile stale PWA shell entries on update (2026-08-08):** hardened service-worker activation so the fixed shell-cache namespace removes same-origin shell/image requests that a later build no longer ships, while preserving the current shell and runtime caches and leaving IndexedDB/backups untouched. Added a real-source activation regression in `app/scripts/service-worker-runtime.test.ts`, extended `check:public-build` to enforce the cleanup contract, and documented the update/quota behavior in `Free-First-Launch-Plan.md` and `docs/SELF_HOSTING.md`; real-device install, quota, update, and eviction validation remains launch follow-up work. No schema, backup, CSV, logged-set, workout, or derived-engine contract changed. Verification: focused service-worker runtime gate (1/1), full `npm --prefix app run test -- --run` (822/822 across 100 files), `npm --prefix app run lint`, production build including `check:public-build`, `node --check app/public/sw.js`, and `git diff --check` passed. The build retains the known large generated-chunk warning.
- **P4 — Capture browser install prompts before lazy Settings (2026-08-08):** moved `beforeinstallprompt` handling to an app-boot PWA state helper so a browser prompt is retained even when it arrives before the lazy Settings route is opened. Settings now subscribes to that shared state, preserving accepted-install and standalone-mode messaging without changing local data or the service-worker update flow. Added state-helper coverage plus a visible Settings regression that dispatches the prompt before mounting the route, and clarified the launch contract in `Free-First-Launch-Plan.md`; real iOS Safari/Android Chrome install, offline, quota, update, and eviction validation remains device-level follow-up. No schema, backup, CSV, logged-set, workout, or derived-engine contract changed. Verification: focused PWA/Settings gate (13/13 across 2 files), full `npm --prefix app run test -- --run` (821/821 across 99 files), `npm --prefix app run lint`, production build including `check:public-build`, and `git diff --check` passed. The build retains the known large generated-chunk warning.
- **P4 — Reuse canonical est-1RM in completed reports (2026-08-08):** aligned completed-workout PR display values with the existing strength engine instead of recomputing a raw-weight Epley estimate in the report helper. Bodyweight PRs now retain their proxy-load estimate, and report values inherit the configured rep cap and other canonical `setEst1RM` behavior used for detection. Added a report-level pull-up regression and clarified the contract in `Workout-Reports-Spec.md`. No schema, backup, CSV, logged-set, workout, or derived-record persistence contract changed. Verification: focused enhanced-report suite (4/4), full `npm --prefix app run test -- --run` (820/820 across 98 files), `npm --prefix app run lint`, production build including `check:public-build`, and `git diff --check` passed. The build retains the known large generated-chunk warning.
- **P4 — Wall-clock rest-timer catch-up (2026-08-08):** anchored the transient rest countdown to an explicit wall-clock deadline so a throttled/background tab catches up on its next available callback instead of decrementing once per delayed interval. Also fixed the existing rest-prescription prop path so changing a session rest override no longer restarts the current timer, and Restart continues to use the prescription sampled when that timer began. Added focused regressions for delayed callback completion and unchanged current/original restart behavior. Updated `Workout-Execution-Spec.md`; reliable delivery after page termination and future scheduled reminders remain deliberately unpromised. No schema, backup, CSV, logged-set, workout, or derived-engine contract changed. Verification: focused RestTimer suite (15/15), full `npm --prefix app run test -- --run` (819/819 across 98 files), `npm --prefix app run lint`, production build including `check:public-build`, and `git diff --check` passed. The build retains the known large generated-chunk warning.
- **P4 — Enforce Recent PR as-of boundary in the pure helper (2026-08-08):** tightened `findRecentPersonalRecords` so future-dated `ExerciseSet` rows are ignored before running-record detection, matching the dashboard's current-time analytics contract even when the helper is called outside its loader. The Recent PR widget now passes one captured evaluation timestamp explicitly, while the recent-window presentation filter and canonical bodyweight-aware est-1RM calculation remain unchanged. Added regression coverage proving a future heavier row cannot displace a valid recent record. No schema, backup, CSV, logged-set, workout, or derived-record persistence contract changed. Verification: focused Recent PR/helper/widget/loader gate (11/11 across 3 files), full `npm --prefix app run test -- --run` (817/817 across 98 files), `npm --prefix app run lint`, production build including `check:public-build`, and `git diff --check` passed. The build retains the known large generated-chunk warning.
- **Design/code sync — stale P2/P3 planning language and P4 launch review (2026-08-08):** reconciled the primary docs with the current implementation. The architecture diagram now names the actual Dexie/IndexedDB data layer; `Data-Model.md` records recovery, strength, and generator engines as implemented contracts with their companion specs; `Programs-Spec.md` describes the shipped source model, includes additive `Program.revision`, and no longer labels workout provenance as future code; and the Feature Inventory's remaining checklist is explicitly historical. The storage/quota, service-worker, offline-image, and public-build surfaces matched their current specs, so no behavior or schema change was needed. Verification: full `npm --prefix app run test -- --run` (816/816 across 98 files), `npm --prefix app run lint`, production build including `check:public-build`, and `git diff --check` passed. The build retains the known large generated-chunk warning.
- **P4 — Keep cycle comparison history as of now (2026-08-08):** closed the remaining direct-call boundary gap in the active-program Cycle Comparison derivation. The pure summarizer now evaluates linked workout timestamps and `ExerciseSet.loggedAt` through one inclusive evaluation timestamp, so future-dated workouts or sets remain local source data without changing the latest-cycle card before their timestamps arrive; exact-boundary rows remain eligible. The dashboard passes its current evaluation time explicitly, and no source, backup, program-pointer, or persisted-derived-record contract changed. Added pure regression coverage and clarified the contract in `Data-Model.md` and `Programs-Spec.md`. Verification: focused Cycle Comparison gate (7/7 across 2 files), full `npm --prefix app run test -- --run` (816/816 across 98 files), `npm --prefix app run lint`, production build including `check:public-build`, and `git diff --check` passed. The build retains the known large generated-chunk warning.
- **P4 — Bound completed workout reports to report time (2026-08-08):** aligned the Workout Detail set list and enhanced report builder with the shared inclusive `ExerciseSet.loggedAt <= selected completion time` boundary. Future or clock-skewed set rows attached to a completed workout remain local source data but cannot inflate displayed volume/calories, PR details, exercise summaries, or report-derived target/recovery sections before the report boundary; exact-boundary rows remain eligible, while live/incomplete sessions continue to evaluate against now. Added shared boundary coverage and report regression coverage, and clarified the contract in `Data-Model.md`. No schema, backup, logged-set, workout, or persistence contract changed. Verification: focused report/history gate (24/24 across 3 files), full `npm --prefix app run test -- --run` (815/815 across 98 files), `npm --prefix app run lint`, production build including `check:public-build`, and `git diff --check` passed. The build retains the known large generated-chunk warning.
- **P4 — Keep program-adherence history as of now (2026-08-08):** aligned the derived program-adherence selector with the inclusive workout timestamp boundary used by current history and achievements views. Future-dated completed or clock-skewed program workouts remain local source data but cannot become the latest workout or otherwise influence adherence before their timestamps arrive; exact-boundary rows remain eligible. Added pure regression coverage and documented the contract in `Programs-Spec.md` and `Data-Model.md`. No schema, backup, logged-set, program, or persistence contract changed. Verification: focused adherence/history gate (11/11 across 3 files), full `npm --prefix app run test -- --run` (814/814 across 98 files), `npm --prefix app run lint`, production build including `check:public-build`, and `git diff --check` passed. The build retains the known large generated-chunk warning.
- **P4 — Keep template/program progression history as of now (2026-08-08):** aligned saved-workout `latest_logged` / `current_recommendation` adaptation and structured-program starts with one inclusive `ExerciseSet.loggedAt <= evaluation time` boundary. Future imported or clock-skewed sets remain local source data but cannot change a newly instantiated target load or progression recommendation before their timestamp arrives; exact-boundary rows remain eligible. Added pure latest-weight/session selectors with regression coverage, passed one evaluation timestamp through both adapter paths, and documented the contract in `Progression-Rules-Spec.md`, `Programs-Spec.md`, and `Data-Model.md`. No schema, backup, logged-set, template, program, or persistence contract changed. Verification: focused progression/history gate (136/136 across 2 files), full `npm --prefix app run test -- --run` (813/813 across 98 files), `npm --prefix app run lint`, production build including `check:public-build`, and `git diff --check` passed. The build retains the known large generated-chunk warning.
- **P4 — Keep progress-photo history as of now (2026-08-08):** aligned the Body photo gallery and before/after comparison read path with the inclusive `takenAt <= evaluation time` boundary used by current workout and body-metric history. Future imported or clock-skewed photos remain private local source data and stay included in JSON backup/export, but cannot become the latest gallery item or comparison image before their photo date arrives; exact-boundary photos remain visible. Added a reusable timestamp-field filter, operation-level regression coverage, and documented the contract in `Data-Model.md`. No schema, image-data, backup, or deletion contract changed. Verification: focused history/photo gate (135/135 across 2 files), full `npm --prefix app run test -- --run` (812/812 across 98 files), `npm --prefix app run lint`, production build including `check:public-build`, and `git diff --check` passed. The build retains the known large generated-chunk warning.
- **P4 — Keep body composition history as of now (2026-08-08):** aligned Body composition views, dashboard trends, body-metric list/latest operations, and `Settings.bodyweightKg` synchronization with the inclusive `loggedAt <= evaluation time` boundary already used by workout history and derived analytics. Future imported or clock-skewed snapshots remain local source data but cannot become the current weight/body-fat trend or influence recovery inputs before their date arrives; exact-boundary snapshots remain supported. Added shared timestamp-row, operation-selector, and visible-widget regression coverage and documented the contract in `Data-Model.md`. No schema, backup, CSV, body-metric, settings, or derived-record persistence contract changed. Verification: focused history/body-composition gate (136/136 across 3 files), full `npm --prefix app run test -- --run` (810/810 across 98 files), `npm --prefix app run lint`, production build including `check:public-build`, and `git diff --check` passed. The build retains the known large generated-chunk warning.
- **P4 — Keep history-facing surfaces as of now (2026-08-08):** centralized the as-of timestamp rule for workout timestamps and logged sets, then applied it to Workout Home recent sessions, Log summaries, Exercise History, Body's last-workout calculation, previous-performance selection, and dashboard set loading. Future imported or clock-skewed history remains local source data but cannot appear as completed history or inflate displayed set metrics before its timestamp arrives; exact boundaries and legacy missing timestamps remain supported. Added pure boundary coverage and documented the contract in `Data-Model.md`. No schema, backup, CSV, logged-set, workout, or derived-record persistence contract changed. Verification: focused history/UI gate (28/28 across 5 files), full `npm --prefix app run test -- --run` (807/807 across 98 files), `npm --prefix app run lint`, production build including `check:public-build`, and `git diff --check` passed. The build retains the known large generated-chunk warning.
- **P4 — Keep previous performance as of now (2026-08-08):** made the standard/guided logger's previous-session selector evaluate history as of `Date.now()`, excluding future-dated completed/started sessions and future `ExerciseSet` rows while retaining exact-boundary rows. Added pure regression coverage and documented the contract in `Workout-Execution-Spec.md`. No schema, backup, CSV, logged-set, workout, or derived-record persistence contract changed. Verification: focused previous-performance gate (4/4), full `npm --prefix app run test -- --run` (804/804 across 97 files), `npm --prefix app run lint`, production build including `check:public-build`, and `git diff --check` passed. The build retains the known large generated-chunk warning.
- **P4 — Keep dashboard analytics as of now (2026-08-08):** filtered the shared `loadAnalyticsSets` boundary to `loggedAt <= now`, so future-dated imported or clock-skewed sets cannot inflate current weekly target history, Volume Mix, Top Exercises, Recent PRs, or Cycle Comparison. Routed the active-program Cycle Comparison card through that loader and documented the dashboard boundary in `Data-Model.md`. No schema, backup, CSV, logged-set, workout, or derived-record persistence contract changed. Verification: focused loader/Cycle Comparison gate (6/6 across 2 files), full `npm --prefix app run test -- --run` (803/803 across 97 files), `npm --prefix app run lint`, production build including `check:public-build`, and `git diff --check` passed. The build retains the known large generated-chunk warning.
- **P4 — Keep generator history as of now (2026-08-08):** filtered the shared generator-input history to `loggedAt <= now`, so future-dated imported or clock-skewed sets cannot seed recovery/strength/target context, recent-exercise variability, last-weight fallback, or detailed progression before their timestamp arrives. Added a DB-boundary regression using current and future sets on the same exercise and documented the as-of-now history contract in `Workout-Generator-Spec.md`. No schema, backup, CSV, logged-set, workout, or derived-record persistence contract changed. Verification: focused regenerate-program gate (4/4), full `npm --prefix app run test -- --run` (802/802 across 97 files), `npm --prefix app run lint`, production build including `check:public-build`, and `git diff --check` passed. The build retains the known large generated-chunk warning.
- **P4 — Ignore future completed workouts in achievements (2026-08-08):** aligned the achievements engine with the other as-of-now derived calculations by excluding completed workouts whose `completedAt` is later than the evaluation time. Future-dated imported or clock-skewed sessions can no longer inflate total-workout badges, this-week progress, or streak inputs. Added regression coverage and documented the source-versus-derived boundary in `Data-Model.md`. No schema, backup, CSV, logged-set, or workout-persistence contract changed. Verification: focused achievements gate (6/6), full `npm --prefix app run test -- --run` (801/801 across 97 files), `npm --prefix app run lint`, production build including `check:public-build`, and `git diff --check` passed. The build retains the known large generated-chunk warning.
- **P4 — Ignore future-dated recovery rows (2026-08-08):** aligned the pure recovery engine with the existing strength and max-effort time-window guards by excluding `ExerciseSet` rows whose `loggedAt` is later than the evaluation time. Imported or clock-skewed future rows can no longer create full negative-elapsed-time fatigue, inflate capacity, or move `lastTrainedAt` into the future. Added a regression comparing historical recovery with and without a future row and made the rule explicit in `Recovery-Model-Spec.md`. No schema, backup, CSV, logged-set, or derived-record contract changed. Verification: focused recovery gate (15/15), full `npm --prefix app run test -- --run` (800/800 across 97 files), `npm --prefix app run lint`, production build including `check:public-build`, and `git diff --check` passed. The build retains the known large generated-chunk warning.
- **P4 — Include exact max-effort lookback boundary (2026-08-08):** corrected the Controlled top set widget's IndexedDB lookback query to use the inclusive `[now − lookbackDays, now]` contract already enforced by the pure max-effort engine. A set logged exactly 42 days before the current evaluation can now contribute to familiar-lift consistency and readiness instead of being silently dropped. Added a callback-level widget regression gate and made the inclusive boundary explicit in `Max-Effort-Prompt-Spec.md`. No schema, backup, CSV, logged-set, workout, or prompt-persistence contract changed. Verification: focused max-effort widget/engine gate (9/9 across 2 files), full `npm --prefix app run test -- --run` (799/799 across 97 files), `npm --prefix app run lint`, production build including `check:public-build`, and `git diff --check` passed. The build retains the known large generated-chunk warning.
- **P4 — Include exact lower-bound analytics sets (2026-08-08):** corrected the shared IndexedDB history queries to use inclusive lower bounds, matching the engine contracts and the documented current-week `[weekStart, weekEnd)` window. Sets logged exactly at the boundary now feed weekly targets, Volume Mix, Top Exercises, strength/recovery trend queries, and generator history instead of being silently dropped; weekly target history no longer needs a `-1ms` workaround. Added direct `loadAnalyticsSets` coverage for all-workouts and active-program scopes plus the generator-input mock gate. No schema, backup, CSV, logged-set, or derived-record contract changed. Verification: focused loader/generator gate (5/5 across 2 files), full `npm --prefix app run test -- --run` (798/798 across 97 files), `npm --prefix app run lint`, production build including `check:public-build`, and `git diff --check` passed.
- **P4 — Separate Next Workout loading and empty states (2026-08-08):** fixed Workout Home's next-program card so unresolved `useLiveQuery` results remain in a loading state instead of being mislabeled `No active program`. An active program with no authored days now receives its own actionable empty state, while the existing no-program, workout-start, rest-day-skip, disabled-action, and program-pointer behavior remain unchanged. This is a presentational correction over existing Program/WorkoutTemplate data; no logged-set, workout creation, program advancement, schema, backup, or engine contract changed. Added visible regression coverage for unresolved program/day queries and empty active programs. Verification: focused NextWorkoutWidget suite (7/7), full `npm --prefix app run test -- --run` (796/796 across 96 files), `npm --prefix app run lint`, production build including `check:public-build`, and `git diff --check` passed.
- **P4 — Resolve empty Strength Trend dashboard state (2026-08-08):** separated unresolved strength hooks from a resolved empty active-day series. Workout Home now keeps the loading copy only while the reactive queries resolve; a scope with no scored history shows an actionable `Log working sets to build your strength trend.` message instead of remaining in a permanent loading state. This follows the strength-scoring contract's valid zero/no-history result and leaves logged sets, engine calculations, persistence, and analytics scope selection unchanged. Added visible regression coverage for unresolved loading, resolved empty active-program scope, and the existing canonical muscle labels. Verification: focused StrengthTrendWidget suite (3/3), full `npm --prefix app run test -- --run` (793/793 across 96 files), `npm --prefix app run lint`, production build including `check:public-build`, and `git diff --check` passed.
- **P4 — Correct all-time Recent PR detection (2026-08-08):** reviewed the Workout Home Recent PR widget against the strength/PR contract and fixed a real false-positive path: the widget now loads the complete selected analytics scope for running-record comparison, then applies its 30-day window only to already-validated records. The pure `findRecentPersonalRecords` helper reuses the canonical `setEst1RM` engine, so bodyweight and custom bodyweight-fraction exercises no longer fall through the widget's duplicate zero-load formula; unloaded rows are labeled as bodyweight instead of `0 kg`. No schema, backup, CSV, logged-set, or derived source-of-truth contract changed. Added regression coverage for older all-time records, recent improvements, bodyweight estimates, cutoff/warm-up/unknown-row handling, deterministic limiting, display formatting, and the empty state. Verification: focused helper/widget/strength gate (26/26 across 3 files), full `npm --prefix app run test -- --run` (791/791 across 96 files), `npm --prefix app run lint` (0 warnings/errors), production build including `check:public-build`, and `git diff --check` passed.
- **Design/handoff reconciliation (2026-08-08):** aligned `Data-Model.md` with the current local-first contracts: equipment is stored as normalized labels inside `PlanConfig`/`GymEquipment` rather than a standalone Dexie table, the persisted training split is limited to Full Body / Upper-Lower / Push-Pull-Legs while Pick Muscles remains transient, workout scheduling is derived from Plan/Program `scheduleDays`, gym-profile context remains on Program rather than historical Workout rows, and volume/calories remain rebuildable from logged sets instead of cached Workout fields. Refreshed the ignored local `CLAUDE.md` handoff so its P4 status and doc map no longer call already-shipped timed intervals, explainability, widgets, on-demand sessions, or custom exercise editing "still open" or reference nonexistent companion files. No runtime schema or source-code behavior changed; this resolves documentation drift without inventing persisted fields. Verification: full `npm --prefix app run test -- --run` (784/784 across 94 files), `npm --prefix app run lint` (0 warnings/errors), production build including `check:public-build`, source/contract searches, and `git diff --check` passed.
- **Primary design-sync and lint cleanup (2026-08-08):** reviewed the current source against `Data-Model.md`, `Dataset-Profile.md`, the recovery/generator/strength specs, and the local-first scope invariants. The 14-group canonical taxonomy, kg-internal storage, logged-set source-of-truth rule, pure/config-backed engines, and video/social boundaries match the implementation. The review found stale schema prose that should be reconciled in the design layer before any code expansion: `Data-Model.md` still lists a `custom` training-split value that the current three-split contract does not support, and lists `Workout.scheduled_for`, `gym_profile_id`, `est_calories`, and `total_volume_kg` fields that are not persisted by the current schedule/derived-data contracts. No design edit was applied pending that decision. Also removed the last lint warning by making the Settings backup-download test capture its anchor without aliasing `this`. Verification: focused Settings suite (12/12), `npm --prefix app run lint` (0 warnings/errors), and `git diff --check` passed.
- **P4 — Template prescription form coverage (2026-08-08):** added fourteen deterministic component cases for strength initialization/save normalization, blank optional fields, program day/current-cycle/all-program scope propagation, negative/non-finite/RIR/rep-bound/progression/set-type validation, authored warm-up validation and four-ramp ordering/capability behavior, timed duration and exact round schedules, duplicate-submit guarding, and rejected-save error reporting. The test-only slice leaves the form, operation patch types, persistence, and error implementation unchanged. Verification: focused TemplatePrescriptionForm suite (14/14), full `npm --prefix app run test -- --run` (784/784 across 94 files), `npm --prefix app run lint` (0 errors; existing Settings test warning), production build including `check:public-build`, and `git diff --check` passed.
- **P4 — Variability generation explanation coverage (2026-08-08):** added five deterministic pure-helper cases covering non-empty descriptions for every supported exercise-rotation preference, exact description reuse in generation reasons, distinct familiar-repeat/balanced/recent-rotation wording, and stable repeated output. The test-only slice leaves generator ranking, candidate pools, and stored plan settings unchanged. Verification: focused variability suite (5/5), full `npm --prefix app run test -- --run` (770/770 across 93 files), `npm --prefix app run lint` (0 errors; existing Settings test warning), production build including `check:public-build`, and `git diff --check` passed.
- **P4 — Exercise-set laterality normalization coverage (2026-08-08):** added sixteen deterministic pure-helper cases covering the exact ordered `left`/`right` side contract, supported-value identity, bilateral/legacy null behavior, and rejection of empty, whitespace, casing-variant, unrelated, numeric, and object inputs. The test-only slice leaves `ExerciseSet.side`, custom laterality, and all logging/derived paths unchanged. Verification: focused laterality suite (16/16), full `npm --prefix app run test -- --run` (765/765 across 92 files), `npm --prefix app run lint` (0 errors; existing Settings test warning), production build including `check:public-build`, and `git diff --check` passed.
- **P4 — Warm-up visibility toggle coverage (2026-08-08):** added four deterministic presentational cases covering the explicit `Hide warm-ups` and `Show warm-ups` labels, matching `aria-pressed` state, `type="button"`, and exactly-once inverse callback behavior. The test-only slice leaves transient card state, logged warm-up rows, persistence, and database operations unchanged. Verification: focused WarmupVisibilityToggle suite (4/4), full `npm --prefix app run test -- --run` (749/749 across 91 files), `npm --prefix app run lint` (0 errors; existing Settings test warning), production build including `check:public-build`, and `git diff --check` passed.
- **P4 — Previous-performance display coverage (2026-08-08):** added six deterministic visible-output cases for the read-only previous-workout section: null/undefined/empty omission, fixed local date and workout heading, warm-up markers, working-set numbering, partial-rep text, RIR fallback, kg/lb display conversion, kg-source preservation, and multiplier-based effective-load output. The test-only slice leaves previous-performance selection, unit conversion, volume math, and the component unchanged. Verification: focused PreviousPerformance suite (6/6), full `npm --prefix app run test -- --run` (745/745 across 90 files), `npm --prefix app run lint` (0 errors; existing Settings test warning), production build including `check:public-build`, and `git diff --check` passed.
- **P4 — Enhanced workout report section coverage (2026-08-08):** added nine deterministic visible-output cases for the current completed-workout report sections: summary metrics and safe duration fallback, display-converted PR labels, clamped accessible target progress, recovery summaries, and populated/empty next-session guidance. The coverage uses a typed in-memory report fixture and leaves report builders, persistence, and derived contracts unchanged. Verification: full `npm --prefix app run test -- --run` (739/739 across 89 files), `npm --prefix app run lint` (0 errors; existing Settings test warning), production build plus `check:public-build`, and `git diff --check` passed.
- **Content/data task — conservative backfill invariants (2026-08-07):** added deterministic coverage for the exported force, mechanic, secondary-muscle, instruction, and no-link review contracts. The tests enforce supported unions, unique/source-resolved ids, canonical non-empty secondary labels, non-empty authored instructions, source-gap alignment, and representative wiring without changing `contentBackfill.ts` or either JSON copy. Verification: `npm --prefix app run lint` (0 errors; existing Settings test warning), `npm --prefix app run test` (730/730 across 88 files), `npm --prefix app run build` including `check:public-build`, and `git diff --check` passed.
- **Dispatcher queue consolidation (2026-08-07):** removed seven unstarted Codex-only coverage tasks (`335`–`341`) during primary cleanup; no application source or data contract changed.
- **Primary checkout/worktree consolidation (2026-08-07):** stopped the known-failed `278d-fix-generator-session-shape` worker and discarded only its unaccepted `generator.ts`/`generator.test.ts` edits, preserving the verified primary. Deleted all 26 non-master local branch refs so the repo now has one primary branch and one linked worktree. With `PAUSE` retained and the visible dispatcher stopped, removed 63 queued, 150 failed, and 34 superseded task artifacts while preserving 172 completed task records/logs; final dispatcher state is `active 0`, `queue 0`, `failed 0`, and `superseded 0`. Verification on the restored primary: focused generator gate (54/54), full suite (727/727 across 87 files), lint (0 errors; existing Settings warning), production build plus `check:public-build`, and `git diff --check`.
- **P4 — Primary-movement generator ranking (2026-08-07):** removed raw annotated-muscle count from Stage 4 exercise quality scoring, replacing it with centralized primary-muscle involvement-share and region-force preferences. The ranker now receives the requested muscle, so a broad secondary annotation cannot elevate a pullover over a chest press; no exercise-id allow/deny list was added. Added a real 42-candidate chest-pool regression covering both ranking scores and the generated Push focus slot, and documented the expected compound-credit interaction in the existing generator assertion. Verification: required generator gate 54/54, full suite 727/727 across 87 files, lint 0 errors with the existing Settings warning, production build plus `check:public-build`, and `git diff --check` passed.
- **P4 — Authored per-exercise warm-up plans (2026-08-03):** saved-workout and structured-program prescriptions can author up to four ordered warm-up ramps with positive reps and optional kg loads. The plan editor preserves generated defaults when untouched, clears the plan for known timed/activity slots, and carries authored ramps through future `TemplateExercise`/`WorkoutExercise` records and current-cycle program overlays; legacy overlays without the additive field inherit the shared source plan while explicit null clears it. Standard and guided logging expose each ramp as an explicit atomic warm-up action, leaving unperformed plans as metadata and keeping warm-ups outside derived analytics. Full and portable JSON paths remain additive/backward-compatible without a Dexie migration or backup-version bump. Updated the saved-workout, program, execution, generator, data-model, feature-inventory, and parity contracts; added operation, backup-normalization, Plan, and Workout Home coverage. Verification: focused prescription/editor suite (165/165 across 3 files), full `npm --prefix app run test -- --run` (726/726 across 87 files), `npm --prefix app run lint` (0 errors; one pre-existing Settings test warning), production build plus `check:public-build`, and final diff check passed. The dispatcher remains untouched; the build retains the known large generated-chunk warning.
- **P4 — Custom unilateral side logging (2026-08-03):** added optional `Exercise.laterality` metadata for custom strength exercises (`bilateral` / `unilateral`) and additive per-row `ExerciseSet.side` values (`left` / `right`). The custom form, detail view, standard logger, and guided logger now expose the mode; unilateral logging requires a side, carries it through Copy Last and warm-ups, displays it in prior rows, and supports row editing. Each side remains a separate atomic logged record, so bilateral/legacy rows stay side-neutral and volume, recovery, strength, targets, progression, Dexie schema, and derived contracts remain unchanged. CSV export appends a `side` column while parsing remains compatible with 11/12/13-column legacy files; v8 JSON backup preserves valid laterality/side values and defaults missing legacy fields to bilateral/null. Updated `Custom-Exercise-Spec.md`, `Data-Model.md`, `Workout-Execution-Spec.md`, `Feature-Inventory.md`, `MacroFactor-Workouts-Feature-Audit.md`, and `Competitive-Research-Grocery-List.md`; added builder, CSV, import/backup, form, detail, and standard/guided logger coverage. Verification: focused compatibility/UI suite (210/210 across 7 files), full `npm --prefix app run test -- --run` (724/724 across 87 files), `npm --prefix app run lint` (0 errors; one pre-existing Settings test warning), production build plus `check:public-build`, and `git diff --check` passed. The dispatcher remains untouched; the build retains the known large generated-chunk warning.
- **P4 — Custom exercise tracking metric cue (2026-08-03):** added an additive `trackingMetric` preference for custom strength exercises with `reps` and `weight` choices. The Library form preserves it during create/edit, the detail page identifies the cue, and active strength logging labels the selected primary metric while continuing to accept and persist both reps and load. Legacy custom rows default to reps by omission; v8 JSON backup/restore validates and preserves the field without a version or Dexie migration. No `ExerciseSet`, CSV, generator, engine, or derived-analytics contract changed. Updated `Custom-Exercise-Spec.md`, `Data-Model.md`, `Feature-Inventory.md`, and the MacroFactor parity audit; added builder, backup, form, detail, and active-logger coverage. Verification: focused tracking-metric coverage (164/164 across 5 files), full `npm --prefix app run test -- --run` (719/719 across 87 files), `npm --prefix app run lint` (0 errors; one pre-existing Settings test warning), production build plus `check:public-build`, and `git diff --check` passed. The dispatcher remains untouched; the build retains the known large generated-chunk warning.
- **P4 — Custom exercise notes (2026-08-03):** added an optional trimmed exercise-level note to local custom records. The Library form preserves it during create/edit; the detail page and active strength/activity logging cards show the cue while per-set notes remain attached to `ExerciseSet`. The field is additive to v8 JSON backup/restore, older custom rows remain unchanged, blank notes are omitted, and no Dexie schema, logged-set, engine, or derived-data contract changed. Updated `Custom-Exercise-Spec.md`, `Data-Model.md`, `Feature-Inventory.md`, and the MacroFactor parity audit; added builder, backup, form, detail, strength-card, and activity-card coverage. Verification: focused note coverage (173/173 across 6 files), full `npm --prefix app run test -- --run` (716/716 across 87 files), `npm --prefix app run lint` (0 errors; one pre-existing Settings test warning), production build plus `check:public-build`, and `git diff --check` passed. The dispatcher remains untouched; the build retains the known large generated-chunk warning.
- **P4 — Custom exercise alternate names (2026-08-03):** added optional normalized aliases to local custom exercise records without changing the canonical exercise id, logged-set shape, Dexie schema, or backup version. The Library form accepts one alternate name per line; Library search and CSV exercise-name matching resolve aliases while canonical names remain displayed and stored. Create/update collision checks protect bundled names, curated import aliases, and other custom names; v8 backup normalization preserves aliases, keeps older v1–v8 rows compatible, and rejects bundled or backup-local canonical/alias collisions. Updated `Custom-Exercise-Spec.md`, `Data-Model.md`, `Feature-Inventory.md`, and the MacroFactor parity audit; added builder, matcher, CRUD, form, Library, and backup coverage. Verification: focused alias coverage (154/154 across 5 files), full `npm --prefix app run test -- --run` (715/715 across 87 files), `npm --prefix app run lint` (0 errors; one pre-existing Settings test warning), production build plus `check:public-build`, and `git diff --check` passed. The dispatcher remains untouched; the build retains the known large generated-chunk warning.
- **P4 — Custom bodyweight contribution overrides (2026-08-03):** extended local custom strength exercises with an optional `bodyweightLoadFraction` override. The Library form presents a transparent 0–125% contribution input; blank/legacy values keep the existing bundled or generic fallback, while `0` intentionally removes the bodyweight proxy. Custom content normalization and v8 JSON backup/restore validate and preserve the additive field, and recovery, volume, and strength derivations all consume the current custom metadata without changing `ExerciseSet`, Dexie schema, CSV, or backup version. Updated `Custom-Exercise-Spec.md`, `Data-Model.md`, `Feature-Inventory.md`, `Technical-Design-Document.md`, and the MacroFactor parity audit; added normalization, UI, backup, and derived-engine coverage. Verification: focused custom/bodyweight coverage (176/176 across 7 files), full `npm --prefix app run test -- --run` (711/711 across 87 files), `npm --prefix app run lint` (0 errors; one pre-existing Settings test warning), production build plus `check:public-build`, and `git diff --check` passed. The dispatcher remains untouched; the build retains the known large generated-chunk warning.
- **P4 — Guided-mode completion flow (2026-08-03):** guided strength and activity logging now advances to the next execution-ordered exercise after the final prescribed working set or timed/activity round. Warm-ups, unprescribed rows, already-complete exercises, and the last exercise never auto-advance; manual previous/next navigation remains available, and the existing rest timer starts before navigation. The guard is transient UI state only, so `ExerciseSet` remains the source of truth with no schema, Dexie, backup, CSV, or derived-engine change. Updated the guided-workout parity wording and added visible Active Workout copy plus strength/activity regression coverage. Verification: focused guided/activity coverage (31/31 across 2 files), full `npm --prefix app run test -- --run` (704/704 across 87 files), `npm --prefix app run lint` (0 errors; one pre-existing Settings test warning), production build plus `check:public-build`, and `git diff --check` passed. The dispatcher remains untouched; the build retains the known large generated-chunk warning.
- **P4 — Explicit program rest-day slots (2026-08-03):** extended structured Programs with an additive `WorkoutTemplate.isRestDay` contract. Plan authoring can append a rest slot or toggle an empty day between rest and training; rest slots carry no `TemplateExercise` rows, are visible on Plan and Workout Home, reject workout instantiation, and advance through an explicit `skipProgramRestDay` action without creating or changing workouts or logged sets. Portable/full backup normalization preserves valid rest slots, defaults the missing field to false for legacy rows, and rejects malformed rest-day exercise links while keeping backup v8 and no Dexie migration. Generated, starter, saved-workout, standalone-import, and legacy training rows normalize to false. Updated `Programs-Spec.md`, `Data-Model.md`, `Feature-Inventory.md`, `Fitbod-Feature-Audit.md`, and `MacroFactor-Workouts-Feature-Audit.md`; added pure, backup, Plan, Workout Home, and widget coverage. Verification: focused rest-day coverage (160/160 across 4 files), full `npm --prefix app run test -- --run` (701/701 across 87 files), `npm --prefix app run lint` (0 errors; one pre-existing Settings test warning), production build plus `check:public-build`, and `git diff --check` passed. The dispatcher remains untouched; the build retains the known large generated-chunk warning.
- **P4 — Workout-detail progression explanations (2026-08-03):** extended local workout detail so each `WorkoutExercise` with persisted progression metadata shows the advisory action label and reason text alongside its logged sets, matching the active standard/guided logging surfaces. Selection reasons remain separately disclosed; the explanation does not change report math, sharing payloads, logged-set source-of-truth behavior, or any persistence/backup contract. Updated the generator-explainability, workout-report, feature-inventory, and Fitbod parity contracts and added visible UI regression coverage. Verification: focused `WorkoutDetail` coverage (15/15), full `npm --prefix app run test -- --run` (696/696 across 87 files), `npm --prefix app run lint` (0 errors; one pre-existing Settings test warning), production build plus `check:public-build`, and `git diff --check` passed. The dispatcher remains untouched; the build retains the known large generated-chunk warning.
- **P4 — Current-cycle program exercise replacement (2026-08-03):** extended structured program editing with a ranked replacement scope for the current cycle. The shared source `TemplateExercise` and other cycles remain unchanged; the effective replacement is stored in the existing additive `ProgramCycleOverride`, preserves slot identity/order/focus/group and effective sets/reps/rest, and clears movement-specific load/timed/warm-up/tempo advice. Source-program replacement still clears overlays for that slot, and neither path rewrites workouts or logged sets. Added `ProgramCycleOverride.exerciseId` with null normalization for older portable/full exports, bumped full backup output to v8 while accepting v1–v8, and added pure overlay, transactional operation, backup, and visible Plan-editor coverage. Updated `Programs-Spec.md`, `Data-Model.md`, `Feature-Inventory.md`, and both parity audits. Verification: focused replacement/overlay/editor coverage (161/161 across 3 files), full `npm --prefix app run test -- --run` (696/696 across 87 files), `npm --prefix app run lint` (0 errors; one pre-existing Settings test warning), production build plus `check:public-build`, and `git diff --check` passed. The dispatcher remains untouched; the build retains the known large generated-chunk warning.
- **P4 — PNG workout-report card export (2026-08-03):** extended completed-workout sharing with a local `Export PNG` action that rasterizes the existing bounded SVG report card through same-origin browser image/canvas APIs and downloads a social-friendly `image/png` copy. SVG export remains available when rasterization is unsupported or fails; planned/in-progress sessions keep text-only sharing, and no external request, body metric, plan setting, backup data, schema, Dexie, logged-set, or derived-record path was added. Updated the report contract, feature inventory, and workout-sharing parity audit, and added UI coverage for PNG blob creation, dimensions, download naming, completed-only gating, and error isolation. Verification: focused card/detail coverage (17/17 across 2 files), full `npm --prefix app run test -- --run` (693/693 across 87 files), `npm --prefix app run lint` (0 errors; one pre-existing Settings test warning), production build plus `check:public-build`, and `git diff --check` passed. The dispatcher remains untouched; the build retains the known large generated-chunk warning.
- **P4 — Planned/in-progress workout prescription sharing (2026-08-03):** extended the workout detail report/share surface so planned and in-progress sessions produce a prescription-only plain-text summary with exercise order, focus, sets/reps or timed rounds, rep bounds, target load, rest, target RIR, set type, and tempo cues. Completed sessions keep the enhanced report path and derived metrics; planned/in-progress text never claims volume, calories, PRs, recovery, or target progress, and SVG card export remains completed-only. Added the pure formatter and route branching with clipboard/Web Share reuse, documented the boundary in `Workout-Reports-Spec.md` and the workout-sharing parity audit, and added pure/UI regression coverage. No schema, Dexie, backup, logged-set, or derived-engine change. Verification: focused report/detail coverage (16/16 across 2 files), full `npm --prefix app run test -- --run` (692/692 across 87 files), `npm --prefix app run lint` (0 errors; one pre-existing Settings test warning), production build plus `check:public-build`, and `git diff --check` passed. The dispatcher remains untouched; the build retains the known large generated-chunk warning.
- **P4 — Named per-machine loading profiles (2026-08-03):** added optional named machine stations to `PlanConfig` and saved `GymProfile` records. The Plan editor can map normalized machine exercises to a station, store exact stack checkpoints and an optional station-specific kg increment, and clear the active profile when edited directly; Workout Home shows the active profile's station count. Machine generator/progression constraints use a mapped station before the generic machine, fallback, or plan increment, while non-machine/barbell behavior remains unchanged. Station metadata is additive nested source data, copied through profile save/apply and full JSON backup/restore with empty defaults for legacy rows; no Dexie table, migration, backup-version, CSV, logged-set, or derived-record change, and existing workouts/logs remain untouched. Added `Machine-Inventory-Spec.md`, normalization, duplicate-mapping, Plan, Workout Home, backup, and loading-constraint coverage. Verification: focused generator/database/lib coverage (168/168), focused Plan/Workout Home/database coverage (43/43), full `npm --prefix app run test -- --run` (690/690 across 87 files), `npm --prefix app run lint` (0 errors; one pre-existing Settings test warning), production build plus `check:public-build`, and `git diff --check` passed. The dispatcher remains untouched; the build retains the known large generated-chunk warning.
- **P4 — Band resistance inventory checkpoints (2026-08-03):** extended Plan and named gym profiles with optional kg-equivalent resistance checkpoints for the bundled `bands` equipment category. The Plan editor now stores and displays the separate inventory, profile save/apply and full JSON backup carry it through, and banded generator/progression paths choose the checkpoints before fallback loads or the generic increment. UI copy and design contracts explicitly treat them as conservative estimates because band force varies by stretch and angle; logged sets, full-rep strength, volume, recovery, and backup version remain unchanged, and legacy rows default to empty. Updated the data model, generator/progression contracts, feature inventory, and parity audits. Verification: focused generator/operations/Plan coverage (191/191), full `npm --prefix app run test -- --run` (686/686 across 86 files), `npm --prefix app run lint` (0 errors; one pre-existing Settings test warning), production build plus `check:public-build`, and `git diff --check` passed. The dispatcher remains untouched; the build retains the known large generated-chunk warning.
- **P4 — Revision-safe generated-program regeneration (2026-08-03):** extended the initial guarded rebuild path so a generated, non-archived, non-completed program can regenerate after workout history or current-revision cycle edits without rewriting source-of-truth logs. A clean unstarted block still replaces revision 0 in place; otherwise additive `Program.revision` and `WorkoutTemplate.programRevision` fields create a fresh current day/slot block while retaining prior templates, slots, overlays, and workout provenance. Every current editor/start/list/export path filters to the active revision; full JSON backup keeps all revisions, portable program export carries only the current one, imports/duplicates reset to revision 0, and deletion refuses programs with workout provenance so backups cannot orphan links. Updated the structured-program/data-model contracts, feature inventory, both parity audits, and UI copy; legacy rows/backups default to revision 0. Verification: focused regeneration/operations/Plan coverage (143/143 across 3 files), full `npm --prefix app run test -- --run` (684/684 across 86 files), lint (0 errors; one pre-existing Settings test warning), production build plus `check:public-build`, and `git diff --check` passed. The dispatcher remains untouched; the build retains the known large generated-chunk warning.
- **P4 — Reviewed remaining force/mechanic metadata gaps (2026-08-03):** audited the 22 source rows with null force after existing backfills and the 81 source rows with null mechanic after existing backfills against their categories and movement patterns. Cardio, locomotion, carries, mobility, stretching, SMR, support-only, and combined curl-plus-press rows had no defensible single `push`/`pull`/`static` or `compound`/`isolation` value, so the normalized runtime view preserves their nulls. Added source-preserving `FORCE_NO_LINK_REVIEW` and `MECHANIC_NO_LINK_REVIEW` ledgers with tests that account for every remaining raw gap; the existing 8 force and 6 mechanic positive values remain unchanged. No schema, backup, CSV, logged-set, engine, or source-JSON change. Verification: focused content coverage (17/17), full `npm --prefix app run test -- --run` (683/683 across 86 files), lint (0 errors; one pre-existing Settings test warning), production build plus `check:public-build`, exact source-JSON comparison, and `git diff --check` passed. The dispatcher remains untouched; the build retains the known large generated-chunk warning.
- **P4 — Reviewed remaining secondary-muscle no-link outcomes (2026-08-03):** audited the remaining 73 source rows without `secondaryMuscles` (45 strength/isolation or single-region movements and 28 stretching/mobility/SMR rows) against their bundled instructions and the canonical 14-group taxonomy. None had a defensible additional target: the normalized runtime view therefore keeps them primary-only instead of inflating recovery or target accounting. Added `SECONDARY_MUSCLE_NO_LINK_REVIEW` as an auditable source-preserving ledger with regression coverage; the existing 199 conservative positive links remain unchanged, so all 272 no-secondary source rows now have an explicit review outcome. No schema, backup, CSV, logged-set, engine, or source-JSON change. Verification: focused content coverage (16/16), full `npm --prefix app run test -- --run` (682/682 across 86 files), lint (0 errors; one pre-existing Settings test warning), production build plus `check:public-build`, exact source-JSON comparison, and `git diff --check` passed. The dispatcher remains untouched; the build retains the known large generated-chunk warning.

- **P4 — Partial-repetition load/fatigue credit (2026-08-03):** followed the existing partial-rep logging slice with a shared pure effective-rep-credit rule: each recorded partial contributes 0.5 load-rep credit when a positive full-rep count exists. Load-based volume, bodyweight-proxy volume, workout/history/report volume, and recovery fatigue now consume that credit; full-rep counts, weekly set-target progress, strength/PR calculations, and progression remain unchanged. Warm-up, timed/activity, missing-full-rep, and non-finite rows receive no partial credit. This is derived-only behavior over the existing logged `ExerciseSet` source data, so there is no Dexie table, migration, CSV/JSON shape, or backup-version change. Updated the technical, data-model, recovery, strength, execution, and parity contracts and added pure/helper regression coverage. Verification: focused partial-rep math coverage (52/52 across 5 files), full `npm --prefix app run test -- --run` (681/681 across 86 files), lint (0 errors; one pre-existing Settings test warning), production build plus `check:public-build`, and `git diff --check` passed. The dispatcher remains untouched; the build retains the known large generated-chunk warning.

- **P4 — Reviewed secondary-muscle normalization: lower-limb stretch co-targets (2026-08-03):** added two source-preserving, app-authored links for `Leg-Up_Hamstring_Stretch` → Calves and `Standing_Elevated_Quad_Stretch` → Glutes. The lifted-leg hamstring instructions keep the sole facing the ceiling while the knee extends, and the elevated quad stretch holds the working leg behind the body in hip extension; both are high-confidence additional movement targets under the canonical 14-group policy. The normalized runtime view adds canonical ids 12 and 11 at weight 0.5, both raw dataset copies remain unchanged, and no schema, backup, logged-set, or engine contract changes. Coverage is now 199 reviewed links, leaving 73 of 272 source rows for future review; the normalized weighted-load totals are 122.5 for Calves and 139.0 for Glutes. Verification: focused content coverage (15/15), full `npm --prefix app run test -- --run` (673/673 across 85 files), lint (0 errors; one pre-existing Settings test warning), production build plus `check:public-build`, source JSON unchanged, and `git diff --check` passed. The dispatcher remains untouched; the build retains the known large generated-chunk warning.
- **P4 — Guarded regeneration of unstarted generated programs (2026-08-03):** added the first explicit rebuild path for structured-program generation intent. Generated, non-archived programs can now regenerate before any program workout or current-cycle overlay exists; the operation reads the current recovery/history/feedback/generator context, overlays the stored program cadence, split, goal, gym-profile id, focus muscles, deprioritized muscles, and focus lifts, and replaces only the program-owned source template block. The existing program id, name, notes, cycle count, deload mode, status, and stored intent remain; the pointer resets to cycle 1/day 1, fresh source day/slot ids are created, and My Plan, workouts, logged sets, and derived records stay untouched. Manual/starter/imported, archived/completed, started, or overlaid programs were refused at this checkpoint; the revision-safe extension is recorded above. Updated `Programs-Spec.md`, `Data-Model.md`, `Feature-Inventory.md`, both parity audits, and added pure/transaction/UI coverage. Verification: focused coverage (142/142 across 3 files), full `npm --prefix app run test -- --run` (673/673 across 85 files), lint (0 errors; one pre-existing Settings test warning), production build plus `check:public-build`, and `git diff --check` passed. The dispatcher remains untouched; the build retains the known large generated-chunk warning.
- **P4 — Program-specific focus-lift intent (2026-08-03):** added an optional ordered `Program.focusExerciseIds` snapshot capped at three bundled strength lifts. The Plan creator now carries the selected list into generated, starter, template, and build-from-scratch program records; generated creation applies it to the copied generator plan while preserving My Plan, and program settings can replace or clear the metadata without rebuilding days, current-cycle overlays, workouts, or logged sets. Program summaries show the stored lifts, and portable/full JSON plus legacy rows normalize and round-trip the additive field without a schema or backup-version change. Updated `Programs-Spec.md`, `Data-Model.md`, `Feature-Inventory.md`, the Fitbod parity row, and MacroFactor audit. Verification: full `npm --prefix app run test -- --run` (667/667 across 84 files), lint (0 errors; one pre-existing Settings test warning), production build plus `check:public-build`, and `git diff --check` passed. The dispatcher remains untouched; the build retains the known large generated-chunk warning.
- **P4 — Program-day exercise structural editing (2026-08-03):** completed the next program-editor slice for local source plans. Program-day editors now expose accessible move-up, move-down, and remove controls alongside add, replace, and prescription editing. Reordering compacts `TemplateExercise.orderIndex` while preserving slot identity and all current-cycle overlays; removal validates program ownership, deletes only overlays for the removed slot, compacts the remaining day, and permits a temporary empty authoring day. Program starts still reject an empty day, and no `Workout`, `WorkoutExercise`, `ExerciseSet`, or historical row is deleted or rewritten. Added pure helper, transactional operation, and visible Plan-flow coverage; updated `Programs-Spec.md`, `Data-Model.md`, `Feature-Inventory.md`, the Fitbod parity row, and MacroFactor audit. Verification: focused coverage (151/151 across 3 files), full `npm --prefix app run test -- --run` (666/666 across 84 files), lint (0 errors; one pre-existing Settings test warning), production build plus `check:public-build`, and `git diff --check` passed. The dispatcher remains untouched; the build retains the known large generated-chunk warning.
- **P4 — Build-from-scratch structured programs (2026-08-03):** added the manual authoring path for structured programs. The Plan creator can now create an empty manual library shell carrying the selected cadence, split, goal, gym, deload, and muscle-emphasis settings; its day editor can append ordered blank days and add known normalized exercises with the standard 3×10 starter prescription and device-default rest. Existing future-prescription editing then covers sets, reps, load, rep bounds, RIR, rest, set type, tempo, progression mode, and cycle scope. Empty shells/days are explicitly authoring-only: starting still rejects a program with no days or a day with no exercises, and no workouts or logged sets are created by authoring. Reused existing Program/WorkoutTemplate/TemplateExercise records with no schema or backup-version change. Added pure builder, ownership, UI, and contract coverage; updated `Programs-Spec.md`, `Data-Model.md`, `Feature-Inventory.md`, the Fitbod parity row, and MacroFactor audit. Verification: focused coverage (133/133 across 2 files), full `npm --prefix app run test -- --run` (662/662 across 84 files), lint (0 errors; one pre-existing Settings test warning), production build plus `check:public-build`, and `git diff --check` passed. The dispatcher remains untouched; the build retains the known large generated-chunk warning.
- **P4 — Post-creation program emphasis settings (2026-08-03):** extended the existing atomic program settings editor so a structured program can update its normalized five-point focus-muscle intent and separately capped five-muscle deprioritized intent after creation. The shared 14-group emphasis control enforces caps and focus/deprioritized conflicts; omitted values remain unchanged and explicit null/empty values clear them. The saved intent appears in program summaries and portable/full JSON through the existing compatibility path, while stable program templates, current-cycle overlays, My Plan, existing workouts, and logged sets remain untouched; explicit regeneration of existing days remains future work. Legacy program rows normalize missing arrays to empty. Updated `Programs-Spec.md`, `Data-Model.md`, `Feature-Inventory.md`, the Fitbod parity row, and the MacroFactor audit; corrected the legacy settings expectation in `replaceWorkoutExercise.test.ts`. Verification: focused coverage (132/132 across 3 files), full `npm --prefix app run test -- --run` (657/657 across 84 files), lint (0 errors; one pre-existing Settings test warning), production build plus `check:public-build`, and `git diff --check` passed. The build retains the known large generated-chunk warning.
- **P4 — Program creation emphasis snapshots (2026-08-03):** added a creation-time structured-program emphasis profile using the canonical 14-group muscle taxonomy: a five-point weighted focus budget and up to five deprioritized muscles. The Plan program creator now lets users choose focus/deprioritized muscles alongside cadence, schedule, split, goal, and gym overrides; generated programs apply those settings to a copied plan, store the normalized snapshot on the program, show a compact summary, and never mutate My Plan, historical workouts, or logged sets. Legacy program rows and v1–v7 backups normalize missing emphasis to empty arrays, while portable and full program export preserves it. Added pure normalization/copy helpers plus cap, conflict, persistence, backup, and UI coverage. Updated `Programs-Spec.md`, `Data-Model.md`, `Feature-Inventory.md`, the Fitbod parity row, and the MacroFactor audit. Verification: focused coverage (131/131 across 3 files), full test suite (656/656 across 84 files), lint (0 errors; one pre-existing Settings test warning), production build plus `check:public-build`, and `git diff --check` passed. The build retains the known large generated-chunk warning.
- **P4 — Current-cycle program prescription overrides (2026-08-03):** added an additive `ProgramCycleOverride` source record for one structured-program slot and zero-based cycle. The Plan editor now reads the effective current-cycle prescription and offers `this_day`, `current_cycle`, and `all_program` scopes; current-cycle edits compose on existing overlays, remove redundant rows, and leave the shared template, historical workouts, and logged sets untouched. Program starts merge overlays before progression and scheduled deload logic, while replacement/deletion/settings-shrink paths clean stale overlays and day duplication/program duplication preserve them. Added the Dexie v10 table and legacy migration, full-backup v7 and portable-program JSON compatibility, fresh-id remapping, link validation, restore counts, and focused pure/transaction/UI coverage. Updated `Programs-Spec.md`, `Data-Model.md`, `Feature-Inventory.md`, the Fitbod parity row, and both MacroFactor program notes. Verification: focused overlay/backup/editor coverage (149/149 across 4 files), full `npm --prefix app run test -- --run` (648/648 across 83 files), `npm --prefix app run lint` (0 errors; one pre-existing Settings test warning), production build plus `check:public-build`, and `git diff --check` passed. The build retains the known large generated-chunk warning.
- **P4 — Program cadence and goal settings (2026-08-03):** added an inline editor for existing structured programs covering cycle count, weekly frequency, training days, session duration, training split, and goal. A pure normalizer clamps and validates the editable source metadata, clamps an out-of-range cycle pointer, preserves completed status, and guarantees a valid schedule; the atomic Dexie operation updates only the program row and timestamp, leaving template days, existing workouts, and logged sets untouched. Goal changes apply to future program-start defaults while explicit per-slot progression modes remain authoritative. Updated `Programs-Spec.md`, `Data-Model.md`, `Feature-Inventory.md`, the Fitbod parity row, and the MacroFactor audit. No schema, backup, or derived-record change. Verification: focused settings/operation/Plan coverage (134/134 across 3 files), full `npm --prefix app run test -- --run` (645/645 across 83 files), `npm --prefix app run lint` (0 errors; one pre-existing Settings test warning), production build plus `check:public-build`, and `git diff --check` passed. The build retains the known large generated-chunk warning.
- **P4 — Program prescription apply scopes (2026-08-03):** extended the structured-program future-prescription editor with an explicit scope selector. `this_day` keeps the existing selected-slot behavior, while `all_program` applies the same normalized patch to every program-owned slot with the matching exercise id across the shared template block. The pure scope helper preserves unrelated rows and each target's identity/order/focus/group metadata; the atomic Dexie operation updates only touched source days and the owning program timestamp, never existing workouts or logged sets. Cycle-specific/current-cycle overrides remain explicitly deferred because cycles currently reuse one template block and have no override table. Standalone saved-workout editing remains selected-slot-only. Updated `Programs-Spec.md`, `Data-Model.md`, `MacroFactor-Workouts-Feature-Audit.md`, and the Fitbod parity row. Verification: focused scope/editor coverage (130/130 across 3 files), full `npm --prefix app run test -- --run` (641/641 across 83 files), `npm --prefix app run lint` (0 errors; one pre-existing Settings test warning), production build plus `check:public-build`, and `git diff --check` passed. The build retains the known large generated-chunk warning.
- **P4 — Program/template working-set defaults (2026-08-03):** extended the existing structured-program and saved-workout prescription path with an additive optional per-slot `setType` default limited to `normal`, `backoff`, or `amrap`. The shared future-prescription editor now persists the choice; template/program builders copy it into new `WorkoutExercise` rows; standard and guided logging initialize their working-set selector from it; and each actual `ExerciseSet.setType` remains editable and authoritative. Timed/activity slots clear or ignore the default, warm-up prescriptions remain separate, and mixed per-set/drop/myo patterns stay deferred until a normalized segment model exists. Backup/template/program normalization accepts the field with null defaults for legacy rows, with no Dexie schema or backup-version change. Updated `Data-Model.md`, `Programs-Spec.md`, `Saved-Workouts-Spec.md`, `Workout-Execution-Spec.md`, `Feature-Inventory.md`, the MacroFactor audit, and the grocery list. Verification: focused coverage (158/158 across 5 files), full `npm --prefix app run test -- --run` (639/639 across 83 files), `npm --prefix app run lint` (0 errors; one pre-existing Settings test warning), production build plus `check:public-build`, `git diff --check`, and a read-only dispatcher-state check passed. The dispatcher `PAUSE` state was left unchanged; the build retains the known large generated-chunk warning.
- **P4 — Atomic logged-set types (2026-08-03):** added additive optional `ExerciseSet.setType` metadata for `normal`, `warmup`, `backoff`, `timed`, and `amrap` rows. Standard and guided logging keep normal entry fast while exposing working-set type selection; existing warm-up controls remain compatible, activity logging infers `timed` from positive duration, and saved rows/guided corrections can change type in place. The database boundary synchronizes warm-up to `isWarmup`, clears RIR for warm-up/timed rows, and leaves normal/back-off/AMRAP in the existing working-set math. History and text reports show non-normal working types. CSV export adds a 13th `setType` column while accepting legacy 11/12-column files; full JSON backup format v7 remains backward-compatible by inferring missing types from existing fields. Drop/myo grouped segments and left/right logging remain deferred. Updated `Data-Model.md`, `Workout-Execution-Spec.md`, `Feature-Inventory.md`, the MacroFactor audit, and the grocery list. No Dexie or backup-version change. Verification: focused coverage (186/186 across 10 files), full `npm --prefix app run test -- --run` (637/637 across 83 files), `npm --prefix app run lint` (0 errors; one pre-existing Settings test warning), production build plus `check:public-build`, and `git diff --check` passed. The build retains the known large generated-chunk warning.

## In progress / next
- **P4 — Per-slot tempo notes (2026-08-03):** added optional trimmed `tempoNotes` cues to saved-workout and structured-program exercise prescriptions and their instantiated workout slots. The shared editor now supports rep-based tempo cues such as `3-1-1`; standard and guided logging cards show the cue beside the prescription. Template/workout/program copies and portable/full JSON normalization preserve the additive field, while timed/activity slots and exercise replacement clear it; the cue remains presentation-only and never enters logged-set, recovery, volume, strength, or progression math. Updated `Programs-Spec.md`, `Saved-Workouts-Spec.md`, `Data-Model.md`, and the MacroFactor parity audit. No Dexie schema or backup-version change. Verification: focused coverage (161/161 across 5 files), full `npm --prefix app run test -- --run` (632/632 across 82 files), `npm --prefix app run lint` (0 errors; one pre-existing Settings test warning), production build plus `check:public-build`, and `git diff --check` passed. The build retains the known large generated-chunk warning.
- **P4 — Per-slot progression mode (2026-08-03):** added an additive optional `progressionMode` (`reps_first` / `weight_first`) to saved-workout and structured-program exercise prescriptions and their instantiated workout slots. The shared editor now offers Plan default, Reps first, and Weight first; the pure template recommendation path uses the slot override when present and otherwise keeps the plan-goal default. Timed/activity slots clear or ignore the mode, legacy rows and v1 template/program files default it to null, and full JSON backups validate and restore it without a Dexie schema or backup-version change. Template/workout/program copies preserve the field, and standard plus guided active cards make the selected strategy visible beside the prescription. Updated `Programs-Spec.md`, `Progression-Rules-Spec.md`, `Saved-Workouts-Spec.md`, `Data-Model.md`, `Feature-Inventory.md`, and both parity audits. Verification: focused operations/replacement/editor/card coverage (170/170 across 6 files), full `npm --prefix app run test -- --run` (630/630 across 82 files), `npm --prefix app run lint` (0 errors; one pre-existing Settings test warning), production build plus `check:public-build`, and `git diff --check` passed. The build retains the known large generated-chunk warning.
- **P4 — Per-slot rep-range progression (2026-08-03):** added backward-compatible optional `minReps` / `maxReps` bounds to saved/program exercise prescriptions and their instantiated workout slots. The shared saved-workout and program-day editor now exposes paired whole-number bounds; incomplete or reversed pairs are rejected, timed/activity slots clear the bounds, and legacy slots keep the plan goal's default range. Template/program starts pass a valid slot range into the pure progression engine, so recommendations add reps up to the slot maximum and reset to its minimum after load increases; active and guided cards display the range while keeping `targetReps` as the current target. Template copies, program copies, portable template/program files, full JSON backups, and old-row defaults preserve the additive fields without a Dexie schema or backup-version change. The logged set remains the source of truth. Updated `Programs-Spec.md`, `Progression-Rules-Spec.md`, `Saved-Workouts-Spec.md`, `Data-Model.md`, `Feature-Inventory.md`, and both parity audits. Verification: focused operations/Plan/standard-card/guided-card coverage (146/146 across 4 files), full `npm --prefix app run test -- --run` (626/626 across 82 files), `npm --prefix app run lint` (0 errors; one pre-existing Settings test warning), production build plus `check:public-build`, and `git diff --check` passed. The build retains the known large generated-chunk warning.
- **P4 — Equipment-free starter program (2026-08-03):** expanded the bundled offline starter-program catalog with **Bodyweight Base**, a four-week, three-day full-body plan whose twelve fixed prescriptions all resolve to normalized `body only` exercises. The existing Plan UI now surfaces it automatically alongside the other starters; materialization still creates only editable program/template records, carries the active gym profile snapshot, and creates no workouts or logged sets. Added catalog resolution and equipment-contract coverage. No schema, migration, backup, or engine change. Verification: focused catalog/operations/Plan coverage (114/114 across 3 files), full `npm --prefix app run test -- --run` (624/624 across 82 files), `npm --prefix app run lint` (0 errors; one pre-existing Settings test warning), production build plus `check:public-build`, and `git diff --check` passed. The build retains the known large generated-chunk warning.
- **P4 — Guided workout explainability parity (2026-08-03):** guided strength logging now exposes the generated slot's persisted **Why this exercise?** selection-reason disclosure, matching standard strength and activity cards while keeping progression recommendations separate as target-load guidance. Missing or legacy `selectionReasons` remains a safe empty state. No schema, migration, backup, logged-set, or derived-record change. Updated `Workout-Execution-Spec.md` and the Fitbod parity row. Verification: focused `GuidedExerciseLogCard.test.tsx` (15/15), full `npm --prefix app run test -- --run` (623/623 across 82 files), `npm --prefix app run lint` (0 errors; one pre-existing Settings test warning), production build plus `check:public-build`, and `git diff --check` passed. The build retains the known large generated-chunk warning.
- **P4 — Explain training-split tradeoffs (2026-08-03):** centralized the three generator-supported split options (Full Body, Upper / Lower, and Push / Pull / Legs) so onboarding and Plan show the same session pattern plus frequency-versus-focus tradeoff before the user saves a choice. The copy is presentation-only: split selection, recovery math, generated weekly ordering, persistence, backups, logged sets, and derived records are unchanged. Added pure option and UI coverage. No schema, migration, backup, or engine contract change. Verification: focused split/onboarding/Plan coverage (25/25 across 3 files), full `npm --prefix app run test -- --run` (622/622 across 82 files), `npm --prefix app run lint` (0 errors; one pre-existing Settings test warning), production build plus `check:public-build`, and `git diff --check` passed. The build retains the known large generated-chunk warning.
- **P4 — Exercise History detail metrics (2026-08-03):** added a pure `summarizeExerciseHistory` helper and a derived Exercise History metrics card for total volume, best-set volume, heaviest weight, total full reps, best-set reps, and total working sets. Valid history means non-warmup sets with positive full reps; timed, zero/negative-rep, and warm-up rows are excluded. Volume uses the existing total volume mix in kg-reps, including the exercise-specific bodyweight proxy; heaviest weight uses external `weightKg × multiplier`. No schema, backup, logged-set, or persisted-derived-record change. Updated `Data-Model.md`, `Feature-Inventory.md`, and the MacroFactor parity audit. Verification: focused helper/history coverage (11/11 across 2 files), full `npm --prefix app run test` (618/618 across 81 files), `npm --prefix app run lint` (0 errors; one pre-existing Settings test warning), production build plus `check:public-build`, and `git diff --check` passed. The build retains the known large generated-chunk warning.
- **P4 — Exercise History rep-max metrics (2026-08-03):** added a pure `estimateRepMaxes` helper that selects the best valid working-set est-1RM using the existing Epley, bodyweight-proxy, multiplier, and rep-cap contracts, then projects transparent 3RM and 10RM loads by inverting Epley. Exercise History now shows a derived **Best estimated rep maxes** card for 1RM, 3RM, and 10RM alongside the existing 1RM trend; warm-ups, timed rows, and unloaded exercises without a bodyweight model contribute no strength signal. No schema, backup, logged-set, or persisted-derived-record change. Updated `Strength-Scoring-Spec.md`, `Data-Model.md`, `Feature-Inventory.md`, and the MacroFactor parity audit. Verification: focused strength/history coverage (26/26 across 2 files), full `npm --prefix app run test` (615/615 across 80 files), `npm --prefix app run lint` (0 errors; one pre-existing Settings test warning), production build plus `check:public-build`, and `git diff --check` passed. The build retains the known large generated-chunk warning.
- **P4 — Program cycle comparison dashboard (2026-08-03):** added a derived Workout Home **Cycle Comparison** card for the active structured program. It selects the latest two cycle indexes that contain logged rep-based work from captured `Workout.programCycleIndex` provenance, rather than the advancing program pointer, and shows distinct logged sessions, working sets, full reps, and effective volume with the existing bodyweight proxy. In-progress logged rows count; planned rows without sets, warm-ups, timed rows, non-positive reps, and unresolved exercise links do not. A single-cycle state explains when another logged cycle is needed. No schema, backup, logged-set, program-pointer, or cached-derived-record change. Updated `Programs-Spec.md`, `Data-Model.md`, `Feature-Inventory.md`, and the MacroFactor parity audit. Verification: focused cycle/widget/Home coverage (15/15 across 3 files), full `npm --prefix app run test -- --run` (613/613 across 80 files), `npm --prefix app run lint` (0 errors; one pre-existing Settings test warning), production build plus `check:public-build`, and `git diff --check` passed. The build retains the known large generated-chunk warning.
- **P4 — Dashboard top exercises (2026-08-03):** added a derived current-week **Top Exercises** card to Workout Home, ranked by the existing total kg-reps contract with bodyweight-proxy load included. It follows the transient All logged workouts / Active program scope, shows up to three normalized exercises with working-set and full-rep counts, and excludes warm-ups, timed rows, non-positive reps, and unresolved exercise links. Added pure ranking and widget/Home scope coverage; no schema, backup, logged-set, or engine contract changed. Updated `Data-Model.md` and `Feature-Inventory.md`. Verification: focused ranking/widget/Home coverage (13/13 across 3 files), full `npm --prefix app run test -- --run` (607/607 across 78 files), `npm --prefix app run lint` (0 errors; one pre-existing Settings test warning), production build plus `check:public-build`, and `git diff --check` passed. The build retains the known large generated-chunk warning.
- **P4 — Dashboard volume mix (2026-08-03):** added a derived current-week **Volume Mix** card to Workout Home, reusing the existing All logged workouts / Active program scope. It separates external-load kg-reps from the conservative per-exercise bodyweight-proxy kg-reps used by the recovery and strength contracts; bodyweight movements with added load show both components, while warm-ups, timed rows, and unresolved exercises contribute no mix volume. The card shows total, percentages, empty state, working-set count, and kg/lb display units without adding or changing source rows, backup fields, or existing total-volume/recovery/target math. Updated `Data-Model.md` and `Feature-Inventory.md`. Verification: focused volume/VolumeMix/Home coverage (17/17 across 3 files), full `npm --prefix app run test` (603/603 across 76 files), `npm --prefix app run lint` (0 errors; one pre-existing Settings test warning), production build plus `check:public-build`, and `git diff --check` passed. The build retains the known large generated-chunk warning.
- **P4 — Home dashboard analytics scope (2026-08-03):** added a transient Workout Home toggle between **All logged workouts** and the current **Active program** when a structured program exists. The selected scope filters only the weekly-target, strength-trend, and recent-PR dashboard cards through the existing `Workout` → `WorkoutExercise` → `ExerciseSet` links; recovery, program adherence, body composition, and dedicated Body/Targets analytics keep their existing scopes. All values remain derived from logged sets, an unavailable active-program scope stays empty instead of silently falling back to the full log, and no schema, backup, or migration change was needed. Added pure scope-selection and Home interaction coverage and documented the contract in `Feature-Inventory.md`. Verification: focused analytics/Home/strength coverage (12/12 across 3 files), full `npm --prefix app run test` (599/599 across 75 files), `npm --prefix app run lint` (0 errors; one pre-existing Settings test warning), production build plus `check:public-build`, and `git diff --check` passed. The build retains the known large generated-chunk warning.
- **P4 — Program-safe in-session exercise replacement (2026-08-03):** kept replacement of an unlogged exercise in a program-derived workout session-only by default, then added an explicit opt-in choice to update that program day for future sessions. The update operation runs in one Dexie transaction, validates program provenance, the linked template, the no-logged-set guard, the original exercise/order match, and a known replacement before copying the current replacement into the source template; it clears movement-specific prescription advice and updates source timestamps without rewriting the current workout or any logged set. Manual/generated/template sessions retain the existing two-argument replacement behavior, and no schema, backup, or migration change was needed. Updated `Programs-Spec.md`, `Exercise-Replacement-Spec.md`, `Feature-Inventory.md`, and both parity audits. Verification: focused operations/active-card/parent-workout coverage (132/132 across 3 files), full `npm --prefix app run test -- --run` (596/596 across 74 files), `npm --prefix app run lint` (0 errors; one pre-existing Settings test warning), production build plus `check:public-build`, and `git diff --check` passed. The build retains the known large generated-chunk warning.
- **P4 — Persistent exercise-specific rest preferences (2026-08-03):** extended the existing durable `ExerciseFeedback` record with an optional 0–3600 second `restSeconds` target. The full exercise-detail feedback surface can save or clear the preference, compact workout surfaces show it when present, and generated strength/activity slots plus newly manually added exercises use it when no explicit slot prescription exists; saved-workout, program, and on-demand rest targets remain authoritative, and changing the preference never rewrites existing workouts or logs. Older Dexie rows and v1–v7 JSON backups default the additive field to null; exports include it without a schema or backup-version bump. Added generator explanation coverage, backup normalization/bounds coverage, and library-control coverage. Updated `Exercise-Feedback-Spec.md`, `Data-Model.md`, `Workout-Generator-Spec.md`, `Workout-Execution-Spec.md`, `Feature-Inventory.md`, `MacroFactor-Workouts-Feature-Audit.md`, and the Fitbod parity row. Verification: focused generator/operations/replacement/library coverage (147/147 across 4 files), full `npm --prefix app run test -- --run` (592/592 across 74 files), `npm --prefix app run lint` (0 errors; one pre-existing Settings test warning), production build plus `check:public-build`, and `git diff --check` passed. The build retains the known large generated-chunk warning.
- **P4 — Transient custom generated-session controls (2026-08-03):** extended Workout Home's today-only Pick Muscles flow with optional 10–180-minute duration, equipment-list, and bodyweight-only overrides. The generator applies each override to a copied `PlanConfig`, records the active choice in the generated workout's explanation, and leaves the saved plan, gym profile, weekly targets, templates, backups, logged sets, and derived records unchanged. Empty or invalid custom input is rejected in the UI; the pure helper clamps programmatic duration input and normalizes equipment labels. Updated `Workout-Generator-Spec.md`, `Feature-Inventory.md`, and the Fitbod parity row. Verification: focused generator + WorkoutHome coverage (56/56), full `npm --prefix app run test -- --run` (589/589 across 74 files), `npm --prefix app run lint` (0 errors; one pre-existing Settings test warning), production build plus `check:public-build`, and `git diff --check` passed. The build retains the known large generated-chunk warning.
- **P4 — Transient session rest override (2026-08-03):** added an active-workout control for an optional non-negative session-wide rest target. When applied, it takes precedence over authored per-round/per-slot rest for subsequent non-warm-up sets in standard, guided, cardio, and timed-interval logging; clearing it restores normal slot-first resolution with the Settings fallback. The override resets when the workout route changes, leaves the current timer unchanged, and never writes a workout, template, backup, logged-set, or derived record. Updated `Workout-Execution-Spec.md` and the Fitbod/MacroFactor rest-parity notes. Verification: focused `ActiveWorkout.test.tsx` (21/21), full `npm --prefix app run test -- --run` (586/586 across 74 files), `npm --prefix app run lint` (0 errors; one pre-existing Settings test warning), production build plus `check:public-build`, and `git diff --check` passed. The build retains the known large generated-chunk warning.
- **P4 — Guided logged-set correction (2026-08-03):** guided strength cards now let users edit an existing logged row's reps, partial reps, display weight, multiplier, RIR, failure flag, and note, with the same kg conversion and numeric sanitization as the logger. Deletion uses an explicit local confirmation; cancel and operation failures preserve the source row and retry surface. Updates and removals call the existing `updateSet`/`deleteSet` operations, so `ExerciseSet` remains the sole source of truth and no schema, Dexie, backup, or derived-record contract changed. Updated `Workout-Execution-Spec.md` and the Fitbod/MacroFactor parity audits. Verification: focused guided-card coverage (14/14), full `npm --prefix app run test -- --run` (585/585 across 74 files), `npm --prefix app run lint` (0 errors; one pre-existing Settings test warning), production build plus `check:public-build`, and `git diff --check` passed. The build retains the known large generated-chunk warning.
- **P4 — Movement-aware generated rest defaults (2026-08-03):** extended the pure generator config with a centralized movement profile: generated rep-based compound slots use `1.25×` the experience rest base, isolation slots use `0.75×`, and unknown movement types use `1×`, rounded to 15-second timer increments. Explicit `restSeconds` on saved, program, and on-demand prescriptions remains authoritative; the set-budget calculation keeps the experience base as its neutral average, and no schema, backup, logged-set, or persisted field changed. Updated `Workout-Generator-Spec.md`, `Workout-Execution-Spec.md`, `MacroFactor-Workouts-Feature-Audit.md`, and the Fitbod parity row. Verification: focused generator coverage (46/46), full `npm --prefix app run test -- --run` (584/584 across 74 files), `npm --prefix app run lint` (0 errors; one pre-existing Settings test warning), production build plus `check:public-build`, and `git diff --check` passed. The build retains the known large generated-chunk warning.
- **P4 — Hide completed warm-ups during active logging (2026-08-03):** added a transient per-card **Hide warm-ups** / **Show warm-ups** toggle to standard strength, guided strength, and activity logging. The default remains visible; hiding filters only the rendered persisted rows, keeps working rows and activity progress intact, and restores the same source rows when shown again. No `ExerciseSet`, Dexie, backup, derived-math, count, or completion contract changed. Added focused coverage for all three cards and updated `Workout-Execution-Spec.md`, `Activity-Logging-Spec.md`, and the Fitbod parity row. Verification: focused warm-up visibility/card coverage (41/41 across 3 files), full `npm --prefix app run test -- --run` (583/583 across 74 files), `npm --prefix app run lint` (0 errors; one pre-existing Settings test warning), production build plus `check:public-build`, and `git diff --check` passed. The build retains the known large generated-chunk warning.
- **P4 — Previous performance in active logging (2026-08-03):** added a read-only **Last Workout** panel to standard and guided strength cards. It selects the latest completed session containing the same exercise, excludes the current/planned/in-progress/empty sessions, combines duplicate same-exercise slots from that prior workout, and shows the exact logged warm-up/working rows with partial reps, display weight, RIR, and derived load. The existing **Copy Last** action remains scoped to the current session. The selector and reactive source-row hook add no table, field, backup, or derived-record contract. Updated `Workout-Execution-Spec.md` and the guided-workout parity row. Verification: focused previous-performance/card coverage (31/31 across 3 files), full `npm --prefix app run test -- --run` (580/580 across 74 files), `npm --prefix app run lint` (0 errors; one pre-existing Settings test warning), production build plus `check:public-build`, and `git diff --check` passed. The build retains the known large generated-chunk warning.
- **P4 — Historical post-workout report derivations (2026-08-03):** corrected completed reports so weekly muscle-target progress and recovery impact use all logged `ExerciseSet` rows up to the selected workout's completion time, with the full `WorkoutExercise` map resolving exercise involvement. Session-local volume, calories, PRs, and visible exercise detail remain scoped to the selected workout, and later workouts cannot contaminate an older report. Updated `Workout-Reports-Spec.md` and added regression coverage for prior/current inclusion, later-set exclusion, and session-local detail. No schema, backup, logged-set, or engine contract change. Verification: focused `enhancedWorkoutReport.test.ts` (3/3), full `npm --prefix app run test -- --run` (575/575 across 73 files), `npm --prefix app run lint` (0 errors; one pre-existing Settings test warning), production build plus `check:public-build`, and `git diff --check` passed. The build retains the known large generated-chunk warning.
- **P4 — Adjustable rest timer (2026-08-03):** added transient **Add 15 seconds** and **Remove 15 seconds** controls while a rest period is running or paused. Removal is disabled at 15 seconds or less so Skip remains the explicit dismissal path; Restart still returns to the original workout-slot prescription. The controls wrap for narrow phone layouts and never mutate `Workout`, `ExerciseSet`, backup, or Dexie state. Updated `Workout-Execution-Spec.md` and the rest-timer parity row. Verification: focused `RestTimer.test.tsx` (13/13), full `npm --prefix app run test -- --run` (574/574 across 73 files), `npm --prefix app run lint` (0 errors; one pre-existing Settings test warning), production build plus `check:public-build`, and `git diff --check` passed. The build retains the known large generated-chunk warning.
- **P4 — Browser storage usage visibility (2026-08-03):** added a read-only Settings estimate of origin-wide browser storage usage/quota with rounded, capped percentage reporting, explicit checking/unsupported/error states, manual refresh, and an 80% low-space warning. The estimate includes origin data and browser caches and remains advisory; persistence protection, JSON backup recovery, and optional exercise-photo cache clearing remain separate contracts. Added `Storage-Management-Spec.md` and linked it from the technical design and free-first launch plan. No Dexie table, backup field/version, service-worker, logged-set, or derived-record change. Verification: focused storage/Settings coverage (21/21 across 2 files), full `npm --prefix app run test -- --run` (572/572 across 73 files), `npm --prefix app run lint` (0 errors; one pre-existing Settings test warning), production build plus `check:public-build`, and `git diff --check` passed. The build retains the known large generated-chunk warning.
- **P4 — Restart completed programs (2026-08-03):** added an explicit, confirmed restart path for completed structured programs. Restart resets the existing program's cycle/day pointer to the first day, makes it active, demotes any other active program, and preserves the same program id, templates, historical workouts, and logged sets; duplicate remains available when an independent adherence history is wanted. Programs with no days or non-completed status are rejected before writes. Updated `Programs-Spec.md`, `Data-Model.md`, `Feature-Inventory.md`, and the Fitbod parity matrix. No Dexie table, backup-format, workout, logged-set, or derived-engine contract changed. Verification: focused restart/Plan coverage (21/21 across 2 files), full `npm --prefix app run test -- --run` (568/568 across 73 files), `npm --prefix app run lint` (0 errors; one pre-existing Settings test warning), production build plus `check:public-build`, and `git diff --check` passed. The build retains the known large generated-chunk warning.
- **P4 — Partial-repetition logging (2026-08-03):** added optional non-negative whole-count `ExerciseSet.partialReps` source data for rep-based standard and guided logging. The standard logger supports entry, Copy Last, and editing saved rows; guided logging supports manual and quick-entry carry-forward; history and completed reports show the preserved count. JSON backup normalization defaults the additive field to null for older v1–v7 records, current CSV export appends `partialReps` while accepting legacy 11-column imports, and the sample export remains current-format. Full-rep `reps` stays authoritative for effective load, volume, recovery, strength, PR, target-progress, and progression calculations until a separate transparent weighting rule is designed; timed/activity rows remain null. No Dexie table, migration, or backup-version change. Updated `Data-Model.md`, `Workout-Execution-Spec.md`, and the Fitbod/MacroFactor parity audits. Verification: focused partial-rep/backup/CSV/logger/report coverage (139/139 across 6 files), full `npm --prefix app run test -- --run` (564/564 across 72 files), `npm --prefix app run lint` (0 errors; one pre-existing Settings test warning), production build plus `check:public-build`, and `git diff --check` passed. The build retains the known large generated-chunk warning.
- **P4 — Program/template target RIR authoring (2026-08-03):** added an optional 0–10 `targetRir` to saved-workout and structured program-day prescriptions. The saved/program editors validate and persist the cue, template/program instantiation copies it into new rep-based workout slots, timed/activity slots clear it, and legacy v1–v7 JSON backups default it to null without a Dexie table, migration, or format-version change. Standard and guided loggers show the target and use it as an editable default for each new working set; warm-ups store `rir: null`, and actual logged `ExerciseSet.rir` remains the source of truth for progression. Updated the data model, execution/program/saved-workout contracts, and parity audits. Verification: focused database/editor/logger coverage (130/130 across 4 files), full `npm --prefix app run test -- --run` (561/561 across 72 files), `npm --prefix app run lint` (0 errors; one pre-existing Settings test warning), production build plus `check:public-build`, and `git diff --check` passed. The build retains the known large generated-chunk warning.
- **P4 — Best-effort rest-timer browser alerts (2026-08-03):** added an explicit **Enable browser alerts** action to the transient rest timer. The browser-owned permission is requested only from that user action; when an enabled timer reaches zero, the app prefers the installed service worker notification surface and falls back to the page Notification API, while unsupported/denied browsers remain silent and no permission state enters Dexie or JSON backup. Updated `Workout-Execution-Spec.md` and the rest-timer parity rows to distinguish this cue from reliable delivery after page termination or future scheduled reminders. Verification: focused browser-notification/rest-timer coverage (15/15 across 2 files), full `npm --prefix app run test -- --run` (557/557 across 72 files), `npm --prefix app run lint` (0 errors; one pre-existing Settings test warning), production build plus `check:public-build`, and `git diff --check` passed. The build retains the known large generated-chunk warning.
- **P4 — Per-round timed prescription schedules (2026-08-03):** extended the authored timed `WorkoutExercise` / `TemplateExercise` contract with optional exact `roundDurationsS` and `roundRestSeconds` arrays. Saved-workout and structured program-day editors now accept comma-separated one-value-per-round schedules, validate positive/non-negative seconds against `targetSets`, clear schedules when duration is removed or an exercise is replaced, and copy schedules through template/program import, duplication, and workout instantiation. The active logger selects the next non-warm-up round's duration and rest target after each successful log while actual `ExerciseSet.durationS` remains authoritative; legacy rows and v1–v7 backups/portable exports normalize missing schedules to null, with no Dexie or format-version change. Updated `Data-Model.md`, `Saved-Workouts-Spec.md`, `Programs-Spec.md`, `Activity-Logging-Spec.md`, and `On-Demand-Workouts-Spec.md`. Verification: focused operations/editor/logger coverage (121/121 across 4 files), full `npm --prefix app run test -- --run` (552/552 across 71 files), `npm --prefix app run lint` (0 errors; one pre-existing Settings test warning), production build plus `check:public-build`, and `git diff --check` passed. The build retains the known large generated-chunk warning.
- **P4 — Explicit active-workout discard confirmation (2026-08-03):** replaced the native one-tap Discard prompt with a local destructive confirmation that counts every current `ExerciseSet` row, explicitly includes warm-ups, warns for empty sessions, recommends Pause when the user may return, and keeps the session unchanged on Keep workout. The existing `deleteWorkout` operation remains the sole deletion path; completion is guarded against double taps, failures leave the dialog open and retryable, and successful deletion returns to Workout Home. No schema, Dexie, backup, logged-set, or derived-record contract changed. Updated `Workout-Execution-Spec.md` and the pause/stop parity row. Verification: focused `ActiveWorkout.test.tsx` (20/20), full `npm --prefix app run test -- --run` (549/549 across 71 files), `npm --prefix app run lint` (0 errors; one pre-existing Settings test warning), production build plus `check:public-build`, and `git diff --check` passed. The build retains the known large generated-chunk warning.
- **P4 — Post-workout full-backup reminder (2026-08-03):** added a local-data cue to completed workout reports with a one-click full JSON backup download, a dated filename, Settings link, inline success/failure status, and retryability after storage/download failure. The backup path reuses the existing complete `exportHypertrophyOSBackup` contract and remains separate from report text/card sharing; it does not mutate workouts, logged sets, or any persisted schema. Updated `Workout-Reports-Spec.md`, `Free-First-Launch-Plan.md`, and the workout-report parity row. Verification: focused `WorkoutDetail.test.tsx` (13/13), full `npm --prefix app run test -- --run` (546/546 across 71 files), `npm --prefix app run lint` (0 errors; one pre-existing Settings test warning), production build plus `check:public-build`, and `git diff --check` passed. The build retains the known large generated-chunk warning.
- **P4 — Derived active-workout finish confirmation (2026-08-03):** hardened the active Finish Workout path with a local confirmation surface derived from the current `ExerciseSet` rows. It reports non-warm-up working-set and distinct-exercise counts, warns clearly for empty sessions, excludes warm-ups, supports Keep editing, and guards completion against double taps while leaving failed completions retryable. Existing pause/discard/completion operations and logged-set source-of-truth behavior remain unchanged; no schema, Dexie, backup, or derived-record change was added. Updated `Workout-Execution-Spec.md` and the pause/stop parity row. Verification: focused `ActiveWorkout.test.tsx` (17/17), full `npm --prefix app run test -- --run` (544/544 across 71 files), `npm --prefix app run lint` (0 errors; one pre-existing Settings test warning), production build plus `check:public-build`, and `git diff --check` passed. The build retains the known large generated-chunk warning.
- **P4 — Fixed timed prescription authoring (2026-08-03):** extended the existing `TemplateExercise.targetDurationS` contract into the saved-workout and structured program-day editors. Users can now set an optional positive duration and fixed round count; timed slots clear rep/load advice and route through the existing duration logger, while blank duration returns to rep-based editing. Actual round durations remain authoritative `ExerciseSet.durationS` rows, with no new field/table/Dexie migration/backup version. Updated `Saved-Workouts-Spec.md`, `Programs-Spec.md`, `Activity-Logging-Spec.md`, `On-Demand-Workouts-Spec.md`, and the timed-interval parity notes. Verification: focused operations/saved-workout/program-day coverage (109/109 across 3 files), full `npm --prefix app run test -- --run` (542/542 across 71 files), `npm --prefix app run lint` (0 errors; one pre-existing Settings test warning), production build plus `check:public-build`, and `git diff --check` passed. Fixed per-round duration/rest variation and background notifications remain future work; the build retains the known large generated-chunk warning.
- **P4 — Multi-round timed interval presets (2026-08-03):** expanded the existing target-based activity contract so authored on-demand timed rows can prescribe a fixed positive round count instead of always one. Added the offline Cardio Interval Rounds session, round-progress copy in the activity logger, and target-duration carry-forward after each successful round; each actual round remains a separate `ExerciseSet` with the logged duration as source of truth. Generator-selected cardio/stretching slots remain one round, no new field/table/Dexie migration/backup version was added, and a user-authored interval editor/background notifications remain future work. Updated `On-Demand-Workouts-Spec.md`, `Activity-Logging-Spec.md`, and the timed-interval parity row. Verification: focused catalog/activity/UI coverage (18/18 across 3 files), full `npm --prefix app run test -- --run` (540/540 across 71 files), `npm --prefix app run lint` (0 errors; one pre-existing Settings test warning), production build plus `check:public-build`, and `git diff --check` passed. The build retains the known large generated-chunk warning.
- **P4 — Workout dashboard body-composition trend (2026-08-03):** added a derived Workout Home card for local body snapshots, showing the latest weight/body-fat values, changes from the previous available value, and bounded chronological sparklines. The card has an explicit empty state and links directly into the Body composition view through a small URL-driven tab entry point. The summary is pure and does not mutate `BodyMetric` rows; no schema, Dexie, backup, or engine contract changed. Updated `Feature-Inventory.md` and the body-composition parity note. Verification: focused body-summary/widget/Body coverage (11/11 across 3 files), full `npm --prefix app run test -- --run` (537/537 across 71 files), `npm --prefix app run lint` (0 errors; one pre-existing Settings test warning), production build plus `check:public-build`, and `git diff --check` passed. The build retains the known large generated-chunk warning.
- **P4 — Scheduled program boundary deloads (2026-08-03):** activated the existing `Program.deloadMode` contract end to end for `none`, `first_cycle`, and `last_cycle`. A pure program-deload engine now runs after ordinary current progression, reduces rep-based work by one set (minimum one), lowers positive loads by the configured 10% amount through the active equipment constraints, preserves recommended reps, explains blocked/no-load cases, uses saved prescriptions when history is absent, and skips timed or rep-less slots. Program starts apply the transformation without mutating program templates or logged-set history. Plan now exposes the choice for generated, saved-template, and bundled starter program creation plus future edits to existing programs; JSON export/backup shape remains unchanged. Updated `Programs-Spec.md`, `Progression-Rules-Spec.md`, `Data-Model.md`, and the Fitbod program parity row. Verification: focused program-deload/Plan/operations coverage (106/106 across 3 files), full `npm --prefix app run test -- --run` (531/531 across 69 files), `npm --prefix app run lint` (0 errors; one pre-existing Settings test warning), production build plus `check:public-build`, and final `git diff --check` passed. The build retains the known large generated-chunk warning.
- **P4 — Program-start progression adaptation (2026-08-03):** connected structured program starts to the existing pure progression engine. When a program day has recent working-set history, the operation uses the program goal to select reps-first or weight-first progression, applies current loading constraints, and copies the resulting targets, action, and explanation into the new `WorkoutExercise` rows. Slots without usable history retain their saved prescription; duration-based activity slots are excluded; program-owned templates and logged-set history remain unchanged. This closes the gap between saved-template adaptation and program execution without adding schema, backup, or Dexie versions. Updated `Programs-Spec.md`, `Progression-Rules-Spec.md`, `Data-Model.md`, and the Fitbod program parity row. Verification: focused operations/progression coverage (91/91 across 2 files), full `npm --prefix app run test -- --run` (525/525 across 68 files), `npm --prefix app run lint` (0 errors; one pre-existing Settings test warning), production build plus `check:public-build`, and `git diff --check` passed. The build retains the known large generated-chunk warning.
- **P4 — Authored on-demand cardio and mobility sessions (2026-08-03):** extended the fully offline ready-to-start catalog from twelve to fourteen sessions with Steady Cardio Starter and Mobility Reset. Timed cardio/stretching prescriptions use the existing optional `targetDurationS` starting value, resolve only to the correct normalized activity categories, carry through the existing template-to-workout builder, and route into the existing duration logger where the actual `ExerciseSet.durationS` remains authoritative. Workout Home labels timed entries before start. No new table, Dexie version, backup field, workout/log model, or second activity path was added. Updated `On-Demand-Workouts-Spec.md`, `Activity-Logging-Spec.md`, `Data-Model.md`, and the Fitbod parity row. Verification: focused `npm --prefix app run test -- --run src/lib/onDemandWorkouts.test.ts src/db/operations.test.ts src/ui/widgets/OnDemandWorkoutSection.test.tsx src/features/workout/ActivityLogCard.test.tsx src/features/workout/ActiveWorkout.test.tsx` (112/112 across 5 files), full `npm --prefix app run test -- --run` (523/523 across 68 files), `npm --prefix app run lint` (0 errors; one pre-existing Settings test warning), production build plus `check:public-build`, and `git diff --check` passed. The build retains the known large generated-chunk warning.
- **P4 — Rest-timer execution polish (2026-08-03):** expanded the transient workout rest timer with pause/resume that retains the remaining countdown, restart/skip controls, finite non-negative time normalization, an accessible live status, and best-effort device vibration alongside the existing audio completion cue. The timer remains local UI state: no `Workout`, `ExerciseSet`, Dexie, backup, or derived-engine contract changed. Updated `Workout-Execution-Spec.md` and the Fitbod parity row. Verification: focused `npm --prefix app run test -- --run src/features/workout/RestTimer.test.tsx` (10/10), full `npm --prefix app run test -- --run` (520/520 across 68 files), `npm --prefix app run lint` (0 errors; one pre-existing Settings test warning), production build plus `check:public-build`, and `git diff --check` passed. The build retains the known large generated-chunk warning.
- **P4 — Authored starter-program catalog (2026-08-03):** added three fully bundled, offline-resolvable starter programs — Starter Full Body, Upper / Lower Base, and Push / Pull / Legs Base — to the Plan tab. Selecting one materializes fresh editable program-owned manual template days and fixed positive sets/reps/rest prescriptions through the existing program flow; it creates no `Workout` or `ExerciseSet` rows, keeps the logged-set source-of-truth contract, carries the active gym profile snapshot, and remains portable through the existing JSON program export/backup format without a schema or version change. Updated `Programs-Spec.md` and the Fitbod program parity row. Verification: focused `npm --prefix app run test -- --run src/lib/starterPrograms.test.ts src/db/operations.test.ts src/features/plan/PlanScreen.test.tsx` (100/100 across 3 files), full `npm --prefix app run test -- --run` (519/519 across 68 files), `npm --prefix app run lint` (0 errors; one pre-existing Settings test warning), production build plus `check:public-build`, and `git diff --check` passed. The build retains the known large generated-chunk warning.
- **P4 — Expanded offline on-demand workout catalog (2026-08-03):** grew the bundled ready-to-start catalog from eight to twelve authored sessions by adding cable push/triceps, barbell lower-body, dumbbell lower/pull, and bodyweight core/conditioning options. Every new entry uses existing normalized exercise names with positive fixed sets/reps/rest prescriptions, so the existing offline card, start operation, active logger, template-save flow, and zero-set source-of-truth contract are reused. Updated `On-Demand-Workouts-Spec.md` and the Fitbod parity row. No schema, backup, plan, recovery, or catalog-mutation change. Verification: focused `npm --prefix app run test -- --run src/lib/onDemandWorkouts.test.ts src/ui/widgets/OnDemandWorkoutSection.test.tsx src/db/operations.test.ts` (85/85 across 3 files), full `npm --prefix app run test -- --run` (514/514 across 67 files), `npm --prefix app run lint` (0 errors; one pre-existing Settings test warning), production build plus `check:public-build`, and `git diff --check` passed. The build retains the known large generated-chunk warning.
- **P4 — Reviewed secondary-muscle normalization: Air Bike (2026-08-03):** added one source-preserving, app-authored link for Air Bike → Lower Back and Hips / Adductors. Its source instructions explicitly combine cross-body trunk flexion with alternating knee drive; the normalized view adds canonical ids 5 and 13 at weight 0.5 while preserving both raw JSON copies and all other metadata. The remaining source rows are still intentionally untouched where a second canonical target would be speculative. No schema, backup, logged-set, or engine-contract change. Verification: focused `npm --prefix app run test -- --run src/db/content.test.ts` (15/15), full `npm --prefix app run test -- --run` (514/514 across 67 files), `npm --prefix app run lint` (0 errors; one pre-existing Settings test warning), production build plus `check:public-build`, source-JSON diff check (no changes), and `git diff --check` passed. The build retains the known large generated-chunk warning.
- **Free-first launch direction** documented in `Free-First-Launch-Plan.md`: ship the existing React/Vite app as a static installable PWA first (Cloudflare Pages/GitHub Pages-class hosting), keep GitHub as the open-source home, real-device test JSON backup/restore before account sync, and delay iOS/Android app stores until native/platform features justify the cost.
- **P4 — Local-first parity & PWA** started. ✅ Plate calculator, configurable bar/plate inventory, barbell-aware loading steps, machine-specific load inventory, PWA/self-host foundation, Body-tab body composition, local progress photos, full JSON backup/restore, first-run onboarding, plan schedule/focus/limitation/loading controls, structured movement-limit tags, variable-length circuit execution, strength timed-interval execution, generated warm-up prescriptions, conservative max-effort readiness prompts, fitness-discipline selection, baseline plan preference toggles, pick-muscles generation, copyable/shareable workout reports with local SVG card export, the pure progression-rules engine, progression-aware generated prescriptions and explainability, active-workout progression explanations, RIR/failure effort logging, first guided workout mode, named gym profiles, saved workouts/templates with inline prescription editing and exercise replacement, structured programs (ordered template days + weekly schedule + transparent progression rules, including portable program JSON), and local custom exercise records are done. The source tree is now host-ready; remaining launch actions are real-device QA, choosing a public static host, and the remaining content/data review.
- **P5 — Native/platform & optional community** is now separated from P4. Needs deliberate future architecture: optional self-hosted sync, Apple Health/Watch/widgets/Live Activities, Android Health Connect/Wear OS, Strava/Fitbit, Bluetooth heart rate, exercise percentiles/aggregate benchmarks, coach chat, and optional Clubs/community.
- **Content/data tasks** still pending: validate the now-bundled exercise-image catalog on real devices, add exact licensed images for HypertrophyOS-authored text-only entries, and continue auditing newer hypertrophy movement names. The raw source audit still shows 87 missing mechanic and 30 missing/null force values; runtime normalization now covers the five missing instruction rows, eight force fallbacks, six mechanic fallbacks, plus 199 reviewed secondary-muscle links, while 73 source rows have an explicit reviewed primary-only outcome.

## Done
- **P4 — User-triggered PWA service-worker updates (2026-08-03):** closed the installed-PWA stale-shell gap by making first install activate immediately while later service-worker versions wait for an explicit `SKIP_WAITING` action. Settings now detects a waiting worker, explains that local workouts/backups are preserved, and reloads only after `controllerchange`; browsers without service-worker support stay unchanged. The public-build checker enforces the lifecycle boundary, and the Offline Content / free-first / self-hosting docs now describe the update contract. No Dexie, backup, logged-set, or cache-data deletion behavior changed. Verification: focused coverage (13/13 across 2 files), full `npm --prefix app run test -- --run` (514/514 across 67 files), `npm --prefix app run lint` (0 errors; one pre-existing Settings test warning), production build plus `check:public-build`, and `git diff --check` passed. The build retains the known large generated-chunk warning.
- **P4 — Custom cardio and stretching activity records (2026-08-03):** extended local custom exercise records with backward-compatible `strength`, `cardio`, and `stretching` categories. The Library form now persists the selected category and explains that custom activities use duration-based logging; the existing activity card handles manual workout selection without new logged-set fields, Dexie tables, or a backup-version change. Backup normalization accepts the new categories while retaining old strength rows, and automated cardio/stretching generator candidates explicitly exclude custom records so user-authored activities are never silently recommended; custom strength generation remains unchanged. Updated `Custom-Exercise-Spec.md`, `Activity-Logging-Spec.md`, `Data-Model.md`, and the Fitbod parity row. Verification: focused coverage (88/88 across 4 files), full `npm --prefix app run test -- --run` (511/511 across 66 files), `npm --prefix app run lint` (0 errors; one pre-existing Settings test warning), production build plus `check:public-build`, and `git diff --check` passed. The build retains the known large generated-chunk warning.
- **P4 — Expanded offline on-demand workout catalog (2026-08-03):** grew the bundled ready-to-start catalog from four to eight authored sessions: bodyweight, dumbbell, barbell, cable/gym pull, and kettlebell options. Every reference resolves to the normalized bundled exercise index before the session is shown; starting still creates the existing template-sourced `Workout` plus ordered prescription rows and zero logged sets, with no schema, backup, plan, recovery, or catalog mutation. Updated `On-Demand-Workouts-Spec.md` and the Fitbod parity row. Verification: focused catalog/start/UI coverage (90/90 across 4 files), full `npm --prefix app run test -- --run` (507/507 across 66 files), `npm --prefix app run lint` (0 errors; one pre-existing Settings test warning), production build plus `check:public-build`, and `git diff --check` passed. The build retains the known large generated-chunk warning.
- **P4 — Past-workout backfill and completed-session editing (2026-08-03):** added an explicit History flow for creating a dated completed manual workout shell, then reuses the existing active logger to add exercises, sets, notes, effort, feedback, supersets, and templates without changing the completed status or creating a second session. Completed reports now expose `Edit Workout`, and the logger returns with `Done editing`; invalid dates are rejected, local date conversion is calendar-safe, and empty names use a safe fallback. The contract is documented in `Workout-Execution-Spec.md` and the Fitbod pause/stop parity row. No schema, backup, engine, or logged-set source-of-truth change. Verification: focused backfill/date/logger/detail coverage (109/109 across 5 files), full `npm --prefix app run test -- --run` (506/506 across 66 files), `npm --prefix app run lint` (0 errors; one pre-existing Settings test warning), production build plus `check:public-build`, and `git diff --check` passed. The build retains the known large generated chunk warning.
- **P4 — Local workout-card export (2026-08-03):** added a pure, dependency-free SVG card builder for completed reports and an `Export Card` action that downloads a safe workout-based filename from the same derived duration, volume, calorie, exercise, and set inputs as the detail screen. User text is XML-escaped and long sessions are bounded to a compact summary; the card contains report data only, makes no network requests, and does not change Dexie, backup, or logged-set state. Updated the workout-report contract and Fitbod sharing row. Verification: focused card/detail coverage (13/13 across 2 files), full `npm --prefix app run test -- --run` (499/499 across 64 files), `npm --prefix app run lint` (0 errors; one pre-existing Settings test warning), production build plus `check:public-build`, and `git diff --check` passed. The build retains the known large generated chunk warning.
- **P4 — Exercise-diversity explanation surface (2026-08-03):** made the existing Consistent/Balanced/Varied behavior explicit in the Plan tab with a shared pure description table, and added a deterministic `generationReasons` entry to every generated session so the completed-workout “Why this workout?” disclosure records the active rotation preference. The wording matches the actual ranking behavior: continuity for familiar eligible lifts, neutral balance, or eligible not-recently-used lifts when possible; recovery, equipment, limitations, feedback, focus, and eligibility guards remain authoritative. Updated `Generator-Explainability-Spec.md` and the Fitbod parity row. No schema, backup, logged-set, or engine-tuning changes. Verification: focused generator/Plan coverage (60/60 across 2 files), full `npm --prefix app run test -- --run` (496/496 across 63 files), `npm --prefix app run lint` (0 errors; one pre-existing Settings test warning), production build plus `check:public-build` passed, and final `git diff --check` passed. The build retains the known large generated chunk warning.
- **P4 — Current-plan generated multi-week programs (2026-08-03):** added a spec-backed Plan-tab flow that snapshots the existing pure generator across the configured weekly split (repeating Full Body, alternating Upper/Lower, or cycling Push/Pull/Legs), creates generated program-owned template days with prescribed sets/reps/kg, optional timed and warm-up metadata, and retains day notes. The atomic operation reuses the same recovery, weekly-target, progression, equipment, variability, feedback, and bodyweight context as a generated session; it creates only a library `Program`, `WorkoutTemplate`, and `TemplateExercise` records, never a `Workout` or `ExerciseSet`, and rejects empty generated days before persistence. Users can edit each generated day through the existing future-prescription/replacement UI. Updated `Programs-Spec.md`, `Workout-Generator-Spec.md`, and the Fitbod parity row. Verification: focused generator/program/Plan coverage (133/133 across 3 files), full `npm --prefix app run test -- --run` (492/492 across 63 files), `npm --prefix app run lint` (0 errors; one pre-existing Settings test warning), production build plus `check:public-build` passed, and `git diff --check` passed; source data and backup format unchanged. The build retains the known large generated chunk warning.
- **P4 — Reviewed secondary-muscle normalization: direct crunch and sit-up family (2026-08-03):** added ten source-preserving, app-authored links for Ab Crunch Machine, Crunch - Hands Overhead, Crunch - Legs On Exercise Ball, Crunches, Decline Crunch, Exercise Ball Crunch, Frog Sit-Ups, Sit-Up, Weighted Crunches, and Weighted Sit-Ups - With Bands → Lower Back. Each source row labels abdominals as primary and explicitly describes trunk flexion with lower-back stabilization or contact; the normalized view adds canonical id 5 at weight 0.5 while preserving both raw JSON copies and all other metadata. Coverage is now 196 unique runtime backfill keys, leaving 76 of the original 272 source rows for future review; the normalized Lower Back weighted-load total increases from 91.0 to 96.0. Verification: focused content coverage (15/15), full `npm --prefix app run test -- --run` (485/485 across 63 files), `npm --prefix app run lint` (0 errors; one pre-existing Settings test warning), production build plus `check:public-build`, source JSON unchanged, and `git diff --check` passed. The build retains the known large generated chunk warning.
- **P4 — Structured program-day exercise replacement (2026-08-03):** extended the program-source contract so each structured program-day editor can reuse the deterministic muscle/equipment/experience/limitation/feedback ranker and offer ranked alternatives with reasons. The program-scoped transaction verifies ownership and a known different exercise, preserves slot identity/order/focus/group plus target sets/reps/rest, clears stale exercise-specific weight/timed-duration/warm-up advice, updates the day and owning program timestamps together, and never rewrites workouts or logged sets. Updated the exercise-replacement/program specs and parity matrix. Verification: focused program replacement/editor coverage (24/24 across 2 files), full `npm --prefix app run test -- --run` (485/485 across 63 files), `npm --prefix app run lint` (0 errors; one pre-existing Settings test warning), production build plus `check:public-build`, and `git diff --check` passed. The build retains the known large generated chunk warning.
- **P4 — Reviewed secondary-muscle normalization: loaded spinal-flexion crunch family (2026-08-03):** added four source-preserving, app-authored links for Cable Crunch, Cable Seated Crunch, Rope Crunch, and Standing Rope Crunch → Lower Back. Each source row labels abdominals as primary and explicitly describes loaded spinal flexion or lower-back positioning/stabilization; the normalized view adds canonical id 5 at weight 0.5 while preserving both raw JSON copies and all other metadata. Corrected the dataset coverage inventory to the actual 186 unique runtime backfill keys, leaving 86 of the original 272 source rows for future review; the normalized Lower Back weighted-load total increases from 89.0 to 91.0. Verification: focused content coverage (15/15), full `npm --prefix app run test -- --run` (483/483 across 63 files), `npm --prefix app run lint` (0 errors; one pre-existing Settings test warning), production build plus `check:public-build`, source JSON unchanged, and `git diff --check` passed. The build retains the known large generated chunk warning.
- **P4 — Program-day prescription editing (2026-08-03):** added an inline editor to each structured-program day so future target sets, reps, weight in kg, and rest can be changed without leaving the Plan tab. The program-scoped operation verifies that the slot belongs to the supplied program, reuses the same finite/non-negative and whole-value normalization as standalone saved workouts, preserves slot identity/order/focus/group plus timed/warm-up metadata, updates the day and owning program timestamps in one Dexie transaction, and never rewrites workouts or logged sets. Extracted the prescription form for reuse by Plan and Workout, updated the Programs contract and Fitbod parity matrix, and added program operation plus Plan-screen interaction coverage. Verification: focused program/editor coverage (22/22 across 3 files), full `npm --prefix app run test -- --run` (483/483 across 63 files), `npm --prefix app run lint` (0 errors; one pre-existing Settings test warning), production build plus `check:public-build`, and `git diff --check` passed. The build retains the known large generated chunk warning.
- **P4 — Saved-workout exercise replacement (2026-08-03):** added a ranked `Replace` picker to standalone saved-workout editing, reusing the deterministic muscle/equipment/experience/limitation/feedback ranker from active sessions. The template operation validates the selected exercise, preserves slot identity/order/focus/grouping, target sets/reps, and rest, clears stale exercise-specific weight/timed-duration/warm-up advice, updates the template timestamp atomically, and never rewrites existing workouts or logged sets. Updated the saved-workout and replacement contracts plus the Fitbod parity matrix. Verification: focused database/replacement/editor tests (88/88), full `npm --prefix app run test -- --run` (480/480 across 63 files), `npm --prefix app run lint` (0 errors; one pre-existing Settings test warning), production build plus `check:public-build`, and `git diff --check` passed.
- **P4 — Saved-workout prescription editing (2026-08-03):** added an explicit inline editor for saved workout exercise slots. Users can change future target sets, reps, weight in kg, and rest seconds; the single local transaction preserves slot identity/order/focus/grouping plus timed-interval and warm-up fields, updates the template timestamp, and never rewrites existing workouts or logged sets. Blank nullable targets remain supported, numeric inputs are sanitized at the operations boundary, and no Dexie schema or backup-format change was needed. Updated `Saved-Workouts-Spec.md` and added pure operation plus Workout Home interaction coverage. Verification: focused database/editor tests (79/79), full `npm --prefix app run test -- --run` (475/475 across 63 files), `npm --prefix app run lint` (0 errors; one pre-existing Settings test warning), production build plus `check:public-build`, and `git diff --check` passed.
- **P4 — Generated warm-up prescriptions (2026-08-02):** implemented the Workout Generator Stage 6 warm-up contract as optional `warmupSets` prescriptions on eligible heavy compounds: centralized 5-rep/50% and 3-rep/75% ramps are rounded through each exercise's kg loading increment, remain strictly below the working target, deduplicate when low loads collapse to one valid step, and warm each primary muscle once in generated order. Prescriptions remain plans, not `ExerciseSet` rows; standard and guided loggers expose explicit buttons that write exact `isWarmup` sets, while manual/legacy slots retain the existing fallback suggestions. Generated warm-up slots stay outside automatic and manual circuits; templates, program starts, JSON backup/restore, and old-row null defaults carry the optional field, and exercise replacement clears stale warm-up/duration prescriptions. No Dexie table or backup-version change. Verification: focused coverage (151/151 across 6 files), full `npm --prefix app run test -- --run` (473/473 across 63 files), `npm --prefix app run lint` (0 errors; one pre-existing Settings test warning), production build plus `check:public-build`, and `git diff --check` passed. The build retains the known large generated chunk warning.
- **P4 — Strength timed-interval execution (2026-08-02):** made `PlanConfig.timedIntervalsEnabled` functional for generated workouts by converting at most one non-focus strength-family slot into a deterministic duration prescription (default one round), preferring body-only candidates and keeping the slot outside focus and superset/circuit grouping. Standard and guided active-workout views route the slot through the existing countdown-backed activity logger, initialize the target as a starting value, and persist only actual duration in the existing `ExerciseSet.durationS` source field. Template/program copying and JSON backup normalization carry the optional `targetDurationS` field with null defaults for legacy rows. No Dexie table or backup-version change. Verification: focused coverage (133/133 across 5 files), full `npm --prefix app run test -- --run` (467/467 across 63 files), `npm --prefix app run lint` (0 errors; one pre-existing Settings test warning), production build plus `check:public-build`, and `git diff --check` passed. The build retains the known large generated chunk warning.
- **P4 — Variable-length circuit execution (2026-08-02):** extended `Superset-Execution-Spec.md` and `Workout-Generator-Spec.md` so the pure generator can form deterministic two- or three-member `supersetGroup` blocks from non-competing strength slots, with a centralized `maxCircuitMembers` bound, reduced rest, contiguous ordering, and focus/activity exclusions. Existing active-workout sections now label pairs as supersets and three-or-more-member groups as circuits with round-based instructions; no schema, backup, or logged-set behavior changed. Verification: focused coverage (53/53 across 3 files), full `npm --prefix app run test -- --run` (462/462 across 63 files), `npm --prefix app run lint` (0 errors; one pre-existing Settings test warning), production build plus `check:public-build`, and `git diff --check` passed. The build retains the known large generated chunk warning.
- **P4 — Conservative max-effort / PR prompts (2026-08-02):** added `Max-Effort-Prompt-Spec.md` and a pure readiness engine that considers only familiar strength lifts with at least three recent sessions and four valid working sets, recovered primary muscles, stable recent est-1RM performance, no recent failure, and a seven-day PR cooldown. Workout Home now shows at most one derived `Controlled top set` card with the exercise, current est-1RM, transparent reasons, and strict-technique framing; it never prescribes a one-rep max, creates a workout, or persists prompt state. Verification: focused coverage (12/12 across 3 files), full `npm --prefix app run test -- --run` (459/459 across 63 files), `npm --prefix app run lint` (0 errors; one pre-existing Settings test warning), production build plus `check:public-build`, and `git diff --check` passed. The build retains the known large generated chunk warning.
- **P4 — Structured movement limitations (2026-08-02):** added `Movement-Limitations-Spec.md` and a typed `PlanConfig.limitationTags` contract with six conservative movement-family filters. Onboarding and My Plan persist ordered, deduplicated tags; old IndexedDB rows and JSON backups default the new field to empty. New generated recommendations and replacement candidates filter only explicit exercise-name/instruction/category markers, emit the active labels in generation explanations, and never alter existing workouts, templates, programs, or logged sets. The existing free-form limitation note remains advisory and is never parsed; pregnancy mode and medical modification remain out of scope. Verification: focused coverage (139/139 across 7 files), full `npm --prefix app run test -- --run` (451/451 across 61 files), `npm --prefix app run lint` (0 errors; one pre-existing Settings test warning), production build plus `check:public-build`, and `git diff --check` passed. The build retains the known large generated chunk warning.
- **P4 — Fitness discipline plan dimension (2026-08-02):** added a persisted `PlanConfig.fitnessDiscipline` contract with backward-compatible `general_fitness`, `bodybuilding`, `powerlifting`, and `olympic_weightlifting` presets. Onboarding and My Plan now expose the selector; full JSON backups restore old files to the neutral default; and the pure generator applies centralized, explainable movement-ranking bonuses for targeted isolation, compound competition-lift patterns, or clean/snatch/jerk patterns while retaining the existing primary goal and rep-range behavior. Updated `Data-Model.md`, `Workout-Generator-Spec.md`, and the Fitbod parity matrix. Verification: focused coverage (122/122), full `npm --prefix app run test -- --run` (438/438 across 60 files), `npm --prefix app run lint` (0 errors; one pre-existing Settings test warning), production build plus `check:public-build`, and `git diff --check` passed.
- **P4 — Fitbod parity matrix design/code sync (2026-08-02):** ran a read-only source/design reconciliation across the schema, canonical 14-group taxonomy, pure engine configuration boundaries, logged-set source-of-truth invariant, and local-first scope; no new code/design drift was found. Corrected the parity matrix so shipped saved workouts and adaptation options, structured Programs, guided logging, RIR/failure capture, focus/deprioritized muscle controls, exact equipment inventories, body composition, and local progress-photo comparison are no longer reported as missing. Remaining partials are explicit (wearable/platform surfaces, smart authored programs, band/per-machine refinements, richer per-program focus scopes, and optional sync). No app schema, backup, engine, or runtime behavior changed. Verification: targeted design-sync checks and `git diff --check` passed.
- **P4 — Workout Home schedule context (2026-08-02):** added `Workout-Schedule-Surface-Spec.md` and a pure local-calendar projection over the existing Plan/Program schedule fields. Workout Home now shows `Training day · N min`, `Rest day · next <weekday>`, or `Rest day · no days set`, with an `Edit schedule` link; an active Program schedule takes precedence over the general PlanConfig schedule. This is informational only: no reminders, workout creation, record mutation, schema, or backup change. Verification: focused schedule-helper and Workout Home coverage (8/8), full `npm --prefix app run test -- --run` (435/435 across 60 files), `npm --prefix app run lint` (0 errors; one pre-existing Settings test warning), production build plus `check:public-build`, and `git diff --check` passed.
- **P4 — Guided logging notes and exercise feedback parity (2026-08-02):** extended the guided strength logger with the existing `ExerciseSet.note` contract: manual and quick-log entries accept trimmed optional notes, Copy Last carries the prior working note, successful writes clear the field, and failed writes remain retryable. Added the shared compact exercise-feedback control so guided sessions persist the same 1–5 rating and recommend-more/neutral/less/exclude preference records as other workout surfaces. No schema, backup, engine, or source-of-truth change. Verification: focused GuidedExerciseLogCard coverage (8/8), full `npm --prefix app run test -- --run` (429/429 across 59 files), `npm --prefix app run lint` (0 errors; one pre-existing Settings test warning), production build plus `check:public-build`, and `git diff --check` passed.
- **P4 — Visible gym profile context on Workout Home (2026-08-02):** added `Gym-Profile-Surface-Spec.md` and made the Workout tab show the active profile or inline Plan context, equipment count, and loading step, with compact profile switching through the existing `applyGymProfile` operation and a Plan editor link. Profile switching changes only `PlanConfig`; active `Workout`/`WorkoutExercise`/`ExerciseSet` records remain untouched. Synced the Fitbod parity audit and Technical Design index. No schema, backup, or logged-set change. Verification: focused Workout Home coverage (2/2), full `npm --prefix app run test -- --run` (428/428 across 59 files), `npm --prefix app run lint` (0 errors; one pre-existing Settings test warning), production build plus `check:public-build`, and `git diff --check` passed.
- **P4 — Storage persistence status in Settings (2026-08-02):** exposed the browser's local-storage protection state so launchers can tell whether local app data is `persistent`, `best-effort`, unsupported, or unavailable, and added a user-triggered retry for the existing persistence request. The launch plan now documents the advisory surface and keeps JSON backups as the recovery contract. No Dexie, backup, schema, or logged-set behavior changed. Verification: focused storage/settings coverage (16/16), full `npm --prefix app run test -- --run` (427/427 across 59 files), `npm --prefix app run lint` (0 errors; one pre-existing Settings test warning), production build plus `check:public-build`, and `git diff --check` passed.
- **P4 — Resumable paused workouts (2026-08-02):** closed the Workout execution gap where `Pause` persisted `status = planned` but Workout Home only surfaced `in_progress`. Added `Workout-Execution-Spec.md` and wired the existing `planned` status as the paused local-session state: pause preserves Workout/WorkoutExercise/ExerciseSet records, Workout Home lists paused sessions newest-first, Resume prevents duplicate/concurrent activation, restores the selected session to `in_progress`, and navigates back into its existing log. Synced Data-Model and Fitbod/MacroFactor audit language. No schema, backup-version, or logged-set change. Verification: focused pause/resume coverage (84/84 across 3 files), full `npm --prefix app run test -- --run` (424/424 across 59 files), `npm --prefix app run lint` (0 errors; one pre-existing Settings test warning), production build plus `check:public-build`, and `git diff --check` passed.
- **P4 — Explicit local-data guidance (2026-08-02):** clarified the Settings install guidance so users can see that workouts, plans, settings, custom exercises, and body data remain in the current browser on the current device, with no account sync yet. The launch plan now records this same-device explanation as implemented while retaining the real-device install/offline and backup validation gate. No schema, backup, or logged-set behavior changed. Verification: focused Settings coverage (9/9) and `git diff --check` passed.
- **P4 — Reviewed secondary-muscle normalization: explicit oblique crunch family (2026-08-02):** added six source-preserving, app-authored links for Alternate Heel Touchers, Cross-Body Crunch, Decline Oblique Crunch, Elbow to Knee, Oblique Crunches, and Oblique Crunches - On The Floor → Lower Back. Each source row labels abdominals as primary, has no source secondary-muscle list, and explicitly describes lateral trunk flexion or spinal rotation; the normalized view adds canonical id 5 at weight 0.5 while preserving all raw metadata. Both raw dataset copies remain unchanged. No schema, backup, or engine-contract change. Verification: focused `npm --prefix app run test -- --run src/db/content.test.ts` (15/15), full `npm --prefix app run test -- --run` (419/419 across 58 files), `npm --prefix app run lint` (0 errors; one pre-existing Settings test warning), production build plus `check:public-build`, source JSON unchanged, and `git diff --check` passed.
- **P4 — Reviewed secondary-muscle normalization: lateral core stretch family (2026-08-02):** added two source-preserving, app-authored links for Seated Overhead Stretch and Standing Lateral Stretch → Lower Back. Both source rows label abdominals as primary, have no source secondary-muscle list, and explicitly incline the torso laterally with an overhead arm, matching the reviewed side-bend/twist stabilization policy; the normalized view adds canonical id 5 at weight 0.5 while preserving all raw metadata. Both raw dataset copies remain unchanged. No schema, backup, or engine-contract change. Verification: focused `npm --prefix app run test -- --run src/db/content.test.ts` (15/15), full `npm --prefix app run test -- --run` (419/419 across 58 files), `npm --prefix app run lint` (0 errors; one pre-existing Settings test warning), production build plus `check:public-build`, source JSON unchanged, and `git diff --check` passed.
- **P4 — Reviewed secondary-muscle normalization: loaded torso rotation (2026-08-02):** added one source-preserving, app-authored link for Torso Rotation → Lower Back. Its source row labels abdominals as primary and explicitly holds an exercise ball at arm's length while rotating the trunk, matching the existing reviewed loaded side-bend/twist rationale; the normalized view adds canonical id 5 at weight 0.5 while preserving all raw metadata. Both raw dataset copies remain unchanged. No schema, backup, or engine-contract change. Verification: focused `npm --prefix app run test -- --run src/db/content.test.ts` (15/15), full `npm --prefix app run test -- --run` (419/419 across 58 files), `npm --prefix app run lint` (0 errors; one pre-existing Settings test warning), production build plus `check:public-build`, source JSON unchanged, and `git diff --check` passed.
- **P4 — Daily active-day strength trends (2026-08-02):** aligned the strength trend engine with `Strength-Scoring-Spec.md`'s one-point-per-active-day contract. Overall, per-muscle, and per-exercise series now group logged sets by local training day, compute each point as of that day's end while excluding future sets, and retain the configured trailing recency window; existing 1M/3M/6M/1Y controls remain timeframe selectors. Updated hook/UI copy so comparisons say previous training day instead of previous week. No schema, backup, logged-set, or source-dataset changes. Verification: focused strength/body/history/widget tests (35/35), full `npm --prefix app run test -- --run` (419/419 across 58 files), `npm --prefix app run lint` (0 errors; one pre-existing Settings test warning), production build plus `check:public-build`, and `git diff --check` passed.
- **P4 — Generator split-priority allocation (2026-08-02):** closed the documented Stage 1 split-priority follow-up. The pure generator now multiplies recovery and weekly-target emphasis by one centralized day-specific priority table: primary muscles stay at 1.0 while incidental pull, leg, upper, and full-body candidates receive the documented 0.75/0.5 weights. Explicit Pick Muscles sessions bypass split priorities and remain neutral across the selected canonical muscles. Updated `Workout-Generator-Spec.md` with the contract and added pure allocation/integration coverage. No schema, backup, logged-set, or source-dataset changes. Verification: focused generator tests (30/30), full `npm --prefix app run test -- --run` (418/418 across 58 files), `npm --prefix app run lint` (0 errors; one pre-existing Settings test warning), production build plus `check:public-build`, and `git diff --check` passed.
- **P4 — Related-lift est-1RM seeding for new prescriptions (2026-08-02):** implemented the documented Stage 5 no-history path. The pure generator now ranks performed strength lifts by shared primary muscle, mechanic, category, and equipment, then back-calculates a target-rep load from the compatible lift's current est-1RM using the centralized Epley inverse and a configurable 85% conservative seed. The DB generation path now supplies recent per-exercise est-1RMs from the strength engine; direct progression history, last-weight overload, bodyweight-only handling, and the bodyweight fallback retain precedence. The seed rationale is persisted in `progressionReasons` for the active logger. No schema, backup, logged-set, or source-dataset changes. Verification: focused `npm --prefix app run test -- --run src/engines/generator.test.ts src/engines/strength.test.ts` (44/44), full `npm --prefix app run test -- --run` (416/416 across 58 files), `npm --prefix app run lint` (0 errors; one pre-existing Settings test warning), production build plus `check:public-build`, source JSON unchanged, and `git diff --check` passed.
- **P4 — Reviewed secondary-muscle normalization: explicit mobility co-targets (2026-08-02):** added three source-preserving, app-authored links: Dynamic Back Stretch → Shoulders because its instructions repeatedly swing straight arms overhead; Front Leg Raises → Hips / Adductors because its leg swing is driven through the hip; and Quad Stretch → Glutes because its instructions explicitly extend the hip while drawing the foot toward the glutes. Each source row had no secondary-muscle list, and the normalized view adds canonical 14-group ids with 0.5 secondary weights while preserving all raw metadata. Remaining support-only, self-massage, and ambiguous mobility rows stay untouched. Both raw dataset copies remain unchanged. No schema, backup, or engine-contract change. Verification: focused content test (15/15), full npm --prefix app run test -- --run (413/413 across 58 files), npm --prefix app run lint (0 errors; one pre-existing Settings test warning), production build plus check:public-build, source JSON unchanged, and git diff --check passed.
- **P4 — Strength-score spec alignment and design/code sync (2026-08-02):** reconciled the implemented app against `Data-Model.md`, `Dataset-Profile.md`, the recovery/generator/strength specs, and the local-first scope invariants. Recovery math, canonical 14-group normalization, kg storage, logged-set derivation, and out-of-scope video/social boundaries match. The main actionable engine drift was strength scoring: it used only the single best primary lift, so it now keeps the best recent est-1RM per exercise and aggregates normalized muscle indexes by canonical primary/secondary involvement (1.0/0.5) and configurable 28-day recency half-life; future-dated records are excluded from current scores. Body copy now describes the weighted recent-lift model. The sync also records follow-ups without expanding this slice: `Data-Model.md` still has stale deferred-engine/storage notes, the generator does not yet model explicit split-priority or related-lift no-history seeding, warm-ups are offered at logging time rather than emitted as generated rows, and strength trends remain weekly UI points while the schema/spec describes daily time-series. No design-doc edits were applied. Verification: focused strength/body tests (25/25), focused content test (15/15), full `npm --prefix app run test -- --run` (413/413 across 58 files), `npm --prefix app run lint` (0 errors; one pre-existing Settings test warning), production build plus `check:public-build`, source JSON unchanged, and `git diff --check` passed.
- **P4 — Reviewed secondary-muscle normalization: explicit forearm support (2026-08-02):** added one source-preserving, app-authored link for Calf Stretch Elbows Against Wall → Forearms. Its source row labels calves as primary, has no source secondary-muscle list, and explicitly places body weight on the forearms against the wall; the normalized view adds canonical id 8 at weight 0.5 while preserving all source metadata. Hand-supported and self-massage rows remain outside this narrow review. Both raw dataset copies remain unchanged. No schema, backup, or engine-contract change. Verification: focused `npm --prefix app run test -- --run src/db/content.test.ts` (15/15), full `npm --prefix app run test -- --run` (412/412 across 58 files), `npm --prefix app run lint` (0 errors; one pre-existing Settings test warning), production build plus `check:public-build`, and `git diff --check` passed.
- **P4 — Reviewed secondary-muscle normalization: explicit hip-raise support (2026-08-02):** added one source-preserving, app-authored link for Smith Machine Hip Raise → Hips / Adductors. Its source row labels abdominals as primary, has no source secondary-muscle list, and explicitly rotates the pelvis and raises the hips; the normalized view adds canonical id 13 at weight 0.5 while preserving all source metadata. Generic crunches and source-populated leg-raise rows remain untouched. Both raw dataset copies remain unchanged. No schema, backup, or engine-contract change. Verification: focused `npm --prefix app run test -- --run src/db/content.test.ts` (15/15), full `npm --prefix app run test -- --run` (412/412 across 58 files), `npm --prefix app run lint` (0 errors; one pre-existing Settings test warning), production build plus `check:public-build`, and `git diff --check` passed.
- **P4 — Reviewed secondary-muscle normalization: explicitly named back stretch (2026-08-02):** added one source-preserving, app-authored link for Groin and Back Stretch → Lower Back. Its source row labels adductors as primary, names the back directly in the exercise title, and has no source secondary-muscle list; the normalized view adds canonical id 5 at weight 0.5 while preserving all source metadata. Other mobility rows without an equally explicit co-target remain untouched. Both raw dataset copies remain unchanged. No schema, backup, or engine-contract change. Verification: focused `npm --prefix app run test -- --run src/db/content.test.ts` (15/15), full `npm --prefix app run test -- --run` (412/412 across 58 files), `npm --prefix app run lint` (0 errors; one pre-existing Settings test warning), production build plus `check:public-build`, and `git diff --check` passed.
- **P4 — Source-preserving secondary fallback guard (2026-08-02):** changed the normalized content builder to apply app-authored secondary-muscle fallbacks only when a raw source row has no secondary-muscle list, and added a raw-dataset audit test covering all 167 fallback keys. The current source snapshot has zero overlaps, so normalized output is unchanged while future reviews cannot accidentally add fallback targets to a row that already carries source metadata. No schema, backup, or engine-contract change. Verification: focused `npm --prefix app run test -- --run src/db/content.test.ts` (15/15), full `npm --prefix app run test -- --run` (412/412 across 58 files), `npm --prefix app run lint` (0 errors; one pre-existing Settings test warning), production build plus `check:public-build`, and `git diff --check` passed.
- **P4 — Reviewed secondary-muscle normalization: explicitly named glute stretch (2026-08-02):** added one source-preserving, app-authored link for IT Band and Glute Stretch → Glutes. Its source row labels abductors as primary, names the glute directly in the exercise title, and has no source secondary-muscle list; the normalized view adds canonical id 11 at weight 0.5 while preserving all source metadata. Other mobility rows without an equally explicit co-target remain untouched. Both raw dataset copies remain unchanged. No schema, backup, or engine-contract change. Verification: focused `npm --prefix app run test -- --run src/db/content.test.ts` (14/14), full `npm --prefix app run test -- --run` (411/411 across 58 files), `npm --prefix app run lint` (0 errors; one pre-existing Settings test warning), production build plus `check:public-build`, and `git diff --check` passed.
- **P4 — Reviewed secondary-muscle normalization: hip-abduction glute support (2026-08-02):** added one source-preserving, app-authored link for Side Leg Raises → Glutes. Its source row labels abductors as primary, and the side-leg-abduction movement follows the same clear gluteal support pattern already reviewed for Monster Walk; the normalized view adds canonical id 11 at weight 0.5 while preserving all source metadata. Both raw dataset copies remain unchanged. No schema, backup, or engine-contract change. Verification: focused `npm --prefix app run test -- --run src/db/content.test.ts` (14/14), full `npm --prefix app run test -- --run` (411/411 across 58 files), `npm --prefix app run lint` (0 errors; one pre-existing Settings test warning), production build plus `check:public-build`, and `git diff --check` passed.
- **P4 — Reviewed secondary-muscle normalization: literal glute target (2026-08-02):** added one source-preserving, app-authored link for Looking At Ceiling → Glutes. Its source row labels quadriceps as primary but explicitly instructs the user to lift the buttocks during the spinal-extension stretch; the normalized view adds canonical id 11 at weight 0.5 while preserving all source metadata. Other quad stretches remain untouched without the same explicit glute instruction. Both raw dataset copies remain unchanged. No schema, backup, or engine-contract change. Verification: focused `npm --prefix app run test -- --run src/db/content.test.ts` (14/14), full `npm --prefix app run test -- --run` (411/411 across 58 files), `npm --prefix app run lint` (0 errors; one pre-existing Settings test warning), production build plus `check:public-build`, and `git diff --check` passed.
- **P4 — Reviewed secondary-muscle normalization: literal instruction-level co-targets (2026-08-02):** added two source-preserving, app-authored links: 3/4 Sit-Up → Hips / Adductors because its instructions explicitly combine hip and spinal flexion, and Side-Lying Floor Stretch → Abdominals because its instructions explicitly call for abdominal stabilization. The normalized view adds canonical ids 13 and 14 at weight 0.5 while preserving all source metadata; other sit-up and mobility rows remain untouched without equally explicit anatomy. Both raw dataset copies remain unchanged. No schema, backup, or engine-contract change. Verification: focused `npm --prefix app run test -- --run src/db/content.test.ts` (14/14), full `npm --prefix app run test -- --run` (411/411 across 58 files), `npm --prefix app run lint` (0 errors; one pre-existing Settings test warning), production build plus `check:public-build`, and `git diff --check` passed.
- **P4 — Reviewed secondary-muscle normalization: glute hip-mobility family (2026-08-02):** added two source-preserving, app-authored links for Ankle On The Knee and Piriformis-SMR → Hips / Adductors. Both source rows label glutes as primary and explicitly use a crossed ankle/knee position with the leg drawn toward the chest or loaded through that hip position; the normalized view adds canonical id 13 at weight 0.5 while preserving all source metadata. Other self-massage and mobility rows remain untouched where a second canonical target was not explicit. Both raw dataset copies remain unchanged. No schema, backup, or engine-contract change. Verification: focused `npm --prefix app run test -- --run src/db/content.test.ts` (14/14), full `npm --prefix app run test -- --run` (411/411 across 58 files), `npm --prefix app run lint` (0 errors; one pre-existing Settings test warning), production build plus `check:public-build`, and `git diff --check` passed.
- **P4 — Reviewed secondary-muscle normalization: explicit abdominal leg-raise family (2026-08-02):** added five source-preserving, app-authored links for Flat Bench Lying Leg Raise, Jackknife Sit-Up, Scissor Kick, Toe Touchers, and Tuck Crunch → Hips / Adductors. Each source row labels abdominals as primary and explicitly raises or holds the legs while the trunk moves; the normalized view adds canonical id 13 at weight 0.5 while preserving all source metadata. Generic crunches and mixed leg-cycle drills remain outside this narrow review. Both raw dataset copies remain unchanged. No schema, backup, or engine-contract change. Verification: focused `npm --prefix app run test -- --run src/db/content.test.ts` (14/14), full `npm --prefix app run test -- --run` (411/411 across 58 files), `npm --prefix app run lint` (0 errors; one pre-existing Settings test warning), production build plus `check:public-build`, and `git diff --check` passed.
- **P4 — Reviewed secondary-muscle normalization: reverse-crunch hip-flexion family (2026-08-02):** added eight source-preserving, app-authored links for Bent-Knee Hip Raise, Cable Reverse Crunch, Decline Reverse Crunch, Flat Bench Leg Pull-In, Leg Pull-In, Reverse Crunch, Seated Flat Bench Leg Pull-In, and Seated Leg Tucks → Hips / Adductors. Each source row labels abdominals as primary and explicitly draws the knees or thighs toward the torso and/or rolls the pelvis to raise the hips; the normalized view adds canonical id 13 at weight 0.5 while preserving all source metadata. Broader leg-raise and sit-up variants remain outside this narrow review. Both raw dataset copies remain unchanged. No schema, backup, or engine-contract change. Verification: focused `npm --prefix app run test -- --run src/db/content.test.ts` (14/14), full `npm --prefix app run test -- --run` (411/411 across 58 files), `npm --prefix app run lint` (0 errors; one pre-existing Settings test warning), production build plus `check:public-build`, and `git diff --check` passed.
- **P4 — Reviewed secondary-muscle normalization: explicit hip-flexor/quad stretch family (2026-08-02):** added five source-preserving, app-authored links: Intermediate Hip Flexor and Quad Stretch, Lying Prone Quadriceps, On-Your-Back Quad Stretch, On Your Side Quad Stretch, and Standing Hip Flexors → Hips / Adductors. Each source row labels quadriceps as primary and explicitly names hip-flexor tension or a hip stretch; the normalized view adds canonical id 13 at weight 0.5 while preserving all source metadata. Both raw dataset copies remain unchanged. No schema, backup, or engine-contract change. Verification: focused `npm --prefix app run test -- --run src/db/content.test.ts` (14/14), full `npm --prefix app run test -- --run` (411/411 across 58 files), `npm --prefix app run lint` (0 errors; one pre-existing Settings test warning), production build plus `check:public-build`, and `git diff --check` passed.
- **P4 — Reviewed secondary-muscle normalization: push-up-support mobility family (2026-08-02):** added two source-preserving, app-authored links: Inchworm → shoulders and Groiners → shoulders. Both source rows explicitly require a push-up position and hand support while the lower body moves; the normalized view adds canonical id 2 at weight 0.5 while preserving the source rows' primary labels and all other metadata. Both raw dataset copies remain unchanged. No schema, backup, or engine-contract change. Verification: focused `npm --prefix app run test -- --run src/db/content.test.ts` (14/14), full `npm --prefix app run test -- --run` (411/411 across 58 files), `npm --prefix app run lint` (0 errors; one pre-existing Settings test warning), production build plus `check:public-build`, and `git diff --check` passed.
- **P4 — Reviewed secondary-muscle normalization: explicit hamstring stretch co-targets (2026-08-02):** added two source-preserving, app-authored links: Hamstring Stretch → calves and Intermediate Groin Stretch → Hips / Adductors. Both source rows label hamstrings as primary and explicitly name the calf or groin as an additional target; the normalized view adds canonical ids 12 and 13 at weight 0.5 while preserving all source metadata. Both raw dataset copies remain unchanged. No schema, backup, or engine-contract change. Verification: focused `npm --prefix app run test -- --run src/db/content.test.ts` (14/14), full `npm --prefix app run test -- --run` (411/411 across 58 files), `npm --prefix app run lint` (0 errors; one pre-existing Settings test warning), production build plus `check:public-build`, and `git diff --check` passed.
- **P4 — Reviewed secondary-muscle normalization: bridge and lower-leg stretch support (2026-08-02):** added three source-preserving, app-authored links: Pelvic Tilt Into Bridge → glutes, Rear Leg Raises → glutes, and Standing Hamstring and Calf Stretch → calves. The source instructions explicitly describe bridging/hip extension or the calf as an additional target; the normalized view adds canonical ids 11, 11, and 12 at weight 0.5 while preserving each source row's primary label and all other metadata. Both raw dataset copies remain unchanged. No schema, backup, or engine-contract change. Verification: focused `npm --prefix app run test -- --run src/db/content.test.ts` (14/14), full `npm --prefix app run test -- --run` (411/411 across 58 files), `npm --prefix app run lint` (0 errors; one pre-existing Settings test warning), production build plus `check:public-build`, and `git diff --check` passed.
- **P4 — Reviewed secondary-muscle normalization: explicit lower-back curl support (2026-08-02):** added one source-preserving, app-authored link for Lower Back Curl → lower back. Its stretching-category source row labels abdominals as primary but explicitly instructs the user to use the lower-back muscles for spinal extension; the normalized view adds canonical id 5 at weight 0.5 while preserving the source row's static force and null mechanic. Both raw dataset copies remain unchanged. No schema, backup, or engine-contract change. Verification: focused `npm --prefix app run test -- --run src/db/content.test.ts` (14/14), full `npm --prefix app run test -- --run` (411/411 across 58 files), `npm --prefix app run lint` (0 errors; one pre-existing Settings test warning), production build plus `check:public-build`, and `git diff --check` passed.
- **P4 — Reviewed secondary-muscle normalization: pelvic-lift core family (2026-08-02):** added two source-preserving, app-authored links for Bottoms Up and Cocoons → glutes. Both source rows label abdominals as their only primary and explicitly rotate/elevate the pelvis to lift the glutes from the floor during the compound movement; the normalized view adds canonical id 11 at weight 0.5 while both raw dataset copies remain unchanged. No schema, backup, or engine-contract change. Verification: focused `npm --prefix app run test -- --run src/db/content.test.ts` (14/14), full `npm --prefix app run test -- --run` (411/411 across 58 files), `npm --prefix app run lint` (0 errors; one pre-existing Settings test warning), production build plus `check:public-build`, and `git diff --check` passed.
- **P4 — Reviewed secondary-muscle normalization: dead-bug glute bracing (2026-08-02):** added one source-preserving, app-authored link for Dead Bug → glutes. Its source row labels abdominals as primary and explicitly instructs the user to squeeze the glutes while flattening the back and maintaining pelvic/lumbar position; the normalized view adds canonical id 11 at weight 0.5 while both raw dataset copies remain unchanged. No schema, backup, or engine-contract change. Verification: focused `npm --prefix app run test -- --run src/db/content.test.ts` (14/14), full `npm --prefix app run test -- --run` (411/411 across 58 files), `npm --prefix app run lint` (0 errors; one pre-existing Settings test warning), production build plus `check:public-build`, and `git diff --check` passed.
- **P4 — Reviewed secondary-muscle normalization: loaded cable crunch/rotation family (2026-08-02):** added three source-preserving, app-authored links for Bosu Ball Cable Crunch With Side Bends, Cable Judo Flip, and Kneeling Cable Crunch With Alternating Oblique Twists → lower back. Each source row labels abdominals as primary and explicitly includes loaded side bends, trunk rotation, or alternating oblique twists; the normalized view adds canonical id 5 at weight 0.5 while both raw dataset copies remain unchanged. No schema, backup, or engine-contract change. Verification: focused `npm --prefix app run test -- --run src/db/content.test.ts` (14/14), full `npm --prefix app run test -- --run` (411/411 across 58 files), `npm --prefix app run lint` (0 errors; one pre-existing Settings test warning), production build plus `check:public-build`, and `git diff --check` passed.
- **P4 — Reviewed secondary-muscle normalization: Janda sit-up posterior-chain support (2026-08-02):** added two source-preserving, app-authored links for Janda Sit-Up → glutes and hamstrings. Its source row labels abdominals as primary and explicitly instructs the user to tighten both muscle groups during the slow ascent; the normalized view adds canonical ids 11 and 10 at weight 0.5 while both raw dataset copies remain unchanged. No schema, backup, or engine-contract change. Verification: focused `npm --prefix app run test -- --run src/db/content.test.ts` (14/14), full `npm --prefix app run test -- --run` (411/411 across 58 files), `npm --prefix app run lint` (0 errors; one pre-existing Settings test warning), production build plus `check:public-build`, and `git diff --check` passed.
- **P4 — Reviewed secondary-muscle normalization: hip-isolation support (2026-08-02):** added two source-preserving, app-authored links for Cable Hip Adduction and Hip Flexion with Band → the canonical Hips/Adductors group. Both source rows label quadriceps as primary, while their instructions explicitly move the leg at the hip through adduction or knee/hip flexion; the normalized view adds canonical id 13 at weight 0.5 while both raw dataset copies remain unchanged. No schema, backup, or engine-contract change. Verification: focused `npm --prefix app run test -- --run src/db/content.test.ts` (14/14), full `npm --prefix app run test -- --run` (411/411 across 58 files), `npm --prefix app run lint` (0 errors; one pre-existing Settings test warning), production build plus `check:public-build`, and `git diff --check` passed.
- **P4 — Reviewed secondary-muscle normalization: supported-core shoulder stabilization (2026-08-02):** added three source-preserving, app-authored links for Butt-Ups, Exercise Ball Pull-In, and Wind Sprints → shoulders. The source instructions explicitly require forearm-plank support, push-up support on extended arms, or hanging from a pull-up bar while the abdominal movement occurs; the normalized view adds canonical id 2 at weight 0.5 while both raw dataset copies remain unchanged. No schema, backup, or engine-contract change. Verification: focused `npm --prefix app run test -- --run src/db/content.test.ts` (14/14), full `npm --prefix app run test -- --run` (411/411 across 58 files), `npm --prefix app run lint` (0 errors; one pre-existing Settings test warning), production build plus `check:public-build`, and `git diff --check` passed.
- **P4 — Reviewed secondary-muscle normalization: straight-arm pulldown shoulder support (2026-08-02):** added three source-preserving, app-authored links for Cable Incline Pushdown, Rope Straight-Arm Pulldown, and Straight-Arm Pulldown → shoulders. Each source row labels lats as primary and its instructions explicitly extend the shoulder while the arms stay straight; the normalized view adds canonical id 2 at weight 0.5 while both raw dataset copies remain unchanged. No schema, backup, or engine-contract change. Verification: focused `npm --prefix app run test -- --run src/db/content.test.ts` (14/14), full `npm --prefix app run test -- --run` (411/411 across 58 files), `npm --prefix app run lint` (0 errors; one pre-existing Settings test warning), production build plus `check:public-build`, and `git diff --check` passed.
- **P4 — Reviewed secondary-muscle normalization: overhead slam shoulder support (2026-08-02):** added one source-preserving, app-authored link for Overhead Slam → shoulders. Its instructions explicitly raise the ball overhead and reverse through shoulder extension into the slam while the source labels lats as primary; the normalized view adds canonical id 2 at weight 0.5 while the raw dataset remains unchanged. Lower-body and abdominal attribution remains null because the instructions do not specify those actions. No schema, backup, or engine-contract change. Verification: focused `npm --prefix app run test -- --run src/db/content.test.ts` (14/14), full `npm --prefix app run test -- --run` (411/411 across 58 files), `npm --prefix app run lint` (0 errors; one pre-existing Settings test warning), production build plus `check:public-build`, and `git diff --check` passed.
- **P4 — Reviewed secondary-muscle normalization: backward medicine-ball throw (2026-08-02):** added two source-preserving, app-authored links for Backward Medicine Ball Throw → quadriceps and glutes. Its instructions explicitly begin with a squat between the legs and reverse into full extension for the overhead throw; the normalized view adds canonical ids 9 and 11 at weight 0.5 while the raw dataset remains unchanged. The overhead slam and other generalized power/core rows remain outside this narrow review. No schema, backup, or engine-contract change. Verification: focused `npm --prefix app run test -- --run src/db/content.test.ts` (14/14), full `npm --prefix app run test -- --run` (411/411 across 58 files), `npm --prefix app run lint` (0 errors; one pre-existing Settings test warning), production build plus `check:public-build`, and `git diff --check` passed.
- **P4 — Reviewed secondary-muscle normalization: one-arm kettlebell clean-and-jerk (2026-08-02):** added two source-preserving, app-authored links for One-Arm Kettlebell Clean and Jerk → quadriceps and glutes. The source row labels shoulders as primary but its instructions explicitly use leg/hip drive, a knee dip, and a squat catch; the normalized view adds canonical ids 9 and 11 at weight 0.5 while the raw dataset remains unchanged. Direct calf, forearm, neck, shoulder-rotation, and ambiguous core rows remain outside this narrow review. No schema, backup, or engine-contract change. Verification: focused `npm --prefix app run test -- --run src/db/content.test.ts` (14/14), full `npm --prefix app run test -- --run` (411/411 across 58 files), `npm --prefix app run lint` (0 errors; one pre-existing Settings test warning), production build plus `check:public-build`, and `git diff --check` passed.
- **P4 — Conservative mechanic normalization: kneeling running-drill family (2026-08-02):** added one source-preserving, app-authored `compound` mechanic value for Kneeling Arm Drill. Its instructions coordinate the hips, trunk, and arm swing as an athletic running pattern, with shoulders primary and abdominals secondary; ambiguous static, mobility, cardio, and stretching rows remain null. No schema, backup, source-JSON, or engine-contract change. Verification: focused `npm --prefix app run test -- --run src/db/content.test.ts` (14/14), full `npm --prefix app run test -- --run` (411/411 across 58 files), `npm --prefix app run lint` (0 errors; one pre-existing Settings test warning), production build plus `check:public-build`, and `git diff --check` passed.
- **P4 — Conservative force normalization: balance and shoulder-rotation family (2026-08-02):** added two source-preserving, app-authored force values: Balance Board → `static` because its instructions describe an isometric hold, and Internal Rotation with Band → `pull` to match the bundled cable/internal-rotation and external-rotation convention. Mixed-direction, cardio, carry, and mobility rows remain null. No schema, backup, source-JSON, or engine-contract change. Verification: focused `npm --prefix app run test -- --run src/db/content.test.ts` (14/14), full `npm --prefix app run test -- --run` (411/411 across 58 files), `npm --prefix app run lint` (0 errors; one pre-existing Settings test warning), production build plus `check:public-build`, and `git diff --check` passed.
- **P4 — Conservative mechanic normalization: athletic drill family (2026-08-02):** added two source-preserving, app-authored `compound` mechanic values for Carioca Quick Step and Single-Cone Sprint Drill. Both source rows coordinate multiple joints and muscle groups despite their plyometric category; ambiguous static, mobility, cardio, and rotation rows remain null. No schema, backup, source-JSON, or engine-contract change. Verification: focused `npm --prefix app run test -- --run src/db/content.test.ts` (14/14), full `npm --prefix app run test -- --run` (411/411 across 58 files), `npm --prefix app run lint` (0 errors; one pre-existing Settings test warning), production build plus `check:public-build`, and `git diff --check` passed.
- **P4 — Reviewed secondary-muscle normalization: cable iron-cross family (2026-08-02):** added one source-preserving, app-authored link for Cable Iron Cross → shoulders. Its chest-only raw primary label and cable fly/crossover instructions match the existing reviewed anterior-shoulder support rationale; the normalized view adds canonical id 2 at weight 0.5 while both raw dataset copies remain unchanged. Rotation, stretch, and other ambiguous shoulder rows remain outside this narrow review. No schema, backup, or engine-contract change. Verification: focused `npm --prefix app run test -- --run src/db/content.test.ts` (14/14), full `npm --prefix app run test -- --run` (411/411 across 58 files), `npm --prefix app run lint` (0 errors; one pre-existing Settings test warning), production build plus `check:public-build`, and `git diff --check` passed.
- **P4 — Reviewed secondary-muscle normalization: supported-core family (2026-08-02):** added three source-preserving, app-authored links for Hanging Leg Raise, Hanging Pike, and Knee/Hip Raise on Parallel Bars → shoulders. Each selected row has abdominals as its only raw primary label and continuous shoulder support during the leg-raise pattern; the normalized view adds canonical id 2 at weight 0.5 while both raw dataset copies remain unchanged. Unsupported floor-based core, rotation, hip-flexor, and shoulder-rotation rows remain outside this narrow review. No schema, backup, or engine-contract change. Verification: focused `npm --prefix app run test -- --run src/db/content.test.ts` (14/14), full `npm --prefix app run test -- --run` (411/411 across 58 files), `npm --prefix app run lint` (0 errors; one pre-existing Settings test warning), production build plus `check:public-build`, and `git diff --check` passed.
- **P4 — Deterministic program-adherence dashboard (2026-08-02):** replaced the dashboard widget's random placeholder day markers with a pure, rebuildable adherence calculation scoped to the active program's completed workouts. The four-week rate is capped and exposes raw completed/scheduled counts; current Sunday-through-Saturday cells distinguish completed, due, upcoming, and rest days from `scheduleDays`; current-week progress, streak, and last-workout text use the same program-scoped rows. Added focused helper/widget coverage and documented the derived, no-schema contract in `Programs-Spec.md`. No Dexie, backup, or logged-set changes. Verification: focused `npm --prefix app run test -- --run src/lib/programAdherence.test.ts src/ui/widgets/ProgramAdherenceWidget.test.tsx` (5/5), full `npm --prefix app run test -- --run` (411/411 across 58 files), `npm --prefix app run lint` (0 errors; one pre-existing Settings test warning), production build plus `check:public-build`, and `git diff --check` passed.
- **P4 — Reviewed secondary-muscle normalization: direct triceps extension/press family (2026-08-02):** added nine source-preserving, app-authored links for Band Skull Crusher, Body Tricep Press, Chain Handle Extension, Machine Triceps Extension, Seated Triceps Press, Sled Overhead Triceps Extension, Speed Band Overhead Triceps, Standing Towel Triceps Extension, and Tricep Dumbbell Kickback → forearms. Each selected row has triceps as its only raw primary label and a clear grip/handle demand through the elbow-extension pattern; the normalized view adds canonical id 8 at weight 0.5 while both raw dataset copies remain unchanged. Ambiguous shoulder-rotation, core, calf, and mobility rows remain outside this review. No schema, backup, or engine-contract change. Verification: focused `npm --prefix app run test -- --run src/db/content.test.ts` (14/14), full `npm --prefix app run test -- --run` (406/406 across 56 files), `npm --prefix app run lint` (0 errors; one pre-existing Settings test warning), production build plus `check:public-build`, and `git diff --check` passed.
- **P4 — Bundled-image privacy and path hardening (2026-08-02):** synchronized `docs/PRIVACY.md`, `docs/SELF_HOSTING.md`, `AGENTS.md`, and the image component comment with the bundled same-origin catalog, making the normal app's third-party photo-request boundary explicit. Hardened `imageUrl` so literal `.` and `..` path segments are percent-encoded inside `/exercise-images/`, and added regression coverage for traversal-shaped, query, and fragment input. No source dataset, Dexie, backup, or logged-set changes. Verification: focused `npm --prefix app run test -- --run src/db/content.test.ts` (14/14), full `npm --prefix app run test -- --run` (406/406 across 56 files), `npm --prefix app run lint` (0 errors; one pre-existing Settings test warning), production build plus `check:public-build`, and `git diff --check` passed.
- **P4 — Full bundled exercise-photo catalog (2026-08-02):** copied the 1,746 static images for all 873 upstream rows from pinned free-exercise-db commit `b0eed061e1c832b3ed815fbaa4b45b3cdc14df49` into `app/public/exercise-images/`, changed normalized `imageUrl` output to same-origin paths, emitted the complete asset tree in production builds, and injected every image into the service-worker shell precache. The source JSON remains unchanged; the two HypertrophyOS-authored text-only rows stay image-free; optional Detail/Library runtime warm-up and Settings cleanup remain useful browser-cache controls. Updated deployment checks, attribution, and the offline-content/free-first design docs. Verification: focused content/offline-image coverage, full tests, lint, production build plus `check:public-build`, and `git diff --check` passed.
- **P4 — Reviewed secondary-muscle normalization: cable-rope overhead extension family (2026-08-02):** added two source-preserving, app-authored links for Cable Rope Overhead Triceps Extension and Triceps Overhead Extension with Rope → forearms. Each selected row is a beginner strength/isolation triceps movement using cable equipment, with triceps as its only raw primary label and no source secondary; the normalized view adds canonical id 8 at weight 0.5 while both raw dataset copies remain unchanged. Band, machine, bodyweight, sled, and other overhead variants remain outside this narrow review. No schema, backup, or engine-contract change. Verification: focused `npm --prefix app run test -- --run src/db/content.test.ts` (12/12), full `npm --prefix app run test -- --run` (404/404 across 56 files, including the concurrent guided quick-log test), `npm --prefix app run lint` (0 errors; one pre-existing Settings test warning), production build plus `check:public-build`, and `git diff --check` passed.
- **P4 — Reviewed secondary-muscle normalization: direct cable pushdown family (2026-08-02):** added four source-preserving, app-authored links for Reverse Grip Triceps Pushdown, Triceps Pushdown, Triceps Pushdown - Rope Attachment, and Triceps Pushdown - V-Bar Attachment → forearms. Each selected row is a beginner strength/isolation triceps movement with triceps as its only raw primary label and no source secondary; the normalized view adds canonical id 8 at weight 0.5 while both raw dataset copies remain unchanged. Overhead, band, machine, bodyweight, and other triceps variants remain outside this narrow review. No schema, backup, or engine-contract change. Verification: focused `npm --prefix app run test -- --run src/db/content.test.ts` (12/12), full `npm --prefix app run test -- --run` (404/404 across 56 files, including the concurrent guided quick-log test), `npm --prefix app run lint` (0 errors; one pre-existing Settings test warning), production build plus `check:public-build`, and `git diff --check` passed.
- **P4 — Exercise-photo cache management (2026-08-02):** added a confirmed Settings action to clear only saved exercise-image entries from the runtime `CacheStorage` cache, preserving the app shell and unrelated runtime requests. The action reports the removed count or browser-unavailable state; it does not touch Dexie records, logged sets, or JSON/CSV backups. Extended `Offline-Content-Spec.md` and the free-first launch plan with the cache-management contract; full bundled imagery and real-device eviction validation remain separate launch work. Verification: focused `npm --prefix app run test -- --run src/lib/offlineImages.test.ts src/features/settings/Settings.test.tsx` (14/14), full `npm --prefix app run test -- --run` (404/404 across 56 files, including the concurrent guided quick-log test), `npm --prefix app run lint` (0 errors; one pre-existing Settings test warning), production build plus `check:public-build`, and `git diff --check` passed.
- **P4 — Reviewed secondary-muscle normalization: direct shrug family (2026-08-02):** added four source-preserving, app-authored links for Barbell Shrug, Cable Shrugs, Calf-Machine Shoulder Shrug, and Dumbbell Shrug → upper back. Each selected row is a beginner strength/isolation trap movement with traps as its only raw primary label and no source secondary; the normalized view adds canonical id 4 at weight 0.5 while both raw dataset copies remain unchanged. This complements the existing Middle Back Shrug → traps link; other shrug-like or shoulder-elevation rows remain outside this narrow review. No schema, backup, or engine-contract change. Verification: focused `npm --prefix app run test -- --run src/db/content.test.ts` (12/12), full `npm --prefix app run test -- --run` (400/400 across 56 files, including the concurrent guided quick-log test), `npm --prefix app run lint` (0 errors; one pre-existing Settings test warning), production build plus `check:public-build`, and `git diff --check` passed.
- **P4 — Reviewed secondary-muscle normalization: dumbbell triceps-extension family (2026-08-02):** added nine source-preserving, app-authored links for Decline Dumbbell Triceps Extension, Dumbbell One-Arm Triceps Extension, Dumbbell Tricep Extension - Pronated Grip, One Arm Pronated Dumbbell Triceps Extension, One Arm Supinated Dumbbell Triceps Extension, Seated Bent-Over One-Arm Dumbbell Triceps Extension, Seated Bent-Over Two-Arm Dumbbell Triceps Extension, Standing Bent-Over Two-Arm Dumbbell Triceps Extension, and Standing Dumbbell Triceps Extension → forearms. Each selected row is a strength/isolation triceps movement with triceps as its only raw primary label and no source secondary; the normalized view adds canonical id 8 at weight 0.5 while the raw dataset remains unchanged. Press, kickback, pushdown, rope, band, and other overhead variants remain outside this narrower review. No schema, backup, or engine-contract change. Verification: focused `npm --prefix app run test -- --run src/db/content.test.ts` (12/12), full `npm --prefix app run test -- --run` (400/400 across 56 files, including the concurrent guided quick-log test), `npm --prefix app run lint` (0 errors; one pre-existing Settings test warning), production build plus `check:public-build`, and `git diff --check` passed.
- **P4 — Reviewed secondary-muscle normalization: cable triceps-extension family (2026-08-02):** added three source-preserving, app-authored links for Cable One Arm Tricep Extension, Kneeling Cable Triceps Extension, and Low Cable Triceps Extension → forearms. Each selected row is a strength/isolation triceps movement with triceps as its only raw primary label and no source secondary; the normalized view adds canonical id 8 at weight 0.5 while the raw dataset remains unchanged. Dumbbell, rope, pushdown, machine, and other overhead variants remain outside this narrower review. No schema, backup, or engine-contract change. Verification: focused `npm --prefix app run test -- --run src/db/content.test.ts` (12/12), full `npm --prefix app run test -- --run` (400/400 across 56 files, including the concurrent guided quick-log test), `npm --prefix app run lint` (0 errors; one pre-existing Settings test warning), production build plus `check:public-build`, and `git diff --check` passed.
- **P4 — Reviewed secondary-muscle normalization: rear-delt/reverse-fly family (2026-08-02):** added nine source-preserving, app-authored links for Bent Over Dumbbell Rear Delt Raise With Head On Bench, Cable Rear Delt Fly, Dumbbell Lying Rear Lateral Raise, Lying Rear Delt Raise, Reverse Flyes, Reverse Flyes With External Rotation, Reverse Machine Flyes, Seated Bent-Over Rear Delt Raise, and Sled Reverse Flye → upper back. Each selected row is a strength/isolation shoulder movement with shoulders as its only raw primary label and no source secondary; the normalized view adds canonical id 4 at weight 0.5 while the raw dataset remains unchanged. Pressing, rotation, and other ambiguous shoulder rows remain untouched. No schema, backup, or engine-contract change. Verification: focused `npm --prefix app run test -- --run src/db/content.test.ts` (12/12), full `npm --prefix app run test -- --run` (400/400 across 56 files, including the concurrent guided quick-log test), `npm --prefix app run lint` (0 errors; one pre-existing Settings test warning), production build plus `check:public-build`, and `git diff --check` passed.
- **P4 — Reviewed secondary-muscle normalization: front-raise family (2026-08-02):** added seven source-preserving, app-authored links for Front Cable Raise, Front Dumbbell Raise, Front Incline Dumbbell Raise, Front Plate Raise, Front Two-Dumbbell Raise, Standing Dumbbell Straight-Arm Front Delt Raise Above Head, and Standing Front Barbell Raise Over Head → traps. Each selected row is a strength/isolation shoulder movement with shoulders as its only raw primary label and no source secondary; the normalized view adds canonical id 6 at weight 0.5 while the raw dataset remains unchanged. Stretching, rotation, and other ambiguous shoulder rows remain untouched. No schema, backup, or engine-contract change. Verification: focused `npm --prefix app run test -- --run src/db/content.test.ts` (12/12), full `npm --prefix app run test -- --run` (400/400 across 56 files, including the concurrent guided quick-log test), `npm --prefix app run lint` (0 errors; one pre-existing Settings test warning), production build plus `check:public-build`, and `git diff --check` passed.
- **P4 — Bounded Library offline-photo preparation (2026-08-02):** added an explicit Library action that prepares the first 50 matching bundled exercises' normalized static photos for offline use, skips custom/text-only rows, deduplicates resolved pinned URLs, and reports complete, partial, unavailable, and failed CacheStorage outcomes. The offline-content contract and free-first launch plan now document the bounded preparation surface; full catalog bundling remains separate launch work. No Dexie, backup, source-JSON, or logged-set changes. Verification: focused `npm --prefix app run test -- --run src/features/library/Library.test.tsx src/lib/offlineImages.test.ts` (8/8), full `npm --prefix app run test -- --run` (400/400 across 56 files, including the concurrent guided quick-log test), `npm --prefix app run lint` (0 errors; one pre-existing Settings test warning), production build plus `check:public-build`, and `git diff --check` passed.
- **P4 — Reviewed secondary-muscle normalization: plank-supported core family (2026-08-02):** added two source-preserving, app-authored links for Plank and Suspended Reverse Crunch → shoulders. Each selected row has abdominals as its only raw primary label and no source secondary; the normalized view adds canonical id 2 at weight 0.5 while the raw dataset remains unchanged. Unweighted core movements without a clear support demand remain outside this reviewed family. No schema, backup, or engine-contract change. Verification: focused `npm --prefix app run test -- --run src/db/content.test.ts` (12/12), full `npm --prefix app run test -- --run` (398/398 across 56 files, including the concurrent guided quick-log test), `npm --prefix app run lint` (0 errors; one pre-existing Settings test warning), production build plus `check:public-build`, and `git diff --check` passed.
- **P4 — Reviewed secondary-muscle normalization: loaded side-bend/twist family (2026-08-02):** added six source-preserving, app-authored links for Cable Russian Twists, Dumbbell Side Bend, One-Arm High-Pulley Cable Side Bends, Plate Twist, Seated Barbell Twist, and Weighted Ball Side Bend → lower back. Each selected row has abdominals as its only raw primary label and no source secondary; the normalized view adds canonical id 5 at weight 0.5 while the raw dataset remains unchanged. Unweighted oblique crunches and generic torso rotation remain outside this reviewed family. No schema, backup, or engine-contract change. Verification: focused `npm --prefix app run test -- --run src/db/content.test.ts` (12/12), full `npm --prefix app run test -- --run` (398/398 across 56 files, including the concurrent guided quick-log test), `npm --prefix app run lint` (0 errors; one pre-existing Settings test warning), production build plus `check:public-build`, and `git diff --check` passed.
- **P4 — Reviewed secondary-muscle normalization: bar/straight-bar triceps-extension family (2026-08-02):** added six source-preserving, app-authored links for Cable Incline Triceps Extension, Cable Lying Triceps Extension, Decline EZ Bar Triceps Extension, Lying Close-Grip Barbell Triceps Extension Behind The Head, Lying Close-Grip Barbell Triceps Press To Chin, and Lying Triceps Press → forearms. Each selected row has triceps as its only raw primary label and no source secondary; the normalized view adds canonical id 8 at weight 0.5 while the raw dataset remains unchanged. The narrower bar/straight-bar boundary leaves dumbbell, rope, pushdown, stretch, and other overhead variants for later review. No schema, backup, or engine-contract change. Verification: focused `npm --prefix app run test -- --run src/db/content.test.ts` (12/12), full `npm --prefix app run test -- --run` (398/398 across 56 files, including the concurrent guided quick-log test), `npm --prefix app run lint` (0 errors; one pre-existing Settings test warning), production build plus `check:public-build`, and `git diff --check` passed.
- **P4 — Reviewed secondary-muscle normalization: lateral shoulder-raise family (2026-08-02):** added eight source-preserving, app-authored links for Alternating Deltoid Raise, Lateral Raise - With Bands, Lying One-Arm Lateral Raise, One-Arm Incline Lateral Raise, One-Arm Side Laterals, Power Partials, Seated Side Lateral Raise, and Side Lateral Raise → traps. Each selected row has shoulders as its only raw primary label and no source secondary; the normalized view adds canonical id 6 at weight 0.5 while the raw dataset remains unchanged. Reconciled the normalized weighted-load coverage table in `Dataset-Profile.md`; no schema, backup, or engine-contract change. Verification: focused `npm --prefix app run test -- --run src/db/content.test.ts` (12/12), full `npm --prefix app run test -- --run` (398/398 across 56 files, including the concurrent guided quick-log test), `npm --prefix app run lint` (0 errors; one pre-existing Settings test warning), production build plus `check:public-build`, and `git diff --check` passed.
- **P4 — Reviewed secondary-muscle normalization: biceps-curl family (2026-08-02):** added 25 source-preserving, app-authored links for direct strength biceps-curl variants → forearms. Each selected row has biceps as its only raw primary label and no source secondary; the normalized view adds canonical id 8 at weight 0.5 while the raw dataset remains unchanged. The stretching/SMR `Brachialis-SMR` row remains intentionally biceps-only. Updated `Dataset-Profile.md`; no schema, backup, or engine-contract change. Verification: focused `npm --prefix app run test -- --run src/db/content.test.ts` (12/12), full `npm --prefix app run test -- --run` (398/398 across 56 files, including the concurrent guided quick-log test), `npm --prefix app run lint` (0 errors; one pre-existing Settings test warning), production build plus `check:public-build`, and `git diff --check` passed.
- **P4 — Reviewed secondary-muscle normalization: hamstring-curl family (2026-08-02):** added five source-preserving, app-authored links for Lying Leg Curls, Prone Manual Hamstring, Seated Band Hamstring Curl, Seated Leg Curl, and Standing Leg Curl → calves. Each row has hamstrings as its only raw primary label and no source secondary; the normalized view adds canonical id 12 at weight 0.5 while the raw dataset remains unchanged. Updated `Dataset-Profile.md`; no schema, backup, or engine-contract change. Verification: focused `npm --prefix app run test -- --run src/db/content.test.ts` (12/12), full `npm --prefix app run test -- --run` (398/398 across 56 files, including the concurrent guided quick-log test), `npm --prefix app run lint` (0 errors; one pre-existing Settings test warning), production build plus `check:public-build`, and `git diff --check` passed.
- **P4 — Reviewed secondary-muscle normalization: chest-fly family (2026-08-02):** added five source-preserving, app-authored links for Butterfly, Dumbbell Flyes, Flat Bench Cable Flyes, One-Arm Flat Bench Dumbbell Flye, and Single-Arm Cable Crossover → shoulders. These rows have chest as their only raw primary label and no source secondary; the normalized view keeps canonical id 2 at weight 0.5 while the raw dataset remains unchanged. Updated `Dataset-Profile.md`; no schema, backup, or engine-contract change. Verification: focused `npm --prefix app run test -- --run src/db/content.test.ts` (12/12), full `npm --prefix app run test -- --run` (398/398 across 56 files, including the concurrent guided quick-log test), `npm --prefix app run lint` (0 errors; one pre-existing Settings test warning), production build plus `check:public-build`, and `git diff --check` passed.
- **P4 — Reviewed secondary-muscle normalization follow-up (2026-08-02):** added four source-preserving, app-authored links for three neutral-grip hammer-curl variants → forearms and Middle Back Shrug → traps. The normalized view keeps the canonical 14-group ids and 0.5 secondary weights; the raw dataset remains unchanged and ambiguous rows remain untouched. Updated `Dataset-Profile.md`; no schema, backup, or engine-contract change. Verification: focused `npm --prefix app run test -- --run src/db/content.test.ts` (12/12), full `npm --prefix app run test -- --run` (397/397 across 56 files), `npm --prefix app run lint` (0 errors; one pre-existing Settings test warning), production build plus `check:public-build`, and `git diff --check` passed.
- **P4 — Selected exercise-photo offline caching (2026-08-02):** added `Offline-Content-Spec.md` and a user-triggered Exercise Detail control that saves the selected normalized CDN photos into the existing runtime `CacheStorage` cache with complete, partial, unavailable, and failure states. The service worker now recognizes explicit page-level prefetch requests even when the browser request has no image destination, while remaining restricted to the pinned exercise CDN path. No Dexie, backup, source-JSON, or logged-set changes; full bundled imagery remains a separate launch task. Verification: focused helper/detail coverage (11/11), full `npm --prefix app run test -- --run` (397/397 across 56 files), `npm --prefix app run lint` (0 errors; one pre-existing Settings test warning), production build plus `check:public-build`, and `git diff --check` passed.
- **P4 — Reviewed secondary-muscle normalization (2026-08-02):** added four source-preserving, app-authored secondary links for clear movement patterns (decline dumbbell flyes → shoulders, high cable curls → forearms, monster walk → glutes, side jackknife → shoulders). The normalized view keeps canonical 14-group ids and 0.5 secondary weights, while core movements without a defensible secondary remain untouched. Updated `Dataset-Profile.md`; no schema, backup, or source-JSON change. Verification: focused `npm --prefix app run test -- --run src/db/content.test.ts` (12/12), generator/content checks (38/38), full `npm --prefix app run test -- --run` (391/391 across 55 files), `npm --prefix app run lint` (0 errors; one pre-existing Settings test warning), production build plus `check:public-build`, and `git diff --check` passed.
- **P4 — Conservative exercise-content normalization (2026-08-02):** added app-side, source-preserving fallbacks for the five instruction-less source rows plus six unambiguous force values and three clearly compound strength mechanics. Cardio, stretching, multi-directional, and otherwise ambiguous nulls remain null; secondary-muscle enrichment remains a separate reviewed data task. Updated `Dataset-Profile.md` with the runtime normalization contract. Verification: focused `npm --prefix app run test -- --run src/db/content.test.ts` (11/11), full `npm --prefix app run test -- --run` (388/388 across 55 files), `npm --prefix app run lint` (0 errors; one pre-existing Settings test warning), production build plus `check:public-build`, and `git diff --check` passed.
- **P4 — PWA install prompt (2026-08-02):** added an actionable `beforeinstallprompt` install control in Settings when the browser supports it, standalone/app-installed detection, safe dismissal/error handling, and explicit iOS Safari plus Android browser fallback instructions. The free-first launch plan now records browser prompt support while keeping real-device install/offline validation as the remaining gate. No schema, backup, or local-data behavior changed. Verification: focused `npm --prefix app run test -- --run src/features/settings/Settings.test.tsx` (7/7), full `npm --prefix app run test -- --run` (386/386 across 55 files), `npm --prefix app run lint` (0 errors; one pre-existing Settings test warning), production build plus `check:public-build`, and `git diff --check` passed.
- **P4 — Generator explainability (2026-08-02):** added `Generator-Explainability-Spec.md` and carried deterministic session reasons plus exercise-selection reasons from the pure generator into generated workout records. Active workout and completed detail now expose compact “Why this workout?” / “Why this exercise?” disclosures; manual, imported, template, program, and on-demand records stay empty. Full JSON backup is now format v7 with v1-v6 restore compatibility and explicit empty-array export for legacy local rows. The guided strength card remains untouched because it is part of another in-progress change. Verification: focused generator/backup/UI coverage, full `npm --prefix app run test` (385/385 across 55 files), `npm --prefix app run lint` (0 errors; one pre-existing Settings warning), production build plus `check:public-build`, and `git diff --check` passed.
- **P4 — Local custom exercise library (2026-08-02):** added the spec-driven local custom strength exercise slice: canonical primary/secondary muscle metadata, editable force/level/mechanic/equipment/instructions, Dexie v9 persistence with legacy migration, synchronous content hydration for library/search/CSV/manual selection/replacement/generator/recovery/targets/strength/history, guarded edit/delete CRUD, and a custom-exercise library form/detail surface. Full JSON backup is now format v6 with v1-v5 compatibility, atomic custom-library restore, and link validation for custom workout/template/feedback references. Updated the data model, feature inventory, Fitbod audit, and Settings restore copy. Verification: focused custom-content coverage (116/116 across 9 files), full `npm --prefix app run test` (381/381 across 55 files), `npm --prefix app run lint` (0 errors; one pre-existing Settings warning), production build plus `check:public-build`, and `git diff --check` passed.
- **P4 — Pick Muscles generation (2026-08-02):** added the missing custom-session entry point from the generator spec. Workout Home now lets users select one or more of the 14 canonical muscle groups and generate a named session; the pure generator bypasses only split-day candidate selection, then retains recovery guards, weekly-target emphasis, equipment/bodyweight/experience constraints, feedback, variability, focus-lift ranking, progression, activity slots, and supersets. The operations boundary accepts a backward-compatible split-day argument or a Pick Muscles options object. No plan persistence, Dexie schema, or backup-version change. Verification: focused generator coverage (24/24), full `npm --prefix app run test` (372/372 across 52 files), `npm --prefix app run lint` (0 errors; one pre-existing Settings warning), production build plus `check:public-build`, and `git diff --check` passed.
- **P4 — Explicit focus-lift selection (2026-08-02):** added `Focus-Exercise-Spec.md`, persisted up to three ordered strength-lift ids in `PlanConfig`, and added a searchable Plan-screen picker with deselection and a hard three-lift limit. When enabled, the generator gives selected lifts a configurable ranking bonus and marks the first eligible selected lift as the workout focus; recovery, equipment/bodyweight, experience, feedback, scheduled-muscle, and deduplication filters still apply, with the existing compound fallback when no selection is eligible. Older backups normalize the optional field to an empty list; no Dexie schema migration or backup-version bump was needed. Verification: focused coverage (120/120), full `npm --prefix app run test` (370/370 across 52 files), `npm --prefix app run lint` (0 errors; one pre-existing Settings warning), production build plus `check:public-build` passed.
- **P4 — Manual active-workout superset editing (2026-08-02):** extended `Superset-Execution-Spec.md` and the parity/feature inventories, added pure grouping and ungrouping builders plus same-workout transactional operations, and added a standard active-workout editor for grouping currently ungrouped strength slots or ungrouping existing groups. Selection compacts execution order at the first selected slot, assigns a fresh group id, keeps cardio/timed slots separate, and changes only `WorkoutExercise` metadata/order; logged `ExerciseSet` rows and target prescriptions remain untouched. Variable-length circuits and drag-and-drop reordering remain future work. No schema or backup-version change. Verification: focused coverage (19/19), full `npm --prefix app run test` (365/365 across 52 files), `npm --prefix app run lint` (0 errors; one pre-existing Settings warning), production build plus `check:public-build` passed.
- **P4 — Active-session exercise feedback (2026-08-02):** reused the durable `ExerciseFeedbackControl` in compact form on standard strength and cardio/timed active-workout cards, so users can rate an exercise or set recommend-more/less/exclude while logging and before finishing. Updated `Exercise-Feedback-Spec.md` and the parity audit; no schema or backup-version change. Guided strength feedback remains a separate surface because that file is currently owned by another in-progress change. Verification: focused active-card/feedback coverage (25/25), full `npm --prefix app run test` (357/357 across 51 files), `npm --prefix app run lint` (0 errors; one pre-existing Settings warning), production build plus `check:public-build` passed.
- **P4 — Per-set notes in logging and history (2026-08-02):** added `Set-Notes-Spec.md` and made the existing `ExerciseSet.note` source field practical across standard strength and cardio/timed logging. New entries accept optional notes, Copy/Copy Last carries the previous working note forward, existing rows edit notes on blur, and set-operation/import boundaries trim whitespace and coerce blanks to `null`. Completed workout detail and exercise history now render non-empty notes. No Dexie migration or backup-version change; guided strength note entry remains a separate execution-surface follow-up. Verification: focused notes coverage (104/104), full `npm --prefix app run test` (355/355 across 51 files), `npm --prefix app run lint` (0 errors; one pre-existing Settings warning), production build plus `check:public-build` passed.
- **P4 — Generator cardio and stretching selection (2026-08-02):** extended `Activity-Logging-Spec.md` and `Workout-Generator-Spec.md` so enabled plan toggles now add at most one deterministic, eligible cardio slot and/or timed stretching slot to generated workouts. Selection respects experience, equipment/bodyweight constraints, recent-use variability, and durable feedback; each selected activity reserves one strength-budget unit, appends after strength work, and remains outside focus/superset grouping with null rep/load targets for actual entry in the existing activity logger. Ineligible requests produce an explainable generator note. No schema or backup-version change; strength timed-interval conversion and richer cardio/mobility programming remain future work. Verification: focused generator/activity/active-workout coverage (33/33), full `npm --prefix app run test` (354/354 across 51 files), `npm --prefix app run lint` (0 errors; one pre-existing Settings warning), production build plus `check:public-build` passed.
- **P4 — First-class superset execution (2026-08-02):** added `Superset-Execution-Spec.md` and made generated non-competing pairs contiguous in execution order, while preserving their stored `supersetGroup` metadata and shortened rest prescription. Active workout now defensively groups separated persisted members into labeled alternating blocks, and guided navigation follows the same execution order. No schema or backup-version change; manual grouping and variable-length circuits remain future work. Added pure section-ordering and generator/UI coverage. Verification: focused coverage (28/28), full `npm --prefix app run test` (351/351 across 51 files), `npm --prefix app run lint` (0 errors; one pre-existing Settings warning), production build plus `check:public-build`, and `git diff --check` passed.
- **P4 — Activity-aware cardio and timed logging (2026-08-02):** added `Activity-Logging-Spec.md` and a pure activity classifier/duration helper over the existing `ExerciseSet` source fields. Cardio slots now log duration, distance, incline, and resistance; stretching slots have duration logging with an optional countdown timer that starts, pauses, and resets. Activity rows support Copy Last, edit, delete, warm-up flags, and guided Previous/Next navigation, and completed workout detail plus exercise history render the stored metrics. ActiveWorkout routes cardio/stretching slots through the activity card in both standard and guided views while leaving strength quick logging unchanged. No schema or backup-version change; generator cardio selection and strength interval conversion remain explicit follow-ups. Verification: focused activity/card/history coverage (30/30), full `npm --prefix app run test` (346/346 across 50 files), `npm --prefix app run lint` (0 errors; one pre-existing Settings warning), `npm --prefix app run build` plus `check:public-build`, and `git diff --check` passed.
- **P4 — Safe session exercise replacement (2026-08-02):** added `Exercise-Replacement-Spec.md` and a pure, deterministic replacement ranker that respects canonical muscle overlap, strength-category family, experience, equipment/bodyweight constraints, exercise variability, and durable feedback preferences. Standard active-workout cards now expose a ranked Replace picker for unlogged slots with reasons and an honest empty state. The transactional `replaceWorkoutExercise` operation preserves slot/order/focus/rest/rep targets, clears exercise-specific load/progression advice, and rejects any slot with a logged set so history cannot be relabeled. No schema or backup-version change. Updated the generator/TDD/parity/handoff docs. Verification: focused replacement/card/operation coverage (24/24), full `npm --prefix app run test` (335/335 across 48 files), `npm --prefix app run lint` (0 errors; one pre-existing Settings warning), `npm --prefix app run build` plus `check:public-build`, and `git diff --check` passed.
- **P4 — Durable exercise feedback loop (2026-08-02):** added the local-first `ExerciseFeedback` source record: one current 1–5 rating plus recommend-more, recommend-less, or exclude preference per exercise. Dexie v8 and legacy migration now carry the table; full JSON backup is format v5 and restores v1–v4 backups with empty feedback. The pure generator consumes feedback through configurable selection bonuses/penalties, excludes exercises when eligible alternatives exist, and keeps a fallback when all candidates are excluded. Exercise detail and completed-workout cards share a compact rating/preference control with saved/error status. Added `Exercise-Feedback-Spec.md`, updated the data/generator/TDD/audit docs, and kept the logged-set source-of-truth invariant unchanged. Verification: focused `npm --prefix app run test -- generator operations ExerciseFeedbackControl ExerciseDetail WorkoutDetail Settings` (105/105), full `npm --prefix app run test` (325/325 across 46 files), `npm --prefix app run lint` (0 errors; one pre-existing Settings warning), `npm --prefix app run build` plus `check:public-build`, and `git diff --check` passed.
- **P4 — Derived post-workout report and text sharing (2026-08-02):** upgraded completed workout detail into a report surface backed by the existing derived report engine. It now shows duration, volume, calories, PRs, weekly muscle-target progress, recovery impact, and next-session hints while preserving the exact logged set detail below. Added browser-native Web Share with clipboard fallback, report-failure resilience, `Workout-Reports-Spec.md`, and updated the Fitbod parity matrix. No schema or backup change. Verification: full `npm --prefix app run test` (319/319 across 45 files), `npm --prefix app run lint` (0 errors; one pre-existing Settings warning), `npm --prefix app run build` plus `check:public-build` passed.
- **P4 — On-demand local workout catalog (2026-08-02):** added four bundled, offline-ready starter sessions (bodyweight foundation, minimal upper body, lower body + core, and dumbbell foundation). Workout Home resolves their exercise references against the normalized library, starts them through the existing template-style workout logger, and disables duplicate starts without persisting synthetic templates or changing the active plan/program. Added the standalone `On-Demand-Workouts-Spec.md`, pure catalog/builder tests, and UI coverage. No schema or backup change. Verification: full `npm --prefix app run test` (315/315 across 45 files), `npm --prefix app run lint` (0 errors; one pre-existing Settings warning), `npm --prefix app run build` plus `check:public-build` passed.
- **P4 — Dashboard next-workout CTA (2026-08-02):** wired the dashboard `Next Workout` card to the existing `createWorkoutFromProgramNextDay` flow using the active program id, so starting the card advances program provenance/pointer correctly instead of passing a template id into a no-op callback. The card disables itself while another workout or program start is active. Added widget coverage for the empty state, program-id callback, and duplicate-start guard. No schema or backup change.
- **P4 — Public dependency hardening (2026-08-01):** upgraded PostCSS to `8.5.25`, migrated the client from affected `react-router-dom` 7.x to patched `react-router` `8.3.0`, and made the Windows Oxlint native binding explicit so fresh Windows `npm ci` installs do not depend on npm's optional-dependency recovery. All existing router APIs are imported from the v8 package. A clean `npm ci` followed by `npm --prefix app audit --audit-level=high` reports 0 vulnerabilities. Final verification: lint (0 errors; one pre-existing Settings warning), full tests (240/240 across 31 files), and production build plus `check:public-build` passed. No schema, backup, or engine behavior changed.
- **P4 — Dependency security audit (2026-08-01):** the initial clean-install audit found PostCSS `8.5.15` below the patched `8.5.18` line and a React Router advisory covering `>=7.12.0 <8.3.0`. Both findings were resolved by the public dependency hardening entry above; `SECURITY.md` retains the linked advisories.
- **P4 — Offline service-worker hardening (2026-08-01):** navigation now falls back to a cached shell or an explicit 503 response instead of returning an undefined response on a first-ever offline visit; runtime caching ignores failed HTTP responses and tolerates cache-write failures. Extended `check:public-build` to enforce those invariants. Verification: full `npm --prefix app run test` (240/240 across 31 files), lint, and the final production build/check passed with the existing Settings warning.
- **P4 — Durable local storage request (2026-08-01):** production launch now makes a best-effort `navigator.storage.persist()` request so browsers that support it can protect the IndexedDB source of truth from automatic eviction; unsupported/denied/error states remain non-blocking and JSON backup remains the migration path. Added pure status tests and privacy disclosure. Verification: focused `npm --prefix app run test -- storagePersistence AppErrorBoundary` (5/5), full `npm --prefix app run test` (240/240 across 31 files), lint, and the final build passed with the existing Settings warning.
- **P4 — Runtime error recovery (2026-08-01):** wrapped the app in an error boundary that keeps render/lazy-chunk failures recoverable with a clear reload surface and reassures users that local workout data remains in the browser. Added a component test. Verification: focused `npm --prefix app run test -- AppErrorBoundary` (1/1), full `npm --prefix app run test` (240/240 across 31 files), lint, and the final build passed with the existing Settings warning.
- **P4 — Public licensing and device QA (2026-08-01):** restored the repository's established MIT application license decision and added `LICENSES.md`/`ATTRIBUTION.md` for the Unlicense exercise source and OFL-1.1 Fraunces font. Expanded self-hosting docs with iOS/Android install, offline, backup/restore, and update-flow QA steps. Automated verification passes; real-device QA remains an explicit deployment checklist because no hosted URL or device farm is configured here.
- **P4 — Public CI/release gate (2026-08-01):** added a Node 22 GitHub Actions workflow for lint, tests, and production build; `npm --prefix app run build` now runs `check:public-build` and fails if the manifest, install icons, service worker, SPA fallback, or private-artifact exclusion contract regresses. No runtime schema or backup change. The final clean-install verification ladder passes locally.
- **P4 — Public launch package (2026-08-01):** added a repository README, a local-first privacy/data-handling disclosure, and a checked-in SPA `_redirects` rule so Cloudflare Pages/Netlify-style static hosts serve deep routes through `index.html`; the Vite allowlist now carries that rule into `dist/`. No schema or backup-version change. Verification: the final clean-install verification ladder passed; `app/dist/_redirects` contains the expected fallback rule.
- **P4 — Public-build hygiene (2026-08-01):** production Vite builds now copy an explicit allowlist of reviewed app assets instead of the entire `app/public/` directory, so local-only `WorkoutExport.csv` and `__design.html` files cannot leak into `dist/`. Replaced the broken Settings sample-export fetch with a small synthetic in-bundle workout fixture and added coverage for its normal CSV import path. Documented the self-hosting boundary. No schema or backup-version change. Verification: focused `npm --prefix app run test -- Settings sampleWorkoutExport` (7/7), full `npm --prefix app run test` (235/235 across 29 files), `npm --prefix app run lint` (0 errors; one pre-existing `Settings.test.tsx` no-this-alias warning), `npm --prefix app run build` passed, `app/dist` was checked to exclude both private artifacts, and `git diff --check` passed. Build warning remains the known large exercise-content chunk.
- **P4 — Code-review cleanup (2026-08-01):** fixed the saved-workout regeneration control, which previously accepted `regenerate` but silently created the unchanged template workout. Regeneration now delegates to the existing recovery/equipment-aware generator, takes precedence over weight adaptation, and leaves the saved template unchanged; the UI explains the behavior and disables the irrelevant weight selector. Pinned `@testing-library/jest-dom` to the Node-20-compatible v6 line. Source/design review found schema, kg units, canonical muscle taxonomy, engine boundaries, and logged-set invariants aligned; no backup/schema migration was needed. Verification: focused `npm --prefix app run test -- operations progression` (70/70), full `npm --prefix app run test` (230/230), `npm --prefix app run lint` (0 errors; one pre-existing `Settings.test.tsx` no-this-alias warning), `npm --prefix app run build` passed, and `git diff --check` passed. Build warning remains the known large exercise-content chunk.
- **P4 — Saved-workout progression adaptation (2026-08-01):** implemented `current_recommendation` start-time adaptation for saved workouts. The operation selects the latest logged exercise session, feeds working sets plus RIR/failure fields into the pure progression engine, honors the active plan's rep range and equipment-specific loading inventory, and copies only the new workout's target reps/weight; saved templates and slots without usable history remain unchanged. Also aligned `latest_logged` adaptation for templates with null weight targets, documented the contract in `Saved-Workouts-Spec.md` and `Progression-Rules-Spec.md`, and declared the existing UI test dependencies in `app/package.json`. Verification: focused `npm --prefix app run test -- operations progression` (70/70), full `npm --prefix app run test` (230/230), `npm --prefix app run lint` (0 errors; one pre-existing `Settings.test.tsx` no-this-alias warning), `npm --prefix app run build` passed, and `git diff --check` passed. Build warning remains the known large exercise-content chunk.
- **P4 - Dashboard widgets & UI enhancements (2026-07-30):** Added six distinct dashboard widgets (next workout, recovery status, weekly targets, strength trend, recent PRs, program adherence) to Workout Home. Enhanced program creation wizard with missing fields (scheduleDays, goal, trainingSplit, workoutsPerWeek, sessionDurationMin). Improved library search with debounced filtering, movement pattern filters, and better visual feedback. No schema or backup-version change. Verification: `npm --prefix app run lint` (0 warnings/errors), `npm --prefix app run test` (179/179), `npm --prefix app run build` passed.
- **P4 - Saved workouts UI enhancements (2026-07-30):** Added weight adaptation options (original/latest logged/current recommendation) and regeneration checkbox to saved workouts UI. Updated `operations.ts` with `createWorkoutFromTemplateWithOptions` and `getLatestLoggedWeight`. Added template options UI panel with toggle and dropdown, integrated into expanded template editor. No schema or backup-version change. Verification: `npm --prefix app run lint` (0 warnings/errors), `npm --prefix app run test` (179/179), `npm --prefix app run build` passed.
- **P4 - Guided workout mode enhancements (2026-07-30):** Added dedicated `GuidedExerciseLogCard` component with fast log controls (big buttons for 5,8,10 reps, "Target" button), previous performance visibility, warm-up sets, plate calculator, and progression explanations. Integrated pause functionality with `pauseWorkout` operation. Enhanced `ActiveWorkout.tsx` to use guided mode state and expose pause button. No schema or backup-version change. Verification: `npm --prefix app run lint` (0 warnings/errors), `npm --prefix app run test` (181/181), `npm --prefix app run build` passed.
- **P4 - Post-workout report enhancements (2026-07-30):** Created enhanced workout report module with PR detection, muscle target progress, recovery impact, and next-session hints. Added `buildEnhancedWorkoutReport` and `enhancedReportToText` functions. Updated `WorkoutDetail.tsx` copy functionality to use enhanced reports. No schema or backup-version change. Verification: `npm --prefix app run lint` (0 warnings/errors), `npm --prefix app run test` (181/181), `npm --prefix app run build` passed.
- **P4 - Next program day label (2026-06-28):** Workout Home now resolves the active program's current ordered template and shows the next day name on the active-program card before `Start next`. Updated `Programs-Spec.md`; no schema or backup-version change. Verification: focused `npm --prefix app run test -- operations programs` (63/63), `npm --prefix app run lint`, full `npm --prefix app run test` (179/179), `npm --prefix app run build`, and `git diff --check` passed. Build warning remains the known large exercise-content chunk; diff check reported only `WorkoutHome.tsx` line-ending normalization.
- **P4 - Program day rename controls (2026-06-28):** added `renameProgramDay`, which verifies the target template belongs to the selected program before renaming it, and surfaced Rename on each expanded program day row. Updated `Programs-Spec.md`; no schema or backup-version change. Verification: focused `npm --prefix app run test -- operations programs` (63/63), `npm --prefix app run lint`, full `npm --prefix app run test` (179/179), `npm --prefix app run build`, and `git diff --check` passed. Build warning remains the known large exercise-content chunk.
- **P4 - Program activation status guard (2026-06-28):** added pure `assertProgramCanBeActivated` and wired `setActiveProgram` through it, so archived programs must be restored before activation and completed programs must be duplicated before reuse. Updated `Programs-Spec.md`; no schema or backup-version change. Verification: focused `npm --prefix app run test -- operations programs` (63/63), `npm --prefix app run lint`, full `npm --prefix app run test` (179/179), `npm --prefix app run build`, and `git diff --check` passed. Build warning remains the known large exercise-content chunk.
- **P4 - Add saved workouts to programs (2026-06-28):** added pure `buildProgramDayRecordsFromTemplate` plus `addProgramDayFromTemplate`, copying a standalone saved workout into an existing program as a fresh program-owned day at the end. Expanded program day lists now include an Add saved workout selector, while existing day reorder/duplicate/delete controls remain intact. Updated `Programs-Spec.md`; no schema or backup-version change. Verification: focused `npm --prefix app run test -- operations programs` (61/61), `npm --prefix app run lint`, full `npm --prefix app run test` (177/177), `npm --prefix app run build`, and `git diff --check` passed. Build warning remains the known large exercise-content chunk.
- **P4 - Program rename/archive controls (2026-06-28):** added `renameProgram`, `archiveProgram`, and `restoreProgram` operations for local structured programs. Plan program rows now expose Rename plus Archive/Restore actions, with archived programs blocked from activation until restored while their days and historical workouts remain intact. Updated `Programs-Spec.md`; no schema or backup-version change. Verification: focused `npm --prefix app run test -- operations programs` (59/59), `npm --prefix app run lint`, full `npm --prefix app run test` (175/175), `npm --prefix app run build`, and `git diff --check` passed. Build warning remains the known large exercise-content chunk.
- **P4 - Create programs from saved workouts (2026-06-28):** added pure `buildProgramRecordsFromTemplates` plus `createProgramFromTemplates`, copying selected standalone saved workouts into fresh program-owned days while preserving the original templates. Saved-workout summaries now exclude program-owned days so program internals do not leak into the standalone saved-workout list. Plan now has a compact create-program surface with name, cycle count, and saved-workout checkboxes. Updated `Programs-Spec.md`; no schema or backup-version change. Verification: focused `npm --prefix app run test -- operations programs` (59/59), `npm --prefix app run lint`, full `npm --prefix app run test` (175/175), `npm --prefix app run build`, and `git diff --check` passed. Build warning remains the known large exercise-content chunk.
- **P4 - Program day duplicate/delete controls (2026-06-27):** added pure program-day duplicate/delete builders plus `duplicateProgramDay` and `deleteProgramDay`. Duplicating inserts a fresh manual day copy after the source with copied prescriptions and compacted order; deleting removes the day and slots, rejects deleting the final day, and preserves the current next-day template identity when possible. Plan day lists now expose Duplicate and Delete controls. Updated `Programs-Spec.md`; no schema or backup-version change. Verification: focused `npm --prefix app run test -- operations programs` (57/57), `npm --prefix app run lint`, full `npm --prefix app run test` (173/173), `npm --prefix app run build`, and `git diff --check` passed. Build warning remains the known large exercise-content chunk; diff check reported only the existing `PROGRESS.md` line-ending normalization warning.
- **P4 - Program day ordering surface (2026-06-27):** added ordered program-day summaries, pure `moveProgramDayInList`, and `moveProgramDay`, preserving the current next-day template identity while compacting `programOrderIndex`. Plan program rows now expand to show ordered day names/exercise counts with Up/Down icon controls. Updated `Programs-Spec.md`; no schema or backup-version change. Verification: focused `npm --prefix app run test -- operations programs` (54/54), `npm --prefix app run lint`, full `npm --prefix app run test` (170/170), `npm --prefix app run build`, and `git diff --check` passed. Build warning remains the known large exercise-content chunk; diff check reported only the existing `PROGRESS.md` line-ending normalization warning.
- **P4 - Duplicate structured programs (2026-06-27):** added pure `buildDuplicatedProgramRecords` plus `duplicateProgram`, creating an independent manual library copy with fresh program/template/slot ids, compacted day/slot order, reset active/source provenance, and progress reset to cycle 0/day 0. Plan now exposes Duplicate beside program Use/Export/Delete. Updated `Programs-Spec.md`; no schema or backup-version change. Verification: focused `npm --prefix app run test -- operations programs` (51/51), `npm --prefix app run lint`, full `npm --prefix app run test` (167/167), `npm --prefix app run build`, and `git diff --check` passed. Build warning remains the known large exercise-content chunk; diff check reported only the existing `PROGRESS.md` line-ending normalization warning.
- **P4 - Plan program library surface (2026-06-27):** Plan now lists local structured programs with status, day count, bounded cycle/day progress, and per-program Use/Export/Delete actions. It also imports portable `kind: "program"` JSON additively through the Plan screen. Workout Home and Plan share a new pure `formatProgramProgress` helper so progress copy stays consistent. No schema or backup-version change. Verification: focused `npm --prefix app run test -- programs operations` (49/49), `npm --prefix app run lint`, full `npm --prefix app run test` (165/165), `npm --prefix app run build`, and `git diff --check` passed. Build warning remains the known large exercise-content chunk; diff check reported only line-ending normalization warnings for touched files.
- **P4 - Active program start card (2026-06-27):** Workout Home now shows the active structured program when one exists, including bounded cycle/day progress and a `Start next` action that calls `createWorkoutFromProgramNextDay` and opens the new in-progress program workout. The action is disabled for active programs with no ordered days, keeps existing blank/generated/template start flows intact, and adds a small shared play icon. No schema or backup-version change. Verification: `npm --prefix app run lint`, focused `npm --prefix app run test -- operations` (46/46), full `npm --prefix app run test` (162/162), `npm --prefix app run build`, and `git diff --check` passed. Build warning remains the known large exercise-content chunk; diff check reported only line-ending normalization warnings for touched files.
- **P4 - Program next-workout operation (2026-06-27):** added `createWorkoutFromProgramNextDay(programId)` and a pure `advanceProgramPointer` helper. Starting an active program day now creates a fresh in-progress workout from the current ordered template, stamps `source: "program"` plus program/template/cycle provenance, creates workout-exercise prescription slots with zero logged sets, and only then advances the program pointer. The pointer wraps across cycles and marks the program completed after the final day of the final cycle. Updated `Programs-Spec.md`; no schema or backup-version change. Verification: focused `npm --prefix app run test -- operations` (46/46), `npm --prefix app run lint`, full `npm --prefix app run test` (162/162), `npm --prefix app run build`, and `git diff --check` passed. Build warning remains the known large exercise-content chunk; diff check reported only the existing `PROGRESS.md` line-ending normalization warning.
- **P4 - Portable program JSON operations (2026-06-27):** added separate `kind: "program"` JSON normalization/export/import for structured programs, covering the Program source row, ordered `WorkoutTemplate` days, and `TemplateExercise` prescriptions. Imports are additive: they mint fresh local program/template/slot ids, rewrite all internal links, compact day and slot order, reset imported programs to library status, and leave historical workouts/logged sets untouched. No full-backup version change. Verification: focused `npm --prefix app run test -- operations` (41/41), `npm --prefix app run lint`, full `npm --prefix app run test` (157/157), `npm --prefix app run build`, and `git diff --check` passed. Build warning remains the known large exercise-content chunk; diff check reported only the existing `PROGRESS.md` line-ending normalization warning.
- **P4 - Program source-record foundation (2026-06-27):** added the first `Program` source model in code: Dexie v7 `programs` table, domain types, pure `buildProgramRecord`, create/list/set-active/delete operations, workout program provenance defaults, full-backup export/restore/validation for programs, Settings restore copy, and focused program/backup tests. `WorkoutTemplate.programId` / `programOrderIndex` now have a real parent table but templates remain plans and workouts/sets remain the log source of truth. Updated `Data-Model.md`; no portable program JSON or UI yet. Verification: focused `npm --prefix app run test -- operations achievements` (43/43), `npm --prefix app run lint`, full `npm --prefix app run test` (154/154), and `npm --prefix app run build` passed. Build warning remains the known large exercise-content chunk.
- **P4 - Structured program spec (2026-06-27):** added `Programs-Spec.md`, defining the first local-first Program source record, active/library/completed/archive statuses, cycle/template pointers, ordered program days via existing `WorkoutTemplate.programId` / `programOrderIndex`, program-derived workout provenance, portable program JSON, operations, UI scope, tests, and non-goals. Updated `Technical-Design-Document.md` and `Data-Model.md`. Verification: docs-only slice; `git diff --check` passed.
- **P4 - Machine-specific load inventory (2026-06-27):** added additive Plan/GymProfile exact load lists for dumbbells, kettlebells, cables, and machines, with old local rows/backups defaulting to empty lists and full backup format remaining v4. Plan screen now edits those lists; saved gym profiles preserve/apply them; generated workouts and Exercise History progression choose equipment-specific exact loads before the fallback list or generic increment. Updated `Data-Model.md`, `Workout-Generator-Spec.md`, and `Progression-Rules-Spec.md`. Verification: focused `npm --prefix app run test -- operations generator` (50/50), `npm --prefix app run lint`, full `npm --prefix app run test` (151/151), and `npm --prefix app run build` passed. Build warning remains the known large exercise-content chunk.
- **P4 - Barbell-aware loading steps (2026-06-27):** generated workout prescriptions and detailed progression recommendations now derive barbell loading increments from the smallest configured paired plates when no exact load inventory overrides it, so a gym with only 5 kg plates steps barbells by 10 kg instead of the generic plan increment. Updated `Data-Model.md`, `Workout-Generator-Spec.md`, and `Progression-Rules-Spec.md`; no schema or backup-version change. Verification: focused `npm --prefix app run test -- generator plates` (25/25), `npm --prefix app run lint`, full `npm --prefix app run test` (150/150), and `npm --prefix app run build` passed. Build warning remains the known large exercise-content chunk.
- **P4 - Saved-template slot editing (2026-06-27):** added pure template-slot editing helpers plus `moveTemplateExercise` / `removeTemplateExercise`, preserving prescription fields, compacting slot order, touching template `updatedAt`, and rejecting removal of the final exercise so saved workouts remain startable plans. Workout home now expands each saved workout inline with Up/Down/Remove controls. Updated `Saved-Workouts-Spec.md`; no schema or backup-version change. Verification: focused `npm --prefix app run test -- operations` (35/35), `npm --prefix app run lint`, full `npm --prefix app run test` (147/147), and `npm --prefix app run build` passed. Build warning remains the known large exercise-content chunk.
- **P4 - Duplicate saved workout templates (2026-06-27):** added pure `buildDuplicatedTemplateRecords` plus `duplicateTemplate`, creating independent standalone saved-workout copies with fresh `wt`/`te` ids, compacted slot order, copied prescriptions, and reset source/program links. Workout home now exposes a guarded per-template Duplicate action. Updated `Saved-Workouts-Spec.md`. Verification: focused `npm --prefix app run test -- operations` (32/32), `npm --prefix app run lint`, full `npm --prefix app run test` (144/144), and `npm --prefix app run build` passed. Build warning remains the known large exercise-content chunk.
- **P4 - Configurable bar/plate inventory (2026-06-27):** expanded `PlanConfig` and `GymProfile` with `barWeightKg` and `availablePlatesKg`, defaulting older local rows/backups to a standard 20 kg bar and metric plate set without bumping the full-backup version. The Plan screen now edits bar weight and plate denominations, saved gym profiles preserve/apply them, and active workout barbell cards use the current inventory for plate breakdowns instead of hard-coded plates. Updated `Data-Model.md` and added focused plate/gym-profile tests. Verification: focused `npm --prefix app run test -- operations plates` (41/41), `npm --prefix app run lint`, full `npm --prefix app run test` (143/143), and `npm --prefix app run build` passed. Build warning remains the known large exercise-content chunk.
- **P4 - Local progress photos (2026-06-27):** added `ProgressPhoto` source records with front/side/back/other pose metadata, Dexie v6 with legacy migration and `hasUserData` coverage, pure photo builders with image-data validation, and Body-tab photo capture/gallery/delete plus pose-filtered before/after comparison UI. Full JSON backup is now **format v4** and still restores v1/v2/v3 files with empty photo arrays; Settings restore/export copy now names gym profiles and photos. Updated `Data-Model.md`, `Free-First-Launch-Plan.md`, and `app/README.md` so local photos remain private/on-device while still exportable through full backup. Verification: focused `npm --prefix app run test -- operations` (31/31), `npm --prefix app run lint`, full `npm --prefix app run test` (141/141), and `npm --prefix app run build` passed. Build warning remains the known large exercise-content chunk.
- **P4 - Named gym profiles (2026-06-27):** added `GymProfile` / `GymEquipment` source records, Dexie v5 with legacy migration and `hasUserData` coverage, pure profile builders with kg/load-list sanitation, and plan operations to save the current setup as a named profile, apply it back onto `PlanConfig`, or delete it with a cascade. Full JSON backup is now **format v3** and still restores v1/v2 files with empty gym-profile arrays; restore validates active-profile and equipment parent links. The Plan screen now has a reactive Gym profiles section, and direct equipment/loading edits clear the active profile link. Updated `Data-Model.md` and `Saved-Workouts-Spec.md` to distinguish current v3 backups from the historical v2 template addition. Verification: focused `npm --prefix app run test -- operations generator` (40/40), `npm --prefix app run lint`, full `npm --prefix app run test` (138/138), and `npm --prefix app run build` passed. Build warning remains the known large exercise-content chunk.
- **P4 - First guided workout mode (2026-06-27):** added a guided-mode toggle to active workouts that reuses the existing set logger/rest timer but narrows execution to one exercise at a time with previous/next controls and per-exercise logged-set count. No schema changes. Verification: `npm --prefix app run lint`, full `npm --prefix app run test` (134/134), and `npm --prefix app run build` passed. Build warning remains the known large exercise-content chunk.
- **P4 - Active-workout progression explanations (2026-06-27):** persisted generator `progressionAction` / `progressionReasons` onto generated `WorkoutExercise` rows, defaulted manual/import/template and older backup rows to `null` / `[]`, and surfaced the recommendation reason directly in the active workout exercise card. `Data-Model.md` now documents the workout-slot explanation fields. Verification: focused `npm --prefix app run test -- operations generator` (36/36), `npm --prefix app run lint`, full `npm --prefix app run test` (134/134), and `npm --prefix app run build` passed. Build warning remains the known large exercise-content chunk.
- **P4 - RIR/failure logging and `/loop` workflow (2026-06-27):** added a local `/loop` slash command plus `.agents/workflows/loop.md` so future sessions can keep cycling through spec-first slices while reserving handoff budget. Extended `ExerciseSet` with `rir` and `hitFailure`, updated backup normalization/import defaults for old logs, added active logging/edit controls, carried effort signals into progression recommendations from real logged sets, and included effort in copyable workout reports. Updated `Data-Model.md` and `Progression-Rules-Spec.md`. Verification: focused `npm --prefix app run test -- operations progression workoutReport volume recovery strength calories targets` (72/72), `npm --prefix app run lint`, full `npm --prefix app run test` (133/133), and `npm --prefix app run build` passed. Build warning remains the known large exercise-content chunk.
- **P4 - Plan editor and agent workflow pass (2026-06-27):** mirrored the existing feature-build orchestration into Codex-discoverable `.agents/skills/feature-build`, added `.agents/workflows/diff-review.md`, and corrected `AGENTS.md` to point at `.agents` workflows. Expanded `PlanConfig` with schedule days, focus-muscle point targets, deprioritized muscles, limitation notes, loading increment, and exact available-load inventory; Plan and onboarding now edit the new fields. Generator set allocation now boosts focus muscles and downweights deprioritized muscles, generated prescriptions use the plan loading increment, and progression recommendations use plan loading constraints by default. Backup restore accepts older v2/v1 files by defaulting the new plan fields. Verification: skill validation, focused `npm --prefix app run test -- generator` (12/12), focused `npm --prefix app run test -- operations` (22/22), `npm --prefix app run lint`, full `npm --prefix app run test` (132/132), and `npm --prefix app run build` passed. Build warning remains the known large exercise-content chunk.
- **P3 polish - Targets and history visuals (2026-06-27):** upgraded Weekly Targets with an overall completion ring, push/pull/legs/core rollups, recent weekly snapshot hexes, and clearer per-muscle remaining-set labels. Added pure target summary/history helpers plus a reactive hook so the new UI remains derived from logged sets. Replaced the remaining P3 emoji/glyph placeholders in achievement badges, target completion, and calendar month navigation with shared local SVG icons. Verification: focused `npm --prefix app run test -- targets` (8/8), `npm --prefix app run lint`, full `npm --prefix app run test` (130/130), and `npm --prefix app run build` passed. Build warning remains the known large exercise-content chunk.
- **P4 ? Portable saved-workout templates (2026-06-27):** added single-template JSON export/import on top of saved workouts. `WorkoutHome` now keeps the Saved workouts section visible even when empty, supports importing a portable `kind: "workout_template"` HypertrophyOS JSON file, and exposes per-template export without requiring a full-device backup. Imports are additive: they normalize with backup-grade validation, mint fresh local `wt`/`te` ids, reset stale source/program links from the exporting device, and never overwrite existing saved workouts. Updated `Saved-Workouts-Spec.md` and `Data-Model.md` to distinguish portable template JSON from full JSON backup/restore. Verification: focused `npm --prefix app run test -- operations` (22/22), `npm --prefix app run lint`, full `npm --prefix app run test` (130/130), and `npm --prefix app run build` passed. Build warning remains the known large exercise-content chunk.
- **P4 — Saved workouts / templates (2026-06-27):** added reusable `WorkoutTemplate` / `TemplateExercise` entities (a plan, never a log — instantiation creates **zero** `ExerciseSet` rows, so the logged set stays the source of truth), Dexie **v4** with legacy-migration + `hasUserData` coverage, pure injectable builders (`buildTemplateFromWorkout` / `buildWorkoutRecordsFromTemplate`, `now`/`makeId` seams like `buildBodyMetricRecord`), and template CRUD (`saveWorkoutAsTemplate` rejecting empty/missing workouts, `createWorkoutFromTemplate`, rename with blank-name coercion, cascade delete, `listTemplateSummaries`). Full JSON backup is now **format v2** that still restores v1 files: version accepted by **membership not equality**, absent template arrays coalesced, prescription fields normalized byte-for-byte like a workout exercise, orphan `templateExercise` links rejected, deterministic export sort, restore tables added to the transaction list. UI: a reactive **Saved workouts** section on the Workout home (tap-to-start / rename / delete), plus double-tap-guarded **Save as template** on the active workout (disabled at 0 exercises) and on the completed-workout detail; Settings restore message now reports templates. Forward-compat fields (`programId` / `programOrderIndex` / `sourceWorkoutId`, all nullable, `programId` indexed) added now so a future structured Program is purely additive. New `Saved-Workouts-Spec.md` + `Data-Model.md` template/v2-backup updates. Spec was vetted by a four-lens adversarial design review (migration/back-compat, invariants, forward-compat, tests/UX) **before** coding; all required changes folded in. Verification: `npm --prefix app run lint`, `npm --prefix app run test` (123/123, +9 new pure tests), and `npm --prefix app run build` passed. Build warning remains the known large exercise-content chunk.
- **P1/P2 polish pass (2026-06-27):** tightened tracker/programming handoff without schema changes. Manual logging now exposes set `multiplier` create/edit controls, generated slot `restSeconds` drive the active rest timer instead of always using the global default, generated workouts assign non-competing supersets when the plan toggle is enabled, and generated compound lifts show explicit warm-up logging shortcuts that create real warm-up sets only when the user taps them. Verification: focused `npm --prefix app run test -- generator`, `npm --prefix app run lint`, full `npm --prefix app run test` (114/114), and `npm --prefix app run build` passed. Build warning remains the known large exercise-content chunk.
- **MacroFactor/Fitbod deep-dive research (2026-06-27):** added `MacroFactor-Workouts-Feature-Audit.md` and expanded `Fitbod-Feature-Audit.md` with current deep-dive notes. MacroFactor audit now documents smart generation, build-from-scratch, import, active/library programs, cycles, schedules, scoped edits, RIR, set types, warm-ups, rest timers, gym profiles, equipment constraints, exercise settings, analytics, body metrics/photos, export, and open HypertrophyOS design questions. Updated `Technical-Design-Document.md`, `MVP-Prioritization.md`, `AGENTS.md`, `CLAUDE.md`, and `Competitive-Research-Grocery-List.md` to point at the new source.
- **Content coverage - modern exercise entries (2026-06-27):** added `Dead Hang` and `Biceps Curl To Shoulder Press` as HypertrophyOS-authored library entries in both dataset copies, preserving `source: "hypertrophyos"` through content normalization. The sample workout export now resolves 100/100 unique exercise names. Also replaced the corrupted image placeholder with a CSS-only local placeholder for image-less entries and refreshed `Dataset-Profile.md` / docs to the 875-exercise count. Verification: focused `npm --prefix app run test -- content operations` (16/16), `npm --prefix app run lint`, full `npm --prefix app run test` (114/114), and `npm --prefix app run build` passed. Build warning remains the known large exercise-content chunk.
- **Content coverage — workout export aliases (2026-06-27):** checked the sample `WorkoutExport.csv` with 12,528 rows and 100 unique exercise names against the app library. Coverage improved from 76/100 to 98/100 by adding curated aliases/fallbacks for modern and app-specific names including Bayesian/behind-the-back cable curls, reverse pec deck, goblet/sumo squat variants, underhand pulldown, cable rotations, and machine/calf/cardio naming variants. The remaining two names were intentionally left for true exercise entries rather than dishonest aliases. Verification: focused `npm --prefix app run test -- content operations` (15/15), `npm --prefix app run lint`, full `npm --prefix app run test` (112/112), and `npm --prefix app run build` passed. Build warning remains the known large exercise-content chunk.
- **P4 — Progression-aware generated prescriptions (2026-06-27):** `generateAndCreateWorkout` now builds latest per-exercise progression context from existing source-of-truth workout exercises and logged sets. The generator uses `engines/progression` for target reps/weight when detailed history exists, keeps the last-weight fallback for sparse history, and carries progression action/reasons on pure generated output for future explainability surfaces. Verification: focused `npm --prefix app run test -- generator progression` (16/16), `npm --prefix app run lint`, full `npm --prefix app run test` (112/112), and `npm --prefix app run build` passed. Build warning remains the known large exercise-content chunk.
- **Program-creation screenshot notes (2026-06-27):** captured attached Create Program screenshots in `Competitive-Research-Grocery-List.md`. Notes now call out wizard structure, training-frequency stepper, primary goal cards, separate focus-vs-deprioritized muscle flows, focus-point budgeting, deprioritization caps, and the need to map goal/focus inputs into program/progression defaults without copying competitor UI or artwork.
- **P4 — Progression-rule history surface (2026-06-27):** wired the local progression engine into Exercise History. The latest logged session now produces a "Next target" recommendation with an explainable reason from existing source-of-truth sets, without adding persisted fields. Verification: `npm --prefix app run lint`, `npm --prefix app run test` (110/110), and `npm --prefix app run build` passed. Build warning remains the known large exercise-content chunk.
- **P4 — Transparent progression rules foundation (2026-06-27):** added `Progression-Rules-Spec.md` plus a pure `engines/progression` module for reps-first and weight-first progression, available-equipment rounding, deloads after severe misses, optional RIR/failure-aware aggressive increases, blocked-equipment explanations, and base-prescription selection for original/latest/current targets. Verification: focused `npm --prefix app run test -- progression` (7/7), full `npm --prefix app run lint`, `npm --prefix app run test` (110/110), and `npm --prefix app run build` passed. Build warning remains the known large exercise-content chunk.
- **P4 — Copyable workout reports (2026-06-27):** added a pure `buildWorkoutReport` formatter and a Workout-detail `Copy Report` action that writes a portable plain-text summary to the clipboard: workout name/date, exercises, volume, duration, calories, and set lines. Verification: `npm --prefix app run lint`, `npm --prefix app run test` (103/103), and `npm --prefix app run build` passed. Build warning remains the known large exercise-content chunk.
- **UI text cleanup (2026-06-27):** normalized user-visible glyphs in core app surfaces to plain ASCII across workout logging, history, library, body, targets, charts, error toast, and plate breakdown UI. This removes inconsistent rendered symbols while keeping comments/engine docs untouched. Verification: `npm --prefix app run lint`, `npm --prefix app run test` (102/102), and `npm --prefix app run build` passed. Build warning remains the known large exercise-content chunk.
- **P4 — Plan preference toggles (2026-06-27):** added `PlanConfig` support and Plan-screen controls for timed intervals, cardio, and stretching. Existing IndexedDB plan rows and older JSON backups now default those new flags to `false`, so local-first user data remains restorable across the schema expansion. Verification: `npm --prefix app run lint`, `npm --prefix app run test` (102/102), and `npm --prefix app run build` passed. Build warning remains the known large exercise-content chunk.
- **Competitive research grocery list (2026-06-27):** added `Competitive-Research-Grocery-List.md` from MacroFactor Workouts, Fitbod, and popular gym-tracker research. The new direction is that HypertrophyOS should not stop at one-off generated sessions; P4 needs structured programs/templates, transparent progression rules, guided logging, and exportable local program data. Updated `Technical-Design-Document.md`, `MVP-Prioritization.md`, `Free-First-Launch-Plan.md`, `AGENTS.md`, and `CLAUDE.md` so future Claude/Codex sessions see the updated roadmap.
- **P4 — Local-data guidance (2026-06-27):** added a Home-tab backup reminder after completed workouts and a Settings install/storage note explaining the PWA/home-screen path and local-browser data risk. Also normalized Workout-home action labels to plain ASCII. Verification: `npm --prefix app run lint`, `npm --prefix app run test` (101/101), and `npm --prefix app run build` passed. Build warning remains the known large exercise-content chunk.
- **HypertrophyOS rebrand (2026-06-27):** completed product-name cleanup across app metadata, PWA manifest, visible shell branding, backup file format/functions, package metadata, docs, and service-worker cache names. IndexedDB now uses the `hypertrophyos` database name and runs a one-time migration from the legacy `workout-app` database if local data exists. Verification: `npm --prefix app run lint`, `npm --prefix app run test` (101/101), and `npm --prefix app run build` passed. Build warning remains the known large exercise-content chunk.
- **P4 — First-run onboarding (2026-06-27):** added a mobile-first onboarding gate before the app shell. It captures goal, experience, split, workouts/week, session duration, units, bodyweight, bodyweight-only mode, and equipment, then persists to existing `Settings` and `PlanConfig` records. Settings includes a "Run again" control. Browser smoke test at 390x844 passed across all onboarding steps and finish lands on the Workout tab. Verification: `npm --prefix app run lint`, `npm --prefix app run test` (101/101), and `npm --prefix app run build` passed. Build warning remains the known large exercise-content chunk.
- **P4 — Full JSON backup/restore (2026-06-27):** added HypertrophyOS JSON backup export and restore for source-of-truth user records: settings, plan config, workouts, workout exercises, sets, and body metrics. Settings now exposes full backup export/restore alongside CSV. Restore replaces local user-owned records after confirmation and derived analytics rebuild from the restored log. Verification: focused `npm --prefix app run test -- operations` (8/8), full `npm --prefix app run lint`, `npm --prefix app run test` (101/101), and `npm --prefix app run build` passed. Build warning remains the known large exercise-content chunk.
- **Free-first deployment/account plan (2026-06-27):** added `Free-First-Launch-Plan.md` and linked it from the TDD/Claude handoff docs. Current decision: public PWA/static site first; local device persistence plus export/backup until sync exists; optional Supabase/Firebase-style account sync later; app stores are P5+ only when native/platform value justifies Apple/Google overhead.
- **P4 — Body composition UI (2026-06-27):** added a Body-tab Composition view for local weight/body-fat/measurement snapshots, latest stat cards, weight/body-fat sparklines, recent snapshot history, delete controls, kg/lb weight entry, and latest-weight sync through the existing `BodyMetric` operations. Verification: `npm --prefix app run lint`, `npm --prefix app run test` (98/98), and `npm --prefix app run build` passed. Build warning remains the known large exercise-content chunk.
- **Content/data task — equipment backfill (2026-06-26):** added `app/src/db/equipmentBackfill.ts` so all 77 null-equipment dataset rows normalize to usable equipment labels without mutating the source JSON, extended bodyweight load fractions for the newly body-only movements, and added tests that no normalized exercise has missing equipment. Verification: focused `npm --prefix app run test -- content bodyweightLoad` (11/11), full `npm --prefix app run lint`, `npm --prefix app run test` (98/98), and `npm --prefix app run build` passed. Build warning remains the known large exercise-content chunk.
- **P4 — Body composition data foundation (2026-06-26):** added `BodyMetric` records for local weight/body-fat/measurement snapshots, Dexie `bodyMetrics` table (v3), sanitized create/update/delete/list helpers, latest-weight sync back to Settings for recovery/strength, and schema docs. Verification: focused `npm --prefix app run test -- operations bodyweightLoad recovery strength` (34/34), full `npm --prefix app run lint`, `npm --prefix app run test` (97/97), and `npm --prefix app run build` passed. Build warning remains the known large exercise-content chunk.
- **Content/data task — bodyweight load fractions (2026-06-26):** added transparent per-exercise proxy-load fractions for all 111 body-only exercises in `app/src/lib/bodyweightLoad.ts`, wired recovery + strength scoring through the table, and fixed weighted bodyweight work to count bodyweight proxy plus added load. Verification: focused `npm --prefix app run test -- bodyweightLoad recovery strength` (29/29), full `npm --prefix app run lint`, `npm --prefix app run test` (95/95), and `npm --prefix app run build` passed. Build warning remains the known large exercise-content chunk.
- **Fitbod parity research/design sync (2026-06-26):** researched Fitbod's current official help center and added `Fitbod-Feature-Audit.md`. Updated `Feature-Inventory.md`, `MVP-Prioritization.md`, and `Technical-Design-Document.md` so the roadmap now includes current Fitbod parity gaps: broader My Plan setup, saved-workout adaptation, guided workouts, in-workout ratings/RiR, on-demand templates, workout reports/sharing, body composition, progress photos, explainability, widgets/Live Activities, Android Health Connect/Wear OS, heart-rate surfaces, and optional Clubs/community.
- **P4 — Self-hosted PWA foundation (2026-06-26):** added web app manifest, iOS/home-screen icons, service worker, production-only registration, deployment headers, self-hosting docs, CSP updates, and route-level lazy loading to reduce the main app chunk. Verification after code changes: `npm --prefix app run lint`, `npm --prefix app run test` (87/87), and `npm --prefix app run build` passed. Vite still warns on the large exercise-content chunk, now isolated from the main route bundle.
- **Codex support pass (2026-06-26):** fixed recovery UI to use `PlanConfig.experience`, fixed Settings bodyweight display/input conversion so kg remains internal while lb displays correctly, refreshed `app/README.md` to reflect P1-P4 implementation state. Verification: `npm --prefix app run test` (87/87), `npm --prefix app run build`, and `npm --prefix app run lint` all pass. Build warning remains: main JS chunk is large, likely from bundling the full exercise dataset.
- **P4 — Plate calculator:** pure `lib/plates.ts` (unit-aware, single `PLATE_CONFIG`, greedy per-side breakdown + unloadable-remainder reporting), surfaced inline on barbell exercises in the logging flow.
- **P1 — Tracker:** exercise library (browse/search/filter, detail), workout logging (sets, warm-up flag, multiplier, kg/lb), auto rest timer, history + per-exercise history, CSV import/export, Dexie/IndexedDB offline storage. *(commit 961ff4c)*
- **P2 — Smart programming:** recovery model + workout generator. *(commit 66d74fe)*
- **P3 — Analytics & goals:** strength scoring + weekly set targets (191ff…), strength trends + achievements + est-1RM PRs (848c1fd), calendar + calorie estimation (9cddb76), anatomical body-map heatmap (fe962ef), detail trend charts with timeframe selector (a17601c).
- **Design + bridge (Cowork):** all planning docs (TDD + companions), `exercises.json`, and the design→code bridge — `CLAUDE.md`, `.claude/skills/spec-driven-build`, slash commands (`/implement-next-phase`, `/design-sync`, `/log-progress`).

## Design deltas
*(Record here whenever the build forces a change to a design doc: which doc, what changed, why.)*
- **Portable custom exercise content:** updated `Data-Model.md`, `Programs-Spec.md`, and `Saved-Workouts-Spec.md` so version-1 portable template/program JSON may carry an optional `customExercises` definition array. This matches the already-shipped custom exercise references in saved slots, program cycle replacements, and the focus-lift editor; import remaps those definitions to fresh local ids so additive portability does not create unresolved content links.
- **Circuit execution:** extended `Superset-Execution-Spec.md` and `Workout-Generator-Spec.md` so existing `supersetGroup` fields can represent deterministic two- or three-member non-competing generated circuits. The current slice remains schema-free; richer section types, explicit rounds, and common-load normalization remain future design work.
- **Current-cycle program exercise replacement:** extended `Programs-Spec.md` and `Data-Model.md` so the existing additive `ProgramCycleOverride` can carry an optional cycle-only `exercise_id`. The overlay preserves the shared source slot and historical logs while full backup moves to v8 with a null default for older files; richer multi-slot cycle structure remains future work.
- **Max-effort prompts:** added `Max-Effort-Prompt-Spec.md` to define a derived-only, conservative readiness gate over recovery, repeated recent sessions, stable est-1RM performance, failure history, and PR cooldown. The Workout Home surface is a suggestion only and never creates a max attempt or changes source records.
- **Movement limitations:** added `Movement-Limitations-Spec.md` and `PlanConfig.limitation_tags` for six explicit, conservative movement-family filters. The free-form limitation note remains advisory because it cannot be interpreted safely or deterministically; filters apply only to new recommendations and replacements, preserving logged and saved source records.
- **Post-workout report surface:** added `Workout-Reports-Spec.md`, linked it from `Technical-Design-Document.md`, and updated `Fitbod-Feature-Audit.md`; completed reports now have derived-only text, SVG, and PNG sharing, while social/public-link sharing remains deferred.
- **On-demand workout catalog:** added `On-Demand-Workouts-Spec.md` and linked it from `Technical-Design-Document.md`; catalog sessions are local authored plans that instantiate normal template-sourced workouts without adding a persistence table or backup fields.
- **Workout active-program card:** updated `Programs-Spec.md` so the Workout tab shows the active program's current template name before starting the next planned workout.
- **Program day rename semantics:** updated `Programs-Spec.md` with `renameProgramDay`; renaming changes only the program-owned day template name and leaves exercise prescriptions plus historical workouts untouched.
- **Program activation guard:** updated `Programs-Spec.md` so `setActiveProgram` cannot activate archived or completed programs directly; archived programs restore to library first, and completed programs are reused through duplication.
- **Program day add-from-template semantics:** updated `Programs-Spec.md` with `addProgramDayFromTemplate`; adding a day copies a standalone saved workout into fresh program-owned template/slot records and keeps the original saved workout reusable.
- **Program archive/restore semantics:** updated `Programs-Spec.md` with `renameProgram`, `archiveProgram`, and `restoreProgram`; archive changes only local program status and does not delete program days or historical workouts.
- **Program creation from saved workouts:** updated `Programs-Spec.md` with `buildProgramRecordsFromTemplates` and `createProgramFromTemplates`; selected standalone saved workouts are copied into fresh program-owned day records, originals remain standalone, and no logged workouts or sets are touched.
- **Workout-slot explanations:** added `progression_action` and `progression_reasons` to `WorkoutExercise` in `Data-Model.md`. These are generated-workout prescription explanations, not logged performance data, and restore defaults preserve older/manual slots.
- **Bar/plate inventory:** added `bar_weight_kg` and `available_plates_kg` to `PlanConfig` and `GymProfile` in `Data-Model.md`. These are additive fields on existing backup records, so the current full-backup format stays v4 and older files default the values during normalization.
- **Local progress photos:** added `ProgressPhoto` to `Data-Model.md` as private on-device Body-tab source data. Full JSON backup advanced to **format v4**; old backups restore with no photos, and photos remain excluded from any first-sync/upload path.
- **Named gym profiles:** added `GymProfile` / `GymEquipment` to `Data-Model.md`, with `PlanConfig.active_gym_profile_id` selecting a profile while copied plan fields remain the generator/progression read contract. Full JSON backup advanced to **format v3** and remains backward-compatible with v1/v2.
- **Effort logging:** updated `Data-Model.md` and `Progression-Rules-Spec.md` so `ExerciseSet` now persists optional `rir` and `hit_failure`. The progression engine already supported these signals; this pass made them source-of-truth logged fields with old-backup defaults.
- **Plan editor fields:** expanded `PlanConfig` in `Data-Model.md` with schedule days, focus-muscle point targets, deprioritized muscles, limitation notes, loading increment, and exact available-load inventory. These are singleton local plan fields for the P4 editor and generator/progression inputs; named `GymProfile` / `GymEquipment` records now snapshot/apply the equipment and loading subset without changing the generator read contract.
- **Saved workouts / templates:** added `Saved-Workouts-Spec.md` and `WorkoutTemplate` / `TemplateExercise` to `Data-Model.md`, defining the template data model the open blocker asked for. A template is a plan (no logged sets); a future structured `Program` composes ordered templates additively. JSON backup advanced to **format v2** (restore stays backward-compatible with v1). Provenance/forward-compat fields (`sourceWorkoutId`, `programId`, `programOrderIndex`) were added now to avoid an expensive retrofit once v2 backups ship.
- **Saved-template duplication:** updated `Saved-Workouts-Spec.md` so duplicate saved workouts are additive standalone template copies with fresh ids and reset program/source provenance.
- **Saved-template slot editing:** updated `Saved-Workouts-Spec.md` so standalone saved workouts can reorder and remove existing template exercise slots while preserving the "template is a plan, never a log" invariant.
- **Barbell-aware loading steps:** clarified that `available_plates_kg` remains an existing Plan/GymProfile field but now also derives barbell progression/generator increments when no exact `available_weights_kg` list overrides it.
- **Machine-specific load inventory:** added equipment-specific exact load lists to existing Plan/GymProfile records for dumbbells, kettlebells, cables, and machines. This is additive on existing backup v4 records; missing lists restore as empty and fall back to the generic inventory/increment behavior.
- **Structured programs:** added `Programs-Spec.md` and a `Program` entity to `Data-Model.md`, using existing workout templates as ordered program days so the first implementation can remain additive.
- **Program next-workout completion semantics:** updated `Programs-Spec.md` so active program starts advance the day pointer only after workout creation succeeds, wrap between cycles, and mark the program completed after the final programmed day.
- **Program duplication semantics:** updated `Programs-Spec.md` so duplicates are manual library copies with fresh ids and a reset cycle/day pointer rather than active clones.
- **Program day ordering:** updated `Programs-Spec.md` with `listProgramDaySummaries` and `moveProgramDay`, including the rule that reordering preserves the current next-day template by identity when possible.
- **Program day duplicate/delete semantics:** updated `Programs-Spec.md` with `duplicateProgramDay` and `deleteProgramDay`; deleting the final day is rejected so a program remains startable unless the whole program is deleted.
- **Progression rules:** added `Progression-Rules-Spec.md` and linked it from `Technical-Design-Document.md` because the competitive roadmap called for transparent progression but the exact pure-engine contract was not yet specified. The first pass avoids persisted schema changes and leaves future RIR/failure fields to a Data-Model update.
- **Competitive roadmap:** added `Competitive-Research-Grocery-List.md` and updated roadmap/handoff docs. MacroFactor Workouts and program-first trackers make structured programs, reusable templates, and transparent progression rules first-class P4 work rather than vague later polish.
- **Distribution strategy:** added `Free-First-Launch-Plan.md` and updated the TDD companion index. The project should launch as a free static PWA before any app-store or required-account path. Account-backed permanence is a later optional sync feature; until then, user-facing copy should describe local persistence plus export/backup honestly.
- **Fitbod feature scope:** older docs said Fitbod had no social/community features. 2026 official-help research shows Fitbod Clubs exists as a beta feature, so `Feature-Inventory.md`, `MVP-Prioritization.md`, and `Technical-Design-Document.md` now treat community as an optional later-phase self-hosted module, not as "confirmed absent."
- **Roadmap shape:** P4 is now local-first PWA parity and execution polish; P5 is native/platform integrations and optional community. This keeps browser-buildable work separate from native/backend work.
- **Stack:** TDD listed the stack as an open decision (Flutter / React Native). The actual build is a **React 19 + TypeScript + Vite + Tailwind web app** with Dexie/IndexedDB. CLAUDE.md now reflects this. If a true native mobile app is wanted later, treat it as a deliberate decision, not a silent migration.

## Open questions / blockers
- Define the exact `Program` / template / progression-rule data model before coding structured programs. Keep source records local/exportable and derived analytics rebuildable.
- Choose the first optional sync backend only after JSON backup/restore has passed real-device testing. Current likely choices: Supabase-compatible sync for open-source/self-host alignment, or Firebase Spark if absolute hosted $0 startup cost is the top priority.
- Confirm whether optional **Clubs/community** belongs in the open-source project, and if yes whether it should be instance-local only or support a broader self-hosted/federated model.
- Confirm the target path for native features: keep the current **web app / PWA** as the core product and later add native companion clients, or eventually create a separate native mobile app.
- Exercise images are bundled and service-worker precached; real-device quota,
  update, and eviction validation remain an outstanding launch task.

## 2026-09-07 - P4: verify offline caching behaviour (task 467)

Reviewed the offline layer behind the app's "works in a gym with no signal" promise.
`serviceWorker.ts` and most of `offlineImages.ts` were **already well covered** - 13 tests across
the two modules, including a missing-`caches` browser, a rejected registration, a 404 response and
selective cache clearing. Nothing redundant was added to reach a test count.

One case the task names was genuinely untested: **a rejected write**. A quota rejection happens at
`cache.put`, *after* a successful fetch, so the existing partial-failure test (which fails at
`fetch`) never reaches that path - and a phone low on storage is the likeliest real failure here,
since the library caches up to 50 images. Added two guards:

- a quota rejection is counted as `failed` and does not take the images that did fit down with it;
- a fully rejected write stays `unsupported: false`, so "free up space" stays distinguishable from
  "this browser has no CacheStorage". The two ask the user for different things.

Mutation-tested, both mutations reddening both tests: counting the save before the write lands, and
letting a rejected write escape the catch. Restoring the source returns the suite to green.

Gates: lint green, test green (1583 passed / 124 files), build green, `git diff --check` green.

## 2026-09-07 - P4: make PR detection order-independent (task 472)

Fixed a real defect found while verifying PR boundaries in task 469 and left unfixed there because
`strength.ts` was outside that task's `commit_paths`.

`findPRSetIds` sorted by `loggedAt` alone. `Array.prototype.sort` is stable, so for sets sharing a
millisecond the comparator was a no-op and the caller's array order decided the answer. Measured
with a 90kg and a 100kg set at one instant: lighter-first marked BOTH as PRs, heavier-first marked
only the heavier. Same data, two answers - the lighter set earned a badge purely by being passed
first, beating a running best of 0 before the heavier one raised it. Identical timestamps are
reachable in normal use (CSV import, the sample export, `createPastWorkout`, fast logging).

The ordering is now total, each key carrying less information than the last:
1. `setIndex` - real within-session order. A lighter set logged earlier keeps its PR, the same
   answer distinct timestamps would give.
2. est-1RM descending - when `setIndex` also ties there is no ordering information left, so only
   the strongest set is credited and a weaker one at that instant gets no badge.
3. set id - a stabiliser, so the result is a pure function of the data.

Mutation-tested, each key reddening its own guard: reverting to `loggedAt` alone (3 failures),
dropping `setIndex`, sorting strongest-last, and dropping the id stabiliser (1 each).

Gates: lint green, test green (1587 passed / 124 files), build green, `git diff --check` green.
Existing PR, achievement and recent-PR tests stayed green throughout.

## 2026-09-07 - P4: verify custom exercise validation (task 464)

Reviewed the only screen that writes into the exercise catalog. Most of what the task lists as
"validation rules" is **not the form's** - `buildCustomExerciseRecord` trims the name and rejects a
whitespace-only one, and `assertCustomExerciseNamesAvailable` rejects a bundled-name collision, both
running BEFORE any `put`, so a rejected name already saves nothing. Those are pinned where they live
(`customExercise.test.ts:195`, `operations.test.ts:5820`). Restating them in a form test that mocks
the writer would assert the mock, not the behaviour, so they were deliberately not duplicated.

Four properties the form itself owns were genuinely unpinned:
- a rejected save keeps everything the user typed (a rename-to-fix error is worthless if it costs
  them the rest of the form);
- the form stays usable after a rejection, so the corrected name can actually be saved - the submit
  button is disabled while saving and a failure path that never cleared that flag would lock the
  form for good;
- pressing submit twice creates one exercise, not a duplicate catalog row;
- the typed name reaches the writer untouched, so the uniqueness check judges the name that will be
  saved rather than a rewritten one.

Mutations and the test each one reddened:

| mutation | caught by |
| --- | --- |
| clear the fields in the failure path | keeps everything the user typed |
| drop the `finally` that resets `saving` | stays usable after a rejection |
| lowercase the name before sending it | sends the typed name through untouched (+3 existing) |
| drop `disabled={saving}` AND the `if (saving) return` guard | creates one exercise when pressed twice |

The concurrency guard needed BOTH layers removed to redden - either alone still holds. That is
recorded in the test file so a future reader does not mistake a green single-layer mutation for a
test that cannot bite.

Gates: run in a clean worktree at HEAD carrying only this change, because a parallel agent has
uncommitted in-flight edits to `operations.ts`, `hooks.ts`, `setType.ts` and
`enhancedWorkoutReport.ts` that leave 37 failures in the shared tree. In isolation: lint green, test
green (1598 passed / 124 files), build green, `git diff --check` green. The committed source file is
byte-identical to HEAD - every mutation was reverted.

## 2026-09-07 - P4: verify onboarding flow contracts (task 465)

Onboarding is the only writer of the initial PlanConfig, so a wrong value here is inherited by every
workout the generator later produces. Existing tests covered the completion payload; these cover the
flow around it - when it may write, what surviving a step change means, and what happens when its
one write fails.

Four contracts pinned:
- **nothing is written until the final step is confirmed**, checked after every move through the
  flow rather than at one point, so a half-answered setup cannot be committed for a user still
  deciding;
- **Back is navigation, not a reset** - a goal chosen on a step survives leaving and returning;
- **switching units converts the bodyweight rather than relabelling it** - 80 kg reads as ~176.4 lb,
  and the stored canonical value stays 80. Reading "80" under a pounds label would silently make the
  user 36 kg lighter, and bodyweight feeds every bodyweight-loaded est-1RM in the app;
- **a failed save is announced and recoverable** - the user stays on the flow with answers intact
  and the button returns to life instead of sticking on "Saving...".

One source fix: the failure message had no `role="alert"`, unlike the equivalent in
`CustomExerciseForm`. This is the last screen of a flow the user cannot skip and that message is the
only signal their answers were not saved, so silence there reads as success. Now announced.

Mutations and the test each one reddened:

| mutation | caught by |
| --- | --- |
| reinterpret the number on a unit switch instead of converting | converts the bodyweight ... |
| write the plan a step early | writes nothing until the final step (+4 existing) |
| reset a step's state on Back | keeps answers when the user steps back |
| drop `role="alert"` from the failure message | announces a failed save ... |
| leave the button stuck on "Saving..." after a failure | announces a failed save ... |

Gates: run in a clean worktree at HEAD carrying only this change, because a parallel agent still has
uncommitted in-flight edits leaving 37 failures in the shared tree. In isolation: lint green, test
green (1602 passed / 124 files), build green, `git diff --check` green - it caught a trailing blank
line at EOF, which was fixed rather than waved through.

## 2026-09-07 - P4: announce activity log card failures (task 475)

Closed the last unannounced error surface in the app. `ActivityLogCard` rendered its refusal message
without `role="alert"` - the only such surface left, found by checking every `.tsx` that draws
`text-danger` with an `{error}` binding. Same gap as the one fixed in `Onboarding.tsx` earlier today.

This one matters more than a generic error: the message is the ONLY signal that a press logged
nothing ("Enter a positive duration before logging this activity. No activity was saved."). Drawn
but not announced, a press that did nothing is indistinguishable from one that worked - so a lifter
using a screen reader gets silence either way. Both entry points, logging a round and starting the
timer, refuse through this one surface, so both are now pinned.

Existing coverage was already good - an empty duration is rejected (test at line 210) and the round
and previous rows survive a failed save (line 504) - so neither was restated.

Mutations and the test each one reddened:

| mutation | caught by |
| --- | --- |
| drop `role="alert"` | all three new tests |
| let the timer start with no duration | announces the refusal when the timer is started (+3 existing) |
| remove BOTH clearing layers | does not leave the refusal on screen once the round is logged |

The clearing guard needed both layers removed. Diagnosed rather than assumed: the first mutation
(`setError(null)` in `add()`) reddened nothing, and the real clearing happens in the duration
input's `onChange`. Recorded in the test file so a future single-layer mutation that stays green is
not mistaken for a dead test.

Gates: clean worktree at HEAD carrying only this change, since a parallel agent's uncommitted edits
still leave the shared tree red. lint green, test green (1605 passed / 124 files), build green,
`git diff --check` green.

## 2026-09-07 - P4: verify program adherence boundaries (task 476)

**The task's stated criteria were largely the wrong target, and are recorded here rather than
satisfied by manufactured tests.** All three named boundaries belong to `computeProgramAdherence`,
not the widget, and are already pinned by 9 tests in `programAdherence.test.ts` - the 100% cap on
over-completion, the four-week window edges, future workouts, DST, and skipped-vs-upcoming days.

The "a period with nothing scheduled shown as 0%" hazard is **unreachable**, not merely untested:
`weeklyGoal` is clamped to at least 1 (non-finite input falls back to 1), so
`scheduledLastFourWeeks = weeklyGoal * 4` is always >= 4 and the denominator cannot be zero. Per the
task's own constraints, no defensive branch was added for an input the app cannot produce.

What the widget does own is turning those numbers into words. Three cases had no coverage:
- **a scheduled day the lifter missed** - the past-and-empty branch reads "scheduled, no workout".
  Existing tests asserted the completed, upcoming and rest-day labels but never this one, which is
  the only state on that row worth acting on;
- **two sessions in one day** - the plural branch of the day label;
- **the last-workout copy** - Today / Yesterday / N days ago, so "1 days ago" cannot be produced.

Mutations and the test each one reddened:

| mutation | caught by |
| --- | --- |
| treat a missed scheduled day as upcoming | names a scheduled day the lifter missed |
| always render the singular "workout" | counts two sessions in one day as workouts |
| drop the Yesterday branch | describes the last workout in days the lifter would use |

Gates: clean worktree at HEAD carrying only this change (the shared tree is still red from a
parallel agent's uncommitted edits). lint green, test green (1608 passed / 124 files), build green,
`git diff --check` green.

## 2026-09-07 - P4: verify exercise feedback control contracts (task 474)

Feedback steers which exercises the generator picks next, so a control that claims a rating the
store rejected quietly biases future programming. Four properties pinned:

- **it never claims a rating the store refused** - on a failed write the status says so plainly,
  never "Saved", and the pressed star still reflects the stored value. This is safe because the
  displayed state comes from the live query rather than local state; the test pins that it stays
  that way;
- **the rest default is refused one second past the cap** - 3600 saves, 3601 is refused and says
  nothing was written rather than going quiet;
- **a blank rest field clears the override** rather than failing validation;
- **a rating pressed twice writes once.**

The failure copy already had `role="status"`, so unlike `ActivityLogCard` and `Onboarding` there was
no announcement gap here - nothing was changed in the source.

Mutations and the test each one reddened:

| mutation | caught by |
| --- | --- |
| report success even when the write failed | does not claim a rating the store refused |
| widen the rest cap to 7200 | accepts the longest allowed rest and refuses one second more |
| treat a blank field as invalid instead of a clear | clears the rest default when the field is emptied |
| drop BOTH `disabled={saving}` and the `if (saving) return` guard | writes once when a rating is pressed twice |

The write-once guard is redundant across two layers. That was **verified in this component**, not
assumed from the similar cases in `CustomExerciseForm` and `ActivityLogCard`: each layer removed
alone left the suite green, and removing both reddened exactly that test. Recorded in the test file.

Gates: clean worktree at HEAD carrying only this change (the shared tree remains red from a parallel
agent's uncommitted edits). lint green, test green (1612 passed / 124 files), build green,
`git diff --check` green.

## 2026-09-07 - P4: verify workout report section composition (task 473)

The post-workout report is what a lifter reads straight after a session, so a number here is
believed rather than checked. Existing tests covered the populated sections, PR labels, target
clamping and the recovery/hint empty states. What they did not pin is the distinction between
"we measured zero" and "we have nothing to show".

Four cases added:
- **duration and calories that were never measured render as a dash**, not "0 min" / "0 kcal" - a
  zero is a claim the app cannot support, on the one screen where the lifter is deciding whether the
  session counted;
- **a duration that came back as zero or negative also renders as a dash** - a clock that ran
  backwards is missing data, not a zero-minute workout;
- **an empty PR list says "No new personal records"** and the "0 new" count agrees with it;
- **no weekly target data says so** rather than rendering an empty set of progress bars.

Mutations and the test each one reddened:

| mutation | caught by |
| --- | --- |
| render a missing duration as "0 min" | both dash tests (+1 existing) |
| render zero calories as "0 kcal" | shows a dash rather than zero ... |
| drop the no-records empty state | says there were no new records ... |
| drop the no-target-data empty state | says weekly target data is missing ... |

Two of my own mistakes, both caught by the gates rather than by me: the first draft overrode a
non-existent `targetProgress` field (the report calls it `muscleTargetProgress`), so the test failed
for the right reason; and `durationMin: null` typechecked as invalid - the field is
`number | undefined`. Vitest passed both times; `tsc -b` in the build gate caught the second. That
is the reason build is a separate required gate.

Gates: clean worktree at HEAD carrying only this change (the shared tree is still red from a
parallel agent's uncommitted edits). lint green, test green (1616 passed / 124 files), build green,
`git diff --check` green.

## 2026-09-07 - P4: guard that error surfaces announce (task 477)

The same defect was found and fixed twice today - `Onboarding.tsx` and `ActivityLogCard.tsx` each
drew a failure message with no announcement role, so a press that did nothing was indistinguishable
from one that worked. Both were one-line fixes. Nothing stopped a third, so the one-off scan that
found them now runs on every suite.

It reads the shipped component sources through `import.meta.glob(... '?raw')` - the same mechanism
`focusAffordance.test.ts` already uses - and asserts the invariant against real components rather
than a fixture, which would only prove the fixture is fine.

**What it recognises, deliberately narrowly**: an element whose class marks it as danger styling and
whose entire content is a single bound expression (`<p className="... text-danger">{error}</p>`).
That shape is a rendered message, never a static label, so `<span className="text-danger">Delete
</span>` and danger-styled icons do not trip it. A guard that cries wolf gets deleted by the next
person. The cost, stated in the file: a surface written in another shape is not covered.

It finds 7 error surfaces across the app today, all announced.

Two mutations, both verified:

| mutation | caught by |
| --- | --- |
| add a component rendering `{error}` with no role | gives every one of them role="alert" or role="status" - names the file and line |
| blind the detector so its pattern matches nothing | finds the error surfaces it is supposed to be checking |

The second guard is the point of the pair. Without it a refactor that changed the markup shape would
stop the pattern matching, the announcement check would pass over an empty list, and the suite would
advertise protection that was no longer there - a green test that cannot go red.

`tsc -b` rejected the first version, which used `node:fs`: the app's tsconfig sets
`types: ["vite/client"]` and has no node types. Vitest ran it happily. That is the second time today
the build gate caught something the test gate could not.

Gates: clean worktree at HEAD (the shared tree is still red from a parallel agent's uncommitted
edits). lint green, test green (1618 passed / 124 files), build green, `git diff --check` green.

## 2026-09-07 - P4: add normalized drop-set and myo-rep set segments

Implemented the reviewed `SetSegment` contract as a normalized child table instead of embedding
variable-length bouts inside `ExerciseSet`. A parent `drop` or `myo` set now owns ordered segment
rows; the parent remains the logical set and the strength/PR/progression source, while its children
contribute their own effective load to volume and recovery.

The persistence boundary moved to Dexie v11 and backup format v9. Restore validates unique IDs,
parent links, grouped parent types, legal values, and contiguous segment indexes before replacing
data atomically. Older backups restore with no segments, JSON round-trips the child rows losslessly,
CSV intentionally remains parent-only, and deleting a set, slot, workout, or replacing a database
cascades through the child table. A grouped parent cannot be changed to an incompatible type while
children still exist.

All derived consumers that own load or fatigue now receive the grouped rows: dashboard summaries,
history, active-workout totals, exercise insights, enhanced reports, program-cycle comparisons, and
the workout generator's recovery input. Timestamped calculations include a segment exactly on the
`asOf` boundary and reject future or malformed timestamps. Multi-bout entry UI remains a separate
feature; this slice establishes the source-of-truth, backup, and derivation layer without inventing
an unreviewed logging interaction.

Coverage includes CRUD ordering and renumbering, validation and rollback, cascade deletion, legacy
database migration, v1-v8 empty-segment restore, deterministic v9 export/restore, grouped volume,
logical set counts, and segment-level recovery timing. Gates: focused persistence/volume/recovery
suite green (327 tests / 4 files), full suite green (1651 tests / 125 files), lint green, TypeScript
and production build green, public-build inventory green (1806 files / 1746 exercise images), and
`git diff --check` green.

## 2026-09-07 - P4: verify generator preference contracts (task 435)

Pinned the complete training-split and exercise-variability choice sets to their type-level
contracts and exact user-facing copy. Every supported choice now has a stable, distinct explanation;
invalid runtime split values fall back to Full Body, and invalid variability values fall back to
Balanced instead of leaking an undefined label into generation reasons.

The exported split option collection, each nested option, and the variability-description map are
frozen at runtime as well as readonly in TypeScript. Regression tests prove completeness, ordering,
wording, deterministic fallbacks, and failed mutation attempts. Gates: full suite green (1651 tests
/ 125 files), lint green, TypeScript and production build green, public-build inventory green (1806
files / 1746 exercise images), and `git diff --check` green.

## 2026-09-07 - P4: verify strength trend widget boundaries (task 478)

A trend is read as a claim about whether the lifter is progressing, so this widget's job is making
that claim match the data. One real defect found and fixed:

**A single data point was rendered as a comparison.** With one active day the widget compared the
day against itself, producing exactly 0, and drew "→ 0 (0%) vs previous active day" - a comparison
against a day that does not exist. Same class as showing "0 min" for a duration that was never
measured (task 473): a zero the data cannot support, on the one widget whose entire purpose is
saying whether the number is moving. It now says "First active day · no comparison yet" and omits
the delta and the direction arrow entirely.

Four properties pinned: no comparison on the first active day, a decline shown as a decline (falling
arrow, danger colour) rather than progress, a gain shown as a gain, and a flat score called neither.

Mutations and the test each one reddened:

| mutation | caught by |
| --- | --- |
| compare the only day against itself again (restore the defect) | claims no comparison on the first active day |
| draw a decline with the rising arrow | shows a decline as a decline rather than progress |
| colour every trend as success | shows a decline as a decline rather than progress |
| treat a flat score as a gain | does not call a flat score a change in either direction |

Gates: lint green, test green (1655 passed / 125 files), build green, `git diff --check` green. Run
in a clean worktree at HEAD as before; the parallel agent has since landed their work, so the shared
tree is green again.

## 2026-09-07 - P4: verify max-effort prompt boundaries (task 479)

The task asked for the prompt's threshold in both directions. **That already exists and was not
restated**: `maxEffort.test.ts` has 12 tests covering one fewer working set, one fewer session, one
percent below the recovery floor, the performance floor to a thousandth, the PR cooldown, and the
refusal after a set taken to failure.

The decision is the engine's. What the WIDGET alone decides is the shape of the history the engine
judges - and the engine's minimum-sessions rule is only as honest as that shape. Two properties,
neither previously pinned:

- **one session per workout, even when an exercise appears twice in it.** Attempts are keyed on the
  workout, not the `workoutExercise` row. Keying on the row would make a single session look like
  two, clearing the minimum-sessions bar early and telling an undertrained lifter to load a heavy
  single - advice with physical consequences, not a cosmetic bug;
- **sets whose workout row has gone are dropped**, not counted as a session of their own
  (`bulkGet` returns undefined for ids it cannot find).

To assert this, `findMaxEffortPrompt` is now spied on via `importActual`, so the real config and
day constants are untouched and only the decision call is observed.

Mutations and the test each one reddened:

| mutation | caught by |
| --- | --- |
| group attempts by the workoutExercise row instead of the workout | counts one session per workout ... |
| keep sets whose workout row is missing | judges nothing on sets whose workout row has gone |

One trap worth recording: `render` invokes the loader itself, so `findMaxEffortPrompt` is called
once with the empty defaults before the test drives it. Asserting on `mock.calls[0]` reads that
render pass, not the data under test - the helper reads the LAST call, and the reason is in the file.

Gates: lint green, test green (1657 passed / 125 files), build green, `git diff --check` green - run
in the shared tree, which is green again now that the parallel agent has landed their work.

## 2026-09-07 - P4: verify rest timer persistence boundaries (task 480)

All three of the task's stated criteria were **already satisfied** and are not restated: an expired
timer resumes as finished (test at line 39), a backwards clock cannot lengthen a rest (line 68),
corrupt text is discarded (line 103), and the module survives storage that throws on every
operation (line 110). This module was already the best-written thing in this series.

One real gap remained. Corrupt JSON is cleared "rather than letting it fail every launch from here
on", but a record that **parses fine and has a broken shape** - a write interrupted by the OS
killing the app mid-`setItem`, or a leftover from an older build - was ignored and left in storage
permanently, re-parsed on every launch for the life of the install. `loadRestTimer` now drops those
for the same reason it drops corrupt text.

The dangerous way to write that fix is "delete anything that does not restore", which would wipe a
**valid rest period belonging to another workout** the moment the lifter opened a different session.
So the check is on SHAPE only, and a test pins that another workout's record is left untouched.

Eight malformed shapes are covered by a table: a non-object, null, missing fields, an empty workout
id, zero and negative rest lengths, and a non-finite deadline.

Mutations and the test each one reddened:

| mutation | caught by |
| --- | --- |
| leave a shape-invalid record in storage (restore the gap) | all 8 malformed-shape rows |
| drop anything that does not restore | keeps another workout rest period instead of deleting it |
| accept a zero-length rest period | the zero and negative rest-length rows |
| accept an empty workout id | the empty-workout-id row |

The second mutation is the point: it is the regression this change could have introduced, and the
guard catches it.

Gates: lint green, test green (1666 passed / 125 files), build green, `git diff --check` green.

## 2026-09-07 - P4: verify body composition widget boundaries (task 481)

**Found and fixed a real unit bug.** Bodyweight is stored canonically in kg and rendered through
`formatWeight` in the lifter's chosen units - but the change figure beside it subtracted the STORED
kilograms and appended the DISPLAY suffix. In pounds, going 80 kg to 81 kg rendered as "+1 lb"
underneath a headline reading "178.6 lb": the change understated 2.2x, and the two numbers on the
same card contradicting each other. In kilograms it was correct, which is why it survived.

The delta is now computed in display space. Conversion is linear, so converting each side before
subtracting gives the same answer as converting the difference. Body fat passes an identity
converter, because no unit setting converts a percentage.

Four properties pinned: the weight change is stated in the units being displayed, the same change
reads correctly in kilograms, body fat stays in percent, and a single measurement claims no change
at all.

Mutations and the test each one reddened:

| mutation | caught by |
| --- | --- |
| subtract stored kg again (restore the defect) | states the weight change in the units it is displaying |
| convert body fat as though it were a weight | leaves body fat in percent |
| fabricate a zero delta from a single measurement | offers no change from a single measurement |

The third mutation initially reddened NOTHING, and the test was wrong rather than the mutation:
asserting "no text starting with + or -" let a fabricated "0 lb" through. It now counts the pounds
figures on the card and requires exactly one, the headline. The reasoning is recorded in the file.

`tsc -b` rejected the first version because the harness typed `units` as `'kg' as const`, so the
pounds path could not be exercised at all - the third time in this series the build gate caught
something vitest passed.

Gates: lint green, test green (1670 passed / 125 files), build green, `git diff --check` green.

## 2026-09-07 - P4: verify cycle comparison widget (task 482)

Two cycles side by side is evidence a lifter uses to decide whether a program is working. The two
things that must not go wrong are the units the volume is stated in and which column is which. The
existing tests covered the kg path and that both cycle numbers appear somewhere - not that they
appear on the right cards, and not the pounds path at all.

- **Volume converts into the displayed units.** 7,680 kg-reps is 16,932 lb-reps. This widget already
  did it correctly; it is pinned because the identical hazard was a live bug in
  `BodyCompositionWidget`, fixed the same day. No source change was needed here.
- **The newer cycle sits under "Latest" and the older under "Previous".** Asserting only that
  "Cycle 2" and "Cycle 1" both appear cannot tell the two apart - swapping the cards leaves that
  green while inverting the comparison being read. The new test scopes each assertion to its card.

Mutations and the test each one reddened:

| mutation | caught by |
| --- | --- |
| label the kg figure with the display unit instead of converting | converts cycle volume into the units being displayed |
| swap the two cycle cards | puts the newer cycle under Latest (+2 existing) |
| number cycles from zero | puts the newer cycle under Latest (+1 existing) |

Gates: lint green, test green (1672 passed / 125 files), build green, `git diff --check` green.

## 2026-09-07 - P4: verify next workout widget (task 483)

**A deliberately small entry.** The task predicted there would be less here than in its siblings and
asked for that to be said rather than padded, which is what happened: the existing nine tests
already cover both loading shapes, no active program, an active program with no authored days, an
empty training day, the rest-day skip, the disabled-while-another-workout-is-active path, and a
non-finite day cursor. The day-cursor wrapping itself belongs to `resolveProgramDayPosition` and is
covered in `programs.test.ts`. None of that was restated.

Two tests added, both for the one branch nothing exercised: the other half of `actionAvailable`.
The card is unusable not only when `disabled` is set - which the existing test drives - but also
when the handler for the action was never supplied. That is what stops the widget offering a button
that would do nothing when pressed.

| mutation | caught by |
| --- | --- |
| ignore whether a handler exists | both new tests |
| check the wrong handler for each day type | offers no skip button on a rest day |

The second mutation matters because the two branches are symmetrical: a test that only covered the
training-day case would pass with the handlers swapped.

Gates: lint green, test green (1674 passed / 125 files), build green, `git diff --check` green.

## 2026-09-07 - P4: verify template prescription entry (task 484)

Two of the task's three criteria turned out to be guarantees this form does not own, verified rather
than assumed and so not restated:

- **an inverted rep range is already refused** by `normalizeTemplateRepRange` in `db/operations.ts`,
  which throws "maxReps must be greater than or equal to minReps" and also requires both bounds to
  be set together;
- **there is no unit conversion to get wrong** - the weight field is kilograms unconditionally and
  its visible label says so.

The existing 10 tests already cover the RIR range, non-whole rep bounds, malformed warm-up rows, a
round schedule that does not match the set count, warm-up ordering and the four-ramp cap, duplicate
submission, and a rejected save.

What the form does own is handing the producer exactly what was typed. Pinned: **an inverted rep
range is passed through unchanged rather than quietly reordered**. Swapping 12 and 5 into a
valid-looking "5 to 12" would save a prescription the lifter never wrote; the refusal is the
producer's job, and the form's job is not to hide the mistake before it gets there.

| mutation | caught by |
| --- | --- |
| reorder the bounds so the form hides the mistake | sends an inverted rep range on unchanged |

### Found and deliberately NOT fixed here: the weight field's accessible name

The weight input's visible label reads "Weight (kilograms)", but its `aria-label` is
`Weight for ${exerciseName}` - and an aria-label REPLACES the visible label, so a screen-reader user
never hears the unit. The field is kilograms whatever units the lifter uses elsewhere, so someone
working in pounds who enters 225 prescribes 225 kg, about 496 lb.

The fix was written, then **reverted**: renaming the control ripples into `PlanScreen.test.tsx`,
`GuidedExerciseLogCard.test.tsx` and `WorkoutHome.test.tsx`, all outside this task's `commit_paths`.
Queued as task 487 with those files declared - the same split that produced task 472 out of 469.

Gates: lint green, test green (1675 passed / 125 files), build green, `git diff --check` green.

## 2026-09-07 - P4: name the prescription weight unit accessibly (task 487)

Split out of task 484, where the fix was written and reverted because it reaches test files outside
that task's `commit_paths`.

The prescription weight input's visible label reads "Weight (kilograms)", but it also carried
`aria-label={`Weight for ${exerciseName}`}` - and an `aria-label` REPLACES the visible label in the
accessible name rather than adding to it. A screen-reader user heard "Weight for Bench Press" and
nothing about kilograms.

The field is kilograms unconditionally, whatever display units the lifter has chosen elsewhere in
the app, so someone working in pounds who enters 225 meaning pounds prescribes 225 kg - about
496 lb. The sighted user was told; the screen-reader user was not.

The accessible name now reads "Weight in kilograms for <exercise>", keeping the exercise name so
several slots on one screen stay distinguishable. Queries updated in `TemplatePrescriptionForm`,
`PlanScreen` and `WorkoutHome` tests.

**One rename had to be undone.** A blanket replace also caught `Weight for set 1` in
`GuidedExerciseLogCard.test.tsx`, which is that card's own per-set input and nothing to do with this
form. The suite caught it immediately. Worth noting for later: that control's accessible name has
the same shape and also states no unit, but it lives in a component outside this task's paths, and
unlike this one its value follows the lifter's display units - so it needs its own look rather than
the same rename.

| mutation | caught by |
| --- | --- |
| drop the unit from the accessible name | the new explicit guard plus 5 existing queries |

Gates: lint green, test green (1676 passed / 125 files), build green, `git diff --check` green.

## 2026-09-07 - P4: verify history log boundaries (task 485)

The history list is the lifter's record of what they actually did, and two orderings decide whether
it reads correctly. **Neither had ever run under test**: both live inside the `useLiveQuery`
callback, which the existing suite replaces wholesale with a fixed summaries array. The tests now
drive that callback against a mocked database, so the real grouping and sorting execute.

- **The most recent workout comes first**, whatever order the rows arrive in. A history in insertion
  order presents the newest session as old work.
- **A workout's exercises are listed in the order they were performed** (`orderIndex`). The preview
  shows the first three, which only means anything if they are the first three actually done.

One criterion did not apply and was not faked: **this component has no filter or search**, so there
is no "filter matched nothing" state to distinguish from an empty history - `list` is the summaries
straight through. Recorded in the test file so the next reader does not go looking for it.

| mutation | caught by |
| --- | --- |
| order history oldest-first | puts the most recent workout first |
| leave history in insertion order | puts the most recent workout first |
| drop the exercise ordering within a workout | lists a workout exercises in the order performed |

`tsc -b` rejected the first version over the `useLiveQuery` mock signature - the fourth time in this
series the build gate caught something vitest ran happily.

Gates: lint green, test green (1678 passed / 125 files), build green, `git diff --check` green.

## 2026-09-07 - P4: verify program lifecycle actions (task 486)

Scoped to the program lifecycle actions only, as the task required - the machine-station editor,
emphasis fields and prescription settings were not touched.

**Every existing test in this file stubs `confirm` to return `true`**, so the decline path had never
run. That is the half that matters most: a lifter who opens the delete dialog and thinks better of
it must still have their program afterwards. Three tests added, one per destructive action:
declining the confirmation deletes nothing, archives nothing, and does not restart a completed
program - and none of them announces that it did.

Much of what the task listed was already covered and is not restated: activation enablement for a
library program with days, routing of duplicate/rename/archive/restore/delete by program state,
recovery after a failed activation, restart unavailability for a completed program with no days, and
restart preserving the program id.

| mutation | caught by |
| --- | --- |
| delete without honouring the confirmation | deletes nothing when the confirmation is declined (+1) |
| archive without honouring the confirmation | archives nothing when the confirmation is declined (+1) |
| restart without honouring the confirmation | does not restart a program when declined (+1) |

**A trap worth recording.** These tests live in a new top-level `describe`, which does NOT inherit
the main suite's `beforeEach`, so the operation mocks arrived carrying calls from earlier tests. The
restart test failed on a leftover `prog-1` call and exposed it; the other two had been passing on
luck. All three now reset the mocks they assert on, with the reason in the file - a "was not called"
assertion is only worth anything if the mock was empty to begin with.

Gates: lint green, test green (1681 passed / 125 files), build green, `git diff --check` green.

## 2026-09-07 - P4: verify live-query hook contracts (task 489)

Nearly every widget reads its data through these hooks, so a mistake here is not local.

**Two hazards the task named were checked and are not present**, so nothing defensive was added for
either: no hook returns an empty array to mean "not loaded yet" - they all return `useLiveQuery`
directly, which is `undefined` while resolving - and `useRecoverySnapshot` captures `Date.now()`
once and reports it as `asOf` rather than reading the clock repeatedly.

What is pinned is the settings/plan merge that every unit, weight and goal in the app depends on:
defaults while the row is unresolved (deliberately not a loading state - a widget must never render
a weight against an undefined unit), a stored row overriding those defaults, and the id being forced
to `singleton` whatever the stored row claims. That last one matters because a row carrying some
other id would be handed to consumers that write back by id, sending updates to a row the app never
reads.

Also pinned: the dependency arrays. Bodyweight is an input to the volume-mix and top-exercise
computations, so leaving it out would keep serving results computed for the lifter's old weight
until something else happened to invalidate the query.

| mutation | caught by |
| --- | --- |
| let a stored row keep its own id | always reports the singleton id |
| let the defaults win over the stored row | 3 tests, after the fix below |
| drop bodyweight from the volume-mix dependencies | re-runs the volume mix when bodyweight changes |
| drop the goal from the weekly-target dependencies | re-runs weekly targets when the goal changes |

**The precedence mutation initially reddened nothing, and the harness was at fault.** It mocked
`DEFAULT_SETTINGS` as `{}`, and with empty defaults `{...DEFAULT, ...row}` and `{...row,
...DEFAULT}` are identical - so a test asserting the stored row wins could not fail if the
precedence were inverted. The mock now carries real defaults (kg / 70) that the stored row visibly
overrides, and the reason is recorded beside it. This is the second test this session that could not
go red until the fixture was made to disagree with the expectation.

Gates: lint green, test green (1687 passed / 125 files), build green, `git diff --check` green.

## 2026-09-07 - P4: verify library search and filtering (task 488)

Most of what the task asked for was already covered and is not restated: an empty state when a
search matches nothing, a punctuation-only query treated as a real query, equipment and category
filters applied together, alias search on custom exercises, and diacritic-bearing aliases found with
an unaccented query.

The gap was the **second** empty state. The library has two, and they mean opposite things:
"No exercises match these filters" is the lifter's next move, "No exercises available" is the app's
problem. Telling someone to change a filter they never set sends them hunting for a mistake they did
not make. Only the filtered branch had a test. The other now does - including that the
"Clear search and filters" button is absent when no filter is set, since offering it would be a dead
end.

Worth contrasting with task 485: `Log.tsx` genuinely has no filter, so it has only one empty state
and no such distinction to make. Here both are reachable.

| mutation | caught by |
| --- | --- |
| blame a filter even when the library is empty | says the library is empty rather than blaming a filter |
| offer a clear-filters button with no filter set | says the library is empty rather than blaming a filter |

Gates: lint green, test green (1688 passed / 125 files), build green, `git diff --check` green.

## 2026-09-07 - P4: verify guided log card weight handling (task 491)

Followed up the lead recorded in task 487, and the task was explicit that it must **not** get the
same fix reflexively. It did not:

- the prescription form's field is kilograms unconditionally, so its accessible name now says
  "kilograms";
- **this** field follows the lifter's chosen units, so its accessible name has to follow them too.
  The visible label already read "Weight in kilograms" or "Weight in pounds", but the `aria-label`
  replaced it, so a screen-reader user heard neither - and here they cannot even fall back on
  assuming which unit is meant. It now reads "Weight for set N in kilograms/pounds".

**The conversion was checked in both directions and is correct**, so nothing was changed there:
`kgToDisplay` on the way into the draft, `displayToKg` on the way back to storage. It is pinned
anyway, because a value computed in the wrong space was a live bug in `BodyCompositionWidget` the
same day and this round trip is what has to hold.

| mutation | caught by |
| --- | --- |
| drop the unit from the accessible name | both new tests plus 1 existing |
| hardcode kilograms regardless of the setting | names the unit the lifter is actually working in |
| stop converting the stored weight for display | the existing pounds edit test |

The rename immediately caught one of my own mistakes: I renamed the existing query to "in
kilograms", but that test renders in pounds (and expects 220.46 from 100 kg). The suite failed, which
is the label doing exactly the job it was added for.

**A third instance remains, not fixed here:** `ExerciseLogCard.tsx:674` carries the same
`aria-label={`Weight for set ${index + 1}`}` with no unit. It is outside this task's `commit_paths`
and needs its own check of whether its value follows display units before the same fix is applied.

Gates: lint green, test green (1690 passed / 125 files), build green, `git diff --check` green.

## 2026-09-07 - P4: name the log card weight unit accessibly (task 494)

The third and last instance of the pattern found today, and the worst of them.

Its visible label is a `data-label` attribute drawn by CSS rather than text in the document, so the
`aria-label` is the ONLY accessible name the control has - there is no visible label for a
screen-reader user to fall back on, which is what the other two at least had.

Determined which kind it is before touching it, as the task required: it follows the lifter's
display units (`kgToDisplay` in, `displayToKg` out), so it is the same kind as the guided card, not
the prescription form. The accessible name now follows the setting rather than stating a fixed unit.
The kg round trip in both units was already covered by the existing `it.each`, so it was not
restated.

| mutation | caught by |
| --- | --- |
| drop the unit from the accessible name | both new tests |
| hardcode pounds regardless of the setting | names kilograms when the lifter is working in kilograms |

**All three instances are now closed**, each with the fix its own field needed rather than one
rename applied three times:

| field | unit | accessible name |
| --- | --- | --- |
| `TemplatePrescriptionForm` (487) | always kg | "Weight in kilograms for <exercise>" |
| `GuidedExerciseLogCard` (491) | follows display units | "Weight for set N in kilograms/pounds" |
| `ExerciseLogCard` (494) | follows display units | "Weight for set N in kilograms/pounds" |

The repo-wide guard from task 477 covers error surfaces, not label units, so this class stays a
matter of review rather than a test. Worth remembering if a fourth weight input appears.

Gates: lint green, test green (1692 passed / 125 files), build green, `git diff --check` green.

## 2026-09-07 - P4: verify enhanced workout report composition (task 490)

This file was already well covered - 13 tests including warm-ups kept in detail but out of PR and
target inputs, finite empty-state totals, malformed metrics, history windows anchored to the report
time, and stable tie-breaks for duplicate source indexes. None of that was restated.

One convention was worth pinning, because it is enforced three layers below this file: **warm-up
sets appear in the report's detail rows but contribute nothing to the headline volume.** That is not
decided here, and not in `effectiveLoad` either - which does compute a base load for any set with a
weight. It is `effectiveRepCredit` that returns 0 for a warm-up, so the load collapses to zero
before it is ever summed. Because that helper is shared, the same rule governs the history list and
every other volume consumer; the report inherits it rather than implementing it.

| mutation | caught by |
| --- | --- |
| stop zeroing warm-up rep credit in the shared helper | leaves warm-up load out of the workout volume |
| drop warm-ups from the detail rows | the same test, plus 2 existing |

**I got the mechanism wrong first and the test caught it.** Reading `effectiveLoad`, I stopped at
the base-load branch and concluded warm-up load WAS counted, then wrote a test expecting 800. It
failed at 400, which sent me to `effectiveRepCredit` and the real rule. The test was corrected to
match the code rather than the code to match my assumption - and the comment now records where the
rule actually lives, which is the part a future reader would otherwise have to rediscover the same
way.

A second mutation also missed at first: filtering `allSets` did not change the detail rows, because
those come from `exerciseBlocks`. Retargeted rather than accepted as "unmutatable".

Gates: lint green, test green (1693 passed / 125 files), build green, `git diff --check` green.

## 2026-09-07 - P4: verify body snapshot entry (task 492)

All three of the task's criteria were **already covered** and are not restated: a blank form is
refused, malformed and negative input is refused with safe copy, and a pound entry converts to
kilograms - including that a typed `0` is saved AS 0, because zero is a real measurement.

The gap was the other half of that same distinction: a field left **blank** must arrive as `null`,
not 0. A 0% body fat or a 0 cm waist stored as a measurement would be carried into the trends and
deltas on this very screen as though the lifter had measured it. One test now fills only the weight
and asserts every other field is null.

| mutation | caught by |
| --- | --- |
| treat a blank field as zero | saves only the fields that were filled in (+1 existing) |
| treat a blank weight as zero | saves only the fields that were filled in |

Two things checked here earlier the same day are **not** defects and were left alone, as the task
instructed: `MetricStat` compares two already-converted display values, and a latest-null with a
non-null previous is unreachable because `latestPair` reads both from one filtered array.

Gates: lint green, test green (1694 passed / 125 files), build green, `git diff --check` green.

## 2026-09-07 - P4: verify machine station editing (task 493)

Two lists decide which loads the generator may prescribe, so an entry silently coerced rather than
rejected becomes a weight the lifter is told to put on the bar. `parseWeightList` and
`parsePlateList` are module-private, so they are exercised through the fields that use them,
asserting what actually gets saved.

Five parsing properties pinned: junk is dropped rather than becoming a zero-kilogram load
(`Number('abc')` is NaN and `Number('')` is 0 - coercing either would prescribe a load that does not
exist), zero and negative are refused, the thousand-kilogram ceiling is asserted from both sides
(1000 in, 1000.1 out), duplicates collapse and loads order lightest first, and plates order heaviest
first - the order they are actually loaded.

**A fourth instance of the unit-in-the-accessible-name problem, found here.** These values are
written straight into `availableWeightsKg` / `availablePlatesKg` with **no conversion**, so the
lifter has to know they are kilograms:

- "Plate denominations" carried the unit only in its hint - a plain paragraph associated with
  nothing - and its `aria-label` replaced the visible label outright, so "kilograms per side"
  reached no screen-reader user;
- "Fallback exact loads" stated no unit **at all**, visibly or otherwise.

Both now carry it in the visible label and the accessible name, following the machine-station
editor a few lines below, which already did this correctly with a properly associated
`<label htmlFor>` reading "Exact stack loads (kilograms)". That one needed no change.

| mutation | caught by |
| --- | --- |
| coerce junk to zero instead of dropping it | drops junk instead of turning it into a zero-kilogram load (+1) |
| allow zero and negative loads | refuses zero and negative loads |
| move the ceiling one gram up | refuses a load beyond the thousand-kilogram ceiling |
| stop deduping | collapses duplicates (+2) |
| order plates lightest first | orders plate denominations heaviest first |
| drop the unit from the plate label | states the unit in the accessible name of both load fields |
| drop the unit from the fallback loads label | the same test |

**The last two mutations initially reddened nothing**, and the tests were at fault: they reach the
fields through the VISIBLE label, so the accessible name was unguarded. An explicit accessible-name
test was added, and both mutations then bit. Same lesson as task 489 - a mutation that changes
nothing usually means the test cannot see the thing being mutated.

Gates: lint green, test green (1700 passed / 125 files), build green, `git diff --check` green.

## 2026-09-07 - P4: verify settings and plan config writes (task 496)

The READ side of these singletons was well covered - seeding, reseed-avoidance, clamping, defaulting
of malformed values, legacy migration. The WRITE side was not covered at all. Task 489 pinned that
the ui hooks force the singleton id when handing a row to consumers; these pin the same guarantee
where it actually protects the data, on the way into storage.

Five properties: a settings patch leaves unmentioned fields alone (switching units must not reset
the bodyweight every bodyweight-loaded est-1RM is scored against), the same for a plan patch, both
writers write the singleton even when a patch carries another id, and a first write on a fresh
install fills unmentioned fields from the defaults rather than storing undefined.

| mutation | caught by |
| --- | --- |
| treat a settings patch as a replacement | leaves settings fields the patch does not mention alone |
| treat a plan patch as a replacement | leaves plan fields ... (+1) |
| remove BOTH id forcings for settings | writes the singleton even when the patch carries another id |

**The id forcing is redundant across two layers** - the `id: 'singleton'` in the spread and the same
inside `clampSettings` - so removing either alone leaves the test green and it takes stripping both
to redden it. Verified and recorded in the test file, as with the other redundant pairs found today.

**`tsc -b` caught the fifth type error of this series, and it was informative rather than annoying:**
`Settings['id']` is the literal `'singleton'`, so a typed caller *cannot* express a foreign id at
all. The runtime forcing exists for values arriving from outside the type system - a legacy row, a
restored backup, a hand-edited import - which is why the test has to cast through `unknown`. That
reasoning is now in the test rather than lost in a silent cast.

Gates: lint green, test green (1705 passed / 125 files), build green, `git diff --check` green.

## 2026-09-07 - P4: verify workout start paths (task 495)

Scoped to the seven ways into a workout, as the task required; the gym-profile switch, equipment
mode and muscle-selection UI were left alone.

The failure paths for three of them were already covered and are not restated: a blank start, the
generator and on-demand all report the error and refuse to navigate to a workout that was never
created. Resuming the selected paused session is covered too.

**What no test touched at all is the state that guards all seven: a workout already in progress.**
`activeWorkout` did not appear anywhere in this file's tests. Two live sessions is the failure that
matters here - the lifter logs into one, the app resumes the other, and the sets they just did are
somewhere else.

Two tests added. The important detail is that the start controls are not merely disabled while a
session is live: the whole block is **replaced** by the resume card, so there is no control on
screen that could begin a second session. The second test pins that the card resumes THAT workout
rather than creating another.

| mutation | caught by |
| --- | --- |
| show the start controls alongside a live session | both new tests |
| point the resume card somewhere else | resumes the session in progress rather than creating another |

Two mistakes of mine, both caught immediately: I first asserted the start button was *disabled*
(it is absent instead), and I asserted no button matching `/generate/i` existed without checking -
one does. The unverified assertion was removed rather than reworded, since I had no evidence for it.

Gates: lint green, test green (1707 passed / 125 files), build green, `git diff --check` green.

## 2026-09-07 - P4: verify settings screen contracts (task 498)

The existing 17 tests cover backup, restore, CSV, photos and storage - every IO and destructive
path, including a cancelled confirmation. **None of them touched units or bodyweight**, which is the
one thing on this screen that feeds the rest of the app: bodyweight is stored in kg and used by
every bodyweight-loaded est-1RM.

The behaviour was already correct - including the accessible name, which states the unit, unlike the
three weight inputs fixed earlier today. It is pinned rather than changed, because a conversion bug
of exactly this shape was live in `BodyCompositionWidget` the same day.

Four properties: changing the display unit writes ONLY the unit and never the stored weight (writing
a bodyweight too would either double-convert it or overwrite it with whatever number was on screen),
the stored kg is shown converted into the unit in use, a pounds entry is stored as kilograms, and
the bodyweight field's accessible name names the unit.

| mutation | caught by |
| --- | --- |
| rewrite the stored weight when the unit changes | changes only the display unit, never the stored weight |
| show the stored kg without converting | shows the stored weight converted into the unit in use |
| store the typed number without converting to kg | stores a pounds entry as kilograms |
| drop the unit from the bodyweight accessible name | names the unit ... (+2) |

As in task 481, the harness typed `units` as `'kg' as const`, so the pounds path could not be
exercised at all until it was widened. That is twice now that a narrow fixture type has hidden the
half of a units feature where the conversion actually matters.

Gates: lint green, test green (1711 passed / 125 files), build green, `git diff --check` green.

## 2026-09-07 - P4: verify workout detail review (task 499)

**Two of the task's three criteria did not apply**, checked rather than assumed:

- this screen has **no editing** - it is read-only, so there is no re-save path and no failed-edit
  path to announce;
- the ordering of exercises and sets is delegated to Dexie (`sortBy('orderIndex')`,
  `sortBy('setIndex')`) rather than decided here, so a test would assert the mock, not the code.

The real gap was that **every existing test runs in kilograms**, so the pounds path through this
screen had never rendered - the third file today where a kg-only fixture hid the half of a units
feature where conversion matters. It matters especially here: this is the record a lifter reviews
after the fact, and a weight shown without conversion is not visibly wrong on the page, it just
quietly describes a session they did not do.

| mutation | caught by |
| --- | --- |
| relabel the session volume without converting | converts the session volume into the unit being displayed |
| relabel the set weight without converting | converts the weight on each logged set row |

Gates: lint green, test green (1713 passed / 125 files), build green, `git diff --check` green.

## 2026-09-07 - P4: exercise the pounds path (task 501)

A sweep for a defect class found three times the same day: tests that run only in kilograms, so the
pounds branch of a weight display never renders. That gap hid a real bug in `BodyCompositionWidget`
(a delta subtracted kg and labelled it lb, understating every change 2.2x) and left `Settings` and
`WorkoutDetail` unverified.

Measured rather than guessed: of the 20 test files carrying a units fixture, **seven never mention
`'lb'`**. Of those, `App.tsx` renders no weights, and `Log.tsx`, `ActiveWorkout.tsx` and
`enhancedWorkoutReport.ts` were already being worked the same day. The remaining three displayed real
weights and are covered here:

| file | weight conversions | outcome |
| --- | --- | --- |
| `ExerciseHistory.tsx` | 6 | already correct, now pinned |
| `workoutCard.ts` | 3 | already correct, now pinned |
| `MaxEffortPromptWidget.tsx` | 2 | already correct, now pinned |

**No new conversion bug was found** - all three were right, they had simply never been exercised.
That is the expected outcome and is stated plainly rather than dressed up.

| mutation | caught by |
| --- | --- |
| relabel the set chip weight instead of converting | converts the weight on each set chip |
| relabel the card volume instead of converting | converts the volume and top weight rather than relabelling |
| relabel the prompt est-1RM instead of converting | converts the est-1RM into the unit being displayed |

**`tsc -b` caught the fourth instance of the narrowing that causes this class**: `MaxEffortPrompt`'s
fixture typed `units: 'kg' as const`, which makes the pounds path *unreachable* rather than merely
untested. The same narrowing was widened in `BodyCompositionWidget` (481) and `Settings` (498). If a
fixture types units as a literal, that file's conversion code cannot be tested at all - worth
checking first whenever a units bug is suspected.

Still kg-only and left for a later pass: `Log.tsx`, `ActiveWorkout.tsx`, `enhancedWorkoutReport.ts`.

Gates: lint green, test green (1716 passed / 125 files), build green, `git diff --check` green.

## 2026-09-07 - P4: exercise the remaining pounds paths (task 502)

Closes the class task 501 opened. All seven kg-only test files identified by that sweep are now
either covered or shown to display no weights.

| file | outcome |
| --- | --- |
| `Log.tsx` | already correct, now pinned |
| `ActiveWorkout.tsx` | already correct, now pinned |
| `enhancedWorkoutReport.ts` (`enhancedReportToText`) | already correct, now pinned |

**No conversion bug was found in any of them.** Every one was right and had simply never been
rendered in pounds. That is the honest outcome and worth stating: the sweep was justified by the one
real bug it was chasing, not by finding more.

Two fixtures had to be made mutable - `Log` and `ActiveWorkout` both hardcoded a kg settings object
inside the `vi.mock` factory, so no test could vary units at all. That is the same root cause as the
four `'kg' as const` narrowings found earlier: **the fixture, not the code, is what keeps the pounds
path untested.**

**One trap avoided:** `ActiveWorkout`'s only existing volume assertion is `0 kg volume`. Zero
converts to zero, so a pounds test written against that fixture would have passed whether the code
converted or relabelled - a test that cannot fail. The new test logs a real set (8 x 100 kg = 800 kg
= 1764 lb) so the two answers actually differ.

| mutation | caught by |
| --- | --- |
| relabel the Log session volume | converts each session volume into the unit being displayed |
| relabel the ActiveWorkout session volume | converts the session volume into the unit being displayed |
| relabel the emitted report volume | converts the volume it emits rather than relabelling it |

Gates: lint green, test green (1719 passed / 125 files), build green, `git diff --check` green.

## 2026-09-07 - P4: verify session equipment controls (task 497)

Deferred by task 495, which scoped itself to the seven workout start paths. The existing tests cover
each equipment mode reached directly; none covered what happens when the lifter **changes their
mind**, which is the only way a stale selection can reach the generator.

Four properties pinned:
- **a custom equipment selection is dropped when the session switches to bodyweight** - the options
  carry `sessionBodyweightOnly: true` and no `sessionEquipment` key at all. A bodyweight session
  generated with equipment is a session the lifter cannot perform where they are standing;
- **the generate control names what is missing** rather than offering a press that would be refused:
  in custom mode with nothing chosen it reads "Choose equipment", not "Generate 1 muscle";
- **a failed gym profile switch is announced and the previous profile stays active**;
- **the active profile is not re-applied**, which would rewrite the plan's equipment for no reason.

| mutation | caught by |
| --- | --- |
| carry the equipment selection into a bodyweight session | drops a custom equipment selection ... (+1) |
| remove BOTH the disabled attribute and the switch guard | does not rewrite the profile that is already active |

The profile guard is redundant across two layers (the button's `disabled` and the early return), so
removing either alone leaves it green - verified and recorded in the test file, as with the other
redundant pairs found today.

**Three of my own mistakes, all caught by the suite rather than by review:**
1. the new top-level `describe` did not inherit the outer `beforeEach`, so the live queries were
   never configured and nothing rendered - the exact trap recorded in task 486 and written into the
   queued task templates, which I then walked into anyway;
2. I assumed choosing custom mode seeds the plan's equipment; this fixture's plan has none, so my
   clicks selected rather than cleared;
3. I assumed the generate button keeps its label while disabled. It does not - it relabels to
   "Choose equipment", which is better behaviour than I was testing for, so the assertion was
   rewritten to pin the real thing.

Gates: lint green, test green (1723 passed / 125 files), build green, `git diff --check` green.

## 2026-09-07 - P4: verify guided per-set logging boundaries (task 503)

Most of what the task listed is **already covered** by the 23 existing tests and is not restated:
negative reps and weight become null, partial reps are logged separately from full reps, warm-ups
and timed rows are handled, the multiplier and RIR defaults, AMRAP, unilateral sides, note trimming,
auto-advance, and the happy paths of editing and deleting a set.

The gap was those last two paths' **failures**. Both `saveEditing` and `deleteLoggedSet` return
before closing their form on error, and nothing pinned it. That is the behaviour that matters: a
lifter mid-session who retypes a corrected set and hits a write failure must not lose the correction
along with the write.

- a failed save keeps the edit open, still holding the corrected value, so retry is one press rather
  than a retype;
- a failed delete keeps the confirmation asking, rather than quietly closing as though the set had
  gone.

| mutation | caught by |
| --- | --- |
| close the edit form even when the save failed | keeps the edit open with the corrected values |
| close the delete confirmation even when the delete failed | keeps the delete confirmation open |

Gates: lint green, test green (1725 passed / 125 files), build green, `git diff --check` green.

## 2026-09-08 - P4: verify program emphasis and settings editors (task 504)

The last untouched area of this 2888-line file; task 486 scoped itself to the program lifecycle and
493 to machine stations and load-list parsing.

`db.ts` already clamps these on the way into storage (`bounds focus muscle points, deprioritized
muscles, and focus exercises`, pinned in `db.test.ts`) and that is **not restated**. What the EDITOR
decides is what the lifter can express in the first place - it must not let them build an emphasis
the storage clamp would silently alter, because they would never see it happen.

Two properties pinned:
- **focus points stop at the shared budget** - seven presses against a budget of five yield five;
- **one muscle cannot be both focused and deprioritized**, which would be a contradictory
  instruction to the generator. The editor refuses it up front rather than letting the clamp resolve
  it out of sight.

| mutation | caught by |
| --- | --- |
| remove the clamp in the program editor | stops adding focus points at the shared budget |
| let a focused muscle also be deprioritized | will not let one muscle be both focused and deprioritized |

**Two traps hit while writing this, both previously recorded and walked into anyway:**
1. The global plan editor and the program editor render the same muscle buttons with the same
   labels, so `getByRole('button', { name: 'Chest' })` matched both. The section is now found by
   walking up from the `Add program focus point to ...` control - the only text unique to the
   program editor - until the container also holds the deprioritize button.
2. **The first mutation reddened nothing because I mutated the wrong copy.** `setFocusPoints` exists
   twice (lines 500 and 1638 - global and program), and a first-occurrence replace hit the global
   one. Targeting the program copy turned the suite red immediately. This is exactly the "did you
   mutate the line the behaviour comes from" check written into the queued task templates.

**Noted, not fixed** (out of this task's declared scope to change behaviour): the program editor's
`blocked` guard uses a hardcoded `5` while the hint beside it renders
`PROGRAM_FOCUS_POINT_LIMIT`. They agree today. If the limit is ever changed, the button gating will
silently disagree with both the hint and the clamp - worth a one-line follow-up.

Gates: lint green, test green (1727 passed / 125 files), build green, `git diff --check` green.

## 2026-09-08 - P4: read the focus point limit from its constant (task 507)

Follow-up to task 504, which found the program editor's button gate carrying a hardcoded `5` beside
a hint rendering `PROGRAM_FOCUS_POINT_LIMIT`.

**The problem was larger than the note said.** Five literals were in place, and the GLOBAL plan
editor was the worse offender - its clamp, its button gate, its deprioritized gate and its hint were
all literal, so changing the constant would have moved the program editor and left the global one
silently at 5. All are now the constants.

**The hard part was making a guard that can bite.** A literal `5` and a constant of `5` are
indistinguishable to any test written against the number 5, so the suite now **mocks
`PROGRAM_FOCUS_POINT_LIMIT` to 3** via `importActual`. Assertions derive from the constant, so the
UI must gate at whatever it says rather than at what it used to say.

Verified by reintroducing each literal:

| reintroduced literal | caught by |
| --- | --- |
| program clamp (`5 - (focusPointsUsed - current)`) | stops adding focus points at the shared budget |
| program button gate (`focusPointsUsed >= 5`) | stops offering points to other muscles once the budget is spent |
| **global clamp** | **NOT CAUGHT - see below** |

The second guard needed a **second muscle group** in the fixture. The gate only disables the control
for a muscle sitting at zero points, so with only Chest mocked there was nothing it could refuse -
the clamp holds the total either way, and the first test passes whatever the gate says.

**One honest gap, documented in the test file rather than papered over.** The global editor's
literals are fixed but not guarded: its state comes from the mocked `plan`, which never updates
between clicks, so every press writes 1 point instead of accumulating and the budget is never
reached. A test asserting that observed "1" would pass whatever the limit said - a guard that cannot
go red, which is worse than none. Closing it needs a stateful plan fixture that re-renders on write,
which is a harness rebuild rather than a test, so it was left with the reason recorded.

Gates: lint green, test green (1728 passed / 125 files), build green, `git diff --check` green.

## 2026-09-09 - P4: verify exercise detail contracts (task 505)

Most of the task's criteria were **already covered** and are not restated: the not-found state,
canonical muscle labels (the tests assert "Chest"/"Triceps", never raw ids), image alts, instruction
ordering, the custom-exercise tracking cue, offline photo saving including a partial result, and the
text-only case with no images.

The gap was the **instruction loader**, which had never run in any test at all. Instruction text is
fetched on demand rather than bundled, and every existing test mocks `bundledInstructionsLoaded` as
`true`, so the effect returned immediately and neither its success nor its failure path was ever
exercised.

Two properties pinned:
- **a failed instruction fetch is reported and leaves the rest of the screen readable.** The
  component's own comment calls this deliberate - how to perform the movement is reference material,
  so losing it must not cost the lifter the muscles worked, the images, or the way back to history.
  That intent had no test behind it;
- **an exercise with no instructions omits the list entirely** rather than rendering an empty one,
  which reads as a loading bug.

| mutation | caught by |
| --- | --- |
| swallow the instruction load failure silently | reports the failure and leaves the rest readable |
| render the instruction list even when empty | omits the instruction list entirely |

`tsc -b` caught the seventh type error of this series: `afterEach` was used without being imported
from vitest. The suite ran it happily.

Gates: lint green, test green (1736 passed / 125 files - that total includes a parallel agent's
uncommitted work in `customExerciseReferences.test.ts`; this change adds 2), build green,
`git diff --check` green.

## 2026-09-09 - P4: verify body metric and feedback writers (task 508)

Found by measurement, not intuition: every exported function in `operations.ts` was checked against
every test file for even a mention of its name. **Seven had none.** Four are covered here; each has
exactly one non-test caller, so they are live code rather than leftovers.

The consequential one is `updateBodyMetric`, which calls `syncBodyweightSettingFromLatestMetric`.
Correcting a logged bodyweight is what keeps `settings.bodyweightKg` - and therefore every
bodyweight-loaded est-1RM in the app - in step with reality. Nothing tested that link.

Six properties pinned: a corrected bodyweight reaches the setting the engines read; a patch leaves
unmentioned fields alone (correcting a weight must not blank the measurements logged beside it);
editing a non-weight field re-syncs from the metric rather than leaking an unrelated value;
`latestBodyMetric` returns the newest row whatever order the rows were written in; a future-dated
metric is not treated as latest (a mistyped date must not become the weight every est-1RM is scored
against); and feedback lists newest-first and clears by exercise.

| mutation | caught by |
| --- | --- |
| stop syncing the bodyweight setting after an edit | propagates a corrected bodyweight (+1) |

**Two tests had to be corrected before they meant anything:**

1. The whole block leaked rows, because a top-level `describe` does not inherit the resets used by
   the blocks above - the first run reported a previous test's metric as "latest". Same trap as
   tasks 486 and 497.
2. **The feedback ordering test was undetermined.** `saveExerciseFeedback` stamps `updatedAt` from
   `Date.now()` and takes no clock argument, so two saves in one millisecond leave "newest first"
   unordered - green today, red on a slower machine. The test now drives the clock explicitly.

**One test was written, then deleted after mutation showed it could not fail.**
`clearExerciseFeedback` guards against a blank id, but deleting the id built from an empty string
cannot collide with a real row, and `saveExerciseFeedback` throws on a blank id, so no such row is
reachable. The guard is harmless; a test that stays green when it is removed is not. The reasoning
is recorded in the test file so the next reader does not re-add it.

Gates: lint green, test green (1742 passed / 125 files), build green, `git diff --check` green.

## 2026-09-10 - P4: verify program revision helpers (task 509)

The last three untested exports from the name scan in task 508.

**`createProgram` turned out to be dead code and was removed.** The task asked whether it is
user-reachable; the answer is that it is not reachable at all. A repo-wide search found exactly two
references: its own definition and the task file describing it. The live entry points are
`createProgramFromScratch`, `createProgramFromTemplates` and `createGeneratedProgram`, each of which
builds and stores its own record. Testing it would have added maintenance for a function nothing
calls, so it is gone; the build and the full suite passing is the evidence nothing depended on it.

*(My earlier note in task 508 said these functions each had "one non-test caller". That count was
wrong for this one - the grep was counting the file containing the definition. The revision helpers
do have real callers.)*

`normalizeProgramRevision` is now covered at every branch. A revision decides whether a program's
generated workouts are still current, so a normalizer that quietly accepts junk lets a stale session
be handed to the lifter as though it had just been planned. Legacy rows predate the field, which is
why "absent" must mean zero rather than `undefined` reaching callers.

Pinned: non-finite and non-number inputs (including a string, which a hand-edited or loosely
restored row can carry) become zero; negatives are clamped rather than rejected, since a negative
would compare as older than every real revision; fractions round, asserted from **both sides** of
the 0.5 boundary; whole values pass through; and a program with no revision reports zero.

| mutation | caught by |
| --- | --- |
| drop the negative clamp | never returns a negative revision |
| truncate instead of rounding | rounds a fractional revision, asserted from both sides |
| drop the finite check | treats anything that is not a finite number as revision zero |

Gates: lint green, test green (1790 passed / 128 files), build green. `git diff --check` is green
for the files in this change; it reports trailing whitespace in `app/src/lib/activity.ts`, which is
a parallel agent's uncommitted work-in-progress and not part of this commit.

## 2026-09-10 - P4: verify the CSV guard round-trip (task 512)

`unguardCsvField` runs on **every imported exercise name and note** and no test named it. It is the
inverse of the export guard that stops a spreadsheet evaluating a field beginning `= + - @ | %`, and
CSV export/import is the documented data-ownership round trip - so an apostrophe baked in on every
re-import would quietly corrupt the one flow that exists to be trustworthy.

Tested through the real `toWorkoutCsv` -> `parseWorkoutCsv` path rather than by calling the helper
directly, because that pairing is what has to hold. Each trigger character is asserted individually,
using notes a lifter actually writes ("-5kg from last week", "@ the new gym", "+10 reps"), so adding
a trigger without a test is visible.

Also pinned: an apostrophe the lifter typed themselves is left alone ("'til failure" needs no guard,
so stripping it would edit their note), and that holds even when the field was quoted for a comma -
quoting is `csvField`'s other, unrelated job.

**The documented ambiguity is now on the record.** The source states the encoding is not injective:
a literal `'=1+1` and a guarded `=1+1` both serialize to `'=1+1`, so no inverse can be perfect, and
it resolves this in favour of assuming the guard. That is the one input the round trip does not
preserve, and it is asserted rather than glossed over.

| mutation | caught by |
| --- | --- |
| never strip the guard on import | 15 tests |
| strip any leading apostrophe, even a real one | 4 tests |
| stop skipping leading whitespace when looking for a trigger | guards a formula hidden behind leading whitespace |

**One expectation of mine was wrong, not the code.** I asserted that " =1+1" round-trips with its
leading space; it returns as "=1+1" because the parser trims free-text fields - which `mkRow`'s own
comment in the test file already said. The guard behaviour (apostrophe added on export, removed on
import) was correct throughout; the test was corrected to state what actually happens and why the
trimming is unrelated.

Gates: lint green, test green (1800 passed / 128 files), build green, `git diff --check` green for
these files.

## 2026-09-24 - P4: cover custom exercise import validation

Added rejecting fixtures for custom-exercise backup and portable import validation through the public
`normalizeHypertrophyOSBackup`, `importWorkoutTemplateJson`, and `importProgramJson` entry points.
Portable export tests also exercise the public path that validates persisted custom definitions. Each
fixture asserts an error message naming the malformed field and that the source snapshot and fake
database remain unchanged. The accepting path now covers blank-alias skipping plus nullable
`laterality` and `mechanic` defaults. No production change or spec update was needed.

Fresh V8 coverage (`npm --prefix app run test:coverage`) changed the named branch-arm counts as follows:

- `normalizeBackupCustomExercise`: 30/38 -> 38/38 (8 missed -> 0)
- `ensurePortableCustomExerciseDefinitions`: 10/18 -> 18/18 (8 missed -> 0)
- overall branch arms: 84.3% -> 84.9% (7797/9183)

Mutation-check: temporarily broke each of the 16 newly covered arms one at a time and confirmed a
new test failed, then restored the source. The checks covered custom/source, images, missing/empty
muscles, muscle weight, two/zero primaries, nullable laterality/mechanic, custom ID prefix, blank
name, bundled name, duplicate name, blank alias skip, custom-name alias collision, duplicate alias,
and bundled alias validation.

Gates: lint PASS (`oxlint`); test PASS (2187 passed / 141 files, unhandled=0); build PASS
(`tsc -b`, Vite, and public-build check: 1804 files / 1746 exercise images); `git diff --check`
PASS. Coverage output remains uncommitted.

## 2026-09-25 - P4: cover ActiveWorkout branch gaps (baseline)

Regenerated V8 coverage with `npm --prefix app run test:coverage` before changing tests. The
generated `ActiveWorkout.tsx` report covered **192/227 branch arms** (35 missed). The exact
partially-covered branch arms were:

- `workoutId ? db.workouts.get(workoutId) : undefined` (line 69): both arms;
  `workoutId ? db.workoutExercises... : []` (line 75): both arms.
- `if (exercises == null)` (line 79): both arms; `if (allSets == null)` (line 84): both arms;
  `exercises ?? EMPTY_EXERCISES` (line 88): nullish fallback arm.
- `if (allSets == null) return` in the guided-index effect (line 111): return arm;
  `if (trigger?.isConnected && !trigger.disabled)` (line 122): false arm;
  `if (event.key !== 'Escape') return` (line 137): return arm.
- `if (exercises === undefined || allSets === undefined || segmentsBySet === undefined)` (line
  163): loading-return arm; the nullish fallback arms of `allSets ?? []` in volume/working-set
  calculations (lines 172-173), `allSets?.length ?? 0` (line 176), and
  `workout.generationReasons ?? []` (line 178).
- The third fallback of `sessionRestOverride ?? seconds ?? settings.defaultRestSeconds` (line
  188); the blank-input return of `applySessionRestOverride` (line 194); and its invalid-input
  return (line 200).
- The in-flight guards in `pause`, `finish`, `discard`, and `saveTemplate` (lines 217, 231, 245,
  and 259); the already-selected arm of `toggleSupersetSelection` (line 273); the early-return
  arm of `groupSelectedExercises` (line 281); and the in-flight guard of `ungroup` (line 296).
- The `sessionRestError` alert branch (line 409), successful `templateStatus` branch (line 615),
  the `!setsReady` discard and finish branches (lines 627 and 675), singular discard-set copy
  (line 635), singular finish-set copy (line 684), singular finish-exercise copy (line 685), and
  the empty-string fallback of `workoutId ?? ''` passed to `RestTimer` (line 776).

The coverage command exited non-zero after producing the report; the branch baseline above is
from the generated report, and the required gates will be rerun after the rendered tests are
added. Coverage output remains uncommitted.

## 2026-09-25 - P4: cover WorkoutHome branch gaps

Fresh V8 coverage (`npm --prefix app run test:coverage`) reports `245/330` covered branch arms in
`app/src/features/workout/WorkoutHome.tsx` (`85` missed). The selected largest relevant named
render functions are `WorkoutHome` (`209/274`, 65 missed), `TemplateExerciseEditor` (`27/43`, 16
missed), and `Toggle` (`2/4`, 2 missed). Before writing tests, the partially-covered branch points
were recorded exactly as follows (counts are covered-arm counts in source order):

- `WorkoutHome`: `if (workoutStartPending || activeWorkout != null) return` (`0,1`);
  `current.includes(id) ? current.filter(...) : [...current, id]` (`0,21`);
  `if (workoutStartPending || activeWorkout != null || selectedMuscleIds.length === 0) return`
  (`0,7`); `if (sessionEquipmentMode === 'custom' && sessionEquipment.length === 0)` (`0,5`);
  `if (mode === 'custom' && sessionEquipment.length === 0 && plan.equipment.length > 0)` (`0,7`);
  `current.includes(equipment) ? current.filter(...) : [...current, equipment]` (`0,3`);
  `if (workoutStartPending || active?.length) return` (`0,1`);
  `if (switchingProfile || plan.activeGymProfileId === profileId) return` (`0,2`);
  `if (startingProgram || skippingProgram) return` (`0,1`);
  `if (workoutStartPending || activeWorkout != null)` in `startOnDemand` (`0,2`);
  `if (!file) return` (`0,1`); `activeProgram?.program.id ?? null` (`1,0`);
  `activeGymProfile.profile.machineStationProfiles?.length ?? 0` (`96,0`);
  `if (activeProgramDay?.template.isRestDay === true) ... else ...` (`1,0`);
  `skippingProgram === activeProgram.program.id ? 'Skipping...' : 'Skip rest day'` (`0,1`);
  `startingProgram === activeProgram.program.id ? 'Starting...' : 'Start next'` (`0,4`);
  `workout.startedAt ? new Date(workout.startedAt).toLocaleDateString() : 'workout'` (`196,0`);
  `templateMessage && <p ...>` (`111,0`); `busyTemplate === template.id ? 'Starting...' : ...`
  (`0,7`); `exerciseCount === 1 ? 'exercise' : 'exercises'` (`6,0`);
  `expandedTemplate === template.id ? null : template.id` (`0,3`);
  `exportingTemplate === template.id ? 'Exporting...' : 'Export'` (`0,7`);
  `duplicatingTemplate === template.id ? 'Duplicating...' : 'Duplicate'` (`0,7`);
  `templateOptions[template.id]?.regenerate && <p ...>` (`3,0`);
  `recentSorted.length === 0 ? <EmptyState ...> : ...` (`108,0`);
  `w.completedAt ? new Date(w.completedAt).toLocaleDateString() : ''` (`0,0`);
  `recentSorted.length > 0 && <section ...>` (`111,0`).
- `TemplateExerciseEditor`: `(feedbackRows ?? [])` (`6,0`); `if (editingSlot || replacementBusy)`
  in `replaceSlot` (`0,1`); `if (exercises === undefined)` (`0,6`); `if (exercises.length === 0)`
  (`0,6`); `exercise?.category == null || exercise.category === 'strength'` (`6,0`);
  `replacementCandidates.length === 0 ? <EmptyState ...> : ...` (`0,2`); and
  `replacementSlot === slot.id ? null : slot.id` (`0,1`).
- `Toggle`: `on ? 'bg-accent' : 'bg-raised'` (`0,3`) and `on ? 'left-[22px]' : 'left-0.5'`
  (`0,3`).

Rendered tests covered the selected four functions and the requested dashboard states: gym profiles
with and without machine stations, all-workouts versus active-program analytics, paused and in-progress
sessions, training and rest schedule context, saved-workout loading/empty/edit/start/export/duplicate
states, and empty/available/blocked on-demand catalog states. The selected function counts were:

- `WorkoutHome`: **120/127 -> 127/127** (7 missed -> 0)
- saved-workout row callback `(anonymous_75)`: **21/26 -> 26/26** (5 missed -> 0)
- `TemplateExerciseEditor`: **2/4 -> 4/4** (2 missed -> 0)
- `Toggle`: **2/4 -> 4/4** (2 missed -> 0)

The full `WorkoutHome.tsx` file changed from **245/330** covered branch arms (85 missed) to
**282/330** (48 missed). No production code or design spec needed to change.

Mutation-check: temporarily broke each newly covered selected-function arm one at a time and
confirmed a focused rendered test failed, then restored the source. Checks covered the no-machine-
station fallback; active-program training and rest-day pending labels/actions; stale active-program
analytics fallback; successful import confirmation; saved-workout loading and empty editor states;
no replacement candidates; both Toggle track/thumb states; recent-session local-data rendering;
saved-workout export and duplicate pending labels; and the active-session on-demand disabled state.

Gates: lint PASS (`npm --prefix app run lint`); full test PASS (`npm --prefix app run test -- --run
--maxWorkers=2`: 2258/2258 tests, 141/141 files, unhandled=0); build PASS (`tsc -b`, Vite,
and public-build check: 1804 files / 1746 exercise images); `git diff --check` PASS. Coverage
output remains uncommitted.

## 2026-09-24 - P4: cover strength engine edge arms

Added outcome-asserting tests through the public strength-engine entry points for non-positive
recency half-lives, invalid inverse-est-1RM inputs, both falsy multiplier fallbacks, unresolved
workout-exercise mappings, zero estimates, zero bodyweight aggregation, missing exercise content,
missing `refRatio`/`regionWeight` defaults, empty series windows, omitted null/zero series values,
missing muscle/exercise series lookups, and equal-id PR sorting. No production code or design spec
needed to change.

Fresh V8 coverage changed the named branch-arm count from 89/103 (86.4%) to 103/103 (100.0%) for
`app/src/engines/strength.ts`. Final overall branch coverage was 7814/9183 (85.1%). Coverage
output remains uncommitted.

Mutation-check: temporarily broke each of the 15 newly covered arms one at a time and confirmed a
new test failed, then restored the source. The checks covered the half-life guard, invalid inverse
inputs, bodyweight and loaded multiplier fallbacks, unresolved mapping, zero est-1RM, zero
bodyweight aggregation, exercise lookup miss, both config defaults, empty series window, null/zero
series filtering, per-muscle and per-exercise missing lookups, and the equal-id comparator arm.

Gates: lint PASS (`npm --prefix app run lint`); test PASS (2202 passed / 141 files, unhandled=0);
build PASS (`tsc -b`, Vite, and public-build check: 1804 files / 1746 exercise images);
`git diff --check` PASS.

## 2026-09-24 - P4: cover set segment update arms

Added real Dexie-backed tests in `app/src/db/setSegments.test.ts` for every `updateSetSegment`
patch field, including stored-value sanitization and parent-set immutability, plus missing segment
and missing-parent errors. The neighboring delete path now asserts absent-child no-op behavior,
gap reindexing, and the no-sibling-change path does not issue a bulk write. No production code or
design spec needed to change.

Fresh V8 coverage changed the named branch-arm counts as follows:

- `updateSetSegment`: **9/18 -> 18/18**
- `deleteSetSegment`: **2/4 -> 4/4**
- combined named paths: **11/22 -> 22/22**

Mutation-check: temporarily broke each of the 19 newly covered behaviors one at a time and
confirmed a new test failed, then restored the source. The checks covered the missing-segment and
missing-parent guards; reps, weight, partial-reps, RIR, failure-flag, rest, and timestamp update
normalization; the absent arm of each patch-field condition; absent-child no-op; actual child
deletion; and both reindex write/no-write outcomes.

Gates: lint PASS (`npm --prefix app run lint`); test PASS (`npm --prefix app run test -- --run
--maxWorkers=2`: 2220/2220 tests, 141/141 files, unhandled=0); build PASS (`tsc -b`, Vite, and
public-build check: 1804 files / 1746 exercise images); `git diff --check` PASS. Coverage output
remains uncommitted.

Review follow-up: changed the `loggedAt` update case from an undefined patch that expected the
original timestamp to a valid 5000 -> 6000 update, so the test now verifies that the field is
actually applied. Revalidation: lint PASS; full test PASS (2222/2222 tests, 141/141 files,
unhandled=0); build and public-build check PASS (1804 files / 1746 exercise images);
`git diff --check` PASS.

## 2026-09-24 - P4: cover guided log card branches

Added rendered-card tests for quick logging with and without a prescription, missing target weight,
Copy Last with incomplete optional fields and unilateral side values, and the warm-up-only hidden
row state. Existing assertions for first/last navigation and final-set auto-advance were retained
and verified rather than duplicated. No production code or design spec needed to change.

Fresh V8 coverage changed the named branch-arm counts as follows:

- `GuidedExerciseLogCard.tsx`: **290/347 -> 313/347** (57 missed -> 34; 83.6% -> 90.2%)
- pre-render `GuidedExerciseLogCard` component logic: **164/202 -> 176/202** (38 missed -> 26;
  81.2% -> 87.1%)

Mutation-check: temporarily broke the target quick-log fallback, Copy Last null-reps fallback,
warm-up-only hidden state, unilateral side copy, first/last navigation disabling, and non-final
prescription auto-advance arms; each corresponding rendered test failed, then the source was
restored.

Gates: lint PASS; full test PASS (2228/2228 tests, 141/141 files, unhandled=0); build PASS
(`tsc -b`, Vite, and public-build check: 1804 files / 1746 exercise images); `git diff --check`
PASS. Coverage output remains uncommitted.

## 2026-09-24 - P4: cover PlanScreen branch gaps

Added rendered PlanScreen coverage using the stateful program/day fixture for the four largest
direct named-function gaps: `PlanScreen` (10 missed arms), `ProgramCreator` (2),
`ProgramDayEditor` (3), and `ProgramDayList` (9). The tests assert focus-search empty and
overflow outcomes, disabled focus inheritance, singular generated-day copy, active gym-profile
and equipment/load summaries, program/day and saved-workout loading states, empty/rest-day
surfaces, saved-workout addition/busy state, and unmatched exercise searches. No production code
or design spec needed to change.

Fresh V8 coverage for `app/src/features/plan/PlanScreen.tsx` changed from 411/572 covered branch
arms (161 missed) to 451/572 (121 missed). The selected named functions changed as follows:

- `PlanScreen`: 33/43 -> 43/43 (10 missed -> 0)
- `ProgramCreator`: 22/24 -> 24/24 (2 missed -> 0)
- `ProgramDayEditor`: 17/20 -> 20/20 (3 missed -> 0)
- `ProgramDayList`: 11/20 -> 20/20 (9 missed -> 0)

Mutation-check: temporarily broke each newly covered arm one at a time and confirmed a rendered
test failed, then restored the source. The checks covered the disabled-focus hint; global focus
search empty state and overflow helper; active/non-empty gym profile; selected equipment; all
four equipment load summaries; disabled focus inheritance and singular generated-day copy; day
loading, explicit-rest, and no-match editor states; day-list loading, template fallback and
saved-workout loading/addable/selection/busy states; and the empty-day outcome.

Gates: `npm --prefix app run lint` PASS; `npm --prefix app run test -- --run --maxWorkers=2`
PASS (2237/2237 tests, 141/141 files, unhandled=0); `npm --prefix app run build` PASS
(`tsc -b`, Vite, and public-build check: 1804 files / 1746 exercise images); `git diff --check`
PASS. Coverage output remains uncommitted.

## 2026-09-25 - P4: cover ActiveWorkout branch gaps

Rendered ActiveWorkout coverage now exercises the route-id query/fallbacks, unresolved and null
query states, guided and standard execution, rest override apply/clear/invalid behavior, confirmation
loading and summaries, focus/Escape behavior, template feedback, and superset selection and group
execution. Fresh V8 coverage moved `ActiveWorkout.tsx` from **192/227 to 227/227 branch arms**;
all 35 previously missed arms are covered.

Rendered rapid double-click checks exposed a real race: disabled state updates alone could arrive
after a second persistence request had already started. Pause, finish, discard, template-save,
group, and ungroup now acquire synchronous in-flight guards before persistence and release them on
success or failure. The execution and superset specs now state this contract. Mutation checks
individually killed the new route/loading/null-data and fallback behaviors, focus and key guards,
rest override branches and feedback, confirmation states and singular copy, template success,
superset selection, and each duplicate-action guard; every temporary mutation was restored.

Gates: `npm --prefix app run lint` PASS; `npm --prefix app run test -- --run --maxWorkers=2`
PASS (2268/2268 tests, 141/141 files, unhandled=0); `npm --prefix app run build` PASS
(`tsc -b`, Vite, and public-build check: 1804 files / 1746 exercise images); `git diff --check`
PASS. Coverage output remains uncommitted.

## 2026-09-25 - P4: cover remaining enhanced report arms (baseline inventory)

Fresh V8 coverage before this change measured `app/src/lib/enhancedWorkoutReport.ts` at **196/221
branch arms**, leaving 25 arms in partially-covered branch points. The exact uncovered arms were:

- `positiveWhole`: `rounded > 0 ? rounded : null` false arm (`:114`).
- `compareExerciseSets`: non-finite `a.loggedAt` and `b.loggedAt` fallbacks in
  `Number.isFinite(...) ? loggedAt : Number.POSITIVE_INFINITY` (`:143-144`).
- `safeWorkoutVolume`: `finiteNonNegative(contribution) ?? 0` fallback (`:155`).
- `buildEnhancedWorkoutReport`: missing history slot (`if (we)` false, `:259`); unmapped current
  set exercise (`exerciseId == null ? [] : [exerciseId]` empty arm, `:279`); no related same-
  exercise slots (`if (relatedSlotIds.length > 0)` false, `:292`); invalid bodyweight fallback
  (`finitePositive(requestedBodyweightKg) ?? 70`, `:310`); and invalid calorie fallback
  (`finiteNonNegative(estimateCalories(...)) ?? 0`, `:329`).
- `detectPRs`: missing history exercise mapping (`if (!exerciseId)` true/continue arm, `:418`);
  duplicate/already-emitted or otherwise ineligible current set (`if (!isReportWorkingSet(set) ||
  emittedSetIds.has(set.id))` true/continue arm, `:442`); missing current exercise metadata
  (`if (!exercise)` true/continue arm, `:446`); and invalid PR multiplier fallback
  (`finitePositive(set.multiplier) ?? 1`, `:458`).
- `computeMuscleTargetProgress`: invalid target and completed fallbacks (`:486-487`), zero-target
  progress branch (`target > 0 ? ... : 0`, `:488`), and equal-group muscle-name sort tie-break
  (`:502`).
- `computeRecoveryImpact`: invalid recovered-percent fallback (`:539`), equal-group muscle sort
  tie-break (`:558`), equal-recovery fatigued sort tie-break (`:568`), equal-recovery fresh sort
  tie-break (`:574`).
- `generateNextSessionHints`: equal-progress behind-muscle sort tie-break (`:599`), absent
  `mostFatigued` guard arm (`if (mostFatigued)`, `:615`), and medium-priority recovery advisory
  arm (`mostFatigued.recoveredPct < 30 ? 'high' : 'medium'`, `:618`).

## Completion

Fresh V8 coverage is **221/221 branch arms** for `app/src/lib/enhancedWorkoutReport.ts`, up
from **196/221**; coverage output remains uncommitted. The report tests now assert the malformed
input fallbacks, orphan/unmapped history behavior, PR eligibility and de-duplication, target and
recovery ordering, hint tie/guard/priority boundaries, timed-only workouts, and grouped drop/myo
volume. Pound display remains covered by the existing report tests. No production code or spec
change was needed.

Mutation checks killed for every remaining branch point inventoried above: both invalid timestamp
comparator operands; rep rounding and volume/bodyweight/calorie fallbacks; missing slots, unmapped
current exercises, and absent related history; PR history mapping, duplicate-set, metadata, and
multiplier guards; invalid target/completed values, zero targets, and target sorting; recovery
fallbacks and recovery/fatigued/fresh tie-breaks; and hint ordering, the missing-most-fatigued
guard, and the 50% medium-priority boundary.

Required gates: `npm --prefix app run lint` PASS; `npm --prefix app run test -- --run
--maxWorkers=2` PASS (2,280/2,280 tests, 141/141 files, unhandled=0); `npm --prefix app run build`
PASS (TypeScript, Vite, and public-build check: 1,804 files / 1,746 exercise images); `git diff
--check` PASS. The coverage run also passed all 2,280 tests across 141 files.

## 2026-09-25 - P4: cover ExerciseDetail and Settings branches (baseline inventory)

Fresh V8 coverage before adding tests measured `app/src/features/library/ExerciseDetail.tsx` at
**48/67 branch arms** (19 missed) and `app/src/features/settings/Settings.tsx` at **71/89 branch
arms** (18 missed). The exact zero-count arms were:

- `ExerciseDetail`: the `active` true and false callbacks in `if (active)` (`:29`); the missing
  `exerciseId` arm of `exerciseId ? getExercise(exerciseId) : undefined` (`:45`); the early-return
  arm of `if (!pickWorkoutId || !exercise) return` (`:72`); both arms of the custom/deleting guard
  (`if` consequence and fall-through, plus both short-circuit operands `!exercise?.isCustom` and
  `deleting`) (`:78`); both arms of the custom-delete confirmation guard (`:79`); the early-return
  arm of the no-images/already-saving guard (`:95`); the unsupported cache-result arm (`:100`);
  the zero-saved error arm (`:104`); the custom edit branch (`:118`); the missing-equipment and
  missing-mechanic fallbacks (`:154-155`); the `Deleting...` label (`:183`); and the unsupported
  and error offline-photo status messages (`:215`, `:218`).
- `Settings`: the unmounted storage-inspection callback (`if (mounted)` false arm, `:57`); empty
  CSV and backup file selections (`:108`, `:151`); both outcomes of the clear-import confirmation
  guard (`:199`); unsupported offline-photo clearing (`:223`); the singular cleared-photo message
  (`:225`); both sides of default-rest parsing (`parseNonNegative(...) ?? 0`, `:285`); the invalid
  bodyweight fallback (`:306`); displayed import rows-skipped and unmatched-exercise details
  (`:387`, `:392`); the PWA install early-return arm (`:527`); the unsupported persistence switch
  case (`:574-585`); unsupported and error storage-estimate messages (`:590`, `:593`); the bytes
  below 1 KiB formatter arm (`:603`); and the sub-10-unit precision arm (`:611`).

This is the pre-test inventory from the required `npm --prefix app run test:coverage` run; coverage
output remains ignored and uncommitted.

## 2026-09-25 - P4: cover ExerciseDetail and Settings branches

Added rendered-component coverage for the ExerciseDetail custom/bundled and not-found states,
missing images/instructions, instruction-loader success and failure, custom deletion/editing,
offline-photo unsupported/error/pending outcomes, and the existing feedback saved/failure plus
rest-default saved/cleared behavior. Settings now covers unit switching, valid and invalid numeric
defaults, empty file selections, import detail reporting, clear-import confirmation outcomes,
offline-photo clearing outcomes, storage-protection unsupported state, origin-estimate
unsupported/error states, and small-unit storage formatting. No production code or spec change was
needed.

Fresh V8 coverage after the tests is **64/67 branch arms** for
`app/src/features/library/ExerciseDetail.tsx` (up from **48/67**) and **87/89 branch arms** for
`app/src/features/settings/Settings.tsx` (up from **71/89**). The remaining zero-count arms are
defensive UI guards with no public rendered entry point: ExerciseDetail's add/remove/photo-save
early returns, Settings' post-unmount storage callback, and the PWA install early return. The
coverage output remains ignored and uncommitted.

Mutation checks killed each newly exercised observable branch: the active instruction-load
success path; missing route id; custom delete confirmation, pending, and failure paths; custom
editor metadata fallbacks; unsupported, zero-saved, and pending offline-photo paths; missing-image
rendering; all newly covered offline-photo copy; empty CSV/backup selections; clear-import cancel
and success; unsupported storage protection; unsupported/error origin estimates; byte and precision
formatting; import skipped/unmatched details; and rest/bodyweight validation fallbacks. Every
temporary source mutation failed its focused test as expected and was restored. Existing
ExerciseFeedbackControl tests continue to cover feedback save/failure and rest-default save/clear
outcomes without duplicating those cases here.

Required gates: `npm --prefix app run lint` PASS; `npm --prefix app run test -- --run
--maxWorkers=2` PASS (2,300/2,300 tests, 141/141 files, unhandled=0); `npm --prefix app run build`
PASS (TypeScript, Vite, and public-build check: 1,804 files / 1,746 exercise images); `git diff
--check` PASS. The final coverage run also passed all 2,300 tests across 141 files.
