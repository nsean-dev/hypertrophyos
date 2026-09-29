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
- Exercise photos are bundled as same-origin static assets from the pinned
  free-exercise-db Unlicense source and are included in the production service
  worker's offline shell. The browser may also create derived runtime-cache
  copies when you explicitly prepare photos from Exercise Detail or Library;
  those copies are not included in backups. A legacy exercise-photo cache
  migration may use the pinned jsDelivr free-exercise-db path, but the normal
  current catalog uses same-origin files and does not require a third-party photo
  request.
- There is no built-in analytics, advertising, social feed, or workout-data
  upload in the local-first app.
- A same-origin notice is accessible before onboarding and in Settings at
  `/privacy.html`. Settings offers a confirmed erase action for the current
  and legacy user databases and rest-timer record. It does not remove downloaded
  backups, other devices' data, host logs, or public cached assets.

If you self-host the app, your hosting provider may receive ordinary HTTP
metadata such as the request IP address and user agent. Configure retention and
security policies for the host you choose. This is a product disclosure, not
legal advice; review it for the jurisdiction and deployment where you publish.
The public hosting operator's identity, contact, retention details, and
jurisdiction-specific policy remain to be supplied before public launch.
