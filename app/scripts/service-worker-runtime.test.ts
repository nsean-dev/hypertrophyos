import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { runInNewContext } from 'node:vm'
import { describe, expect, it, vi } from 'vitest'

const SERVICE_WORKER_SOURCE = readFileSync(join(process.cwd(), 'public/sw.js'), 'utf8')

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
      'hypertrophyos-shell-v1',
      'hypertrophyos-runtime-v1',
      'hypertrophyos-shell-old',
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
    expect(caches.delete).not.toHaveBeenCalledWith('hypertrophyos-shell-v1')
    expect(caches.delete).not.toHaveBeenCalledWith('hypertrophyos-runtime-v1')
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
function loadInstallHandler(options: { failImages?: boolean; imageCount?: number } = {}) {
  const imagePaths = Array.from(
    { length: options.imageCount ?? 2 },
    (_, i) => `/exercise-images/e${i}/0.jpg`,
  )
  const listeners = new Map<string, (event: { waitUntil: (p: Promise<unknown>) => void }) => void>()
  const added: string[] = []
  const addedAll: string[][] = []
  const shellCache = {
    addAll: vi.fn(async (paths: string[]) => {
      addedAll.push([...paths])
    }),
    add: vi.fn(async (path: string) => {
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
   * time with the real 1,746-entry list. Running the source as-is would make every image assertion
   * below vacuously true - the first version of this test passed against BOTH the fixed and the
   * broken implementation for exactly that reason. Inject a stand-in list so the test exercises the
   * shape the user actually installs.
   */
  const withImages = SERVICE_WORKER_SOURCE.replace(
    'const EXERCISE_IMAGE_SHELL = []',
    `const EXERCISE_IMAGE_SHELL = ${JSON.stringify(imagePaths)}`,
  )
  if (withImages === SERVICE_WORKER_SOURCE) {
    throw new Error('exercise-image shell marker is missing; this test would be vacuous')
  }

  runInNewContext(withImages, {
    caches,
    self,
    URL: globalThis.URL,
    console: { warn: vi.fn(), log: vi.fn() },
  })

  const handler = listeners.get('install')
  if (!handler) throw new Error('service worker did not register an install handler')
  return { handler, shellCache, caches, self, added, addedAll }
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
})
