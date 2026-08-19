import { existsSync, lstatSync, readFileSync, readdirSync } from 'node:fs'
import { dirname, extname, join, relative, sep } from 'node:path'
import { fileURLToPath } from 'node:url'

const appRoot = dirname(dirname(fileURLToPath(import.meta.url)))
const distRoot = join(appRoot, 'dist')
const TEXT_EXTENSIONS = new Set(['.css', '.html', '.json', '.js', '.svg', '.txt', '.webmanifest'])
const ROOT_DEPLOY_FILES = new Set([
  '_headers',
  '_redirects',
  'apple-touch-icon.png',
  'favicon.svg',
  'icon-192.png',
  'icon-512.png',
  'icon-maskable-512.png',
  'icons.svg',
  'index.html',
  'manifest.webmanifest',
  'sw.js',
])
const DEPLOY_ASSET_PATTERN = /^assets\/[^/]+\.(?:css|js|woff2?)$/
const REMOTE_URL_PATTERN = /https?:\/\/[^\s"'`<>]+/gi
const WEBSOCKET_URL_PATTERN = /wss?:\/\/[^\s"'`<>]+/gi
const PROTOCOL_RELATIVE_URL_PATTERN = /(?<!:)\/\/[A-Za-z0-9.-]+\.[A-Za-z]{2,}(?:\/[^\s"'`<>]*)?/g
const REMOTE_CALL_PATTERN =
  /\b(?:fetch|import|sendBeacon|Request|WebSocket|EventSource|Worker|SharedWorker)\s*\(\s*["'`](https?:\/\/[^"'`]+)["'`]/gi
const EXTERNAL_RESOURCE_PATTERN =
  /<(?:script|link|iframe|img|audio|video|source|object|embed)\b[^>]*(?:src|href|data)\s*=\s*["'](?:https?:)?\/\//i
const LOCAL_PATH_PATTERNS = [
  /(?:^|[^a-z0-9])\/(?:mnt|home|Users|private|var|tmp|opt|root|workspace|workspaces)\/[^\s"'`<>]*/i,
  /\b[A-Za-z]:[\\/](?:[^\\/\s"'`<>]+[\\/])*[^\\/\s"'`<>]*/,
  /file:\/\//i,
  /(?:^|["'`])(?:node_modules|@fs)\//,
  /\/(?:@vite\/client|@react-refresh)(?:\b|\/)/,
]
const CREDENTIAL_PATTERNS = [
  /-----BEGIN (?:[A-Z0-9]+ )?PRIVATE KEY-----/i,
  /\b(?:AKIA|ASIA)[0-9A-Z]{16}\b/,
  /\b(?:ghp_|github_pat_|glpat-|xox[abprs]-|sk_(?:live|test)_|sk-[A-Za-z0-9]{20,}|AIzaSy)[A-Za-z0-9_-]{8,}/,
  /\bBearer\s+[A-Za-z0-9._~+/=-]{16,}/i,
  /\beyJ[A-Za-z0-9_-]{12,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\b/,
  /\b(?:api[_-]?key|access[_-]?token|auth[_-]?token|client[_-]?secret|private[_-]?key|secret[_-]?key|password|passwd|passphrase)\s*[:=]\s*["'`](?!\s*(?:undefined|null|true|false|example|placeholder|your[-_ ]?value|test|demo)\b)[^"'`\r\n]{8,}["'`]/i,
]
const SENSITIVE_ARTIFACT_PATTERNS = [
  /(?:^|\/)\.env(?:\.[^/]*)?$/i,
  /(?:^|\/)(?:credentials?|secrets?|private[-_]?keys?|id_rsa)(?:[._-]|$)/i,
  /\.(?:pem|key|p12|pfx|crt|csr|der)$/i,
  /(?:^|\/)(?:node_modules|\.git|\.vscode|\.idea|coverage|storybook|__tests?__|fixtures?)(?:\/|$)/i,
  /(?:^|\/)(?:__design(?:\.[^/]*)?|WorkoutExport\.csv)$/i,
  /\.(?:csv|log|md|ts|tsx|jsx|map(?:\.gz)?)$/i,
  /(?:^|\/)(?:debug|dev|development|test|spec|storybook)(?:[-_.]|$)/i,
  /(?:^|\/)[^/]+\.(?:test|spec)\.[^/]+$/i,
]

function fail(message) {
  throw new Error(`[public-build-check] ${message}`)
}

function assert(condition, message) {
  if (!condition) fail(message)
}

function isSafeRelativePath(relativePath) {
  const segments = typeof relativePath === 'string' ? relativePath.split('/') : []
  return (
    typeof relativePath === 'string' &&
    relativePath.length > 0 &&
    !relativePath.startsWith('/') &&
    !relativePath.includes('\\') &&
    !segments.includes('..') &&
    !segments.includes('.') &&
    !segments.includes('')
  )
}

function requireFile(relativePath) {
  assert(isSafeRelativePath(relativePath), `unsafe required path: ${relativePath}`)
  const absolutePath = join(distRoot, relativePath)
  assert(existsSync(absolutePath), `missing dist/${relativePath}`)
  assert(lstatSync(absolutePath).isFile(), `dist/${relativePath} must be a regular file`)
  return absolutePath
}

function walkFiles(relativeDirectory = '') {
  const absoluteDirectory = join(distRoot, relativeDirectory)
  return readdirSync(absoluteDirectory, { withFileTypes: true })
    .sort((a, b) => a.name.localeCompare(b.name))
    .flatMap((entry) => {
      const absolutePath = join(absoluteDirectory, entry.name)
      const relativePath = relative(distRoot, absolutePath).split(sep).join('/')
      if (entry.isSymbolicLink()) fail(`symbolic link leaked: dist/${relativePath}`)
      if (entry.isDirectory()) return walkFiles(relativePath)
      assert(entry.isFile(), `unsupported non-file artifact: dist/${relativePath}`)
      return [relativePath]
    })
}

function hasSensitiveArtifactName(relativePath) {
  return SENSITIVE_ARTIFACT_PATTERNS.some((pattern) => pattern.test(relativePath))
}

// These are URL literals from browser/library diagnostics or XML namespaces, not
// application fetch targets. Keep this list narrow so a new remote URL requires review.
function isKnownLiteralUrl(url) {
  return (
    url === 'http://localhost' ||
    url === 'http://bit.ly/2kdckMn' ||
    url === 'https://tinyurl.com/y2uuvskb' ||
    url.startsWith('http://www.w3.org/1998/Math/MathML') ||
    url.startsWith('http://www.w3.org/1999/xlink') ||
    url.startsWith('http://www.w3.org/2000/svg') ||
    url.startsWith('http://www.w3.org/XML/1998/namespace') ||
    url.startsWith('https://github.com/ungap/url-search-params') ||
    url.startsWith('https://react.dev/errors/') ||
    url.startsWith('https://reactrouter.com/en/main/routers/picking-a-router') ||
    url === 'https://cdn.jsdelivr.net' ||
    url.startsWith('https://cdn.jsdelivr.net/gh/yuhonas/free-exercise-db@')
  )
}

function isAllowedRemoteRequest(url) {
  try {
    const parsed = new URL(url)
    return (
      parsed.origin === 'https://cdn.jsdelivr.net' &&
      parsed.pathname.startsWith('/gh/yuhonas/free-exercise-db@') &&
      parsed.pathname.includes('/exercises/')
    )
  } catch {
    return false
  }
}

function trimUrl(url) {
  return url.replace(/[.,;:!?)}\]]+$/g, '')
}

function scanTextAsset(relativePath) {
  if (!TEXT_EXTENSIONS.has(extname(relativePath).toLowerCase()) && !ROOT_DEPLOY_FILES.has(relativePath)) {
    return
  }

  const content = readFileSync(join(distRoot, relativePath), 'utf8')
  assert(!/sourceMappingURL|sourceURL/.test(content), `source map reference leaked: dist/${relativePath}`)
  for (const pattern of LOCAL_PATH_PATTERNS) {
    assert(!pattern.test(content), `local/development path leaked: dist/${relativePath}`)
  }
  for (const pattern of CREDENTIAL_PATTERNS) {
    assert(!pattern.test(content), `credential-shaped value leaked: dist/${relativePath}`)
  }
  assert(!EXTERNAL_RESOURCE_PATTERN.test(content), `external resource tag leaked: dist/${relativePath}`)

  REMOTE_URL_PATTERN.lastIndex = 0
  for (const match of content.matchAll(REMOTE_URL_PATTERN)) {
    const url = trimUrl(match[0])
    assert(isKnownLiteralUrl(url), `unexpected remote URL in dist/${relativePath}: ${url}`)
  }
  WEBSOCKET_URL_PATTERN.lastIndex = 0
  assert(!WEBSOCKET_URL_PATTERN.test(content), `remote websocket URL leaked: dist/${relativePath}`)
  PROTOCOL_RELATIVE_URL_PATTERN.lastIndex = 0
  assert(
    !PROTOCOL_RELATIVE_URL_PATTERN.test(content),
    `protocol-relative remote URL leaked: dist/${relativePath}`,
  )

  REMOTE_CALL_PATTERN.lastIndex = 0
  for (const match of content.matchAll(REMOTE_CALL_PATTERN)) {
    assert(
      isAllowedRemoteRequest(match[1]),
      `unexpected remote request in dist/${relativePath}: ${match[1]}`,
    )
  }
}

assert(existsSync(distRoot), 'dist directory is missing')

const sourceExercises = JSON.parse(readFileSync(join(appRoot, 'src/data/exercises.json'), 'utf8'))
const expectedExerciseImages = [
  ...new Set(sourceExercises.flatMap((exercise) => exercise.images ?? [])),
]
for (const imagePath of expectedExerciseImages) {
  assert(
    isSafeRelativePath(imagePath) && imagePath.endsWith('.jpg'),
    `invalid source exercise image path: ${imagePath}`,
  )
}
const expectedExerciseImageSet = new Set(expectedExerciseImages)

const artifactFiles = walkFiles()
for (const relativePath of artifactFiles) {
  assert(isSafeRelativePath(relativePath), `unsafe deploy path: dist/${relativePath}`)
  const isExpectedExerciseImage =
    relativePath.startsWith('exercise-images/') &&
    expectedExerciseImageSet.has(relativePath.slice('exercise-images/'.length))
  if (isExpectedExerciseImage) continue
  if (hasSensitiveArtifactName(relativePath)) {
    if (/\.(?:map|map\.gz)$/i.test(relativePath)) {
      fail(`source map leaked: dist/${relativePath}`)
    }
    fail(`sensitive or development artifact leaked: dist/${relativePath}`)
  }

  if (relativePath.startsWith('exercise-images/')) {
    fail(`unexpected exercise asset: dist/${relativePath}`)
  }

  assert(
    ROOT_DEPLOY_FILES.has(relativePath) || DEPLOY_ASSET_PATTERN.test(relativePath),
    `unexpected deploy artifact: dist/${relativePath}`,
  )
  scanTextAsset(relativePath)
}

for (const required of ROOT_DEPLOY_FILES) {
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
const generatedExerciseImages = [
  ...serviceWorker.matchAll(/"\/exercise-images\/([^"]+\.jpg)"/g),
].map((match) => match[1])
assert(
  generatedExerciseImages.length === expectedExerciseImages.length &&
    new Set(generatedExerciseImages).size === expectedExerciseImages.length &&
    expectedExerciseImages.every((imagePath) => generatedExerciseImages.includes(imagePath)),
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

console.log(
  `[public-build-check] deploy artifact looks safe and installable (${artifactFiles.length} files; ${expectedExerciseImages.length} exercise images)`,
)
