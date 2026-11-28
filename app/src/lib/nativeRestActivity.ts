// Native (iOS app) rest countdown on the Lock Screen and in the Dynamic Island (a Live Activity).
//
// The countdown itself is rendered by iOS from the start and end dates, so it keeps ticking while
// the app is suspended or the phone is locked. It mirrors the rest alert: shown or updated whenever
// the rest timer persists a deadline, ended whenever the deadline is cleared or the workout ends.
// Unlike the alert it needs no notification permission (Live Activities have their own switch in
// Settings). Every call is best-effort and resolves even when the native side is missing, so the
// in-app timer never depends on it.
import { registerPlugin } from '@capacitor/core'
import { isNativeApp } from './platform'

export interface RestTimerActivityPlugin {
  isAvailable(): Promise<{ available: boolean }>
  start(options: { startedAt: number; endsAt: number; workoutId: string; detail?: string }): Promise<{ started: boolean }>
  end(options: { workoutId?: string }): Promise<void>
  /** Countdowns currently shown; used by the simulator verification. */
  active(): Promise<{ activities: { workoutId: string; endsAt: number }[] }>
}

/** Implemented in Swift by `RestTimerActivityPlugin` (ios/App/App), registered by MainViewController. */
export const RestTimerActivity = registerPlugin<RestTimerActivityPlugin>('RestTimerActivity')

/*
 * One queue, so a quick start/end/start (log a set, skip, log again) reaches the native side in
 * order; a later call supersedes an earlier start that has not run yet.
 */
let activityQueue: Promise<void> = Promise.resolve()
let activityGeneration = 0

function enqueue(operation: () => Promise<unknown>): Promise<void> {
  const run = activityQueue.then(operation).then(
    () => undefined,
    () => undefined, // Unavailable, turned off, or older iOS: the in-app countdown still works.
  )
  activityQueue = run
  return run
}

/** Show (or update) the rest countdown for this rest period. */
export function showRestActivity(
  startedAtMs: number,
  endsAtMs: number,
  workoutId: string,
  detail = '',
): Promise<void> {
  if (
    !isNativeApp() ||
    !Number.isFinite(startedAtMs) ||
    !Number.isFinite(endsAtMs) ||
    endsAtMs <= startedAtMs ||
    endsAtMs <= Date.now()
  ) return Promise.resolve()
  const generation = ++activityGeneration
  return enqueue(async () => {
    if (generation !== activityGeneration) return
    await RestTimerActivity.start({ startedAt: startedAtMs, endsAt: endsAtMs, workoutId, detail })
  })
}

/** End the rest countdown; with a workout id, only that workout's countdown. */
export function endRestActivity(workoutId?: string): Promise<void> {
  if (!isNativeApp()) return Promise.resolve()
  activityGeneration++
  return enqueue(() => RestTimerActivity.end(workoutId === undefined ? {} : { workoutId }))
}
