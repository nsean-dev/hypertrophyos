# Free-First Launch Plan

**Decision date:** 2026-06-27  
**Direction:** publish HypertrophyOS as a free, installable web app/PWA first; keep GitHub as the open-source home; add optional account sync only after the local-first workout loop is polished.

**Current hosting status:** local-only/Tailscale preview is a temporary iPhone testing setup, not a change to the public free-PWA launch goal. Automatic Cloudflare deployment is not currently enabled; public hosting remains a deliberate launch step after validation.

This plan answers the product/distribution question: "How do we push this app in the most-free direction while still making it feel like a polished commercial training app: open app, start workout, end session, keep the log forever?"

## Current reality

HypertrophyOS is already a React/Vite web app with local persistence through Dexie/IndexedDB. That means:

- It can be hosted as a static site for nearly $0.
- It can be installed to iOS/Android home screens as a PWA.
- The primary v1 acceptance target is iPhone Safari installed to the Home Screen; Android and desktop remain supported surfaces, not reasons to delay the iOS workout loop.
- It currently persists workout data on the same browser/device/origin.
- It does not yet provide account-backed persistence across devices, browser clears, device loss, or domain changes.

Do not promise "stored for the life of the account" until account sync exists. Until then, the honest promise is: local-first, offline-capable, exportable data.

## Recommended distribution path

### Phase A - Free public PWA

Goal: let normal users open a URL, install the app to their phone home screen, work out, close it, reopen it, and see their data still there on the same device.

Use:

- Cloudflare Pages as the preferred free static host.
- GitHub as the public open-source repository.
- Optional custom domain later, if wanted.
- Existing PWA foundation in `app/public/manifest.webmanifest`, service worker, icons, and `docs/SELF_HOSTING.md`.

Why this first:

- Lowest cost: $0 hosting if using a free static host, plus optional domain cost.
- No Apple review, no app-store fee, no native rewrite.
- Matches the current architecture.
- Keeps self-hosting possible for privacy-focused users.

Build tasks before public PWA launch:

- First-run onboarding is implemented for goal, experience, split, equipment, schedule, units, and bodyweight; continue with real-device polish.
- In-app install/storage guidance, an explicit same-device data explanation, a browser-supported install prompt captured at app boot (so it is still available when the lazy Settings route opens), and a post-workout backup reminder are implemented; iOS Safari/Android Chrome behavior still needs real-device validation.
- The prior full-catalog photo-offline preference is suspended for public builds while image rights remain unverified. The upstream photos were removed from the repository; builds omit photos, render placeholders, and perform no photo precaching or preparation. Re-enable photo distribution only after rights are established or replacements are cleared.
- Installed PWAs surface a waiting service-worker update in Settings; the user can activate it explicitly, and the app reloads only after the new worker controls the page without touching local data. Each build precaches its generated app assets in a build-specific shell cache, so installing a waiting worker cannot mix a new root/asset set into the currently active worker before the user applies the update.
- Settings now reports whether the browser is protecting local storage and lets the user retry the persistence request; this is advisory only and does not replace JSON backups.
- Settings also shows the browser's read-only origin storage usage/quota estimate with an 80% low-space warning and a manual refresh; it does not measure only workout data or guarantee protection from eviction.
- JSON backup/restore is implemented alongside CSV; keep hardening it with real-device testing because CSV is useful but lossy for full app state.
- Settings can check a downloaded or shared full-backup file with the restore validator without changing local data; export copy distinguishes a started browser download from a confirmed saved file.
- Completed-workout reports now offer a one-click full JSON backup reminder, while Settings remains
  the durable backup/restore surface.
- Settings explains that workouts, plans, settings, custom exercises, and body data stay in the current browser/device until optional account sync exists.
- Before onboarding and in Settings, users can read a same-origin, offline-available data-handling
  notice. Settings can explicitly erase user-owned records on this browser origin after confirmation;
  downloaded backups and host-side logs are outside that action. This factual notice does not replace
  the public host operator's identity/contact details and jurisdiction-specific legal review.
- Test iOS Safari install first, then Android Chrome; on both, verify offline launch, workout logging, suspend/reopen, and reload persistence.
- The public deployment check must reject inherited exercise photos in emitted files and the service-worker precache. Previously installed photo caches can be cleared in Settings; updating to a photo-free build removes older app-shell caches, not user workout data. Real-device iPhone install, update, quota, and eviction validation remain launch follow-up work.

Exit criteria:

- User can visit the site, add it to home screen, start a generated or manual workout, log sets, end the session, close the app, reopen it, and see the workout in history.
- User can export a backup and restore it on another browser/device.
- App remains usable without creating an account.

## Account persistence path

Goal: support "persistent for the existence of the user account" without turning the project into an expensive backend product.

Keep this optional and additive. The app should still work fully offline and without login.

### Preferred sync shape

- Local log remains the source of truth.
- Cloud stores only user-generated source records:
  - `PlanConfig`
  - `GymProfile` and equipment choices
  - `Workout`
  - `WorkoutExercise`
  - `ExerciseSet`
  - `BodyMetric`
  - user settings/preferences
- Do not sync derived caches by default:
  - recovery state
  - strength scores
  - weekly target progress
  - calories
  - achievements
- Derive those again after sync using the existing pure engines.
- Use stable record IDs, `createdAt`, `updatedAt`, and `deletedAt`.
- Start with last-write-wins conflict handling, then add conflict UI only if real users hit conflicts.
- Sync through a queue so workouts can be logged offline and uploaded later.

### Backend options

**Option 1: Supabase-compatible sync, recommended for open-source alignment**

- Hosted Supabase free tier can carry an early public beta if usage is small.
- Self-hosted Supabase/Postgres remains possible later.
- Good fit for relational workout data.
- Watch free-tier limits and database pausing/quotas before promising production durability.

**Option 2: Firebase Spark plan, recommended if absolute $0 hosted startup cost matters most**

- Useful for cheap auth and document sync.
- Less aligned with self-hosting/open-source portability.
- Still requires careful quota and export planning.

**Option 3: Custom Cloudflare backend, later**

- Cloudflare Pages plus Workers/D1/R2 can be very cheap at scale.
- More custom code and more decisions now.
- Better as a later optimization, not the first sync implementation.

Do not upload progress photos in the first sync version. Photos create storage, privacy, and bandwidth costs quickly. Keep photos local-only and exportable through local device backup until the economics are explicit.

Account-sync exit criteria:

- User can create/sign into an account.
- User can log workouts offline.
- When online, local source records upload to the account.
- A second device can sign in and rebuild the log, recovery, targets, and analytics from synced source records.
- User can export and delete their cloud data.
- Local-only mode remains available.

## App store path

**Superseded for iOS (2026-10-02):** the owner chose to ship an App Store app now, as a Capacitor
wrapper around this same React + Dexie app (no rewrite; the web/PWA keeps working). See
`docs/NATIVE_IOS.md`. The original reasoning below is kept for context and still applies to Google
Play.

Native stores add cost and maintenance:

- Apple Developer Program currently costs $99/year.
- Google Play Console currently has a one-time registration fee.
- Store review, privacy labels, screenshots, release management, and native wrappers become ongoing work.

If app stores become worthwhile later, wrap the existing React app with Capacitor or a similar shell before considering a rewrite. Keep the web/PWA as the core product.

Use stores when one of these becomes true:

- Users repeatedly fail to install/use the PWA.
- HealthKit, Apple Watch, Live Activities, widgets, Health Connect, or Wear OS become a priority.
- Push notifications become important enough to justify native/store overhead.
- The project has enough real users to justify the annual Apple cost.

## What not to do

- Do not rewrite to React Native just to publish v1.
- Do not build a mandatory backend before the local-first PWA feels excellent.
- Do not promise lifetime account persistence before sync is implemented and tested.
- Do not store derived analytics as authoritative cloud data.
- Do not add subscription/payment infrastructure.
- Do not add exercise videos; they remain out of scope.
- Do not upload progress photos until storage/privacy costs are designed.

## Claude/Codex next steps

Continue in this order:

1. Finish the remaining P4 local-first parity work in the order captured by the private market research (`docs/private/`): deeper equipment inventory, structured programs, and any final workout/report polish.
2. Harden PWA launch: install prompts, backup/restore, offline testing, app metadata, privacy copy, and public self-host instructions.
3. Use the complete JSON backup/restore format as the seed contract for future sync.
4. Design account sync against `Data-Model.md` before coding it.
5. Choose the first sync backend only after the JSON backup shape survives real-device testing.
6. Ship the iOS App Store app via Capacitor (`docs/NATIVE_IOS.md`, decided 2026-10-02); keep Google Play as later platform work.

## Cost facts to re-check before launch

These were used for the 2026-06-27 direction and should be re-checked before spending money or writing public pricing copy:

- Cloudflare Pages free static hosting: https://developers.cloudflare.com/pages/platform/limits/
- GitHub Pages static hosting: https://docs.github.com/en/pages/getting-started-with-github-pages/what-is-github-pages
- Apple Developer Program: https://developer.apple.com/programs/
- Google Play Console developer registration: https://support.google.com/googleplay/android-developer/answer/6112435
- Firebase pricing: https://firebase.google.com/pricing
- Supabase pricing: https://supabase.com/pricing
