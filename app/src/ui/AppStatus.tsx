import { useEffect, useState } from 'react'
import { useLocation } from 'react-router'
import { Button } from './Button'
import {
  applyPendingServiceWorkerUpdate,
  hasPendingServiceWorkerUpdate,
  SERVICE_WORKER_UPDATE_EVENT,
} from './serviceWorker'

function isActiveWorkoutRoute(pathname: string): boolean {
  return /^\/workout\/[^/]+(?:\/|$)/.test(pathname)
}

/** Show quiet connectivity context and safe service-worker update controls in the app shell. */
export default function AppStatus() {
  const { pathname } = useLocation()
  const activeWorkout = isActiveWorkoutRoute(pathname)
  const [offline, setOffline] = useState(
    () => typeof navigator !== 'undefined' && navigator.onLine === false,
  )
  const [updateReady, setUpdateReady] = useState(false)
  const [updateDismissed, setUpdateDismissed] = useState(false)
  const [updating, setUpdating] = useState(false)
  const [updateFailed, setUpdateFailed] = useState(false)
  const [activatedWhileWorkout, setActivatedWhileWorkout] = useState(false)

  useEffect(() => {
    const onOffline = () => setOffline(true)
    const onOnline = () => setOffline(false)
    window.addEventListener('offline', onOffline)
    window.addEventListener('online', onOnline)
    return () => {
      window.removeEventListener('offline', onOffline)
      window.removeEventListener('online', onOnline)
    }
  }, [])

  useEffect(() => {
    const onUpdateReady = () => {
      setUpdateReady(true)
      setUpdateDismissed(false)
      setUpdateFailed(false)
    }

    window.addEventListener(SERVICE_WORKER_UPDATE_EVENT, onUpdateReady)
    return () => {
      window.removeEventListener(SERVICE_WORKER_UPDATE_EVENT, onUpdateReady)
    }
  }, [])

  // Re-check after navigation so "Later" does not hide a waiting update forever.
  useEffect(() => {
    let mounted = true
    void hasPendingServiceWorkerUpdate().then((pending) => {
      if (mounted && pending) {
        setUpdateReady(true)
        setUpdateDismissed(false)
        setUpdateFailed(false)
      }
    })
    return () => {
      mounted = false
    }
  }, [pathname])

  useEffect(() => {
    if (
      activatedWhileWorkout &&
      !activeWorkout &&
      !isActiveWorkoutRoute(window.location.pathname)
    ) window.location.reload()
  }, [activatedWhileWorkout, activeWorkout, pathname])

  async function updateApp() {
    if (activeWorkout || updating) return
    setUpdateFailed(false)
    setUpdating(true)
    let controllerChanged = false
    const applied = await applyPendingServiceWorkerUpdate(() => {
      controllerChanged = true
      setUpdating(false)
      setUpdateReady(false)
      setUpdateFailed(false)
      if (isActiveWorkoutRoute(window.location.pathname)) {
        setActivatedWhileWorkout(true)
        return
      }
      window.location.reload()
    })
    if (!applied) {
      const stillPending = await hasPendingServiceWorkerUpdate()
      if (controllerChanged) return
      setUpdateReady(stillPending)
      setUpdateFailed(stillPending)
      setUpdating(false)
    }
  }

  const showUpdate = updateReady && !updateDismissed

  if (!offline && !showUpdate) return null

  return (
    <div className="flex flex-col gap-2 px-4 pt-3" data-testid="app-status">
      {offline && (
        <p
          role="status"
          aria-live="polite"
          className="rounded-card border border-ink/[0.07] bg-surface px-3 py-2 text-xs text-muted"
        >
          Working offline — your data is saved on this device.
        </p>
      )}

      {showUpdate && (
        <div
          role="status"
          aria-live="polite"
          className="flex flex-col gap-2 rounded-card border border-accent/25 bg-accent/[0.04] p-3"
        >
          <div>
            <p className="text-sm font-medium text-ink">An app update is ready</p>
            <p className="mt-1 text-xs leading-5 text-muted-deep">
              {activeWorkout
                ? 'Finish or pause this workout before applying it. Your logged sets are saved on this device.'
                : 'Apply it when convenient. Your local data stays on this device.'}
            </p>
            {updateFailed && (
              <p role="alert" className="mt-1 text-xs leading-5 text-danger">
                The update did not finish. You can try again.
              </p>
            )}
          </div>
          <div className="flex flex-wrap gap-2">
            {!activeWorkout && (
              <Button
                size="sm"
                type="button"
                onClick={() => void updateApp()}
                disabled={updating}
              >
                {updating ? 'Updating...' : 'Apply update'}
              </Button>
            )}
            <Button
              variant="outline"
              size="sm"
              radius="lg"
              type="button"
              onClick={() => setUpdateDismissed(true)}
              disabled={updating}
            >
              Later
            </Button>
          </div>
        </div>
      )}
    </div>
  )
}
