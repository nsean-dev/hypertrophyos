import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import AppErrorBoundary from './ui/AppErrorBoundary'
import { reportError } from './ui/errors'
import { requestStoragePersistence } from './ui/storagePersistence'

// Safety net: surface any otherwise-swallowed promise rejection (e.g. a floating
// IndexedDB write) instead of letting it vanish silently.
window.addEventListener('unhandledrejection', (e) => {
  reportError(e.reason, 'Unexpected error')
})

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker
      .register('/sw.js')
      .catch((err: unknown) => reportError(err, 'Could not enable offline mode'))
  })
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
