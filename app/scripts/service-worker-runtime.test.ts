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
