import { KeepAwake } from '@capacitor-community/keep-awake'
import { isNativeApp } from './platform'

interface ScreenWakeLockSentinel {
  addEventListener(type: 'release', listener: () => void): void
  release(): Promise<void>
}

interface ScreenWakeLockManager {
  request(type: 'screen'): Promise<ScreenWakeLockSentinel>
}

type WakeLockNavigator = Navigator & { wakeLock?: ScreenWakeLockManager }

/** Keep the workout display on where Screen Wake Lock is supported. */
export function keepScreenAwakeWhileWorkoutIsOpen(): () => void {
  // The iOS app disables the system idle timer instead: WKWebView's Screen Wake Lock support
  // varies by iOS version, while isIdleTimerDisabled is the platform's own switch for this.
  if (isNativeApp()) {
    void KeepAwake.keepAwake().catch(() => undefined)
    return () => {
      void KeepAwake.allowSleep().catch(() => undefined)
    }
  }
  if (typeof navigator === 'undefined' || typeof document === 'undefined') return () => {}

  const wakeLock = (navigator as WakeLockNavigator).wakeLock
  if (!wakeLock) return () => {}

  let disposed = false
  let requesting = false
  let retryAfterRequest = false
  let activeLock: ScreenWakeLockSentinel | null = null

  async function acquire(): Promise<void> {
    if (
      disposed ||
      requesting ||
      activeLock !== null ||
      document.visibilityState !== 'visible'
    ) {
      return
    }

    requesting = true
    try {
      const lock = await wakeLock.request('screen')
      if (disposed || document.visibilityState !== 'visible') {
        await lock.release().catch(() => undefined)
        return
      }

      activeLock = lock
      lock.addEventListener('release', () => {
        if (activeLock === lock) activeLock = null
      })
    } catch {
      // Unsupported or denied wake locks never interrupt logging.
    } finally {
      requesting = false
      if (retryAfterRequest) {
        retryAfterRequest = false
        if (!disposed && activeLock === null && document.visibilityState === 'visible') {
          void acquire()
        }
      }
    }
  }

  function handleVisibilityChange(): void {
    if (document.visibilityState === 'visible') {
      if (requesting) {
        retryAfterRequest = true
        return
      }
      void acquire()
      return
    }

    const lock = activeLock
    activeLock = null
    if (lock) void lock.release().catch(() => undefined)
  }

  document.addEventListener('visibilitychange', handleVisibilityChange)
  void acquire()

  return () => {
    disposed = true
    document.removeEventListener('visibilitychange', handleVisibilityChange)
    const lock = activeLock
    activeLock = null
    if (lock) void lock.release().catch(() => undefined)
  }
}
