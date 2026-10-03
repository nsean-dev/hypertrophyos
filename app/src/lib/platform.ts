import { Capacitor } from '@capacitor/core'

/** True inside the Capacitor iOS app; false in any browser, including an installed PWA. */
export function isNativeApp(): boolean {
  return Capacitor.isNativePlatform()
}
