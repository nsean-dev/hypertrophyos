# App Store Listing (draft)

Draft copy and answers for App Store Connect, ready for when the Apple Developer account exists.
See `docs/NATIVE_IOS.md` for the build path. Character limits are Apple's.

## Identity

| Field | Value |
|---|---|
| Name (30) | HypertrophyOS |
| Subtitle (30) | Smart workouts that work offline |
| Bundle ID | `com.hypertrophyos.app` (placeholder; set before the first upload) |
| Primary category | Health & Fitness |
| Secondary category | Sports |
| Price | Free, no in-app purchases |
| Age rating | 4+ (no objectionable content; general fitness information) |

## Promotional text (170)

Plan, log, and progress your lifting without an account or a signal. Everything stays on your
iPhone, even in a basement gym with no Wi-Fi.

## Description (4000)

HypertrophyOS builds your strength workouts, logs every set, and adapts as you train, entirely
on your iPhone. No account, no subscription, no internet needed at the gym.

SMART WORKOUTS
• Generates a session from your goal, schedule, equipment, and which muscles are recovered
• Pick specific muscles when you want to choose the focus
• Common, proven lifts first: bench press, squats, rows, curls
• Every choice is explained: tap "Why this exercise?"

FAST LOGGING
• One tap logs the prescribed reps and weight; change anything you did differently
• Warm-up ramps, plate math for your bar and plates, pounds or kilograms
• Rest timer with an alert even when your phone is locked, plus a haptic tap

PROGRESS THAT ADAPTS
• Adds reps, then weight, when you hit your targets, and explains why
• Muscle recovery map, weekly set targets per muscle, strength scores, and personal records

YOUR DATA STAYS YOURS
• Everything is stored on this device; nothing is uploaded
• Export a full backup or a CSV of your sets at any time

HypertrophyOS provides general training information, not medical advice.

## Keywords (100, comma-separated, no spaces needed)

workout,gym,log,lifting,strength,hypertrophy,tracker,offline,planner,sets,reps,progressive overload

## App Privacy ("nutrition label")

- **Data collection:** *Data Not Collected.* The app has no account, analytics, advertising, or
  crash-reporting SDKs and sends no user data off the device. Workouts, body metrics, and progress
  photos stay in the app's local storage; backups are files the user exports themselves.
- **Tracking:** No.
- **HealthKit:** optional, write-only (workouts and active energy), off until the user turns it on
  in Settings. Health data stays on the device under Apple Health; nothing is collected by the
  developer, so the label remains Data Not Collected. Review note: turn it on in Settings, finish a
  workout, and the workout appears in the Health app.
- **Privacy policy URL:** required by Apple even when no data is collected. The project operator
  and contact details are documented in `docs/PRIVACY.md`; publish `privacy.html` at a public URL
  before App Store submission. Hosting the policy publicly remains a release step in
  `docs/NATIVE_IOS.md`.

## Review notes for Apple

- No login is required; all features work offline.
- Native features: OS-scheduled rest-complete notifications (`@capacitor/local-notifications`),
  haptics, a Lock Screen / Dynamic Island rest countdown (Live Activity), optional write-only Apple
  Health workouts (HealthKit), and local storage. Notification permission is requested only from the rest timer's
  "Enable alerts" control.
- Exercise demonstration photos are intentionally not included (rights review pending); exercises
  show written instructions.

## Screenshots (to capture)

Required: 6.9" iPhone (1320×2868) and 6.5" (1284×2778), 3–10 each, from the simulator build:
1. Train home with Generate workout
2. Active workout with plates, warm-ups, and rest timer
3. "Why this exercise?" explanation and progression reason
4. Body: recovery map
5. Weekly targets
6. Post-workout report
