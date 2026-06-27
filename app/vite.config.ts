/// <reference types="vitest/config" />
import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'

// Strict Content-Security-Policy for the production build. The app is same-origin
// except for exercise images on jsDelivr. Injected only at build time so Vite's
// dev server (inline HMR scripts + ws) keeps working. For best results, also set
// this as a real HTTP header (covers frame-ancestors) when deploying.
const CSP = [
  "default-src 'self'",
  "img-src 'self' https://cdn.jsdelivr.net data:",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'", // Vite/Tailwind injected styles
  "connect-src 'self' https://cdn.jsdelivr.net",
  "font-src 'self'",
  "worker-src 'self'",
  "manifest-src 'self'",
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'none'",
  "frame-ancestors 'none'",
].join('; ')

function cspPlugin(): Plugin {
  return {
    name: 'inject-csp',
    apply: 'build',
    transformIndexHtml(html) {
      return html.replace(
        '</title>',
        `</title>\n    <meta http-equiv="Content-Security-Policy" content="${CSP}" />`,
      )
    },
  }
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), cspPlugin()],
  test: {
    environment: 'jsdom',
    globals: true,
  },
})
