# PROGRESS — Build Handoff Log

*Shared between Cowork (design) and Claude Code (build). Keep it current so either side can pick up the thread. Newest at top.*

- **Native Settings copy (2026-10-02):** In the iOS app, Settings showed web-only controls: "Add it to your home screen", PWA install, "best-effort" browser storage protection and estimate, and the photo runtime-cache clear. When `isNativeApp()`, those are replaced by an **On this iPhone** note: data is stored inside the app; deleting the app deletes it, so export a full backup first. Backup, restore, CSV, privacy, and erase are unchanged. Two tests (native vs web); full suite, lint, TypeScript pass.

- **iOS CI on GitHub macOS runners (2026-10-02):** iOS step 4. New `.github/workflows/ios.yml`: on `macos-15`, `npm ci`, `npm run ios:sync` (web build + public-build check + `cap sync ios`), then an unsigned `xcodebuild` for the iOS Simulator, uploading the `.app` as an artifact (7 days). Runs on demand or when native-relevant files change on `main`, because macOS minutes cost 10x. First run starts with this push; result to be checked in the Actions tab. Signing and TestFlight are milestone 2 (needs the Apple Developer account).

- **iOS icon and launch screen (2026-10-02):** iOS step 3. New `app/scripts/generate-ios-icon.py` (Pillow, 4x supersampled) draws the app's dumbbell mark into the Xcode asset catalog: a 1024×1024 opaque, full-bleed App Store icon (no alpha, since App Store Connect rejects transparency; ~13% margin for the iOS corner mask, unlike `icon-512.png` which draws its own tile) and three 2732² launch images on the page background with a small centred mark, replacing Capacitor's placeholder art. Status bar set to light text on the dark background. `docs/NATIVE_IOS.md` checklist updated.

- **Native haptics (2026-10-02):** iOS step 2. iPhones lack `navigator.vibrate` (Safari and WKWebView), so the rest-complete vibration never fired on iOS and set logging had no tactile cue. New `lib/haptics.ts`: in the Capacitor app, `hapticSetLogged` (medium impact, called from ActiveWorkout `onSetLogged` after a successful save) and `hapticRestComplete` (success notification haptic, replacing the timer's inline vibrate); browsers keep the vibration fallback. Failures are swallowed. 3 tests with Capacitor mocked; full suite, lint, TypeScript pass.

- **Native rest alerts + timer persistence fixes (2026-10-02):** iOS step 1. New `lib/nativeRestAlert.ts` schedules one OS notification (fixed id) at the rest deadline via `@capacitor/local-notifications`, cancels it on change, and maps OS permission onto the existing UI vocabulary; no-ops in the browser and never throws. `RestTimer` routes every deadline change through `persistDeadline` / `forgetDeadline`. While wiring it, found and fixed two existing bugs: **Pause** kept the persisted deadline (relaunch resumed a paused rest as running) and **Skip** kept it (relaunch claimed "Rest finished … while the app was closed"). Tests: 4 native-helper tests (Capacitor mocked), 2 RestTimer persistence tests that fail on the old code. `Rest-Timer-Durability.md` updated. Full suite, lint, TypeScript pass. Real-device verification waits on the macOS CI build.

- **Native iOS app via Capacitor, scaffold (2026-10-02):** Product owner chose an App Store app over self-hosting/Tailscale. Decision recorded in new `docs/NATIVE_IOS.md`: wrap the existing React + Dexie app with Capacitor (no React Native/SwiftUI rewrite); build on GitHub Actions macOS runners since there is no Mac. Added Capacitor 8 (`core`, `ios`, `haptics`, `local-notifications`, `splash-screen`, `status-bar`; `cli` dev), `app/capacitor.config.ts` (placeholder id `com.hypertrophyos.app`, dark launch colours), and the generated `app/ios/` Xcode project (Swift Package Manager; copied web assets git-ignored). New `npm run ios:sync` (build + public-build check + `cap sync ios`) verified on Windows. The service worker is skipped when `Capacitor.isNativePlatform()`. AI-generated exercise photos were considered and deferred (form accuracy/safety, review cost); the app stays photo-free for the store. Next: native rest-timer notifications, haptics, icon/launch art, and the macOS CI workflow.

- **Third-party license notices ship with the app (2026-10-01):** Production builds bundled MIT (React, React Router) and Apache-2.0 (Dexie) code without their license texts. `app/public/third-party-notices.txt` now carries the full texts plus Dexie's NOTICE, is emitted at `/third-party-notices.txt`, and is linked from Settings as **Open-source licenses**. `check-public-build.mjs` requires it. `LICENSES.md` lists the runtime dependencies. `Local-Data-Controls-Spec.md` moved into `docs/specs/`, where its references already pointed. Still open before a public launch: the hosting operator's name, contact, and retention details (`docs/PRIVACY.md`, `privacy.html`), plus a rights decision on the exercise photos.

- **Squat replacements fixed (2026-10-02):** Follow-up to the staple replacement change: at `stapleBonus` 20, one extra shared supporting muscle (+32) still beat it, so replacing a Barbell Squat offered Barbell Full Squat, Squat To A Bench, Box Squat, and Box Squat with Bands/Chains. Raised to 40 (still half of a shared primary muscle). The squat list now opens Smith Machine Squat, Front Squat, Barbell Lunge, Walking Lunge; bench and curl lists unchanged in character. Leg Press/Hack Squat still fall just outside the six-candidate list, which is acceptable. New real-catalog squat test; `Exercise-Replacement-Spec.md` updated. Full suite, lint, TypeScript pass.

- **Machine-station picker leads with staples (2026-10-02):** The machine-station exercise selector was A-Z like the focus-lift picker was. Both now share one `staplesFirstThenName` comparator in `planShared.ts`, so Leg Press, Hack Squat, Leg Extensions, leg curls, Machine Bench Press and the like lead. Test added; full suite, lint, TypeScript pass.

- **Days vs workouts-per-week mismatch note (2026-10-02):** First-run setup and My plan ask for both *Workouts per week* (drives the split rotation, weekly muscle frequency, and streak goal) and *Training days* (drives the Training/Rest day banner), with nothing relating them, so picking 4 days with 3 per week was silently inconsistent. `Data-Model.md` does not couple them and they can legitimately differ, so instead of auto-syncing, a new `FrequencyMismatchNote` (role `note`) explains the difference and offers **Use N per week**; hidden when they agree. New tests in Onboarding (defaults agree; adding Tue shows the note; Match sets 4) and PlanScreen (3 days vs 5 → saves `workoutsPerWeek: 3`). Full suite, lint, TypeScript pass.

- **Disclosure summaries centred on touch (2026-10-02):** The coarse-pointer 44px tap floor stretched every `<summary>` (*Why this workout?*, *Why this exercise?*) but left its single line of text at the top, so a closed disclosure looked like a tall, mostly empty dark block on a phone. A coarse-pointer `summary { align-content: center }` rule centres the text (measured at 375px with touch emulation: 12/13 px and 14/15 px above/below in a 44px box) while keeping `display: list-item`, which the disclosure triangle needs. A CSS guard test was not added: Vitest returns stylesheets empty under `?raw`, and reading the file would need Node types in the app tsconfig. Full suite, lint, and production build pass.

- **Sample export asks first (2026-10-02):** Settings *Load sample export* imported sample workouts into the real local history on a single tap; they are tagged `source: import` (so *Clear imported workouts* removes them) but until then they drive recovery, weekly targets, PRs, and achievements. It now confirms first, matching the other destructive or bulk actions on the screen: "Add the sample workouts to your history? They count toward recovery, targets, and records like real workouts. You can remove them later with Clear imported workouts." New Settings test: declining adds nothing. Full suite, lint, TypeScript pass.

- **Focus-lift picker leads with staples (2026-10-02):** The Focus lifts picker (My plan and program settings) shows a short visible list that was sorted A-Z, so it opened on 3/4 Sit-Up, Ab Crunch Machine, Ab Roller, Advanced Kettlebell Windmill, and Air Bike. `listFocusExerciseOptions` now orders `lib/stapleExercises.ts` lifts first, then A-Z, which also leads each search with the common lift. New `focusExerciseOptions.test.ts`; full suite, lint, TypeScript pass.

- **My plan in sections (2026-10-02):** At 375px the plan screen was one 9,645px form (about 12 phone screens) under a single heading, opening with the ~4,000px program editor; equipment and limitations were 8–12 screens down. It is now four labelled `<section>`s, **Schedule & goals** (split, goal, discipline, experience, variability, frequency, days, feature toggles), **Exercises & equipment** (focus lifts, gym profiles, equipment, loads, machines, barbell setup), **Muscles & limitations**, and **Programs** last, with a sticky *Plan sections* jump row (44px links; smooth scroll unless Reduce Motion). Nothing is collapsed, so every setting stays rendered. Verified live: each jump lands its heading just below the sticky row. Three tests that chose the plan control by index (the program editor used to come first) now take the first match; a new test pins nav targets, heading order, and Barbell setup inside Exercises & equipment. Full suite, lint, TypeScript pass.

- **Body tabs and a recovery sanity check (2026-10-02):** The Body tabs rendered their lowercase view ids and relied on CSS `capitalize`, so their accessible names were "recovery", "strength", "composition", "photos". The text is now Title Case itself; tests that clicked lowercase names were updated, and the photo-count stat queries now exclude the like-named tab. Separately checked a "chest only 50% recovered after 3 days" observation against `Recovery-Model-Spec.md`: chest half-life 40 h leaves about 29% of fatigue after 72 h, and the test session had about 14 chest-involving sets, so 50% is the model working as specified (a typical 8-set day would read about 80%). No recovery change. Also verified progression live: a session that met 4 × 8 @ 105 lb bench progressed to 4 × 9 @ 105 lb with the reason "All working sets met the current target, so reps increase inside the range." Full suite, lint, TypeScript pass.

- **Two Pause buttons told apart (2026-10-02):** With a rest timer running, the active workout showed two buttons named only "Pause", one pausing the timer and one pausing the whole workout, side by side near the bottom. The workout action now reads **Pause workout** (*Pausing workout...* while saving); the timer keeps its compact visible *Pause/Resume* with accessible names **Pause rest timer** / **Resume rest timer**. Verified at 375px: Discard / Pause workout / Finish workout fit one row without overflow; a fresh first-run Pounds profile also confirmed the lb plate preset (plates 25 + 5 per side). Workout suite 12/12 files; full suite, lint, TypeScript pass.

- **Exercise detail: actions before reading (2026-09-30):** At phone width the detail page opened on rating/recommendation/rest-default controls, with instructions, *View history*, and (in the add-exercise flow) the primary **Add to workout** button at the very bottom under the full instructions. New order: header and muscles, then *View history* / *Add to workout*, photos and offline-photo control, instructions, and finally the feedback and rest-default preferences. No behavior changed. New ExerciseDetail test pins Add to workout above Instructions and the feedback controls (fails on the old order); full suite, lint, TypeScript pass.

- **Library opens on staple lifts (2026-09-30):** The default *Most completed* sort fell back to A-Z among equal counts, which for a new lifter is every exercise, so the library opened on 3/4 Sit-Up, 90/90 Hamstring, Ab Crunch Machine, and a foam-roll Adductor. `sortLibraryExercises` now places `lib/stapleExercises.ts` lifts before other exercises with the same count (then A-Z); exercises used more still lead, and *Name A-Z* is unchanged. Verified live: after the three completed lifts the list continues Ab Roller, Arnold Dumbbell Press, Barbell Curl, Barbell Deadlift, Barbell Glute Bridge, Barbell Hip Thrust. New sort tests; full suite, lint, TypeScript pass.

- **Pick Muscles shows recovery up front (2026-09-30):** Follow-up to the recovering-muscle message: each Pick Muscles chip now shows the muscle's current recovery (e.g. *Chest 0%*), in amber when under the generator's `recoveryDropThreshold`, with an accessible name like "Chest, 0% recovered, recovering". Recovering muscles stay selectable alongside others. The chips live in a `MusclePickerChips` component mounted only while the picker is open, so Train home does not run the recovery query otherwise; bundle impact measured at +0.1 KB entry / +2.4 KB shared UI chunk. Verified at 375px (no truncation after switching the amber label from "Recovering" to the percentage). WorkoutHome 44/44 (new chip test); full suite and lint pass.

- **Pick Muscles explains a recovering muscle (2026-09-30):** Picking Chest right after a push day failed with the generic toast "The generated workout was not created ... Tap Retry": recovery (below `recoveryDropThreshold`, 35%) correctly dropped the only picked muscle, but the operation threw a generic no-match error and the UI offered a Retry that could only fail again. New `lib/workoutRequestError.ts` `WorkoutRequestBlockedError` (a lifter-facing message shown verbatim by `formatErrorMessage`, following the `GroupedSetValidationError` precedent). `generateAndCreateWorkout` throws it when every picked muscle is under the threshold: *Chest (0%) is still recovering; picked muscles need 35% recovery for new work. Pick another muscle or train it once recovered. No workout was created.* WorkoutHome reports it without a Retry action; other failures keep Retry. Verified live. New tests: memory-DB integration (16 fresh chest sets → blocked error, no workout created), errors verbatim copy, WorkoutHome no-retry call; the existing fatigued-chest integration test now expects the specific message (it was briefly pushed still pinning the old wording and fixed in the follow-up commit). Full suite **167/167 files, 2,515 tests**; lint/TypeScript pass.

- **Replace suggestions lead with staples (2026-09-30):** The replacement picker had the same alphabetical-tie flaw at a larger scale: every top-5 list was a five-way exact tie, so replacing a bench press offered Barbell Guillotine Bench Press, Front Raise And Pullover, and Neck Press, and a squat got Box Squat with Chains. `REPLACEMENT_CONFIG.stapleBonus` (20: above matching mechanic/equipment, far below a shared primary muscle) plus `stapleOrderStep` reuse `lib/stapleExercises.ts`, with the same feedback override as the generator (*less* removes, *more* grants) and a "Widely used staple lift" reason. Bench now suggests incline bench, dumbbell bench, incline dumbbell press, push-ups, dips; barbell curl suggests preacher, dumbbell, hammer, EZ-bar curls. New real-catalog test file `replacementStaples.test.ts` (fails with the bonus at 0); isolating configs in `replacement.test.ts` set the new weights to 0. `Exercise-Replacement-Spec.md` documents it. Full suite **167/167 files, 2,512 tests**; lint/TypeScript pass.

- **Generator prefers staple lifts (2026-09-30):** A fresh pull day prescribed Bent Over Two-Arm Long Bar Row, Drag Curl, Clean Shrug, *Bottoms-Up Clean From The Hang Position*, and Seated Good Mornings. Root cause: the dataset has no popularity signal and `rankedPoolFor` broke score ties by exercise id, so alphabetically early variants won. New app-authored `lib/stapleExercises.ts` (~80 widely taught lifts, every canonical muscle covered, most canonical first per muscle; tests pin dataset existence and muscle coverage). `selectionScoring.stapleExerciseBonus` = 65 (above the compound bonus, so a staple curl beats the dataset-labelled "compound" drag curl) minus `stapleOrderStep` 0.01 per list position for tie order. Feedback overrides staple status: *recommend less* removes it, *recommend more* grants it to any lift. A lowest-priority reason "A widely used staple lift for this muscle." joins the four-reason cap without displacing the lifter's continuity/feedback reasons. Eligibility rules are unchanged. The same fresh pull day is now **T-Bar Row, Barbell Deadlift, Barbell Curl, Barbell Shrug, Farmer's Walk**. New generator tests: every muscle opens with a staple for an unrestricted lifter (fails with the bonus at 0), squat before lunge, feedback overrides both ways; the cold-start ceiling test now honours the empty-bar minimum. `Workout-Generator-Spec.md` Rank section documents it. Full suite **166/166 files, 2,510 tests**; lint/TypeScript pass.

- **One kcal figure per workout (2026-09-30):** The same session showed **215 kcal** in the Log but **28 kcal** on its report: the report and workout detail used the real start-to-finish time, while the Log list always used the set-count duration estimate. `engines/calories.ts` now exports `workoutDurationMin(startedAt, completedAt)` (real minutes, or undefined for missing/inverted timestamps so imports still fall back to the estimate); the Log, workout detail, and enhanced report all use it, and the report's private copy was removed. The Log header also says **1 workout** instead of "1 workouts". New tests: helper edge cases and a Log regression (60 real minutes → 420 kcal, failing on the old list code). Full suite passes; lint/TypeScript pass.

- **Readable weight totals (2026-09-30):** `formatWeight` now groups thousands with a fixed `en-US` locale (**10,240 lb** instead of 10240 lb) while still trimming decimals (105 lb, 52.5 kg), so session volume on the active workout, history, workout detail, post-workout report, share text, and SVG card reads at a glance and stays identical across devices. Eight tests pinned the ungrouped strings and were updated; new `units.test` case covers grouping. Verified on the report page. Full suite passes; lint pass.

- **Log set no longer saves empty sets (2026-09-30):** Found while finishing a workout at iPhone width: the set draft shows the prescription (8 reps, 105 lb) only as placeholder text, so tapping **Log set** without typing saved rows with `reps: null, weightKg: null`. They were counted as working sets in the finish dialog, and the session read **0 lb volume**. Existing tests had pinned that behavior. New pure `features/workout/setDraft.ts` `resolveLoggedRepsAndWeight`, used by the standard and guided cards: blank fields log exactly what is shown (target reps, exact `targetWeightKg` rather than the rounded display value); typed values win (including 0); typed non-numbers or negatives are refused with *Reps and weight must be zero or more.* instead of being replaced; warm-ups never inherit the working target; RIR is never assumed; a set still lacking both reps and weight is refused with *Enter reps or weight before logging this set.* Guided quick-log buttons carry explicit values (`usePrescriptionForBlanks` is only set by the manual button), so *8 reps (no weight)* still logs no weight. Grouped drop/myo sets keep their existing bout validation. Verified live: one tap logged 8 × 47.628 kg (105 lb) and volume read 840 lb. `Workout-Execution-Spec.md` gains *Blank fields log the prescription*. Full suite **165/165 files, 2,502 tests**; lint/TypeScript pass. Rows already saved empty before this fix are left untouched (targets/strength already ignore non-positive reps).

- **Settings nudge for mismatched plates (2026-09-30):** Lifters who set up before the lb preset still log in pounds on the standard kg barbell setup. Settings now shows a callout under Units when the plan matches the *other* unit's standard preset (custom setups are never nagged), with a one-tap **Use standard lb/kg plates** that saves the matching preset and clears the gym-profile link like the Plan screen does. Verified live: callout appears for lb + kg plates, one tap applies lb plates and it disappears. Settings 39/39 (new tests: nudge applies the lb preset; hidden when units agree or plates are custom); lint pass. Closes the "existing lb users must tap the preset" follow-up.

- **First-session loads scale with the muscle trained (2026-09-30):** With no history and no related lift, the generator seeded every compound at the same `bodyweight × experience factor`, so a new user's push day prescribed **105 lb** for bench press, the incline shoulder raise (a light serratus movement), and close-grip bench alike; the isolation discount was an inline `0.4`, against the one-config-per-engine invariant. `GENERATOR_CONFIG` now holds `isolationBodyweightFactor` (0.4, unchanged value) and `bodyweightLoadScaleByPrimaryMuscle` (chest 1.0 baseline; shoulders 0.5, triceps 0.7, upper back 0.9, biceps 0.4, forearms 0.3, quads/glutes 1.2, adductors 0.6, abs 0.3, others 1.0); a lift uses the lowest scale among its primary muscles, 1 when it lists none. Related-lift and history paths are untouched. Same fresh push day now reads **105 / 55 / 75 lb**. New generator tests cap cold-start loads by the formula, require shoulder and biceps sessions to start lighter than chest, and bound the table; the ordering test fails with scaling disabled. `Workout-Generator-Spec.md` Stage 5 documents it. Full suite **164/164 files, 2,490 tests**; lint/TypeScript pass. The ratios are conservative heuristics, replaced by the first logged session.

- **My plan load fields in the lifter's unit (2026-09-30):** Finishes the lb work: loading increment, fallback exact loads, dumbbell/kettlebell/cable/machine/band load lists, and machine-station stack loads and step were kilogram-only inputs (a code comment already warned that an lb lifter typing here "silently mis-scales every load"). They now read, label, and accept values in the display unit and store kg via shared `planShared` helpers (`kgForEditing`, `storedKgFromTyped`, `parseWeightListToKg`, `unitWord`); kg keeps 3-decimal precision so untouched fields save back unchanged, lb rounds to hundredths so stored conversions read as 25/30/45. Placeholders are unit-specific. Verified in the dev preview that all nine load fields are labelled in pounds for an lb lifter. Full suite **164/164 files, 2,488 tests**; lint and TypeScript pass. New PlanScreen tests cover lb dumbbell/fallback round trips and the lb loading increment; test fixtures reset units per test.

- **Set logging polish (2026-09-30):** The set-logging button showed only **+**, which reads as "add a row" and was announced as "plus". It now has the accessible name **Log set** everywhere and shows the words on phones (100×44) while the dense ≥640px grid keeps **+** in its 1.5rem column (verified both widths, no overflow). The exercise prescription line was `capitalize`d as a whole to title-case the equipment name, which also rendered "4 x 8 @ 105 lb" as "4 X 8 @ 105 Lb"; the prescription spans in the exercise, guided, and activity cards now opt out with `normal-case`. Logged a real set in the dev preview (rest timer started). Workout suite 11/11 files, 240 tests; lint and TypeScript pass. Tests that clicked `+` now click `Log set`.

- **Pound lifters get pound plates (2026-09-30):** First-run setup defaults to Pounds, but the plan kept the kg barbell defaults, so a default user saw loads like **104.7 lb**, plates **"22.05 · 5.51 per side — loads 99.2 lb"**, and warm-ups at 55.1/77.2 lb; the Plan screen also only accepted kilograms, so a 45 lb bar could not be entered. Added `standardBarbellEquipmentKg('kg'|'lb')` and `matchingBarbellPreset` in `lib/plates.ts` (lb preset: 45 lb bar, 45/35/25/10/5/2.5 lb plates, 5 lb step, stored in kg). `completeOnboarding` applies the lb preset for Pounds only when the plan still has untouched kg defaults. The Plan screen gains a one-tap **Barbell setup** preset (Standard lb / Standard kg, pressed state reflects the match; an empty plate list counts as kg defaults), and the bar/plate fields plus gym-profile summary read and write in display units (kg keeps 3-decimal precision so an untouched field saves back unchanged). `calcPlates` now fits plates with a 0.01 display-unit tolerance; without it an exact 5 lb step could miss its last 2.5 lb pair (found by a 9–120 step sweep test). Verified in the dev preview: after the preset a generated bench reads **plates 25 + 5 per side (105 lb)**, warm-ups 55/80 lb. Full suite **164/164 files, 2,487 tests**, lint, and TypeScript pass. `Data-Model.md` documents the presets. Still open: existing lb users must tap the preset once (no automatic migration of stored equipment).

- **Active workout: first exercise on screen, working guided switch (2026-09-30):** At 375px the first exercise started ~650px down, below three setup panels. The workout rest override is now a collapsed **Rest between sets** disclosure whose summary shows the active value (`Exercise targets` / `45 s override`); its controls and messages are unchanged. On touch screens the Guided mode switch rendered as a 44×44 circle with the knob stuck in a corner because the global 44px touch floor applied to the button that *was* the track; the track is now an inner span inside a 44px hit area (other switches already used that pattern). Measured in the dev preview with coarse-pointer emulation: button 44×44, track 44×24; first exercise now ~460px. ActiveWorkout 48/48 (rest tests now open the disclosure; new assertion pins the switch structure), lint pass.

- **Train home: no layout jump from the gym-profile card (2026-09-30):** On an iPhone-width first run, the Gym profile card rendered only after its IndexedDB query resolved and pushed Generate workout ~90px down, so a quick tap landed on the card instead. The card now sits below the primary actions (Generate / Pick muscles / Start blank / My plan), and its no-profile label reads **Using My plan equipment** instead of the internal term "Inline plan settings". A WorkoutHome regression asserts the card follows Generate workout and fails on the old order. WorkoutHome 42/42, lint pass; verified in the dev preview at 375px (Generate stays at its first-paint position). No data, schema, or engine change.

- **Merge review and photo-policy alignment (2026-09-29):** Reviewed the integrated operations split and Settings merge; the public operations API, atomic first-run save, data-erasure controls, and health disclaimer remain intact. The technical overview now distinguishes local review of inherited exercise photos from photo-free public builds pending rights clearance. No app behavior, schema, logged data, or backup format changed.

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
- **Decision — Strength rep range is 4–6 (2026-09-28, issue #5):** Product owner chose 4–6. `GENERATOR_CONFIG.repRanges.strength` and `Workout-Generator-Spec.md` both say 4–6; earlier notes below calling the 3–6 vs 4–6 range unsettled are superseded.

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

- **Body recovery-map proportions (2026-09-27):** Broadened the original front/back anatomy art for the strength-athlete look requested in the browser review: shoulders and chest, V-taper, arms, and thighs now read as developed without changing any muscle IDs or recovery calculations. The legend swatches now use the same color function as the mapped regions, guarded by a regression. Browser inspection at 390px found the two figures fully within the map card and no document-wide horizontal overflow. Focused Body tests **31/31 PASS**; full suite **146/146 files, 2,405/2,405 tests PASS**; lint, TypeScript/production/public build (**1,819 files; 1,746 exercise images**), and `git diff --check` **PASS**. A physical iPhone Safari visual pass is still outstanding.

- **Body recovery-map visual pass (2026-09-27):** Replaced the front/back rectangle figures with an original curved-path anatomy illustration. Each bilateral region shares a single derived recovery value; the map still covers all 14 canonical groups. Fresh is now visually neutral as specified, with amber-to-red fatigue and an explicit color key. The Body sub-view control wraps to a two-row grid below 375px to avoid horizontal page scrolling. Isolated 320px and 390px browser review confirmed no horizontal overflow; no user IndexedDB or saved unit preference changed. No recovery-engine or stored-data change. Focused Body tests **31/31 PASS**; full suite **146/146 files, 2,405/2,405 tests PASS**, lint, production/public build (**1,819 files; 1,746 exercise images**), and `git diff --check` **PASS**. Physical iPhone Safari validation remains outstanding.

- **iPhone Train-home cleanup (2026-09-27):** Moved workout start/resume ahead of the detailed dashboard and placed its analytics in a closed-by-default, on-demand Training insights disclosure. Compacted the gym profile row and show its loading step in the selected unit. Reworked the recovery card into readable two-column name/percentage rows with accessible meters; checked the 320px and 390px layouts, including no horizontal overflow at 320px. Fresh installs now select pounds for display while stored weights remain kg and existing local preferences remain unchanged. Updated the stale Plan-screen test labels to match the earlier time-budget copy change. Focused tests **71/71 PASS**; full suite **146/146 files, 2,404/2,404 tests PASS**; lint, production/public build (**1,819 files; 1,746 exercise images**), and `git diff --check` **PASS**. Physical iPhone Safari validation remains outstanding.

- **Exercise-library frequency ordering (2026-09-27):** The library and picker now default to most-completed lifts, with a name A–Z override and visible completed-workout counts. One completed session contributes at most one use per exercise, requiring a non-warm-up set with positive reps, duration, or distance; pending, empty, and future-dated source rows are excluded. The full filtered catalog is sorted before the 400-item display cap. Counts derive from a coherent read-only Dexie snapshot, with no persisted counter, schema, or backup change. The view refreshes on log changes, focus, and the next future source-row boundary; a mounted-hook regression proves the timer path works without a database write. Updated `Feature-Inventory.md` and `Data-Model.md` to record the contract. Cherry-picked the existing Plan time-budget test-label correction (`48fd2937`) because the base branch's four stale assertions failed unrelated full-suite checks. Focused library tests **31/31 PASS**; full suite **148/148 files, 2,411/2,411 tests PASS**; lint, TypeScript/production/public build (**1,819 files; 1,746 exercise images**), and `git diff --check` **PASS**.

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
