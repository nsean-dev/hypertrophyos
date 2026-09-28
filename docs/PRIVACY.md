# Privacy and data handling

HypertrophyOS is currently a local-first browser application.

- No account or required cloud service is used.
- Workouts, sets, settings, plans, programs, body metrics, and progress photos
  are stored in this browser's IndexedDB database.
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

HypertrophyOS is not a medical device and does not provide medical advice.
Recovery estimates and workout prescriptions are general training heuristics.

If you self-host the app, your hosting provider may receive ordinary HTTP
metadata such as the request IP address and user agent. Configure retention and
security policies for the host you choose. This is a product disclosure, not
legal advice; review it for the jurisdiction and deployment where you publish.
