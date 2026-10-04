import { Capacitor } from '@capacitor/core'
export const SERVICE_WORKER_UPDATE_EVENT = 'hypertrophyos:service-worker-update-ready'
const ACTIVATION_TIMEOUT_MS = 30_000
let pendingActivationWatch: { cancel: () => void } | undefined

function serviceWorkerAvailable(): boolean {
  // The native iOS app bundles every asset, and WKWebView does not run service workers for the
  // capacitor:// scheme, so offline caching is the web build's job only.
  if (Capacitor.isNativePlatform()) return false
  return typeof navigator !== 'undefined' && 'serviceWorker' in navigator
}

function announceUpdate(registration: ServiceWorkerRegistration): void {
  if (registration.waiting && navigator.serviceWorker.controller) {
    window.dispatchEvent(new Event(SERVICE_WORKER_UPDATE_EVENT))
  }
}

function watchRegistration(registration: ServiceWorkerRegistration): void {
  announceUpdate(registration)
  registration.addEventListener('updatefound', () => {
    const installing = registration.installing
    if (!installing) return
    installing.addEventListener('statechange', () => {
      if (installing.state === 'installed') announceUpdate(registration)
    })
  })
}

/** Register the production worker and announce later versions that are waiting to activate. */
export function registerServiceWorker(onError: (error: unknown) => void): void {
  if (!serviceWorkerAvailable()) return
  window.addEventListener('load', () => {
    void navigator.serviceWorker
      .register('/sw.js')
      .then(watchRegistration)
      .catch(onError)
  })
}

/** Check for a worker that is waiting behind the currently controlling worker. */
export async function hasPendingServiceWorkerUpdate(): Promise<boolean> {
  if (!serviceWorkerAvailable() || !navigator.serviceWorker.controller) return false
  try {
    const registration = await navigator.serviceWorker.getRegistration('/sw.js')
    return registration?.waiting != null
  } catch {
    return false
  }
}

/** Ask the waiting worker to activate; keep one late-change listener after UI timeout. */
export async function applyPendingServiceWorkerUpdate(
  onControllerChange: () => void,
): Promise<boolean> {
  if (!serviceWorkerAvailable()) return false
  try {
    const workerContainer = navigator.serviceWorker
    const registration = await workerContainer.getRegistration('/sw.js')
    const waiting = registration?.waiting
    if (!waiting) return false
    return await new Promise<boolean>((resolve) => {
      let settled = false
      let listenerAdded = false
      let timeout: ReturnType<typeof setTimeout> | undefined
      const settle = (applied: boolean) => {
        if (settled) return
        settled = true
        if (timeout !== undefined) clearTimeout(timeout)
        resolve(applied)
      }
      const clearListener = () => {
        if (listenerAdded) {
          workerContainer.removeEventListener('controllerchange', onChange)
          listenerAdded = false
        }
        if (pendingActivationWatch?.cancel === cancel) pendingActivationWatch = undefined
      }
      const onChange = () => {
        clearListener()
        settle(true)
        onControllerChange()
      }
      const cancel = () => {
        clearListener()
        settle(false)
      }

      try {
        pendingActivationWatch?.cancel()
        workerContainer.addEventListener('controllerchange', onChange, { once: true })
        listenerAdded = true
        pendingActivationWatch = { cancel }
        timeout = setTimeout(() => settle(false), ACTIVATION_TIMEOUT_MS)
        waiting.postMessage({ type: 'SKIP_WAITING' })
      } catch {
        cancel()
      }
    })
  } catch {
    return false
  }
}
