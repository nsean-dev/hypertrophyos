import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { runInNewContext } from 'node:vm'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cacheImageUrls, RUNTIME_CACHE_NAME } from '../src/lib/offlineImages'

const SERVICE_WORKER_SOURCE = readFileSync(join(process.cwd(), 'public/sw.js'), 'utf8')

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

type ActivateEvent = {
  waitUntil: (promise: Promise<unknown>) => void
}
type ServiceWorkerRuntimeEvent = {
  waitUntil?: (promise: Promise<unknown>) => void
  request?: Request
  respondWith?: (promise: Promise<Response>) => void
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

/* Install must stay independent of the large optional photo catalog. */
function loadInstallHandler() {
  const listeners = new Map<string, (event: ServiceWorkerRuntimeEvent) => void>()
  const added: string[] = []
  const addedAll: string[][] = []
  const shellCache = {
    addAll: vi.fn(async (paths: string[]) => {
      addedAll.push([...paths])
    }),
    add: vi.fn(async (path: string) => {
      added.push(path)
    }),
    match: vi.fn(async () => undefined),
  }
  const runtimeCache = {
    match: vi.fn(async () => undefined),
    put: vi.fn(async () => undefined),
  }
  const caches = {
    open: vi.fn(async (name: string) =>
      name.startsWith('hypertrophyos-shell-') ? shellCache : runtimeCache,
    ),
  }
  const self = {
    registration: { active: null },
    skipWaiting: vi.fn(async () => undefined),
    location: { origin: 'https://example.test' },
    addEventListener: (type: string, listener: (event: ServiceWorkerRuntimeEvent) => void) => {
      listeners.set(type, listener)
    },
  }

  const buildAssetPaths = ['/assets/index-old.js', '/assets/index-old.css']
  const withBuildAssets = SERVICE_WORKER_SOURCE.replace(
    'const BUILD_ASSET_SHELL = []',
    `const BUILD_ASSET_SHELL = ${JSON.stringify(buildAssetPaths)}`,
  )
  if (withBuildAssets === SERVICE_WORKER_SOURCE) {
    throw new Error('application asset shell marker is missing; this test would be vacuous')
  }

  runInNewContext(withBuildAssets, {
    caches,
    self,
    URL: globalThis.URL,
    Request,
    Response,
    fetch: vi.fn(async () => new Response('exercise photo')),
    console: { warn: vi.fn(), log: vi.fn() },
  })

  const handler = listeners.get('install')
  if (!handler) throw new Error('service worker did not register an install handler')
  const fetchHandler = listeners.get('fetch')
  if (!fetchHandler) throw new Error('service worker did not register a fetch handler')
  return { handler, fetchHandler, shellCache, runtimeCache, caches, self, added, addedAll }
}

describe('service worker install', () => {
  it('precaches only the launch-critical shell and does not download exercise photos', async () => {
    const { handler, addedAll, added, shellCache, self } = loadInstallHandler()
    let pending: Promise<unknown> = Promise.resolve()
    handler({ waitUntil: (p) => { pending = p } })
    await pending

    // One atomic addAll for the small shell - never the ~99 MB image catalog.
    expect(addedAll).toHaveLength(1)
    expect(addedAll[0]).toContain('/')
    expect(addedAll[0]).toEqual(expect.arrayContaining(['/assets/index-old.js', '/assets/index-old.css']))
    expect(addedAll[0].some((path) => path.includes('/exercise-images/'))).toBe(false)
    expect(shellCache.add).not.toHaveBeenCalled()
    expect(added).toEqual([])
    expect(self.skipWaiting).toHaveBeenCalledOnce()
  })

  it('fetches exercise photos on demand and stores successful responses in runtime cache', async () => {
    const { fetchHandler, runtimeCache, shellCache } = loadInstallHandler()
    let responsePromise: Promise<Response> | undefined
    fetchHandler({
      request: new Request('https://example.test/exercise-images/on-demand/0.jpg'),
      respondWith(promise: Promise<Response>) {
        responsePromise = promise
      },
    })

    expect(responsePromise).toBeDefined()
    const response = await responsePromise!
    expect(await response.text()).toBe('exercise photo')
    await vi.waitFor(() => expect(runtimeCache.put).toHaveBeenCalledOnce())
    expect(shellCache.add).not.toHaveBeenCalled()
  })

  it('keeps the active worker on its shell while a newer worker is waiting, even when online', async () => {
    const cachesByName = new Map<string, Map<string, Response>>()
    const cacheFor = (name: string) => {
      const entries = cachesByName.get(name) ?? new Map<string, Response>()
      cachesByName.set(name, entries)
      return {
        addAll: vi.fn(async (paths: string[]) => {
          for (const path of paths) entries.set(new URL(path, 'https://example.test').href, new Response(`${name}:${path}`))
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
  it('keeps a prepared bundled photo available after its build shell is replaced', async () => {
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

    const loadWorker = (buildId: string) => {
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
    loadWorker('old')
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

    // A later build no longer lists this image in its shell. Activation prunes only the old
    // build-specific shell; the prepared runtime copy remains available to the new worker.
    const newShell = await caches.open('hypertrophyos-shell-new')
    await newShell.put(new Request(new URL('/', origin)), new Response('new app shell'))
    loadWorker('new')
    let activation: Promise<unknown> | undefined
    activateHandlers.get('new')?.({ waitUntil: (promise) => { activation = promise } })
    expect(activation).toBeDefined()
    await activation

    expect(cacheEntries.has('hypertrophyos-shell-old')).toBe(false)
    expect(cacheEntries.has(RUNTIME_CACHE_NAME)).toBe(true)
    activeBuild = 'new'
    const updatedResponse = await pageFetch(new Request(imageUrl))
    expect(await updatedResponse.text()).toBe('selected photo bytes')
    expect(networkFetch).not.toHaveBeenCalled()
  })
})
