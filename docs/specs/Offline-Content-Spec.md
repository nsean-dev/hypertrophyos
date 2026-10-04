# Offline Content Specification

**Status:** P4 implementation slice. The complete upstream exercise-photo
catalog remains checked in for local development review, but is **withheld from
public builds** while redistribution rights are unverified. Public builds
render placeholders, omit the photo files and precache list, and disable photo
requests. Legacy runtime-cache cleanup remains available.

## Historical offline policy, suspended for public builds (2026-09-27)

The product owner chose to **attempt precaching the full exercise-photo catalog
(~99 MB) during install, after the core shell**, rather than caching photos only
when an exercise is first viewed. Most gyms have poor or no Wi-Fi, so even
photos the lifter has never opened are attempted up front. The one-time
download cost is accepted to maximize offline coverage, while network failures
and browser quota still prevent a guarantee that every photo is available.

The full-catalog preference remains recorded, but the 2026-09-29 image-rights
decision takes precedence for public builds. Do not restore photo distribution
or switch to on-demand photo caching without a new rights-cleared decision.
An on-demand version was drafted on
2026-09-26 and reverted before it landed; the draft is preserved outside git in
`.agents/backups/other-agent-wip-2026-09-27/`. The shell stays atomic and photos stay
best-effort (below), so a failed photo never costs offline launch.

## Purpose

The local-first app should keep the exercise catalog usable after installation
without a network. Bundled exercise imagery is deployable content; optional
CacheStorage entries are only a browser performance/legacy-CDN cache, not a new
source record. The logged set remains the source of truth and no Dexie, backup,
or sync schema changes are required.

## Selected-photo contract (local development only while rights are unresolved)

- Exercise Detail may expose `Save photos offline` for exercises with one or
  more normalized static image paths as an optional runtime warm-up control.
- The control resolves those paths through the same-origin `imageUrl` helper,
  removes duplicates, and saves the resulting URLs in the existing runtime
  `CacheStorage` cache when the browser supports it.
- Saving is user-triggered, idempotent, and reports complete, partial, or
  unavailable results. A failed request never becomes a successful cache entry.
- Saving is single-flight for the currently displayed exercise: acquire a
  synchronous in-flight guard before calling CacheStorage so rapid duplicate
  events do not start redundant fetch/write work. If the exercise changes or
  the detail screen unmounts while a request is pending, its eventual result
  must not change the current status or surface a stale error.
- Project-authored text-only exercises have no photo control. No arbitrary user
  URL is accepted by this surface.
- The cache is evictable browser state. It is not included in JSON/CSV backup,
  is not a progress or usage record, and is not treated as durable content
  storage.

## Bounded Library-preparation contract (local development only while rights are unresolved)

- Library exposes `Save filtered photos offline` for the first 50 matching
  normalized exercises in the current deterministic result order.
- The batch includes only bundled exercises with normalized static image paths;
  custom and text-only exercises are skipped. Resolved image URLs are
  deduplicated before the existing runtime cache helper is called.
- Preparation is explicitly user-triggered, idempotent, and reports complete,
  partial, unavailable, or failed results using the same CacheStorage contract
  as Exercise Detail. It does not prefetch on scroll or run in the background.
- The 50-exercise cap remains an optional runtime warm-up boundary for a library
  visit; it is not required for the bundled catalog to work offline.

## Cache-management contract

- Settings exposes `Clear saved exercise photos` as a user-triggered action for
  optional derived runtime-cache copies.
- Clearing requires confirmation and deletes only cached requests on the known
  bundled exercise-image path or legacy free-exercise-db jsDelivr path. The
  production shell cache and unrelated runtime entries remain available.
- The action reports how many exercise-photo entries were removed or explains
  when CacheStorage is unavailable. It does not touch Dexie data, JSON/CSV
  backups, logged sets, or other local source records.

## Full bundled-catalog contract

- The 1,746 upstream photos were removed from the repository (2026-10-03,
  unverified copyright). `EXERCISE_PHOTOS_AVAILABLE` is false in every build;
  reviewed AI-generated replacements land under `app/public/exercise-images/`
  per `../EXERCISE_IMAGES.md`. The two HypertrophyOS-authored text-only rows remain
  image-free and continue to use the local placeholder.
- Public builds omit all inherited photo files and the worker's photo precache
  list, render placeholders, and disable photo-preparation requests. The
  deploy-artifact check rejects any emitted exercise image. These safeguards
  remain until permission or rights-cleared replacements are documented.
- In local development, `imageUrl` resolves normalized source paths to
  same-origin `/exercise-images/...` assets. The source JSON copies remain
  unchanged. The public app does not render these URLs or prepare the photos.
- The production Vite build emits **no** inherited exercise-photo files and
  injects an empty photo list into the service worker. The public-build check
  rejects any emitted exercise image and verifies photo handling is disabled.

## Service-worker behavior

The production service worker caches the built application assets as its
launch-critical, build-specific shell. Its generated photo list is empty, so
installation makes no exercise-photo requests. It refuses same-origin inherited
photo paths and the legacy exercise-photo CDN path, including requests from an
older still-open tab after worker activation. The build identifier is derived
from emitted app/offline-content bytes and changes when those bytes change.
JavaScript, stylesheet, and other generated asset requests use the current
worker's shell cache first, so a waiting worker cannot overwrite the shell used
by the active worker. The source worker retains the previous bounded
best-effort photo-caching implementation for local testing, but the public
build's empty list never enters that loop.

When a later deployment installs a waiting service worker, the app reports the
pending update in Settings. Applying the update is user-triggered: the app sends
`SKIP_WAITING` to the waiting worker and reloads only after `controllerchange`,
so an installed PWA does not remain on an obsolete shell indefinitely. If the
message fails, the app removes its change listener. If control does not change
within 30 seconds, the UI releases its progress state and rechecks whether a
worker is still waiting so the update action can be retried; one listener stays
armed for a late `controllerchange` from the user-requested activation. A retry
replaces that listener rather than stacking reload callbacks. This matters
because activation retires the old build-specific shell cache even when the
old page has not reloaded yet. If the user has entered an active workout by the
time control changes, the app clears the stale update prompt and defers reload
until that workout route is left. Each active worker serves same-origin
navigations from its own build-specific cached root before attempting the
network; this keeps the active app shell in use even
when a newer deployment is already reachable. It also reads generated assets
from its own shell cache until activation. If the root shell is missing or
CacheStorage is unavailable, the worker may fall back to the network; an offline
request returns the explicit 503 response. Activation removes only older
HypertrophyOS shell caches, then claims clients. The stable runtime cache and all
IndexedDB data, backups, and logged sets remain intact. No automatic reload or
background data mutation is allowed; browsers without service-worker support
simply do not show the update control.

## Product boundary

The local development build retains the inherited photo catalog for review.
The public build omits it pending rights review; the original source's
[image warning](https://github.com/wrkout/exercises.json/blob/master/CONTRIBUTING.md#exercise-images)
does not support a public-domain claim for those photos. The app shell and
text-based workouts remain available without images. Real-device install,
update, quota, and eviction testing remains separate launch work.
