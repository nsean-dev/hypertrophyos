const SHELL_CACHE = 'hypertrophyos-shell-v1'
const RUNTIME_CACHE = 'hypertrophyos-runtime-v1'
const EXERCISE_CDN_PATH_PREFIX = '/gh/yuhonas/free-exercise-db@'
const EXERCISE_IMAGE_PATH_PREFIX = '/exercise-images/'
// Production builds replace this marker with all bundled exercise-image paths.
const EXERCISE_IMAGE_SHELL = []
const OFFLINE_NAVIGATION_BODY =
  'HypertrophyOS is offline and the app shell is not cached. Reconnect and reload.'

const APP_SHELL = [
  '/',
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
  ...EXERCISE_IMAGE_SHELL,
]

async function removeStaleShellEntries() {
  const cache = await caches.open(SHELL_CACHE)
  const expectedShellUrls = new Set(APP_SHELL.map((path) => new URL(path, self.location.origin).href))
  const cachedRequests = await cache.keys()

  await Promise.all(
    cachedRequests
      .filter((request) => !expectedShellUrls.has(request.url))
      .map((request) => cache.delete(request)),
  )
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(SHELL_CACHE)
      .then((cache) => cache.addAll(APP_SHELL))
      .then(() => {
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
            .filter((key) => key !== SHELL_CACHE && key !== RUNTIME_CACHE)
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

async function cacheFirst(request) {
  const cached = await caches.match(request)
  if (cached) return cached
  const response = await fetch(request)
  if (!response.ok) return response
  const cache = await caches.open(RUNTIME_CACHE)
  cache.put(request, response.clone()).catch(() => undefined)
  return response
}

async function staleWhileRevalidate(request) {
  const cache = await caches.open(RUNTIME_CACHE)
  const cached = await cache.match(request)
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
  try {
    return await fetch(request)
  } catch {
    const cachedShell = await caches.match('/')
    if (cachedShell) return cachedShell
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

  if (request.mode === 'navigate') {
    event.respondWith(navigateWithFallback(request))
    return
  }

  if (url.origin === self.location.origin) {
    event.respondWith(
      url.pathname.startsWith(EXERCISE_IMAGE_PATH_PREFIX)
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
