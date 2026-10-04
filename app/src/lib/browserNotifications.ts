export type BrowserNotificationPermission = NotificationPermission | 'unsupported'

function notificationApi(): typeof Notification | null {
  return typeof Notification === 'undefined' ? null : Notification
}

export function getBrowserNotificationPermission(): BrowserNotificationPermission {
  return notificationApi()?.permission ?? 'unsupported'
}

/** Request permission only from an explicit user action; browsers own the persisted decision. */
export async function requestBrowserNotificationPermission(): Promise<BrowserNotificationPermission> {
  const api = notificationApi()
  if (!api) return 'unsupported'
  if (api.permission !== 'default') return api.permission
  try {
    return await api.requestPermission()
  } catch {
    return api.permission
  }
}

/** Show a best-effort local alert without turning browser permission into app-owned state. */
export async function showBrowserNotification(
  title: string,
  options?: NotificationOptions,
): Promise<boolean> {
  const api = notificationApi()
  if (!api || api.permission !== 'granted') return false

  try {
    const registration =
      typeof navigator !== 'undefined' && 'serviceWorker' in navigator
        ? await navigator.serviceWorker.getRegistration()
        : undefined
    if (registration?.showNotification) {
      await registration.showNotification(title, options)
      return true
    }
  } catch {
    // Fall back to the page-owned notification when the service worker is unavailable.
  }

  try {
    new api(title, options)
    return true
  } catch {
    return false
  }
}
