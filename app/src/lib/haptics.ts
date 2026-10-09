// Haptic cues. iOS has no navigator.vibrate (Safari or WKWebView), so the browser path does nothing
// on an iPhone; the native iOS app uses the Taptic Engine through @capacitor/haptics instead.
// Android/desktop browsers keep the vibration fallback. Always best-effort and silent on failure.
import { Capacitor } from '@capacitor/core'
import { Haptics, ImpactStyle, NotificationType } from '@capacitor/haptics'

function vibrate(pattern: number | number[]): void {
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') navigator.vibrate(pattern)
  } catch {
    // No vibration support.
  }
}

/** A firm tap confirming a set was saved. */
export function hapticSetLogged(enabled = true): void {
  if (!enabled) return
  if (Capacitor.isNativePlatform()) {
    void Haptics.impact({ style: ImpactStyle.Medium }).catch(() => undefined)
    return
  }
  vibrate(30)
}

/** The "rest is over" cue. */
export function hapticRestComplete(enabled = true): void {
  if (!enabled) return
  if (Capacitor.isNativePlatform()) {
    void Haptics.notification({ type: NotificationType.Success }).catch(() => undefined)
    return
  }
  vibrate([120, 80, 120])
}
