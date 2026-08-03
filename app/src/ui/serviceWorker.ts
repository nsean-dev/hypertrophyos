export const SERVICE_WORKER_UPDATE_EVENT = 'hypertrophyos:service-worker-update-ready'

function serviceWorkerAvailable(): boolean {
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

/** Ask the waiting worker to activate, then let the caller reload on controllerchange. */
export async function applyPendingServiceWorkerUpdate(
  onControllerChange: () => void,
): Promise<boolean> {
  if (!serviceWorkerAvailable()) return false
  try {
    const registration = await navigator.serviceWorker.getRegistration('/sw.js')
    const waiting = registration?.waiting
    if (!waiting) return false
    navigator.serviceWorker.addEventListener('controllerchange', onControllerChange, { once: true })
    waiting.postMessage({ type: 'SKIP_WAITING' })
    return true
  } catch {
    return false
  }
}
