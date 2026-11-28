# Privacy and data handling

HypertrophyOS is currently a local-first browser application.

- No account or required cloud service is used.
- All app-owned user records, including workouts and sets, settings, plans,
  programs and templates, gym profiles and equipment, exercise feedback,
  custom exercises, body metrics, and progress photos, are stored in this
  browser's IndexedDB database.
- The active rest-timer deadline, duration, and workout ID are stored in this
  site's localStorage.
- The app may ask the browser for durable-storage protection. Browsers can deny
  that request or omit the API, so it is advisory rather than a guarantee.
- Exported CSV and JSON backup files are created only when you request a
  download. A full JSON backup includes the local records listed in Settings,
  including progress photos.
- Clearing browser data, changing the site origin, or losing the device can
  remove local data. Export a full JSON backup before doing so.
- The app includes no exercise photos and requests none from any host. Older installed builds
  may have saved derived photo copies in browser caches; those copies are not
  included in backups and can be cleared from Settings.
- There is no built-in analytics, advertising, social feed, or workout-data
  upload in the local-first app.
- A same-origin notice is accessible before onboarding and in Settings at
  `/privacy.html`. Settings offers a confirmed erase action for the current
  and legacy user databases and rest-timer record. It does not remove downloaded
  backups, other devices' data, host logs, or public cached assets.

## iPhone app (Capacitor)

The App Store build runs the same app inside a native iOS shell (`docs/NATIVE_IOS.md`):

- Records live in the app's on-device storage, not a browser profile. "Erase local data" works the
  same way; deleting the app also deletes its data.
- No host receives requests for your data: the app's assets are bundled, and it makes no network
  calls for workout data, analytics, or advertising.
- Rest-timer alerts are scheduled locally with iOS; they are not push notifications.
- Exports and backups open the iOS share sheet, so you choose where each file goes.
- The progress-photo system picker can offer "Take Photo". Choosing it asks for camera permission;
  saved progress photos stay in the app's on-device storage. Choosing an existing photo uses the
  system picker without granting the app access to your whole photo library.
- **Apple Health (optional, off by default).** If you turn on "Save workouts to Apple Health" in
  Settings and allow it in the iOS prompt, each finished workout is written to Apple Health on your
  iPhone as strength training, with its start and end time and estimated active calories. The app
  only writes; it never reads your Health data. Health data is not sent to the project, used for
  advertising, or shared with anyone; Apple Health manages it under your Health settings (including
  any iCloud sync you have chosen). Turning the setting off stops new writes; workouts already in
  Health stay there until you delete them in the Health app. The setting is not included in backups.
- The app's privacy manifest (`app/ios/App/App/PrivacyInfo.xcprivacy`) declares no tracking and no
  collected data.

HypertrophyOS is not a medical device and does not provide medical advice.
Recovery estimates and workout prescriptions are general training heuristics.

## Operator, hosting, and contact (effective 2026-10-07)

- **Operator:** the HypertrophyOS project (a free, open-source project; no company).
- **Web hosting:** public web hosting is not enabled yet. The current local/Tailscale preview is
  for owner testing, not a public service. Before public web launch, this notice will identify the
  selected host and the technical request metadata it may collect. The app sends no workout records
  to the project.
- **iPhone app:** distributed by Apple's App Store under Apple's privacy policy.
- **What the project collects:** nothing. There is no account or server receiving user data.
- **Children:** the app collects no personal information, so it does not knowingly
  collect information from children.
- **Contact:** open an issue on the project's public GitHub repository. Issues are public;
  do not include personal or health details.
- **Changes:** updates are included at `/privacy.html` with a new effective date. Before public web
  or App Store launch, the current notice will also be published at a public policy URL.

If you self-host the app, your hosting provider may receive ordinary HTTP
metadata such as the request IP address and user agent; you become the operator
and should replace this section with your own details. This is a product
disclosure, not legal advice.
