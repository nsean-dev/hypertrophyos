/*
 * Rest-timer durability across page termination.
 *
 * The countdown itself is already deadline-based (`Date.now() + n * 1000`), so it survives tab
 * throttling and backgrounding *while the page is alive*. What it does not survive is TERMINATION:
 * an installed iOS PWA is routinely killed while backgrounded, and the deadline lived only in a
 * React ref. Locking the phone mid-rest therefore lost the rest period outright - on relaunch the
 * timer was simply gone, with no indication it had ever run.
 *
 * This module persists just enough to answer, on relaunch, "was a rest period in flight, and is it
 * still running or did it finish while I was away?".
 *
 * WHAT THIS DELIBERATELY DOES NOT DO: deliver a notification while the app is terminated. That is
 * not achievable for this app. The two mechanisms that could are `showTrigger`
 * (Notification Triggers), which Safari does not implement, and Web Push, which needs a server and
 * VAPID keys - and HypertrophyOS is local-first with no backend by design. Restoring state on
 * relaunch is the honest ceiling; see `Rest-Timer-Durability.md`.
 */

export const REST_TIMER_STORAGE_KEY = 'hos.restTimer.v1'

/**
 * A finished rest period older than this is not worth reporting - the user has moved on, and
 * "rest finished 3 hours ago" is noise, not information.
 */
export const MAX_ELAPSED_REPORT_SECONDS = 30 * 60

export interface RestTimerRecord {
  /** Epoch ms when the rest period ends. */
  deadlineMs: number
  /** The full rest length, so a restored timer can render its progress correctly. */
  totalSeconds: number
  /** Restore bound after a deliberate time adjustment; legacy records use totalSeconds. */
  maxRemainingSeconds?: number
  /** Scopes the record so a stale rest period cannot resurrect inside a different workout. */
  workoutId: string
}

export type RestTimerRestore =
  | { status: 'running'; remainingSeconds: number; totalSeconds: number }
  | { status: 'elapsed'; agoSeconds: number; totalSeconds: number }

function isRecord(value: unknown): value is RestTimerRecord {
  if (typeof value !== 'object' || value === null) return false
  const r = value as Record<string, unknown>
  return (
    typeof r.deadlineMs === 'number' &&
    Number.isFinite(r.deadlineMs) &&
    typeof r.totalSeconds === 'number' &&
    Number.isFinite(r.totalSeconds) &&
    r.totalSeconds > 0 &&
    (r.maxRemainingSeconds === undefined || (
      typeof r.maxRemainingSeconds === 'number' &&
      Number.isFinite(r.maxRemainingSeconds) &&
      r.maxRemainingSeconds >= r.totalSeconds
    )) &&
    typeof r.workoutId === 'string' &&
    r.workoutId.length > 0
  )
}

/**
 * Decide what a persisted record means right now. Pure so it can be tested without a DOM, a clock,
 * or storage.
 *
 * Returns null when there is nothing worth showing: no record, a record from another workout, a
 * malformed record, or a rest period that finished so long ago it is no longer news.
 */
export function interpretRestTimerRecord(
  record: unknown,
  workoutId: string,
  nowMs: number,
): RestTimerRestore | null {
  if (!isRecord(record)) return null
  if (record.workoutId !== workoutId) return null

  const remainingMs = record.deadlineMs - nowMs
  if (remainingMs > 0) {
    /*
     * Guard against a deadline further out than the deliberately requested rest, which means the device
     * clock moved backwards (travel, DST, manual change) since the record was written. Trusting it
     * would strand the user on a countdown that never ends, so clamp to the saved bound.
     */
    const remainingSeconds = Math.min(
      Math.ceil(remainingMs / 1000), record.maxRemainingSeconds ?? record.totalSeconds,
    )
    return { status: 'running', remainingSeconds, totalSeconds: record.totalSeconds }
  }

  const agoSeconds = Math.floor(-remainingMs / 1000)
  if (agoSeconds > MAX_ELAPSED_REPORT_SECONDS) return null
  return { status: 'elapsed', agoSeconds, totalSeconds: record.totalSeconds }
}

/** Storage seam so tests never touch a real Storage and Safari private mode cannot throw. */
export interface RestTimerStorage {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
  removeItem(key: string): void
}

function defaultStorage(): RestTimerStorage | null {
  try {
    if (typeof localStorage === 'undefined') return null
    return localStorage
  } catch {
    // Safari in private mode throws on access rather than returning null.
    return null
  }
}

export function saveRestTimer(record: RestTimerRecord, storage = defaultStorage()): void {
  if (!storage) return
  try {
    storage.setItem(REST_TIMER_STORAGE_KEY, JSON.stringify(record))
  } catch {
    // A full or unavailable quota must never break the timer the user is actually looking at.
  }
}

export function clearRestTimer(storage = defaultStorage()): void {
  if (!storage) return
  try {
    storage.removeItem(REST_TIMER_STORAGE_KEY)
  } catch {
    /* see saveRestTimer */
  }
}

/** Clear the persisted rest period only if it belongs to `workoutId` (another workout's is kept). */
export function clearRestTimerForWorkout(workoutId: string, storage = defaultStorage()): boolean {
  if (!storage) return false
  try {
    const raw = storage.getItem(REST_TIMER_STORAGE_KEY)
    if (!raw) return false
    const parsed: unknown = JSON.parse(raw)
    if (!isRecord(parsed) || parsed.workoutId !== workoutId) return false
  } catch {
    return false
  }
  clearRestTimer(storage)
  return true
}

export function loadRestTimer(
  workoutId: string,
  nowMs: number,
  storage = defaultStorage(),
): RestTimerRestore | null {
  if (!storage) return null
  let raw: string | null
  try {
    raw = storage.getItem(REST_TIMER_STORAGE_KEY)
  } catch {
    return null
  }
  if (!raw) return null
  let parsed: unknown
  try {
    parsed = JSON.parse(raw)
  } catch {
    // Corrupt entry: drop it rather than letting it fail every launch from here on.
    clearRestTimer(storage)
    return null
  }
  /*
   * A partially written record parses as JSON but can never become valid, so it is dropped for the
   * same reason corrupt text is: otherwise it sits in storage being re-parsed on every launch
   * forever.
   *
   * This checks the SHAPE only. `interpretRestTimerRecord` also returns null for a well-formed
   * record belonging to a different workout, and that one must be KEPT - the lifter may still go
   * back to that workout and expect its rest period to be there.
   */
  if (!isRecord(parsed)) {
    clearRestTimer(storage)
    return null
  }
  return interpretRestTimerRecord(parsed, workoutId, nowMs)
}
