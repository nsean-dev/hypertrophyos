// Native (iOS app) rest-complete alerts.
//
// In the browser, a rest alert can only be shown while the page is alive, so a locked phone or a
// suspended PWA misses it. In the Capacitor iOS app the alert is scheduled with the OS for the
// timer's deadline instead, so it fires even when the app is closed. Every place the rest timer
// persists or clears its deadline calls these, which keeps the one pending alert in step with
// start, adjust, pause, resume, skip, and completion. All calls are best-effort: an alert failure
// must never break the timer the lifter is looking at.
import { isNativeApp } from './platform'
import { LocalNotifications } from '@capacitor/local-notifications'
import type { BrowserNotificationPermission } from './browserNotifications'

/** One rest period at a time, so one fixed notification id is replaced or cancelled. */
export const REST_ALERT_NOTIFICATION_ID = 41_001

export { isNativeApp }

/** Map the OS permission onto the browser vocabulary the timer UI already speaks. */
export async function getNativeAlertPermission(): Promise<BrowserNotificationPermission> {
  try {
    const { display } = await LocalNotifications.checkPermissions()
    return display === 'granted' ? 'granted' : display === 'denied' ? 'denied' : 'default'
  } catch {
    return 'unsupported'
  }
}

/** Ask only from an explicit user action (the timer's Enable alerts button). */
export async function requestNativeAlertPermission(): Promise<BrowserNotificationPermission> {
  try {
    const { display } = await LocalNotifications.requestPermissions()
    return display === 'granted' ? 'granted' : display === 'denied' ? 'denied' : 'default'
  } catch {
    return 'unsupported'
  }
}

/*
 * Every alert operation runs through one queue; scheduling and cancellation bump a generation. Without
 * this, a schedule (cancel, then schedule) and a Skip's cancel could interleave on the native
 * bridge as cancel, cancel, schedule, so a skipped or paused rest would still alert at its old
 * deadline. A schedule that a later call has superseded drops its schedule step.
 */
let alertQueue: Promise<void> = Promise.resolve()
let alertGeneration = 0
let alertWorkoutId: string | null = null

function enqueue(operation: () => Promise<void>): Promise<void> {
  const run = alertQueue.then(operation).catch(() => {
    // Permission not granted, nothing pending, or OS refusal: the in-app countdown still works.
  })
  alertQueue = run
  return run
}

/** Schedule a rest alert only after permission was granted by an explicit user action. */
export function scheduleNativeRestAlert(deadlineMs: number, workoutId: string | null = null): Promise<void> {
  if (!isNativeApp() || !Number.isFinite(deadlineMs) || deadlineMs <= Date.now()) return Promise.resolve()
  alertWorkoutId = workoutId
  const generation = ++alertGeneration
  return enqueue(async () => {
    if (generation !== alertGeneration) return
    await LocalNotifications.cancel({ notifications: [{ id: REST_ALERT_NOTIFICATION_ID }] })
    if (generation !== alertGeneration) return
    if (await getNativeAlertPermission() !== 'granted') return
    if (generation !== alertGeneration) return
    await LocalNotifications.schedule({
      notifications: [{
        id: REST_ALERT_NOTIFICATION_ID,
        title: 'Rest complete',
        body: 'Your rest period is over. Start your next set when ready.',
        schedule: { at: new Date(deadlineMs), allowWhileIdle: true },
        ...(workoutId === null ? {} : { extra: { workoutId } }),
      }],
    })
  })
}

/** End only this workout's alert, including after relaunch with unavailable timer storage. */
export function cancelNativeRestAlertForWorkout(
  workoutId: string,
  persistedWorkoutMatches = false,
): Promise<void> {
  if (!isNativeApp()) return Promise.resolve()
  if (alertWorkoutId !== null) {
    return alertWorkoutId === workoutId ? cancelNativeRestAlert() : Promise.resolve()
  }
  const generation = alertGeneration
  return enqueue(async () => {
    if (generation !== alertGeneration) return
    const { notifications } = await LocalNotifications.getPending()
    if (generation !== alertGeneration) return
    const alert = notifications.find(notification => notification.id === REST_ALERT_NOTIFICATION_ID)
    if (!alert) return
    const owner = alert.extra?.workoutId
    // Metadata also takes precedence over stale storage after a relaunch. Older app versions
    // omitted this metadata, so their alert can still be identified by a matching timer record.
    if (typeof owner === 'string' ? owner !== workoutId : !persistedWorkoutMatches) return
    alertGeneration++
    await LocalNotifications.cancel({ notifications: [{ id: REST_ALERT_NOTIFICATION_ID }] })
  })
}

export function cancelNativeRestAlert(): Promise<void> {
  if (!isNativeApp()) return Promise.resolve()
  alertWorkoutId = null
  alertGeneration++
  return enqueue(async () => {
    await LocalNotifications.cancel({ notifications: [{ id: REST_ALERT_NOTIFICATION_ID }] })
  })
}
