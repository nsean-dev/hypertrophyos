/// <reference types="vitest/config" />
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join, relative, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'

const PUBLIC_DIR = fileURLToPath(new URL('./public/', import.meta.url))
const EXERCISE_IMAGE_DIR = join(PUBLIC_DIR, 'exercise-images')
const EXERCISE_IMAGE_SHELL_MARKER = 'const EXERCISE_IMAGE_SHELL = []'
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

// Strict Content-Security-Policy for the production build. The normal app and
// bundled exercise images are same-origin. jsDelivr remains allowed only so a
// previously installed runtime cache/service-worker version can finish its
// transition cleanly. Injected only at build time so Vite's dev server (inline
// HMR scripts + ws) keeps working. For best results, also set this as a real
// HTTP header (covers frame-ancestors) when deploying.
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

function listExerciseImageFiles(directory = EXERCISE_IMAGE_DIR): string[] {
  if (!existsSync(directory)) return []

  return readdirSync(directory, { withFileTypes: true })
    .flatMap((entry) => {
      const absolutePath = join(directory, entry.name)
      if (entry.isDirectory()) return listExerciseImageFiles(absolutePath)
      if (!entry.isFile() || !entry.name.endsWith('.jpg')) return []
      return [relative(PUBLIC_DIR, absolutePath).split(sep).join('/')]
    })
    .sort()
}

// `public/` also contains local-only exports and design artifacts. Copy only
// the reviewed deploy surface so a production build cannot leak those files.
function publicAssetsPlugin(): Plugin {
  return {
    name: 'copy-allowlisted-public-assets',
    apply: 'build',
    generateBundle() {
      const exerciseImageFiles = listExerciseImageFiles()
      const exerciseImageShell = exerciseImageFiles.map((fileName) => `/${fileName}`)

      for (const fileName of PUBLIC_ASSETS) {
        let source = readFileSync(join(PUBLIC_DIR, fileName))
        if (fileName === 'sw.js') {
          const swSource = source.toString('utf8')
          const generatedSw = swSource.replace(
            EXERCISE_IMAGE_SHELL_MARKER,
            `const EXERCISE_IMAGE_SHELL = ${JSON.stringify(exerciseImageShell)}`,
          )
          if (generatedSw === swSource) {
            throw new Error('service worker exercise-image shell marker is missing')
          }
          source = Buffer.from(generatedSw)
        }
        this.emitFile({
          type: 'asset',
          fileName,
          source,
        })
      }

      for (const fileName of exerciseImageFiles) {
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
    setupFiles: ['./src/testSetup.ts'],
    maxWorkers: 8,
  },
})
