import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { runInNewContext } from 'node:vm'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cacheImageUrls, RUNTIME_CACHE_NAME } from '../src/lib/offlineImages'

// cacheImageUrls seeds the photo an older build cached; photos are switched off in this build.
vi.mock('../src/lib/exercisePhotos', () => ({ EXERCISE_PHOTOS_AVAILABLE: true }))

const SERVICE_WORKER_SOURCE = readFileSync(join(process.cwd(), 'public/sw.js'), 'utf8')

afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

type ActivateEvent = {
  waitUntil: (promise: Promise<unknown>) => void
}

function loadActivateHandler() {
  const listeners = new Map<string, (event: ActivateEvent) => void>()
  const shellCache = {
    keys: vi.fn(async () => [
      { url: 'https://example.test/' },
      { url: 'https://example.test/manifest.webmanifest' },
      { url: 'https://example.test/exercise-images/removed.jpg' },
    ]),
    delete: vi.fn(async () => true),
  }
  const caches = {
    keys: vi.fn(async () => [
      'hypertrophyos-shell-__BUILD_ID__',
      'hypertrophyos-runtime-v1',
      'hypertrophyos-shell-old',
      'unrelated-app-cache',
    ]),
    delete: vi.fn(async () => true),
    open: vi.fn(async () => shellCache),
  }
  const self = {
    clients: { claim: vi.fn(async () => undefined) },
    location: { origin: 'https://example.test' },
    addEventListener: (type: string, listener: (event: ActivateEvent) => void) => {
      listeners.set(type, listener)
    },
  }

  runInNewContext(SERVICE_WORKER_SOURCE, { caches, self, URL: globalThis.URL })

  const activate = listeners.get('activate')
  if (!activate) throw new Error('service worker did not register an activate handler')
  return { activate, caches, shellCache }
}

describe('service worker runtime', () => {
  it('refuses inherited photo requests from both local paths and the legacy CDN in a public build', async () => {
    const listeners = new Map<string, (event: {
      request: Request
      respondWith: (response: Response) => void
    }) => void>()
    const self = {
      location: { origin: 'https://example.test' },
      addEventListener: (type: string, listener: (event: {
        request: Request
        respondWith: (response: Response) => void
      }) => void) => listeners.set(type, listener),
    }
    const fetch = vi.fn()
    const publicWorker = SERVICE_WORKER_SOURCE.replace(
      'const EXERCISE_PHOTOS_ENABLED = true',
      'const EXERCISE_PHOTOS_ENABLED = false',
    )
    expect(publicWorker).not.toBe(SERVICE_WORKER_SOURCE)
    runInNewContext(publicWorker, { self, URL: globalThis.URL, Response: globalThis.Response, fetch })

    const onFetch = listeners.get('fetch')
    if (!onFetch) throw new Error('service worker did not register a fetch handler')
    for (const url of [
      'https://example.test/exercise-images/Bench_Press/0.jpg',
      'https://cdn.jsdelivr.net/gh/yuhonas/free-exercise-db@pinned/exercises/Bench_Press/0.jpg',
    ]) {
      let response: Response | undefined
      onFetch({
        request: new Request(url),
        respondWith(value) { response = value },
      })
      expect(response?.status).toBe(404)
    }
    expect(fetch).not.toHaveBeenCalled()
  })

  it('removes shell entries that a later build no longer ships', async () => {
    const { activate, caches, shellCache } = loadActivateHandler()
    let activation: Promise<unknown> | undefined

    activate({
      waitUntil(promise) {
        activation = promise
      },
    })

    expect(activation).toBeDefined()
    await activation

    expect(caches.delete).toHaveBeenCalledWith('hypertrophyos-shell-old')
    expect(caches.delete).not.toHaveBeenCalledWith('hypertrophyos-shell-__BUILD_ID__')
    expect(caches.delete).not.toHaveBeenCalledWith('hypertrophyos-runtime-v1')
    expect(caches.delete).not.toHaveBeenCalledWith('unrelated-app-cache')
    expect(shellCache.delete).toHaveBeenCalledTimes(1)
    expect(shellCache.delete).toHaveBeenCalledWith({
      url: 'https://example.test/exercise-images/removed.jpg',
    })
  })
})

/*
 * The install used to precache the app shell and all 1,746 bundled exercise images in a single
 * `cache.addAll()`. That call is atomic, so one flaky image - or a quota refusal on ~99 MB - threw
 * away offline support for the WHOLE app, including the handful of shell files that are what let it
 * launch without a network at all. Images are optional reference photos; the shell is not.
 */
function loadInstallHandler(options: {
  failImages?: boolean
  imageCount?: number
  stallImage?: string
} = {}) {
  const imagePaths = Array.from(
    { length: options.imageCount ?? 2 },
    (_, i) => `/exercise-images/e${i}/0.jpg`,
  )
  const listeners = new Map<string, (event: { waitUntil: (p: Promise<unknown>) => void }) => void>()
  const added: string[] = []
  const attempted: string[] = []
  const addedAll: string[][] = []
  const stalledSignals: AbortSignal[] = []
  const warn = vi.fn()
  const shellCache = {
    addAll: vi.fn(async (paths: string[]) => {
      addedAll.push([...paths])
    }),
    add: vi.fn(async (request: string | Request) => {
      const path = typeof request === 'string' ? request : new URL(request.url).pathname
      attempted.push(path)
      if (path === options.stallImage && typeof request !== 'string') {
        stalledSignals.push(request.signal)
        // Simulate an underlying cache request that never settles, even after abort.
        return new Promise<void>(() => {})
      }
      if (options.failImages && path.includes('/exercise-images/')) {
        throw new Error('network blip')
      }
      added.push(path)
    }),
  }
  const caches = { open: vi.fn(async () => shellCache) }
  const self = {
    registration: { active: null },
    skipWaiting: vi.fn(async () => undefined),
    location: { origin: 'https://example.test' },
    addEventListener: (type: string, listener: (event: { waitUntil: (p: Promise<unknown>) => void }) => void) => {
      listeners.set(type, listener)
    },
  }

  /*
   * `public/sw.js` ships the marker `const EXERCISE_IMAGE_SHELL = []`, which vite replaces at build
   * time with an empty list until photo rights are resolved. Running the source as-is would make every image assertion
   * below vacuously true - the first version of this test passed against BOTH the fixed and the
   * broken implementation for exactly that reason. Inject a stand-in list so the test exercises the
   * historical local-photo caching branch without distributing it.
   */
  const buildAssetPaths = ['/assets/index-old.js', '/assets/index-old.css']
  const withImages = SERVICE_WORKER_SOURCE.replace(
    'const EXERCISE_IMAGE_SHELL = []',
    `const EXERCISE_IMAGE_SHELL = ${JSON.stringify(imagePaths)}`,
  ).replace(
    'const BUILD_ASSET_SHELL = []',
    `const BUILD_ASSET_SHELL = ${JSON.stringify(buildAssetPaths)}`,
  )
  if (withImages === SERVICE_WORKER_SOURCE) {
    throw new Error('exercise-image shell marker is missing; this test would be vacuous')
  }

  runInNewContext(withImages, {
    caches,
    self,
    URL: globalThis.URL,
    Request: globalThis.Request,
    AbortController: globalThis.AbortController,
    setTimeout: globalThis.setTimeout,
    clearTimeout: globalThis.clearTimeout,
    console: { warn, log: vi.fn() },
  })

  const handler = listeners.get('install')
  if (!handler) throw new Error('service worker did not register an install handler')
  return { handler, shellCache, caches, self, added, attempted, addedAll, stalledSignals, warn }
}

describe('service worker install', () => {
  it('precaches the launch-critical shell atomically, images individually', async () => {
    const { handler, addedAll, added } = loadInstallHandler()
    let pending: Promise<unknown> = Promise.resolve()
    handler({ waitUntil: (p) => { pending = p } })
    await pending

    // One atomic addAll, and it must be the small shell - not the 1,700-entry image list.
    expect(addedAll).toHaveLength(1)
    expect(addedAll[0]).toContain('/')
    expect(addedAll[0]).toContain('/privacy.html')
    expect(addedAll[0]).toContain('/third-party-notices.txt')
    expect(addedAll[0]).toEqual(expect.arrayContaining(['/assets/index-old.js', '/assets/index-old.css']))
    expect(addedAll[0].some((path) => path.includes('/exercise-images/'))).toBe(false)
    expect(added).toEqual(['/exercise-images/e0/0.jpg', '/exercise-images/e1/0.jpg'])
  })

  it('still installs when bundled images fail, so the app keeps working offline', async () => {
    const { handler, addedAll, self } = loadInstallHandler({ failImages: true })
    let pending: Promise<unknown> = Promise.resolve()
    handler({ waitUntil: (p) => { pending = p } })

    // The whole point: image failures must not reject the install.
    await expect(pending).resolves.not.toThrow()
    expect(addedAll[0].some((path) => path.includes('/exercise-images/'))).toBe(false)
    expect(self.skipWaiting).toHaveBeenCalled()
  })

  /*
   * Images are cached in batches so a large install does not open ~1,750 requests at once. The
   * loop must still cover every image: an off-by-one here would silently drop whole batches from
   * the offline set, which nothing else would notice until a lifter opened one in a basement gym.
   */
  it('caches every image across batch boundaries', async () => {
    const imageCount = 77 // deliberately not a multiple of the batch size
    const { handler, added } = loadInstallHandler({ imageCount })
    let pending: Promise<unknown> = Promise.resolve()
    handler({ waitUntil: (p) => { pending = p } })
    await pending

    expect(added).toHaveLength(imageCount)
    expect(new Set(added).size).toBe(imageCount)
    expect(added).toContain('/exercise-images/e76/0.jpg')
  })

  it('aborts a stalled photo and continues attempting later photos and batches', async () => {
    vi.useFakeTimers()
    const imageCount = 29
    const stalledImage = '/exercise-images/e2/0.jpg'
    const { handler, added, attempted, stalledSignals, self, warn } = loadInstallHandler({
      imageCount,
      stallImage: stalledImage,
    })
    let pending: Promise<unknown> = Promise.resolve()
    handler({ waitUntil: (p) => { pending = p } })

    await vi.advanceTimersByTimeAsync(0)
    expect(stalledSignals).toHaveLength(1)
    await vi.advanceTimersByTimeAsync(15_000)
    await expect(pending).resolves.not.toThrow()

    expect(stalledSignals[0].aborted).toBe(true)
    expect(attempted).toHaveLength(imageCount)
    expect(attempted).toContain('/exercise-images/e28/0.jpg')
    expect(added).toHaveLength(imageCount - 1)
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('1/29'))
    expect(self.skipWaiting).toHaveBeenCalled()
  })

  it('keeps the active worker on its shell while a newer worker is waiting, even when online', async () => {
    const cachesByName = new Map<string, Map<string, Response>>()
    const cacheFor = (name: string) => {
      const entries = cachesByName.get(name) ?? new Map<string, Response>()
      cachesByName.set(name, entries)
      return {
        addAll: vi.fn(async (paths: string[]) => {
          for (const path of paths) {
            const body = path === '/third-party-notices.txt'
              ? 'Third-party software notices\nApache License'
              : `${name}:${path}`
            entries.set(new URL(path, 'https://example.test').href, new Response(body))
          }
        }),
        add: vi.fn(async (path: string) => {
          entries.set(new URL(path, 'https://example.test').href, new Response(`${name}:${path}`))
        }),
        match: vi.fn(async (request: Request | string | { url: string }) => {
          const requestUrl = typeof request === 'string' ? request : request.url
          return entries.get(new URL(requestUrl, 'https://example.test').href)?.clone()
        }),
        keys: vi.fn(async () => [...entries.keys()].map((url) => new Request(url))),
        delete: vi.fn(async (request: Request) => entries.delete(request.url)),
      }
    }
    let cacheStorageUnavailable = false
    const caches = {
      open: vi.fn(async (name: string) => {
        if (cacheStorageUnavailable) throw new Error('CacheStorage unavailable')
        return cacheFor(name)
      }),
      // A global match that would return the waiting worker's shell makes the old
      // implementation fail; workers must address their own shell cache directly.
      match: vi.fn(async () => cachesByName.get('hypertrophyos-shell-new')?.get('https://example.test/')),
      keys: vi.fn(async () => [...cachesByName.keys()]),
      delete: vi.fn(async (name: string) => cachesByName.delete(name)),
    }
    let online = false
    const networkFetch = vi.fn(async () => {
      if (online) return new Response('network:new-deployment')
      throw new Error('offline')
    })
    const listeners = new Map<string, (event: { waitUntil: (promise: Promise<unknown>) => void; request?: Request; respondWith?: (promise: Promise<Response>) => void }) => void>()
    const loadWorker = (buildId: string) => {
      const self = {
        registration: { active: {} },
        location: { origin: 'https://example.test' },
        clients: { claim: vi.fn(async () => undefined) },
        addEventListener: (type: string, listener: (event: { waitUntil: (promise: Promise<unknown>) => void; request?: Request; respondWith?: (promise: Promise<Response>) => void }) => void) => {
          listeners.set(`${buildId}:${type}`, listener)
        },
      }
      const source = SERVICE_WORKER_SOURCE.replace(
        "const CACHE_BUILD_ID = '__BUILD_ID__'",
        `const CACHE_BUILD_ID = '${buildId}'`,
      ).replace(
        'const BUILD_ASSET_SHELL = []',
        `const BUILD_ASSET_SHELL = ['/assets/index-${buildId}.js']`,
      )
      runInNewContext(source, {
        caches,
        self,
        URL: globalThis.URL,
        Response,
        Request,
        fetch: networkFetch,
        console: { warn: vi.fn() },
      })
    }

    loadWorker('old')
    let oldInstall: Promise<unknown> = Promise.resolve()
    listeners.get('old:install')?.({ waitUntil: (promise) => { oldInstall = promise } })
    await oldInstall
    loadWorker('new')
    let newInstall: Promise<unknown> = Promise.resolve()
    listeners.get('new:install')?.({ waitUntil: (promise) => { newInstall = promise } })
    await newInstall

    const oldFetch = listeners.get('old:fetch')
    if (!oldFetch) throw new Error('old worker did not register a fetch handler')
    let response: Response | undefined
    oldFetch({
      waitUntil: vi.fn(),
      request: { method: 'GET', mode: 'navigate', url: 'https://example.test/' } as Request,
      respondWith: (promise) => { response = undefined; void promise.then((value) => { response = value }) },
    })
    await vi.waitFor(() => expect(response).toBeDefined())
    expect(await response!.text()).toBe('hypertrophyos-shell-old:/')

    let privacyResponse: Response | undefined
    oldFetch({
      waitUntil: vi.fn(),
      request: { method: 'GET', mode: 'navigate', url: 'https://example.test/privacy.html' } as Request,
      respondWith: (promise) => { void promise.then((value) => { privacyResponse = value }) },
    })
    await vi.waitFor(() => expect(privacyResponse).toBeDefined())
    expect(await privacyResponse!.text()).toBe('hypertrophyos-shell-old:/privacy.html')

    let licensesResponse: Promise<Response> | undefined
    oldFetch({
      waitUntil: vi.fn(),
      request: { method: 'GET', mode: 'cors', url: 'https://example.test/third-party-notices.txt' } as Request,
      respondWith: (promise) => { licensesResponse = promise },
    })
    await expect(licensesResponse).resolves.toBeInstanceOf(Response)
    expect(await licensesResponse!.then(response => response.text())).toContain('Apache License')
    expect(networkFetch).not.toHaveBeenCalled()

    online = true
    networkFetch.mockClear()
    let onlineResponse: Response | undefined
    oldFetch({
      waitUntil: vi.fn(),
      request: { method: 'GET', mode: 'navigate', url: 'https://example.test/' } as Request,
      respondWith: (promise) => { void promise.then((value) => { onlineResponse = value }) },
    })
    await vi.waitFor(() => expect(onlineResponse).toBeDefined())
    expect(await onlineResponse!.text()).toBe('hypertrophyos-shell-old:/')
    expect(networkFetch).not.toHaveBeenCalled()

    cacheStorageUnavailable = true
    let storageFallback: Promise<Response> | undefined
    oldFetch({
      waitUntil: vi.fn(),
      request: { method: 'GET', mode: 'navigate', url: 'https://example.test/' } as Request,
      respondWith: (promise) => { storageFallback = promise },
    })
    const storageResponse = await storageFallback!
    expect(await storageResponse.text()).toBe('network:new-deployment')
    expect(networkFetch).toHaveBeenCalledOnce()

    let assetFallback: Promise<Response> | undefined
    oldFetch({
      waitUntil: vi.fn(),
      request: { method: 'GET', mode: 'cors', url: 'https://example.test/assets/index-old.js' } as Request,
      respondWith: (promise) => { assetFallback = promise },
    })
    const assetResponse = await assetFallback!
    expect(await assetResponse.text()).toBe('network:new-deployment')
    expect(networkFetch).toHaveBeenCalledTimes(2)

    cacheStorageUnavailable = false

    let instructions: Response | undefined
    oldFetch({
      waitUntil: vi.fn(),
      request: { method: 'GET', mode: 'cors', url: 'https://example.test/exercise-instructions.json' } as Request,
      respondWith: (promise) => { void promise.then((value) => { instructions = value }) },
    })
    await vi.waitFor(() => expect(instructions).toBeDefined())
    expect(await instructions!.text()).toBe('hypertrophyos-shell-old:/exercise-instructions.json')
    expect(caches.match).not.toHaveBeenCalled()
  })
})

describe('service worker and explicit photo preparation integration', () => {
  it('refuses an old cached photo after the photo-free public worker activates', async () => {
    const origin = 'https://example.test'
    const imagePath = '/exercise-images/selected/0.jpg'
    const imageUrl = new URL(imagePath, origin).href
    type CacheRequest = Request | string | { url: string }
    type WorkerEvent = {
      waitUntil?: (promise: Promise<unknown>) => void
      request?: Request
      respondWith?: (promise: Promise<Response>) => void
    }
    type WorkerListener = (event: WorkerEvent) => void

    const cacheEntries = new Map<string, Map<string, Response>>()
    const toUrl = (request: CacheRequest) =>
      new URL(typeof request === 'string' ? request : request.url, origin).href
    const cacheFor = (name: string) => {
      const entries = cacheEntries.get(name) ?? new Map<string, Response>()
      cacheEntries.set(name, entries)
      return {
        match: vi.fn(async (request: CacheRequest) => entries.get(toUrl(request))?.clone()),
        put: vi.fn(async (request: CacheRequest, response: Response) => {
          entries.set(toUrl(request), response.clone())
        }),
        keys: vi.fn(async () => [...entries.keys()].map((url) => new Request(url))),
        delete: vi.fn(async (request: CacheRequest) => entries.delete(toUrl(request))),
        addAll: vi.fn(async (paths: string[]) => {
          for (const path of paths) entries.set(toUrl(path), new Response(`${name}:${path}`))
        }),
        add: vi.fn(async (path: string) => {
          entries.set(toUrl(path), new Response(`${name}:${path}`))
        }),
      }
    }
    const caches = {
      open: vi.fn(async (name: string) => cacheFor(name)),
      keys: vi.fn(async () => [...cacheEntries.keys()]),
      delete: vi.fn(async (name: string) => cacheEntries.delete(name)),
    }
    const fetchHandlers = new Map<string, WorkerListener>()
    const activateHandlers = new Map<string, WorkerListener>()
    const networkFetch = vi.fn(async () => new Response('network fallback'))

    const loadWorker = (buildId: string, imagePaths: string[], photosEnabled = true) => {
      const self = {
        registration: { active: {} },
        location: { origin },
        clients: { claim: vi.fn(async () => undefined) },
        skipWaiting: vi.fn(async () => undefined),
        addEventListener: (type: string, listener: WorkerListener) => {
          if (type === 'fetch') fetchHandlers.set(buildId, listener)
          if (type === 'activate') activateHandlers.set(buildId, listener)
        },
      }
      const source = SERVICE_WORKER_SOURCE
        .replace("const CACHE_BUILD_ID = '__BUILD_ID__'", `const CACHE_BUILD_ID = '${buildId}'`)
        .replace(
          'const EXERCISE_PHOTOS_ENABLED = true',
          `const EXERCISE_PHOTOS_ENABLED = ${photosEnabled}`,
        )
        .replace(
          'const EXERCISE_IMAGE_SHELL = []',
          `const EXERCISE_IMAGE_SHELL = ${JSON.stringify(imagePaths)}`,
        )
      runInNewContext(source, {
        caches,
        self,
        URL: globalThis.URL,
        Request,
        Response,
        fetch: networkFetch,
        console: { warn: vi.fn(), log: vi.fn() },
      })
    }

    // The installed shell already has the bundled image. The page helper sees no runtime copy,
    // so its fetch is intercepted by the active service worker and then written to that runtime.
    const oldShell = await caches.open('hypertrophyos-shell-old')
    await oldShell.put(new Request(imageUrl), new Response('selected photo bytes'))
    loadWorker('old', [imagePath])
    let activeBuild = 'old'
    const pageFetch = vi.fn(async (request: Request) => {
      const handler = fetchHandlers.get(activeBuild)
      if (!handler) throw new Error(`missing fetch handler for ${activeBuild}`)
      let response: Promise<Response> | undefined
      handler({ request, respondWith: (pending) => { response = pending } })
      if (!response) throw new Error('service worker did not handle the bundled image request')
      return response
    })
    vi.stubGlobal('caches', caches)
    vi.stubGlobal('fetch', pageFetch)

    await expect(cacheImageUrls([imageUrl])).resolves.toEqual({
      requested: 1,
      saved: 1,
      failed: 0,
      unsupported: false,
    })
    expect(networkFetch).not.toHaveBeenCalled()
    const runtimeCache = await caches.open(RUNTIME_CACHE_NAME)
    expect(await (await runtimeCache.match(new Request(imageUrl)))?.text()).toBe('selected photo bytes')

    // A public build no longer lists this image. Activation removes the old
    // photo-bearing shell; a previous runtime copy remains user-clearable, but
    // the current public worker must not serve it.
    const newShell = await caches.open('hypertrophyos-shell-new')
    await newShell.put(new Request(new URL('/', origin)), new Response('new app shell'))
    loadWorker('new', [], false)
    let activation: Promise<unknown> | undefined
    activateHandlers.get('new')?.({ waitUntil: (promise) => { activation = promise } })
    expect(activation).toBeDefined()
    await activation

    expect(cacheEntries.has('hypertrophyos-shell-old')).toBe(false)
    expect(cacheEntries.has(RUNTIME_CACHE_NAME)).toBe(true)
    activeBuild = 'new'
    const updatedResponse = await pageFetch(new Request(imageUrl))
    expect(updatedResponse.status).toBe(404)
    expect(await updatedResponse.text()).toContain('Exercise photos are not available')
    expect(networkFetch).not.toHaveBeenCalled()
  })
})
