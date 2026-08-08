import { existsSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const appRoot = dirname(dirname(fileURLToPath(import.meta.url)))
const distRoot = join(appRoot, 'dist')

function fail(message) {
  throw new Error(`[public-build-check] ${message}`)
}

function assert(condition, message) {
  if (!condition) fail(message)
}

function requireFile(relativePath) {
  const absolutePath = join(distRoot, relativePath)
  assert(existsSync(absolutePath), `missing dist/${relativePath}`)
  return absolutePath
}

assert(existsSync(distRoot), 'dist directory is missing')

for (const required of [
  '_headers',
  '_redirects',
  'apple-touch-icon.png',
  'favicon.svg',
  'icon-192.png',
  'icon-512.png',
  'icon-maskable-512.png',
  'index.html',
  'manifest.webmanifest',
  'sw.js',
]) {
  requireFile(required)
}

const manifest = JSON.parse(readFileSync(requireFile('manifest.webmanifest'), 'utf8'))
assert(manifest.name === 'HypertrophyOS', 'manifest name changed unexpectedly')
assert(manifest.start_url === '/', 'manifest start_url must remain rooted')
assert(manifest.scope === '/', 'manifest scope must remain rooted')
assert(manifest.display === 'standalone', 'manifest must remain installable')
for (const icon of manifest.icons ?? []) {
  assert(typeof icon.src === 'string', 'manifest icon is missing src')
  requireFile(icon.src.replace(/^\//, ''))
}

const index = readFileSync(requireFile('index.html'), 'utf8')
assert(index.includes('/manifest.webmanifest'), 'index.html must link the manifest')
assert(index.includes('/apple-touch-icon.png'), 'index.html must link the Apple touch icon')

const serviceWorker = readFileSync(requireFile('sw.js'), 'utf8')
assert(serviceWorker.includes('OFFLINE_NAVIGATION_BODY'), 'service worker needs an offline navigation response')
assert(
  serviceWorker.includes("event.data?.type === 'SKIP_WAITING'") &&
    serviceWorker.includes('if (!self.registration.active) return self.skipWaiting()'),
  'service worker updates must wait for an explicit SKIP_WAITING message after first install',
)
assert(
  serviceWorker.includes('navigateWithFallback') &&
    !serviceWorker.includes("fetch(request).catch(() => caches.match('/')"),
  'service worker navigation fallback must always return a response',
)
assert(serviceWorker.includes('if (!response.ok) return response'), 'service worker must not cache failed responses')
assert(
  serviceWorker.includes('removeStaleShellEntries') &&
    serviceWorker.includes('const expectedShellUrls') &&
    serviceWorker.includes('cache.keys()') &&
    serviceWorker.includes('cache.delete(request)'),
  'service worker updates must remove shell entries no longer shipped',
)
const sourceExercises = JSON.parse(readFileSync(join(appRoot, 'src/data/exercises.json'), 'utf8'))
const expectedExerciseImages = [
  ...new Set(sourceExercises.flatMap((exercise) => exercise.images ?? [])),
]
const generatedExerciseImages = [
  ...serviceWorker.matchAll(/"\/exercise-images\/([^"]+\.jpg)"/g),
].map((match) => match[1])
assert(
  generatedExerciseImages.length === expectedExerciseImages.length &&
    new Set(generatedExerciseImages).size === expectedExerciseImages.length,
  `service worker must precache every exercise image (${expectedExerciseImages.length} expected, ${generatedExerciseImages.length} generated)`,
)
assert(
  serviceWorker.includes('EXERCISE_IMAGE_PATH_PREFIX') &&
    serviceWorker.includes('url.pathname.startsWith(EXERCISE_IMAGE_PATH_PREFIX)') &&
    serviceWorker.includes('cacheFirst(request)'),
  'service worker must serve bundled exercise images from the shell cache first',
)
for (const imagePath of expectedExerciseImages) {
  requireFile(join('exercise-images', imagePath))
}
assert(
  serviceWorker.includes('EXERCISE_CDN_PATH_PREFIX') &&
    serviceWorker.includes('/gh/yuhonas/free-exercise-db@') &&
    serviceWorker.includes('cacheFirst'),
  'service worker must cache explicit exercise-photo prefetches',
)

const redirects = readFileSync(requireFile('_redirects'), 'utf8').trim()
assert(redirects === '/* /index.html 200', '_redirects must preserve SPA fallback')

for (const privateArtifact of ['__design.html', 'WorkoutExport.csv']) {
  assert(!existsSync(join(distRoot, privateArtifact)), `private artifact leaked: ${privateArtifact}`)
}

console.log('[public-build-check] deploy artifact looks safe and installable')
