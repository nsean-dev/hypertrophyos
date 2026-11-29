# PROGRESS — Build Handoff Log

*Shared between Cowork (design) and the build agents. Newest at top. One short entry per merged
PR: what changed and any decision made (AGENTS.md rule 6). No test counts or verification
transcripts — CI and commit messages record those.*

## Decisions on record

- **Issue labels are optional** (2026-10-03, owner instruction): continue work within the user's
  authorized goal without requiring an `agent-ready` tag or an existing issue.
- **Strength rep range is 4–6** (issue #5): `GENERATOR_CONFIG.repRanges.strength` and
  `Workout-Generator-Spec.md` agree.
- **No language rewrite**: stay on React + TypeScript + Vite + Dexie.
- **Native iOS via Capacitor** (2026-10-02): an App Store app wraps the existing web app; no
  React Native/SwiftUI rewrite; builds on GitHub Actions macOS runners (`docs/NATIVE_IOS.md`).
- **iOS release signing:** manually dispatched archive/export uses a distribution certificate
  and explicit App Store profile; a team API key authenticates optional TestFlight upload.
  Setup and first-device acceptance are documented in `docs/IOS_RELEASE.md`; the first signed
  run still requires the owner's Apple credentials.
- **Exercise photos removed** (2026-10-03): the unverified upstream photos are gone; replacements are
  owner-reviewed AI images with provenance (`docs/EXERCISE_IMAGES.md`).
- **Anonymity before public release** (2026-10-03): no personal name or competitor names in tracked
  files; publish as a fresh repository so history carries neither.
- **Tailwind CSS 4** (#32, 2026-10-03): migrated; theme tokens live in `@theme` in `src/index.css`.
- **Privacy operator details** (2026-10-04; hosting status updated 2026-10-07): operator "the
  HypertrophyOS project", contact via public GitHub issues. The web preview is local/Tailscale;
  public hosting is not enabled yet.
- **Branch protection on `main`** (#14, closed 2026-11-19): a ruleset requires a PR (squash
  merge) and the `verify` check, and blocks force pushes and deletion.

## Recent

- **2026-11-29 — More workout imports (recovered work):** FitNotes (iOS/Android), Fitbod, and StrongLifts CSV import,
  manual exercise matching for unrecognized names, labeled Strong units, and verified JSON backups before restore.
  Landed from an unmerged Oct 21 Codex branch; its optional cloud account sync (Supabase) was left out.

- **2026-11-29 — Gym shorthand + stash close-out:** search and import match BB/DB/KB/BW/Alt/RDL shorthand; the
  generator treats no-equipment exercises as bodyweight. Old July stashes reviewed: the rest was superseded.

- **2026-11-29 — Equipment preference:** My plan can lean exercise selection toward free weights or machines
  (within allowed equipment). Optional `PlanConfig.equipmentPreference` (MacroFactor roadmap parity).

- **2026-11-28 — Apple Health (iOS):** optional, write-only; finished workouts are saved as strength training
  with duration and estimated calories. Device-local opt-in (not restored from backups); App ID needs HealthKit.

- **2026-11-28 — Deadlift starting weight:** cold-start loads keep bench 1 : squat 1.2 : deadlift 1.5 via a small
  per-exercise override (the deadlift had started below the squat).

- **2026-11-28 — Lock Screen next-set line:** the rest Live Activity shows what follows the rest ("Next: Bench
  Press, set 3 of 4", the next exercise, or "All sets logged").

- **2026-11-27 — Lock Screen rest timer (iOS):** Live Activity + Dynamic Island countdown via a WidgetKit
  extension and an in-app Capacitor plugin. Release signing now needs a second (widget) provisioning profile.

- **2026-11-27 — More splits:** Push/Pull/Hinge/Squat and Push/Pull/Legs/Upper/Lower for the generator,
  plan, and generated programs (MacroFactor Sept 2026 parity). New `TrainingSplit` values; backups accept them.

- **2026-11-19 — Program effort ramp:** optional per-program RIR ramp (3 to 1 across cycles, 4 on a deload
  cycle) for slots without their own RIR target. Optional `Program.rirRamp`.

- **2026-11-18 — Starter volume gaps fixed:** starters now give every major muscle at least 40% of the weekly
  target (PPL chest was 3/17 sets; Bodyweight Base had no back work); a test enforces it.

- **2026-11-18 — Program rep schemes:** programs can use Static, Linear, Reverse linear, or Undulating reps;
  load follows the rep target by estimated 1RM (MacroFactor Sept 2026 parity). Optional `Program.repScheme`.

- **2026-11-18 — Program weekly sets per muscle:** a program's day list shows planned weekly sets per muscle
  (primary 1, secondary 0.5) against the goal's weekly target, flagging low/high (MacroFactor April 2026 parity).

- **2026-11-15 — Warm-up toggle suggests the ramp:** with Warm-up checked, the set draft suggests the next
  warm-up (authored plan, else 50% then 75% of the working weight, rounded to loadable equipment) and switches back to working sets after the last.

- **2026-11-14 — Starting weights on program days:** never-logged loaded lifts in a program day get the
  generator's conservative cold-start weight instead of a blank box; dumbbell seeds are per dumbbell (40%).

- **2026-11-14 — Starters start immediately:** "Use starter" makes the new program active when none is
  running, so Train home offers Day 1 right away (it previously needed a second "Use" tap).

- **2026-11-14 — Programs section order:** your programs list first, then one-tap starter programs, then
  custom-build options (starters and newly created programs were ~4 phone screens down).
- **2026-11-09 — Strong/Hevy import matching:** 36 default Strong/Hevy exercise names (e.g. "Lat Pulldown (Cable)") now map to library lifts; the Strong weight-unit choice starts from the lifter's own unit.
- **2026-10-31 — Local-first:** no GitHub write access; work continues on local `master` (merged the Oct 11–12 branches, Strong/Hevy import, dependency updates).
- **2026-10-11 — Saved workout editor name wrapping:** keep long exercise names readable while editing templates on phones.
- **2026-10-11 — Target muscle name wrapping:** keep longer muscle labels and weekly totals visible on phones.
- **2026-10-11 — Active exercise name wrapping:** keep activity-card and superset-picker names readable on phones.
- **2026-10-11 — Program template name wrapping:** show full saved-workout names when building a program on iPhone.
- **2026-10-11 — Workout Home active names:** keep current workout, program, day, and profile titles readable on phones.
- **2026-10-11 — Plan summary title wrapping:** show full gym-profile and program names on narrow phones.
- **2026-10-11 — Focus-lift name wrapping:** keep long exercise names readable in the My Plan picker.
- **2026-10-11 — Program day title wrapping:** show long program-day names on narrow phone lists.
- **2026-10-11 — Singular counts:** onboarding ("1 day per week") and the backup-restore summary ("1 gym profile") use `plural()` instead of always-plural nouns.
- **2026-10-11 — Workout Home title wrapping:** keep saved and paused workout names readable on narrow phones.
- **2026-10-11 — Clearer plate loading:** the barbell hint reads "Per side: 25 + 5 lb" instead of the ambiguous "Plates: 25 · 5 per side".
- **2026-10-11 — History title wrapping:** keep long workout names inside narrow phone cards.
- **2026-10-11 — Workout search announcements:** announce matching saved and completed workouts to VoiceOver.
- **2026-10-11 — Native screen stays awake:** the iOS app disables the idle timer during an open workout
  (`@capacitor-community/keep-awake`); browsers keep Screen Wake Lock.
- **2026-10-11 — Targets "1 day left":** the weekly completion card no longer reads "1 days left".
- **2026-10-11 — Focus-lift rows fit 320px:** the focus and program-focus pickers no longer clip their Select labels on small iPhones.
- **2026-10-11 — Report stats fit one line:** post-workout Duration/Volume/Calories readouts use a compact numeric-readout token so values like "11,340 lb" no longer wrap at phone width.
- **2026-10-09 — Rest timer Skip target:** make the short action easier to tap on iPhone.
- **2026-10-09 — Trend range phone targets:** widen timeframe chips and wrap narrow chart headers.
- **2026-10-09 — Calendar phone targets:** make month navigation easier to tap on iPhone.
- **2026-10-09 — Workout-history search:** find a completed session by workout or exercise name.
- **2026-10-09 — Saved-workout search:** find saved templates by workout or exercise name.
- **2026-10-09 — Saved-workout toggle state:** expose the regeneration switch's on/off state to VoiceOver.
- **2026-10-09 — Program action VoiceOver names:** identify the current day and program when starting or skipping.
- **2026-10-09 — Saved-workout previews:** show ordered exercise targets on start cards before launching a template.
- **2026-10-09 — On-demand workout prescriptions:** show each exercise's set, rep or duration, and rest targets before starting.
- **2026-10-09 — Phone focus-muscle controls:** expand My Plan and program emphasis buttons to touch targets.
- **2026-10-09 — Training-day touch targets:** wrap onboarding, plan, and program schedule choices into wider phone controls.
- **2026-10-09 — Guided mode follows the current exercise:** scroll the next lift into view as the prescribed work advances.
- **2026-10-09 — Rest timer phone layout:** keep the countdown clear above wrapping timer controls.
- **2026-10-09 — Active workout timestamp boundaries (#169):** reveal future-dated sets and grouped bouts only when they occur.
- **2026-10-09 — Reactive recent workouts (#168):** show future-dated completed sessions at their time boundary.
- **2026-10-09 — Live workout schedule day (#167):** refresh the Training/Rest day chip at midnight and resume.
- **2026-10-09 — Reactive workout history (#166):** reveal future-dated workouts and sets at their timestamp boundary.
- **2026-10-09 — Calendar local-day rollover (#165):** refresh Today on midnight and iPhone resume.
- **2026-10-09 — Daily workout duration calendar (#164):** show summed session minutes on days with complete timing data.
- **2026-10-09 — Workout calendar VoiceOver details (#163):** expose full dates, weekday names, workout markers, and today state.
- **2026-10-09 — Active exercise title links:** give standard, guided, and activity cards 44px links to form details.
- **2026-10-09 — Workout backup-settings link:** give the completed-report Settings link a 44px phone touch target.
- **2026-10-09 — Body muscle score touch rows:** make each muscle's strength-trend row at least 44px high on phones.
- **2026-10-09 — Settings reference link targets:** give the privacy and open-source license links 44px phone touch targets.
- **2026-10-09 — Train home Plan shortcut:** raise the `My plan` link to a 44px minimum touch target.
- **2026-10-09 — Guided workout announcements:** announce the current lift and its position to VoiceOver as guided mode advances.
- **2026-10-09 — Build handoff status (#156):** align open iOS and dataset tasks with completed implementation and review ledgers.
- **2026-10-09 — Dashboard navigation touch targets (#155):** make text-action links 44px tall across Train and Body composition.
- **2026-10-09 — Haptic feedback preference (#154):** let users disable tactile cues while keeping rest sounds and alerts independent.
- **2026-10-09 — Active workout screen wake lock (#153):** keep the display awake during an open session where the platform supports it.
- **2026-10-09 — Development dependency updates (#143):** update Node types, jsdom, and Vite within their current release lines.
- **2026-10-09 — Ready-workout shortcut (#152):** add a large jump link from Train to the ready-to-start catalog.
- **2026-10-08 — Quick bodyweight strength (#151):** add a 10-minute no-equipment strength session to the offline workout catalog.
- **2026-10-08 — Program exercise slot names (#150):** include exercise position in controls and prescription fields.
- **2026-10-08 — Saved workout editor touch targets (#149):** make slot controls 44px and name them by exercise.
- **2026-10-08 — Program-day action names (#148):** include each day’s ordinal and name in VoiceOver controls.
- **2026-10-08 — Body record delete names (#147):** distinguish saved snapshots and photos in VoiceOver.
- **2026-10-08 — Exercise-specific grouped bouts (#146):** identify the lift, set, and bout in saved child controls.
- **2026-10-08 — Exercise-specific saved-row fields (#145):** distinguish saved strength and activity inputs by exercise and set.
- **2026-10-08 — Exercise-specific entry fields (#144):** name each strength and activity input for its exercise.
- **2026-10-08 — Exercise-specific saved-set actions (#142):** identify the lift and set behind row edits and deletes.
- **2026-10-08 — Exercise-specific warm-up actions (#141):** identify the lift behind each ramp button.
- **2026-10-08 — Exercise-specific feedback actions (#140):** identify the lift behind each rating and recommendation choice.
- **2026-10-08 — Exercise-specific grouped logging (#139):** identify the lift in each grouped-set submit action.
- **2026-10-08 — Exercise-specific replace/remove actions (#138):** identify each strength card's exercise before acting.
- **2026-10-08 — Exercise-specific copy actions (#137):** identify the strength exercise when copying its last set.
- **2026-10-08 — Exercise-specific activity actions (#136):** identify timed/cardio activity in active logging controls.
- **2026-10-08 — Exercise-specific set actions (#135):** identify the exercise in active set-logging controls.
- **2026-10-08 — On-demand duration search (#134):** match local workout presets by their displayed minutes.
- **2026-10-08 — On-demand catalog search (#133):** filter by workout name, description, or exercise.
- **2026-10-08 — Resistance-band workout preset (#132):** add an offline band-and-bodyweight session using existing library exercises.
- **2026-10-08 — Progress-photo gallery loading (#131):** defer off-screen image loading and decoding for smoother long galleries.
- **2026-10-07 — Progress-photo upload guidance (#130):** disclose accepted formats, size limit, local storage, and the selected filename.
- **2026-10-07 — Feature-build review evidence (#128):** require implementation/spec evidence for product claims and platform-specific support.
- **2026-10-07 — Visible numeric-keyboard dismissal (#129):** add an iOS Done control that blurs the
  active field without submitting or discarding its draft.
- **2026-10-07 — App-wide numeric input hints (#127):** extend numeric keyboard hints to app forms;
  the supported iOS dismissal control follows in #129.
- **2026-10-07 — Workout numeric input hints (#126):** add return-key hints; the supported iOS
  dismissal control follows in #129.
- **2026-10-07 — Onboarding bodyweight guidance:** explain how current bodyweight informs starting loads and strength scores.
- **2026-10-07 — Dashboard trend accessibility:** expose strength, weight, and body-fat sparkline direction and endpoints to VoiceOver.
- **2026-10-07 — Trend-chart accessibility:** expose each selected series as a VoiceOver chart summary with its direction and endpoints.
- **2026-10-07 — Trend-range accessibility:** give VoiceOver full period names and the selected state for analytics controls.
- **2026-10-07 — Bottom-tab icon accessibility:** hide decorative line art from VoiceOver so tab labels stay clear.
- **2026-10-07 — Primary navigation accessibility:** name the app's bottom navigation landmark for VoiceOver.
- **2026-10-07 — Rest-timer accessibility:** expose the countdown as a named timer without announcing every second.
- **2026-10-07 — Accessible content regions:** give labeled chart, filter, and workout groups semantic roles; expose the rest-alert status to assistive technology.
- **2026-10-07 — Library filter accessibility:** expose movement-pattern toggles as a named group with announced selection states.
- **2026-10-07 — Onboarding accessibility:** label choice groups, associate numeric inputs, and announce selected options and bodyweight-only state.
- **2026-10-07 — Plan form accessibility:** expose My Plan and program setting labels and hints as native field groups for VoiceOver.
- **2026-10-07 — Privacy hosting status:** update the notice to describe the private preview and
  leave public-provider details for the web launch.
- **2026-10-07 — App Store privacy copy (#113):** correct the operator/contact status and clarify
  public policy hosting remains a launch step.
- **2026-10-07 — Native rest-alert recovery (#112):** explain Settings recovery after denial and
  reschedule an active rest when permission is enabled.
- **2026-10-07 — CSV date validation (#111):** reject impossible calendar dates and count malformed import rows as skipped.
- **2026-10-07 — Native rest alert permission (#109):** only the explicit Enable alerts action can prompt iOS.
- **2026-10-07 — Exercise-removal safety (#110):** return focus and prevent stale retry actions from bypassing confirmation.
- **2026-10-07 — Logged exercise removal (#108):** confirm before removing logged strength or activity rows.
- **2026-10-07 — CSV import multiplicity (#107):** each existing set suppresses only one identical imported row.
- **2026-10-06 — Native workout report sharing (#105):** open the iOS share sheet for report text and report share cancellation accurately.
- **2026-10-06 — Native report copy (#106):** use Capacitor Clipboard so iOS Copy Report writes to the system clipboard reliably.
- **2026-10-06 — Program-editor touch targets:** size day and exercise reorder/remove controls for 44px phone interaction.
- **2026-10-06 — Machine-station mapping on iPhone:** replace modifier-key multi-select with a searchable touch checklist and explicit one-station assignments.
- **2026-10-06 — Native export guidance:** use iOS share-sheet instructions and app-on-iPhone wording for workout-report exports.
- **2026-10-06 — Native Settings privacy copy:** describe local data and erasure as app data on this iPhone, with app-specific pending and retry guidance.
- **2026-10-06 — Warm-up ramp logging:** keep unperformed authored ramps visible and guard rapid taps from duplicate rows.
- **2026-10-07 — Export cancellation feedback:** distinguish a dismissed native share sheet from a completed backup or export.
- **2026-10-07 — Completed report touch targets:** make exercise-history links full-height rows that are easier to open on a phone.
- **2026-10-07 — Onboarding privacy tap target:** give the data-handling link its own 44px touch row on phone setup.
- **2026-10-07 — Plan shortcuts on compact phones:** show all four section links in a two-column
  touch grid below 375px; keep the single-row navigation when it fits.
- **2026-10-07 — Body tabs at phone width:** keep the four views in a two-row layout until their
  labels and touch targets fit in one row without horizontal overflow.
- **2026-10-07 — Offline license notices (#73):** the required service-worker shell caches generated
  third-party notices so a first Settings visit works offline.
- **2026-10-07 — Ordered focus lifts (#78):** the generator puts the first eligible configured lift
  first and keeps its existing fallback when no configured lift survives.
- **2026-10-06 — Reactive analytics (#71, #72, #84):** mounted metrics refresh as time passes
  and custom definitions change; weekly-history windows follow the local calendar across DST.
- **2026-10-06 — Completed-report integrity (#79, #81):** displayed reports react to set and
  grouped-bout edits; fresh shared text retains actual activity duration and cardio measurements.
- **2026-10-06 — Activity logging reliability (#77, #80, #82, #83):** rapid taps save once,
  unrelated grouping preserves drafts, unchanged imported durations stay intact, and saved fields
  fit narrow iPhone screens with a full-size delete target.
- **2026-10-06 — CSV import integrity (#70, #76):** imported sessions complete at their last
  retained set; duplicate detection preserves distinct unilateral sides and legacy compatibility.
- **2026-10-06 — Completed-workout logging dates (#75):** new backfill and correction sets use
  the session date, keeping completed reports and weekly analytics aligned with the workout.
- **2026-10-06 — Program gym ownership (#69, #86):** deleting a gym detaches linked programs
  atomically; creation and duplication reject stale gym references before saving plan rows.
- **2026-10-06 — Workout slot ownership (#68):** stale library selections after workout deletion
  reject atomically, keeping source relationships and full backups valid.
- **2026-10-04 — iPhone rotation safe areas:** the app shell clears the side cutout in landscape;
  error alerts stay above the bottom tabs and clear all insets. Simulator verification measures
  the production layout in portrait and both landscape orientations.
- **2026-10-04 — Rest alerts with unavailable storage:** finishing or discarding a workout cancels
  its native alert even when timer persistence fails or the app relaunches, while keeping another
  workout's alert.
- **2026-10-04 — Rest cleanup on data replacement:** successful backup restore and data erasure
  end the previous timer and cancel its native alert; a failed restore preserves the active session.
- **2026-10-04 — Privacy notice completed:** operator, local-data handling, children, contact, and
  change policy in `privacy.html` and `docs/PRIVACY.md`; hosting status updated on 2026-10-07.
- **2026-10-03 — iOS export/rest verification:** allow local blob images for PNG cards and photo
  previews; preserve deliberately extended rest time on relaunch and keep onboarding clear of
  iPhone safe areas. Add opt-in simulator runtime
  verification with native file/share and rest-alert evidence, separate from release assets.

- **2026-10-03 — Pre-public cleanup:** removed the 1,746 unverified photos (provenance-checked AI
  images replace them later); competitor names removed from specs; owner username replaced in docs.
- **2026-10-03 — iOS release automation (#58):** manual signed App Store archive/export and optional
  TestFlight upload, with temporary credential cleanup; unsigned device Release builds now run in
  native CI. Owner signing setup and device acceptance are documented in `docs/IOS_RELEASE.md`.
- **2026-10-03 — Tailwind 4 (#32):** official upgrade tool plus manual fixes: reverted its rewrites of
  prose ("rounded" -> "rounded-sm" in engine messages/tests) and of the Button `outline` variant; font
  CSS imported from `main.tsx` (v4 PostCSS dropped Fraunces' relative URLs). Screens pixel-identical
  to v3 at 375px; dev-only `braces` advisories cleared.
- **2026-10-03 — Agents pick their own work:** the `agent-ready` label requirement is removed from
  `AGENTS.md`; Codex chooses from open issues, open items, or improvements it finds, favouring
  user-visible changes, still via branch + PR + green CI.
- **2026-10-03 — Train home order:** saved and recent workouts now come before the built-in on-demand
  catalog (they started ~5 phone screens down); native-app wording for the local-data reminder.
- **2026-10-03 — Review fixes (#40–#52):** CSV re-import skips sets already in history (spec
  updated; decision: dedupe on exercise/second/reps/weight/duration/type); Targets total labelled
  "target sets credited"; plurals fixed app-wide; Pick Muscles judges recovery like the generator;
  native rest alerts serialized and ended on finish/discard; iOS exports via the share sheet;
  in-app licenses page; browser-only Settings hidden natively; app privacy manifest; notices
  generated from all production dependencies; CSP cleanup; header fits 320px; a11y names and h1;
  iOS CI runs on PRs; docs record the Capacitor decision.
- **2026-10-02 — App Store listing draft:** `docs/APP_STORE_LISTING.md` (copy, keywords, "Data Not
  Collected" privacy answers, review notes, screenshot list). A hosted privacy-policy URL is still needed.
- **2026-10-02 — Native Settings copy:** in the iOS app, browser install/storage/photo-cache
  controls are replaced by an "On this iPhone" note (data lives in the app; back up before deleting
  it).
- **2026-10-02 — iOS CI:** `.github/workflows/ios.yml` compiles the iOS app on a GitHub macOS
  runner.
- **2026-10-02 — iOS icon and launch screen:** `app/scripts/generate-ios-icon.py` draws the App Store
  icon and launch images; status bar style set.
- **2026-10-02 — Native haptics:** `lib/haptics.ts` gives a tap on set logged and on rest complete in
  the iOS app (iPhones lack `navigator.vibrate`).
- **2026-10-02 — Native rest alerts:** `lib/nativeRestAlert.ts` schedules one OS notification at
  the rest deadline (no-op in the browser); fixed Pause and Skip leaving a stale persisted
  deadline for the next launch.
- **2026-10-02 — iOS scaffold:** Capacitor 8 and the generated `app/ios/` project; `npm run
  ios:sync`; the service worker is skipped on native. Next: native rest-timer notifications,
  haptics, icon/launch art, macOS CI workflow.
- **2026-10-03 — Maintenance (#36–#38):** CI moved to Node 24 with Dependabot ignoring
  `@types/node` majors; `SECURITY.md` now audits the shipped dependency set (`--omit=dev`) and
  notes the dev-only Tailwind 3 `braces` advisories; this log trimmed to the rule-6 format.
- **2026-10-01 — Third-party license notices (#33):** full MIT/Apache-2.0/OFL texts plus Dexie's
  NOTICE ship at `/third-party-notices.txt`, linked from Settings; `Local-Data-Controls-Spec.md`
  moved into `docs/specs/`.
- **2026-10-02 — Staples first in pickers:** replacement, machine-station and focus-lift pickers
  rank widely taught lifts first; squat replacements fixed.
- **2026-10-02 — My plan in sections** with sticky jump links; a note flags when training days and
  workouts per week disagree.
- **2026-10-02 — UI polish:** disclosure summaries centred inside the 44px touch floor; Body tabs in
  Title Case; the workout and rest-timer Pause buttons labelled apart; sample-export import asks
  first.
- **2026-09-30 — Exercise detail and Library:** actions above reading content; Library opens on
  staple lifts; Pick Muscles shows recovery and explains a recovering muscle.
- **2026-09-30 — Generator prefers staple lifts** (`lib/stapleExercises.ts`, `stapleExerciseBonus`);
  cold-start loads scale by primary muscle (`bodyweightLoadScaleByPrimaryMuscle`).
- **2026-09-30 — Logging fixes:** blank set fields log the shown prescription instead of empty
  sets; one kcal figure per workout (`workoutDurationMin`); thousands grouped in weight totals.
- **2026-09-30 — Pound lifters:** lb plate preset, lb-native load fields in My plan, and a Settings
  nudge when plates don't match units.
- **2026-09-29 — Public-release prep:** photo-free public build; local data controls (privacy
  notice, confirmed erase); atomic first-run setup; GitHub/local history reconciled.
- **2026-09-28 — Repository cleanup (#1–#20):** docs moved to `docs/`, `db/operations.ts` and
  `PlanScreen.tsx` split into modules, code-split bundle, health disclaimer in app, CI actions
  updated, Dependabot added, oxlint React warnings resolved, Vitest 5.

## Earlier (P1–P3 and P4 groundwork, to 2026-09-28)

P1 tracker, P2 recovery model and generator, and P3 analytics (strength scoring, weekly targets,
body map, calendar, calories, achievements, PR tracking, trend charts) are complete. P4 groundwork
covered backup/restore (v1–v9, integrity checks), PWA install/update/offline behaviour, grouped
drop/myo sets, supersets, set notes, activity logging, programs/templates, exercise replacement,
progression rules, mobile accessibility audits, and per-engine tunable configs. Detail lives in
git history and the specs under `docs/specs/`.
