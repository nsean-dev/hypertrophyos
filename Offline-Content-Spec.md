# Offline Content Specification

**Status:** P4 implementation slice; selected-photo caching, bounded Library
preparation, and explicit exercise-photo cache cleanup are implemented, while
full bundled exercise imagery remains future work.

## Purpose

The local-first app should let a user deliberately prepare the exercise photos
they expect to need away from a network. This is a derived browser cache, not a
new source record: the logged set remains the source of truth and no Dexie,
backup, or sync schema changes are required.

## Selected-photo contract

- Exercise Detail exposes `Save photos offline` only for exercises with one or
  more normalized static image paths.
- The control resolves those paths through the existing pinned `imageUrl`
  helper, removes duplicates, and saves the resulting URLs in the existing
  runtime `CacheStorage` cache.
- Saving is user-triggered, idempotent, and reports complete, partial, or
  unavailable results. A failed CDN request never becomes a successful cache
  entry.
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
- The 50-exercise cap is a storage/network boundary for a library visit, not a
  claim that the complete exercise catalog is packaged for offline use.

## Cache-management contract

- Settings exposes `Clear saved exercise photos` as a user-triggered action for
  the derived runtime cache.
- Clearing requires confirmation and deletes only cached requests on the known
  free-exercise-db jsDelivr exercise-image path. The app shell and unrelated
  runtime entries remain available.
- The action reports how many exercise-photo entries were removed or explains
  when CacheStorage is unavailable. It does not touch Dexie data, JSON/CSV
  backups, logged sets, or other local source records.

## Service-worker behavior

The service worker keeps the existing cache-first behavior for exercise CDN
images and also recognizes explicit page-level prefetch requests for the
pinned free-exercise-db path. Page `fetch()` requests do not carry an image
destination, so the path guard is required for an explicit save to work when a
service worker is active.

Only the known jsDelivr exercise path is eligible. Other cross-origin requests
remain outside the runtime cache policy.

## Product boundary

This slice improves preparation for a selected workout or library visit and
lets users reclaim that derived cache; it does not claim that the complete
875-exercise photo library is bundled. Full offline image packaging, licensing
review for authored entries, and broader real-device eviction testing remain
separate launch work.
