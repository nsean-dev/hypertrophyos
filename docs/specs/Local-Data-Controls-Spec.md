# Local Data Controls — Specification

*P4 contract for factual data disclosure and deliberate same-device erasure. This is a technical
product description, not a jurisdiction-specific legal privacy policy.*

## Disclosure

- Before onboarding is completed and from Settings, users can open a same-origin data-handling
  notice. The notice is a static, readable page included in the public build and offline app shell.
- The Settings links to the data-handling notice and open-source licenses each provide a minimum
  44px touch target on phones.
- Describe the current sources precisely: user records and progress photos in IndexedDB, the
  active rest-timer deadline/workout id in localStorage, and public app/instruction assets in
  browser caches. Public builds omit inherited exercise photos while rights are unverified;
  older installed versions may retain cached copies that Settings can clear. No account,
  built-in analytics or ad SDK, or automatic workout/photo upload exists.
- Explain that CSV/JSON downloads are user-initiated, full JSON backups contain progress photos,
  separately downloaded files remain the user's responsibility, and a chosen host may process
  ordinary HTTP metadata. A public operator must supply its own identity, contact, and host-specific
  legal policy before launch; the app must not invent those details.
- In the native app, dismissing the share sheet is a normal cancellation, not an export error. Keep
  it distinct from success so Settings never implies a backup was saved when no share action finished.
- A browser download click only starts a backup download; it does not prove the file reached disk.
  Settings and the completed-workout report say so. Settings offers a read-only backup-file check:
  users select the saved JSON, the same parser and link validation used by restore run locally, and
  the app reports its date and counts without replacing data. A failed check never claims a usable
  backup. A completed iOS share action also directs users to check the destination file.

## Erasure

- Settings offers a clearly destructive, explicitly confirmed action to erase user-owned training,
  plan, settings, custom-exercise, body-metric, and progress-photo records from the active local
  store. In a browser, identify it as this browser's data; in the iOS app, identify it as the app's
  data on this iPhone. It also clears the local rest-timer state and cancels the native rest alert
  after successful deletion. Export remains available before erasure.
- Await any in-flight one-time legacy migration, clear the rest-timer key, remove the old
  `workout-app` database, then remove the current `hypertrophyos` database. If timer or legacy
  deletion fails, leave the current database
  intact so a later launch cannot silently re-import old data after a nominally successful wipe.
  Deleting the whole current database includes future user tables without a hard-coded table list.
- On success, reload the app into first-run onboarding to clear in-memory custom content. On error,
  do not claim success; advise closing other tabs and retrying in a browser, or restarting the app
  and retrying in iOS. A pending action cannot be submitted twice. A blocked IndexedDB deletion can
  wait without rejecting; after 10 seconds show platform-appropriate guidance, leave the operation
  pending, and never report success until it resolves.
- This action cannot delete exported files, another browser/device's data, or hosting logs. In a
  browser, it cannot clear public service-worker assets; users can separately clear all site data
  for this origin. In iOS, bundled app files remain installed until the app itself is deleted. The
  notice and confirmation must distinguish these platform details.

## Compatibility and verification

- Settings' **Open-source licenses** page loads the generated third-party notices from the same
  origin, and the service worker includes them in the required offline shell so a first visit works
  offline.
- A successful full-backup restore replaces the dataset and ends the previous rest session:
  clear the persisted timer and cancel its native alert, even if the restored workout has the same
  id or no timer record remains. Rejected backups and rolled-back restore transactions preserve
  the existing session. Native cancellation is best-effort and runs after the data commit;
  erasure waits for the queued cancellation before Settings reloads the app.
- No Dexie schema or JSON backup-format change. Existing backups remain restorable after erasure.
- Test all current source tables and the legacy database with real IndexedDB, cancellation and
  failure states in Settings, pre-onboarding notice access, and production/offline inclusion.
- Do not run the action against a real user origin during verification; use isolated test databases
  and a fresh local preview origin.
