// Native (iOS app) rest-complete alerts.
//
// In the browser, a rest alert can only be shown while the page is alive, so a locked phone or a
// suspended PWA misses it. In the Capacitor iOS app the alert is scheduled with the OS for the
// timer's deadline instead, so it fires even when the app is closed. Every place the rest timer
// persists or clears its deadline calls these, which keeps the one pending alert in step with
// start, adjust, pause, resume, skip, and completion. All calls are best-effort: an alert failure
// must never break the timer the lifter is looking at.
import { Capacitor } from '@capacitor/core'
import { LocalNotifications } from '@capacitor/local-notifications'
import type { BrowserNotificationPermission } from './browserNotifications'

/** One rest period at a time, so one fixed notification id is replaced or cancelled. */
export const REST_ALERT_NOTIFICATION_ID = 41_001

export function isNativeApp(): boolean {
  return Capacitor.isNativePlatform()
}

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

export async function scheduleNativeRestAlert(deadlineMs: number): Promise<void> {
  if (!isNativeApp() || !Number.isFinite(deadlineMs) || deadlineMs <= Date.now()) return
  try {
    await LocalNotifications.cancel({ notifications: [{ id: REST_ALERT_NOTIFICATION_ID }] })
    await LocalNotifications.schedule({
      notifications: [{
        id: REST_ALERT_NOTIFICATION_ID,
        title: 'Rest complete',
        body: 'Your rest period is over. Start your next set when ready.',
        schedule: { at: new Date(deadlineMs), allowWhileIdle: true },
      }],
    })
  } catch {
    // Permission not granted or OS refusal: the in-app countdown still works.
  }
}

export async function cancelNativeRestAlert(): Promise<void> {
  if (!isNativeApp()) return
  try {
    await LocalNotifications.cancel({ notifications: [{ id: REST_ALERT_NOTIFICATION_ID }] })
  } catch {
    // Nothing pending, or the OS refused; either way there is no alert to clean up.
  }
}
