# Local Storage Visibility - Specification

*P4 PWA launch contract for making browser storage limits visible without treating browser
quota as a source record or a durability guarantee.*

## Purpose

HypertrophyOS stores user-owned source records in the current browser origin. The browser can
evict best-effort storage or impose a quota, so Settings should expose the browser's advisory
origin-wide usage estimate alongside the existing persistence-protection status.

## Storage estimate contract

- Read `navigator.storage.estimate()` only when the browser exposes it; the action is read-only and
  never requests permission.
- Accept finite non-negative `usage` bytes and a finite positive `quota` bytes. Report usage,
  quota, and a rounded percentage capped at 100%.
- Show a warning at or above `80%` usage that free space is getting low. The estimate includes all
  origin storage (for example IndexedDB, the app shell, and browser caches), so copy must not imply
  that it measures only workouts or only the optional exercise-photo cache.
- Settings offers a user-triggered refresh. `checking`, unsupported, and browser-error states are
  explicit and non-fatal; the app remains usable and JSON backup remains the recovery contract.
- The estimate is transient UI state only. It is not written to Dexie, JSON/CSV backup, service
  worker state, or any derived workout record. Clearing optional exercise-photo cache remains a
  separate confirmed action.

## Non-goals

This storage-estimate contract does not promise a fixed quota, prevent browser eviction, or delete
user source data. The separately confirmed erasure flow is specified in `Local-Data-Controls-Spec.md`.
Real-device install, quota, update, and eviction QA remains a deployment validation task.
