// Production builds replace the marker with a content-derived id. Keeping the
// source fallback readable lets the runtime tests execute the authored worker.
const CACHE_BUILD_ID = '__BUILD_ID__'
const SHELL_CACHE_PREFIX = 'hypertrophyos-shell-'
const SHELL_CACHE = `${SHELL_CACHE_PREFIX}${CACHE_BUILD_ID}`
const RUNTIME_CACHE = 'hypertrophyos-runtime-v1'
const EXERCISE_CDN_PATH_PREFIX = '/gh/yuhonas/free-exercise-db@'
const EXERCISE_IMAGE_PATH_PREFIX = '/exercise-images/'
// The production build turns this off until the inherited photos have cleared rights review.
const EXERCISE_PHOTOS_ENABLED = true
// Keep one stalled photo request from holding the sequential install batches forever.
const EXERCISE_IMAGE_REQUEST_TIMEOUT_MS = 15_000
// Production builds replace this marker with all bundled exercise-image paths.
const EXERCISE_IMAGE_SHELL = []
// Production builds replace this marker with every emitted application asset.
const BUILD_ASSET_SHELL = []
const OFFLINE_NAVIGATION_BODY =
  'HypertrophyOS is offline and the app shell is not cached. Reconnect and reload.'

const APP_SHELL = [
  '/',
  '/privacy.html',
  '/third-party-notices.txt',
  '/manifest.webmanifest',
  // Exercise instructions are fetched on demand rather than bundled (they were 77.6% of the
  // catalog and cost ~202 KB gzip on every cold start). Precaching them here is what keeps the
  // offline promise: without this a lifter who never opened an exercise while online would find
  // the instructions panel empty in a basement gym.
  '/exercise-instructions.json',
  '/favicon.svg',
  '/apple-touch-icon.png',
  '/icon-192.png',
  '/icon-512.png',
  '/icon-maskable-512.png',
]

// Everything the app needs to launch offline and the generated app assets. Required - precached atomically.
const CORE_SHELL = [...APP_SHELL, ...BUILD_ASSET_SHELL]

// The union is what `removeStaleShellEntries` compares against, so a successfully cached image is
// not pruned on the next activation.
const ALL_SHELL_ENTRIES = [...CORE_SHELL, ...EXERCISE_IMAGE_SHELL]
const SHELL_PATHS = new Set(ALL_SHELL_ENTRIES)

async function cacheExerciseImage(cache, path) {
  const controller = new AbortController()
  let timeoutId
  try {
    const addPromise = cache.add(
      new Request(new URL(path, self.location.origin), { signal: controller.signal }),
    )
    const timeoutPromise = new Promise((_, reject) => {
      timeoutId = setTimeout(() => {
        controller.abort()
        reject(new Error('Exercise image cache request timed out'))
      }, EXERCISE_IMAGE_REQUEST_TIMEOUT_MS)
    })
    return await Promise.race([addPromise, timeoutPromise])
  } finally {
    if (timeoutId !== undefined) clearTimeout(timeoutId)
  }
}

async function removeStaleShellEntries() {
  const cache = await caches.open(SHELL_CACHE)
  const expectedShellUrls = new Set(
    ALL_SHELL_ENTRIES.map((path) => new URL(path, self.location.origin).href),
  )
  const cachedRequests = await cache.keys()

  await Promise.all(
    cachedRequests
      .filter((request) => !expectedShellUrls.has(request.url))
      .map((request) => cache.delete(request)),
  )
}

/*
 * Install in two tiers, because the app shell and the exercise photos are not equally important.
 *
 * `cache.addAll()` is ATOMIC. Precaching all 1,746 bundled images together with the shell meant a
 * single flaky image request - or an origin quota refusal on ~99 MB - rejected the whole install,
 * so the user lost offline support for the ENTIRE app, including the few kilobytes of shell that
 * are what actually make it launch without a network. The optional was holding the essential
 * hostage.
 *
 * The shell stays atomic: if those files cannot be cached there is genuinely no offline app, and
 * the install SHOULD fail so the browser retries. Images are then added best-effort and
 * individually. A photo that fails here is not lost - `cacheFirst` fetches and caches it the first
 * time that exercise is opened online.
 */
async function precacheShell() {
  const cache = await caches.open(SHELL_CACHE)
  await cache.addAll(CORE_SHELL)

  // Batched rather than one Promise per image: firing ~1,750 requests simultaneously is how a
  // large install starts timing out and failing photos that would otherwise have cached fine.
  // The browser's own connection limit would queue them anyway; batching just keeps the pending
  // set small enough that a slow connection does not collapse under it.
  const IMAGE_BATCH_SIZE = 24
  let cached = 0
  let attempted = 0
  for (let start = 0; start < EXERCISE_IMAGE_SHELL.length; start += IMAGE_BATCH_SIZE) {
    const batch = EXERCISE_IMAGE_SHELL.slice(start, start + IMAGE_BATCH_SIZE)
    attempted += batch.length
    const settled = await Promise.allSettled(
      batch.map((path) => cacheExerciseImage(cache, path)),
    )
    cached += settled.filter((result) => result.status === 'fulfilled').length
  }
  const results = { length: attempted }
  const failed = attempted - cached
  if (failed > 0) {
    // Surfaced rather than swallowed: a large number here means the install ran out of quota or
    // connectivity, and those exercises will simply fetch their photos on first view instead.
    console.warn(`[sw] ${failed}/${results.length} bundled exercise images were not precached`)
  }
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    precacheShell().then(() => {
      // Activate the first install immediately; later versions wait for the user to apply them.
      if (!self.registration.active) return self.skipWaiting()
      return undefined
    }),
  )
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key.startsWith(SHELL_CACHE_PREFIX) && key !== SHELL_CACHE)
            .map((key) => caches.delete(key)),
        ),
      )
      .then(removeStaleShellEntries)
      .then(() => self.clients.claim()),
  )
})

self.addEventListener('message', (event) => {
  if (event.data?.type === 'SKIP_WAITING') self.skipWaiting()
})

/*
 * Every lookup ignores `Vary`. Hosts commonly answer static files with `Vary: Origin` (Vite's
 * preview server does, and many CDNs do). The precache requests carry no Origin header, but the
 * built index.html loads its module script and stylesheet with `crossorigin`, so those requests DO
 * carry one - and a Vary-respecting match then misses, falls through to the network, and fails
 * offline. Measured on the production build with the server stopped: the cached shell loaded but
 * index-*.js and index-*.css failed with net::ERR_FAILED and the app rendered a blank screen.
 * These entries are immutable per build (the cache name is content-hashed), so one entry per URL is
 * always the correct answer regardless of request headers.
 */
const MATCH_OPTIONS = { ignoreVary: true }

async function cacheFirst(request) {
  // Never search every cache: while a newer worker is waiting, that could return
  // its shell to an older active worker. The current shell is authoritative for
  // bundled assets; the stable runtime cache retains explicit photo warm-ups.
  let runtimeCache
  try {
    const shellCache = await caches.open(SHELL_CACHE)
    const cached = await shellCache.match(request, MATCH_OPTIONS)
    if (cached) return cached
    runtimeCache = await caches.open(RUNTIME_CACHE)
    const runtimeCached = await runtimeCache.match(request, MATCH_OPTIONS)
    if (runtimeCached) return runtimeCached
  } catch {
    // If CacheStorage is unavailable, keep online app assets loadable.
    return fetch(request)
  }
  const response = await fetch(request)
  if (!response.ok) return response
  runtimeCache.put(request, response.clone()).catch(() => undefined)
  return response
}

async function staleWhileRevalidate(request) {
  const cache = await caches.open(RUNTIME_CACHE)
  const cached = await cache.match(request, MATCH_OPTIONS)
  const fetched = fetch(request).then((response) => {
    if (response.ok) cache.put(request, response.clone()).catch(() => undefined)
    return response
  })
  if (cached) {
    fetched.catch(() => undefined)
    return cached
  }
  return fetched
}

async function navigateWithFallback(request) {
  let cachedShell
  try {
    const shellCache = await caches.open(SHELL_CACHE)
    // Static notices must retain their own content offline. App routes still use the
    // pinned root shell so a waiting worker cannot serve a different build mid-session.
    const shellPath = new URL(request.url).pathname === '/privacy.html' ? '/privacy.html' : '/'
    cachedShell = await shellCache.match(shellPath, MATCH_OPTIONS)
  } catch {
    // A blocked or unavailable CacheStorage must not prevent online recovery.
    cachedShell = undefined
  }
  if (cachedShell) return cachedShell

  try {
    return await fetch(request)
  } catch {
    return new Response(OFFLINE_NAVIGATION_BODY, {
      status: 503,
      headers: { 'Content-Type': 'text/plain; charset=utf-8' },
    })
  }
}

self.addEventListener('fetch', (event) => {
  const { request } = event
  if (request.method !== 'GET') return

  const url = new URL(request.url)

  // A newly activated public worker must not fetch or serve stale exercise photos,
  // including requests from an older open tab still using this origin.
  if (!EXERCISE_PHOTOS_ENABLED && (
    (url.origin === self.location.origin && url.pathname.startsWith(EXERCISE_IMAGE_PATH_PREFIX)) ||
    (url.hostname === 'cdn.jsdelivr.net' &&
      url.pathname.startsWith(EXERCISE_CDN_PATH_PREFIX) &&
      url.pathname.includes('/exercises/'))
  )) {
    event.respondWith(new Response('Exercise photos are not available in this build.', { status: 404 }))
    return
  }

  if (request.mode === 'navigate') {
    event.respondWith(navigateWithFallback(request))
    return
  }

  if (url.origin === self.location.origin) {
    event.respondWith(
      SHELL_PATHS.has(url.pathname) ||
        url.pathname.startsWith(EXERCISE_IMAGE_PATH_PREFIX) ||
        url.pathname.startsWith('/assets/')
        ? cacheFirst(request)
        : staleWhileRevalidate(request),
    )
    return
  }

  if (
    url.hostname === 'cdn.jsdelivr.net' &&
    url.pathname.startsWith(EXERCISE_CDN_PATH_PREFIX) &&
    url.pathname.includes('/exercises/')
  ) {
    event.respondWith(cacheFirst(request))
  }
})
