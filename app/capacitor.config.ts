import type { CapacitorConfig } from '@capacitor/cli'

// Native iOS shell for the same offline-first React app (see docs/NATIVE_IOS.md).
// The release workflow supplies the registered IOS_BUNDLE_ID to both Capacitor and Xcode.
// The default can change freely before the first App Store Connect upload.
const config: CapacitorConfig = {
  appId: process.env.IOS_BUNDLE_ID || 'com.hypertrophyos.app',
  appName: 'HypertrophyOS',
  webDir: 'dist',
  ios: {
    // Matches the app's dark theme so the WebView never flashes white during launch.
    backgroundColor: '#1A1614',
    contentInset: 'never',
  },
  plugins: {
    SplashScreen: { launchAutoHide: true, backgroundColor: '#1A1614', showSpinner: false },
    LocalNotifications: { iconColor: '#86B0FF' },
    // 'DARK' = light status-bar text, for the app's dark surfaces.
    StatusBar: { style: 'DARK', backgroundColor: '#1A1614' },
  },
}

export default config
