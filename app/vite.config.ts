/// <reference types="vitest/config" />
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'

const PUBLIC_DIR = fileURLToPath(new URL('./public/', import.meta.url))
const PUBLIC_ASSETS = [
  '_headers',
  '_redirects',
  'apple-touch-icon.png',
  'favicon.svg',
  'icon-192.png',
  'icon-512.png',
  'icon-maskable-512.png',
  'icons.svg',
  'manifest.webmanifest',
  'sw.js',
] as const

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

// `public/` also contains local-only exports and design artifacts. Copy only
// the reviewed deploy surface so a production build cannot leak those files.
function publicAssetsPlugin(): Plugin {
  return {
    name: 'copy-allowlisted-public-assets',
    apply: 'build',
    generateBundle() {
      for (const fileName of PUBLIC_ASSETS) {
        this.emitFile({
          type: 'asset',
          fileName,
          source: readFileSync(join(PUBLIC_DIR, fileName)),
        })
      }
    },
  }
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), cspPlugin(), publicAssetsPlugin()],
  build: {
    copyPublicDir: false,
  },
  test: {
    environment: 'jsdom',
    globals: true,
    maxWorkers: 8,
  },
})
