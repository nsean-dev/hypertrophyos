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
- The checked-in exercise photos are available only from the local development
  server while their redistribution rights are reviewed. Public builds omit
  them and do not request them from a third-party host. Older installed builds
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

If you self-host the app, your hosting provider may receive ordinary HTTP
metadata such as the request IP address and user agent. Configure retention and
security policies for the host you choose. This is a product disclosure, not
legal advice; review it for the jurisdiction and deployment where you publish.
The public hosting operator's identity, contact, retention details, and
jurisdiction-specific policy remain to be supplied before public launch.
