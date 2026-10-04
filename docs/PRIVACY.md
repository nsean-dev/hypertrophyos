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
- The app's privacy manifest (`app/ios/App/App/PrivacyInfo.xcprivacy`) declares no tracking and no
  collected data.

HypertrophyOS is not a medical device and does not provide medical advice.
Recovery estimates and workout prescriptions are general training heuristics.

## Operator, hosting, and contact (effective 2026-10-04)

- **Operator:** the HypertrophyOS project (a free, open-source project; no company).
- **Web hosting:** GitHub Pages serves the static files. GitHub may record request
  metadata (IP address, user agent, requested paths) to deliver and protect the site,
  under the [GitHub General Privacy Statement](https://docs.github.com/en/site-policy/privacy-policies/github-general-privacy-statement).
  The project does not receive, view, or retain those logs and runs no analytics or cookies.
- **iPhone app:** distributed by Apple's App Store under Apple's privacy policy.
- **What the project collects:** nothing. There is no account or server receiving user data.
- **Children:** the app collects no personal information, so it does not knowingly
  collect information from children.
- **Contact:** open an issue on the project's public GitHub repository. Issues are public;
  do not include personal or health details.
- **Changes:** updates are published at `/privacy.html` with a new effective date.

If you self-host the app, your hosting provider may receive ordinary HTTP
metadata such as the request IP address and user agent; you become the operator
and should replace this section with your own details. This is a product
disclosure, not legal advice.
