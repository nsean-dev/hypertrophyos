import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
// Fraunces serif display face (self-hosted via @fontsource; CSP 'self'-friendly). Imported from JS,
// not index.css: @tailwindcss/postcss inlines CSS @imports without rebasing their relative font
// URLs, so Vite never bundled the font files and titles fell back to a generic serif.
import '@fontsource/fraunces/400.css'
import '@fontsource/fraunces/500.css'
import '@fontsource/fraunces/600.css'
import './index.css'
import App from './App.tsx'
import AppErrorBoundary from './ui/AppErrorBoundary'
import { reportError } from './ui/errors'
import { initializePwaInstall } from './ui/pwaInstall'
import { registerServiceWorker } from './ui/serviceWorker'
import { requestStoragePersistence } from './ui/storagePersistence'
import { installViewTransitionGuard } from './ui/viewTransitions'

// Safety net: surface any otherwise-swallowed promise rejection (e.g. a floating
// IndexedDB write) instead of letting it vanish silently.
window.addEventListener('unhandledrejection', (e) => {
  reportError(e.reason, 'Unexpected error', { label: 'Reload app', onClick: () => window.location.reload() })
})

// Mobile Safari only applies the `:active` pseudo-class once the document has a touchstart listener,
// so without this no-op the press feedback in index.css never shows on iPhone. Passive, so it never
// delays scrolling.
document.addEventListener('touchstart', () => {}, { passive: true })

// Tab changes animate via view transitions; an aborted animation must not show an error toast.
installViewTransitionGuard()

initializePwaInstall()
if (import.meta.env.PROD) {
  registerServiceWorker((err) => reportError(err, 'Could not enable offline mode', {
    label: 'Reload app',
    onClick: () => window.location.reload(),
  }))
}

if (import.meta.env.PROD) {
  window.addEventListener('load', () => {
    void requestStoragePersistence()
  })
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <AppErrorBoundary>
      <App />
    </AppErrorBoundary>
  </StrictMode>,
)
