# Offline Content Specification

**Status:** P4 implementation slice; the complete upstream exercise-photo
catalog is bundled and production-emitted. Service-worker install/update caches
only the launch-critical app shell; it never waits for exercise-photo downloads.
Photos enter the optional runtime cache on successful online views or through
user-triggered preparation in Exercise Detail and Library.

## Purpose

The local-first app should keep the exercise catalog usable after installation
without a network. Bundled exercise imagery is deployable content; optional
CacheStorage entries are only a browser performance/legacy-CDN cache, not a new
source record. The logged set remains the source of truth and no Dexie, backup,
or sync schema changes are required.

## Selected-photo contract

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

## Bounded Library-preparation contract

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

- Every upstream exercise row with static images (873 rows × 2 positions =
  1,746 images) is checked into `app/public/exercise-images/` from pinned
  Unlicense source commit `b0eed061e1c832b3ed815fbaa4b45b3cdc14df49`. The two HypertrophyOS-authored text-only rows remain
  image-free and continue to use the local placeholder.
- `imageUrl` resolves normalized source paths to same-origin
  `/exercise-images/...` assets. The source JSON copies remain unchanged and no
  runtime exercise-photo request depends on the CDN.
- The production Vite build emits the complete asset tree; the public-build
  check derives all 1,746 expected image paths from the source dataset and
  verifies each file exists. The service worker does not embed the image list
  or request photos during install/update.
- A successful PWA install guarantees the launch-critical shell, not that every
  image is cached. Successful online views may be retained in the runtime cache;
  users can also explicitly prepare selected exercises or the first 50 filtered
  library results before going offline. Browser storage can evict these copies.
- The public-build check verifies the full 1,746-image asset count so an
  incomplete deployment cannot silently ship. It checks emitted assets, not
  runtime CacheStorage quota or device-side caching success.

## Service-worker behavior

The production service worker atomically caches the built application assets
as its launch-critical, build-specific shell. Install/update waits only for that
small shell, so first launch is not held up by downloading the roughly 99 MB
exercise-photo catalog on a phone or cellular connection. Exercise images are
served on demand and successful responses may be retained in the stable runtime
cache; explicit Exercise Detail/Library preparation remains available before a
planned offline session. Photos are optional reference content, not a
prerequisite for starting, logging, or finishing workouts offline. The build
identifier is derived during production build and changes when emitted app or
offline-content bytes change; it is never a wall-clock value. Generated
application assets use the current worker's shell cache first, so a waiting
worker cannot overwrite the shell used by the active worker. Legacy CDN image
requests remain outside the normal
`imageUrl` contract and use the stable runtime cache only when explicitly
requested.

If an image is not in the runtime cache, `cacheFirst` fetches it on the first
successful online view and attempts to store it there. Exercise Detail and
Library also offer explicit photo-preparation controls. A successful
installation therefore does not prove that any particular photo is available
offline; browser quota, network conditions, and device validation remain
relevant.

When a later deployment installs a waiting service worker, the app reports the
pending update in Settings. Applying the update is user-triggered: the app sends
`SKIP_WAITING` to the waiting worker and reloads only after `controllerchange`,
so an installed PWA does not remain on an obsolete shell indefinitely. Each
active worker serves same-origin navigations from its own build-specific cached
root before attempting the network; this keeps the active app shell in use even
when a newer deployment is already reachable. It also reads generated assets
from its own shell cache until activation. If the root shell is missing or
CacheStorage is unavailable, the worker may fall back to the network; an offline
request returns the explicit 503 response. Activation removes only older
HypertrophyOS shell caches, then claims clients. The stable runtime cache and all
IndexedDB data, backups, and logged sets remain intact. No automatic reload or
background data mutation is allowed; browsers without service-worker support
simply do not show the update control.

## Product boundary

This slice bundles the complete 875-exercise upstream photo library while
keeping authored text-only entries honest. It deliberately does not bulk-cache
the catalog during install/update: the app shell and workout logging must be
ready without a large photo download. Photo caching is on-demand or
user-triggered. Licensing remains bounded to the existing Unlicense source
attribution; broader real-device install, latency, quota, update, and eviction
testing remains separate launch work.
