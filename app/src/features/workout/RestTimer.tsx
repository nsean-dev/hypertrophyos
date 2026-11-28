import { useEffect, useRef, useState } from 'react'
import {
  getBrowserNotificationPermission,
  requestBrowserNotificationPermission,
  showBrowserNotification,
} from '../../lib/browserNotifications'
import { clearRestTimer, loadRestTimer, saveRestTimer } from '../../lib/restTimerPersistence'
import {
  cancelNativeRestAlert,
  getNativeAlertPermission,
  isNativeApp,
  requestNativeAlertPermission,
  scheduleNativeRestAlert,
} from '../../lib/nativeRestAlert'
import { hapticRestComplete } from '../../lib/haptics'
import { endRestActivity, showRestActivity } from '../../lib/nativeRestActivity'
import { Button } from '../../ui'

function beep() {
  try {
    const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
    const ctx = new Ctx()
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    osc.connect(gain)
    gain.connect(ctx.destination)
    osc.frequency.value = 880
    gain.gain.setValueAtTime(0.001, ctx.currentTime)
    gain.gain.exponentialRampToValueAtTime(0.3, ctx.currentTime + 0.02)
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.6)
    osc.start()
    osc.stop(ctx.currentTime + 0.6)
  } catch {
    /* audio not available */
  }
}

function completionFeedback(hapticsEnabled: boolean) {
  beep()
  hapticRestComplete(hapticsEnabled)
}

function normalizeSeconds(s: number): number {
  return Number.isFinite(s) ? Math.max(0, Math.floor(s)) : 0
}

function fmt(s: number): string {
  const safe = normalizeSeconds(s)
  const m = Math.floor(safe / 60)
  const sec = safe % 60
  return `${m}:${String(sec).padStart(2, '0')}`
}

/**
 * Plain-language age for a rest period that ended while the app was terminated. Deliberately coarse:
 * the user needs "did this just finish or ages ago", not a stopwatch reading.
 */
function describeElapsed(seconds: number): string {
  if (seconds < 60) return 'just now'
  const minutes = Math.round(seconds / 60)
  return minutes === 1 ? '1 minute ago' : `${minutes} minutes ago`
}

const REST_ADJUSTMENT_SECONDS = 15

/**
 * Countdown rest timer. `startToken` changes each time a set is logged, which
 * (re)starts the countdown from `seconds`. Pause keeps the remaining time;
 * completion uses best-effort audio and haptic feedback.
 */
export default function RestTimer({
  seconds,
  startToken,
  workoutId,
  hapticsEnabled = true,
  detail = '',
}: {
  seconds: number
  startToken: number
  /** Scopes the persisted rest period so it cannot resurrect inside a different workout. */
  workoutId: string
  hapticsEnabled?: boolean
  /** One line under the Lock Screen countdown, such as the next set. */
  detail?: string
}) {
  const [remaining, setRemaining] = useState(0)
  const [running, setRunning] = useState(false)
  const [paused, setPaused] = useState(false)
  const [done, setDone] = useState(false)
  const [notificationPermission, setNotificationPermission] = useState(getBrowserNotificationPermission)
  const notificationPermissionRef = useRef(notificationPermission)
  const [requestingAlerts, setRequestingAlerts] = useState(false)
  const [restoredElapsedSeconds, setRestoredElapsedSeconds] = useState<number | null>(null)
  const remainingRef = useRef(0)
  const hapticsEnabledRef = useRef(hapticsEnabled)
  hapticsEnabledRef.current = hapticsEnabled
  const secondsRef = useRef(seconds)
  const prescriptionSecondsRef = useRef(0)
  const deadlineRef = useRef<number | null>(null)
  // When this rest period began; kept across +/- adjustments so the Lock Screen progress ring
  // continues instead of restarting.
  const restStartedAtRef = useRef<number | null>(null)
  const detailRef = useRef(detail)
  detailRef.current = detail
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null)

  // Keep the latest prescription available for the next start token without allowing
  // an unrelated rest-setting change to restart the current transient timer.
  secondsRef.current = seconds

  function remainingFromClock(): number {
    const deadline = deadlineRef.current
    if (deadline == null) return remainingRef.current
    return Math.max(0, Math.ceil((deadline - Date.now()) / 1000))
  }

  /*
   * Every deadline change goes through these two, so the persisted rest period (survives an app
   * kill) and the native OS alert (fires while the phone is locked) never disagree with the screen.
   */
  function persistDeadline(deadlineMs: number, totalSeconds: number) {
    saveRestTimer({
      deadlineMs, totalSeconds, workoutId,
      maxRemainingSeconds: Math.max(totalSeconds, Math.ceil((deadlineMs - Date.now()) / 1000)),
    })
    void scheduleNativeRestAlert(deadlineMs, workoutId)
    const startedAt = Math.min(restStartedAtRef.current ?? Date.now(), Date.now())
    void showRestActivity(startedAt, deadlineMs, workoutId, detailRef.current)
  }

  function forgetDeadline() {
    clearRestTimer()
    void cancelNativeRestAlert()
    restStartedAtRef.current = null
    void endRestActivity(workoutId)
  }

  function startCountdown(duration: number) {
    const initial = normalizeSeconds(duration)
    prescriptionSecondsRef.current = initial
    remainingRef.current = initial
    const deadline = Date.now() + initial * 1000
    deadlineRef.current = deadline
    restStartedAtRef.current = Date.now()
    // Persist so an iOS app kill mid-rest does not silently lose the rest period.
    persistDeadline(deadline, initial)
    setRemaining(initial)
    setRunning(true)
    setPaused(false)
    setDone(false)
  }

  function restartCountdown() {
    startCountdown(prescriptionSecondsRef.current)
  }

  function completeCountdown() {
    forgetDeadline()
    deadlineRef.current = null
    remainingRef.current = 0
    setRemaining(0)
    setRunning(false)
    setPaused(false)
    setDone(true)
    completionFeedback(hapticsEnabledRef.current)
    void showBrowserNotification('Rest complete.', {
      body: 'Your rest period is complete. Start your next round when ready.',
      tag: 'hypertrophyos-rest-complete',
    })
  }

  /*
   * Recover a rest period that outlived the page.
   *
   * Runs once on mount and before the start-token effect can fire, because the app being relaunched
   * is exactly the case where `startToken` is still 0 and nothing else would start the timer. If the
   * deadline is still ahead, the countdown resumes with the true remaining time; if it passed while
   * the app was terminated, the user is told it finished rather than being shown nothing at all.
   */
  useEffect(() => {
    const restored = loadRestTimer(workoutId, Date.now())
    if (!restored) return
    prescriptionSecondsRef.current = restored.totalSeconds
    if (restored.status === 'running') {
      remainingRef.current = restored.remainingSeconds
      deadlineRef.current = Date.now() + restored.remainingSeconds * 1000
      // The Live Activity survived the relaunch on its own; keep its start for later adjustments.
      restStartedAtRef.current = deadlineRef.current - restored.totalSeconds * 1000
      setRemaining(restored.remainingSeconds)
      setRunning(true)
      setPaused(false)
      setDone(false)
      return
    }
    // Finished while we were gone: surface the completed state, but do not replay the alarm -
    // buzzing about a rest period that ended minutes ago is noise, not a cue.
    forgetDeadline()
    setRestoredElapsedSeconds(restored.agoSeconds)
    remainingRef.current = 0
    setRemaining(0)
    setRunning(false)
    setDone(true)
  }, [workoutId])

  // The OS owns native permission, so refresh it when the app returns from Settings.
  useEffect(() => {
    if (!isNativeApp()) return
    let cancelled = false
    const refreshPermission = async (resumed = false) => {
      const previousPermission = notificationPermissionRef.current
      const permission = await getNativeAlertPermission()
      if (cancelled) return
      notificationPermissionRef.current = permission
      setNotificationPermission(permission)
      // If permission changed to granted in Settings, bring the current rest back in sync with OS.
      if (
        resumed &&
        previousPermission !== 'granted' &&
        permission === 'granted' &&
        deadlineRef.current != null
      ) {
        void scheduleNativeRestAlert(deadlineRef.current, workoutId)
      }
    }
    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') void refreshPermission(true)
    }
    void refreshPermission()
    document.addEventListener('visibilitychange', onVisibilityChange)
    return () => {
      cancelled = true
      document.removeEventListener('visibilitychange', onVisibilityChange)
    }
  }, [workoutId])

  // The just-logged set reaches the database after the rest starts; refresh the Lock Screen line
  // once the next-set detail catches up, without touching the countdown itself.
  useEffect(() => {
    const deadline = deadlineRef.current
    if (!running || deadline == null || restStartedAtRef.current == null) return
    void showRestActivity(restStartedAtRef.current, deadline, workoutId, detail)
  }, [detail, running, workoutId])

  // Auto-start when a new set is logged.
  //
  // `startCountdown` is deliberately NOT a dependency, and must not become one. It is a plain
  // function redefined on every render, so listing it would re-run this effect on every render and
  // restart the rest period continuously. Staleness is already handled without it: `secondsRef` is
  // resynced each render, and `workoutId` is captured fresh in the render where `startToken`
  // changes. Wrapping it in `useCallback` is not a fix either - its identity would then change with
  // `workoutId`, restarting a rest period on a workout switch.
  useEffect(() => {
    if (startToken === 0) return
    setRestoredElapsedSeconds(null)
    startCountdown(secondsRef.current)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [startToken])

  useEffect(() => {
    if (!running) return
    intervalRef.current = setInterval(() => {
      const next = remainingFromClock()
      remainingRef.current = next
      setRemaining(next)
      if (next === 0) {
        completeCountdown()
      }
    }, 1000)
    return () => {
      if (intervalRef.current) {
        clearInterval(intervalRef.current)
        intervalRef.current = null
      }
    }
  }, [running])

  if (!running && !done && remaining === 0) {
    return null
  }

  async function enableBrowserAlerts() {
    if (requestingAlerts) return
    setRequestingAlerts(true)
    const permission = isNativeApp()
      ? await requestNativeAlertPermission()
      : await requestBrowserNotificationPermission()
    notificationPermissionRef.current = permission
    setNotificationPermission(permission)
    setRequestingAlerts(false)
    // A rest already running when alerts are enabled should still alert at its deadline.
    if (permission === 'granted' && deadlineRef.current != null) void scheduleNativeRestAlert(deadlineRef.current, workoutId)
  }

  function adjustRemaining(delta: number) {
    const next = Math.max(0, remainingFromClock() + delta)
    remainingRef.current = next
    setRemaining(next)
    const deadline = running ? Date.now() + next * 1000 : null
    deadlineRef.current = deadline
    if (deadline == null) forgetDeadline()
    else persistDeadline(deadline, prescriptionSecondsRef.current || next)
  }

  return (
    <div
      className={`sticky bottom-0 z-10 grid grid-cols-[minmax(0,1fr)_auto] gap-x-2 gap-y-2 rounded-card border px-3 py-2.5 md:flex md:items-center md:gap-3 md:px-4 ${
        done
          ? 'animate-pulse border-success bg-success/15 text-success'
          : 'ol-card text-ink'
      }`}
    >
      <span
        className="col-start-1 row-start-1 min-w-0 self-center text-sm font-medium md:order-1"
        role="status"
        aria-live={done ? 'assertive' : 'polite'}
        aria-atomic="true"
      >
        {done
          ? restoredElapsedSeconds != null
            ? `Rest finished ${describeElapsed(restoredElapsedSeconds)} while the app was closed.`
            : 'Rest complete.'
          : paused
            ? 'Rest paused'
            : 'Resting'}
      </span>
      <span
        className="ol-numeric-readout col-start-2 row-start-1 self-center text-right font-mono md:order-2"
        role="timer"
        aria-label={`${fmt(remaining)} remaining`}
      >
        {fmt(remaining)}
      </span>
      <div className="col-span-2 flex min-w-0 flex-wrap items-center justify-end gap-2 md:order-3 md:ml-auto md:col-span-1">
        {notificationPermission === 'default' && (
          <Button
            variant="secondary"
            size="xs"
            radius="md"
            type="button"
            onClick={() => void enableBrowserAlerts()}
            disabled={requestingAlerts}
          >
            {requestingAlerts ? 'Enabling alerts...' : isNativeApp() ? 'Enable alerts' : 'Enable browser alerts'}
          </Button>
        )}
        {notificationPermission === 'denied' && (
          <span className="ol-secondary text-muted-deep" role="status">
            {isNativeApp()
              ? 'Alerts are off. Turn on notifications for HypertrophyOS in device Settings.'
              : 'Alerts are off. Allow notifications in your browser settings.'}
          </span>
        )}
        {notificationPermission === 'granted' && (
          <span
            className="ol-secondary text-muted-deep"
            role="status"
            aria-label={isNativeApp() ? 'Alerts enabled' : 'Browser alerts enabled'}
          >
            Alerts on
          </span>
        )}
        {!done && (
          <>
            <Button
              variant="secondary"
              size="xs"
              radius="md"
              type="button"
              onClick={() => adjustRemaining(-REST_ADJUSTMENT_SECONDS)}
              disabled={remaining <= REST_ADJUSTMENT_SECONDS}
              aria-label="Remove 15 seconds"
            >
              −15 seconds
            </Button>
            <Button
              variant="secondary"
              size="xs"
              radius="md"
              type="button"
              onClick={() => adjustRemaining(REST_ADJUSTMENT_SECONDS)}
              aria-label="Add 15 seconds"
            >
              +15 seconds
            </Button>
          </>
        )}
        {done ? (
          <Button
            variant="primary"
            size="xs"
            radius="md"
            type="button"
            onClick={() => {
              restartCountdown()
            }}
          >
            Restart
          </Button>
        ) : (
          <>
            <Button
              variant="primary"
              size="xs"
              radius="md"
              type="button"
              onClick={() => {
                if (running) {
                  const next = remainingFromClock()
                  remainingRef.current = next
                  setRemaining(next)
                  if (next === 0) {
                    completeCountdown()
                    return
                  }
                  deadlineRef.current = null
                  // A paused rest must neither resume itself after a relaunch nor alert later.
                  forgetDeadline()
                  setRunning(false)
                  setPaused(true)
                } else {
                  const deadline = Date.now() + remainingRef.current * 1000
                  deadlineRef.current = deadline
                  persistDeadline(deadline, prescriptionSecondsRef.current || remainingRef.current)
                  setRunning(true)
                  setPaused(false)
                }
              }}
              // Named for the timer: the workout screen also has a "Pause workout" button.
              aria-label={running ? 'Pause rest timer' : 'Resume rest timer'}
            >
              {running ? 'Pause' : 'Resume'}
            </Button>
            {!running && (
              <Button
                variant="secondary"
                size="xs"
                radius="md"
                type="button"
                onClick={() => {
                  restartCountdown()
                }}
              >
                Restart
              </Button>
            )}
            <Button
              variant="secondary"
              size="xs"
              radius="md"
              type="button"
              className="pointer-coarse:min-w-11 justify-center"
              onClick={() => {
                // Skipped rest is over: no alert, and no "finished while closed" after a relaunch.
                forgetDeadline()
                setRunning(false)
                setPaused(false)
                deadlineRef.current = null
                remainingRef.current = 0
                setRemaining(0)
              }}
            >
              Skip
            </Button>
          </>
        )}
      </div>
    </div>
  )
}
