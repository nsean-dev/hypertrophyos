import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  cacheImageUrls,
  clearCachedExerciseImages,
  RUNTIME_CACHE_NAME,
} from './offlineImages'

// These tests cover the photo plumbing, which stays in place while photos are switched off.
vi.mock('./exercisePhotos', () => ({ EXERCISE_PHOTOS_AVAILABLE: true }))

describe('offline image cache', () => {
  afterEach(() => {
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  })

  it('treats empty URLs as a no-op without opening CacheStorage or fetching', async () => {
    const open = vi.fn()
    const fetchMock = vi.fn()
    vi.stubGlobal('caches', { open })
    vi.stubGlobal('fetch', fetchMock)

    await expect(cacheImageUrls(['', ''])).resolves.toEqual({
      requested: 0,
      saved: 0,
      failed: 0,
      unsupported: false,
    })
    expect(open).not.toHaveBeenCalled()
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('reports CacheStorage open failures as unsupported without fetching', async () => {
    const open = vi.fn().mockRejectedValue(new Error('CacheStorage unavailable'))
    const fetchMock = vi.fn()
    vi.stubGlobal('caches', { open })
    vi.stubGlobal('fetch', fetchMock)

    await expect(
      cacheImageUrls(['https://cdn.example/one.jpg', 'https://cdn.example/two.jpg']),
    ).resolves.toEqual({
      requested: 2,
      saved: 0,
      failed: 2,
      unsupported: true,
    })
    expect(open).toHaveBeenCalledOnce()
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('deduplicates URLs and counts existing cache entries as saved', async () => {
    const match = vi.fn(async (request: Request) =>
      request.url.endsWith('/already.jpg') ? new Response('cached') : undefined,
    )
    const put = vi.fn(async () => undefined)
    const open = vi.fn(async (name: string) => {
      expect(name).toBe(RUNTIME_CACHE_NAME)
      return { match, put } as unknown as Cache
    })
    const fetchMock = vi.fn(async () => new Response('image'))
    vi.stubGlobal('caches', { open })
    vi.stubGlobal('fetch', fetchMock)

    await expect(
      cacheImageUrls([
        'https://cdn.example/already.jpg',
        'https://cdn.example/new.jpg',
        'https://cdn.example/new.jpg',
      ]),
    ).resolves.toEqual({ requested: 2, saved: 2, failed: 0, unsupported: false })

    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(put).toHaveBeenCalledTimes(1)
  })

  it('reports individual fetch failures without losing successful saves', async () => {
    const match = vi.fn(async () => undefined)
    const put = vi.fn(async () => undefined)
    const open = vi.fn(async () => ({ match, put }) as unknown as Cache)
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(new Response('image'))
      .mockResolvedValueOnce(new Response('missing', { status: 404 }))
    vi.stubGlobal('caches', { open })
    vi.stubGlobal('fetch', fetchMock)

    await expect(
      cacheImageUrls(['https://cdn.example/ok.jpg', 'https://cdn.example/missing.jpg']),
    ).resolves.toEqual({ requested: 2, saved: 1, failed: 1, unsupported: false })
  })

  it('reports CacheStorage as unavailable when the browser does not expose it', async () => {
    vi.stubGlobal('caches', undefined)

    await expect(cacheImageUrls(['https://cdn.example/image.jpg'])).resolves.toEqual({
      requested: 1,
      saved: 0,
      failed: 1,
      unsupported: true,
    })
  })

  it('clears only known bundled or legacy exercise entries from the runtime cache', async () => {
    const bundledExerciseImageUrl = new URL(
      '/exercise-images/Bench_Press/0.jpg',
      globalThis.location.origin,
    ).toString()
    const legacyExerciseImageUrl =
      'https://cdn.jsdelivr.net/gh/yuhonas/free-exercise-db@abc123/exercises/Bench_Press/0.jpg'
    const keys = vi.fn(async () => [
      new Request('https://app.example/'),
      new Request(bundledExerciseImageUrl),
      new Request(legacyExerciseImageUrl),
      new Request('https://cdn.example/unrelated.jpg'),
    ])
    const deleteMock = vi.fn(async (_request: Request) => true)
    const open = vi.fn(async (name: string) => {
      expect(name).toBe(RUNTIME_CACHE_NAME)
      return { keys, delete: deleteMock } as unknown as Cache
    })
    vi.stubGlobal('caches', { open })

    await expect(clearCachedExerciseImages()).resolves.toEqual({
      removed: 2,
      unsupported: false,
    })
    expect(deleteMock).toHaveBeenCalledTimes(2)
    const deletedUrls = deleteMock.mock.calls.map((call) => call[0].url)
    expect(new Set(deletedUrls)).toEqual(new Set([bundledExerciseImageUrl, legacyExerciseImageUrl]))
  })

  it('reports CacheStorage as unavailable when clearing is not supported', async () => {
    vi.stubGlobal('caches', undefined)

    await expect(clearCachedExerciseImages()).resolves.toEqual({
      removed: 0,
      unsupported: true,
    })
  })
})

/*
 * The suite above covers a failing fetch. It does not cover a failing PUT, and those are not the
 * same failure: a quota rejection happens AFTER a successful fetch, on the write itself. That is
 * the likeliest real-world failure here - the library caches up to LIBRARY_OFFLINE_EXERCISE_LIMIT
 * images, and a phone low on space rejects the write while every fetch still succeeds.
 *
 * What must hold is that a rejected write is reported as a failure rather than thrown, that it does
 * not take the other images down with it, and that it stays distinguishable from "this browser has
 * no CacheStorage" - because the two ask the user for different things.
 */
describe('offline image cache: a rejected write is a failure, not a crash', () => {
  afterEach(() => {
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  })

  function withCache(put: (request: Request, response: Response) => Promise<void>) {
    const match = vi.fn(async () => undefined)
    const open = vi.fn(async () => ({ match, put }) as unknown as Cache)
    vi.stubGlobal('caches', { open })
    vi.stubGlobal('fetch', vi.fn(async () => new Response('image')))
  }

  it('counts a quota rejection as failed without losing the images that did fit', async () => {
    const put = vi.fn(async (request: Request) => {
      if (request.url.endsWith('/full.jpg')) {
        throw new DOMException('Quota exceeded', 'QuotaExceededError')
      }
    })
    withCache(put)

    await expect(
      cacheImageUrls([
        'https://cdn.example/fits.jpg',
        'https://cdn.example/full.jpg',
        'https://cdn.example/also-fits.jpg',
      ]),
    ).resolves.toEqual({ requested: 3, saved: 2, failed: 1, unsupported: false })
    expect(put).toHaveBeenCalledTimes(3)
  })

  it('keeps a fully rejected write distinguishable from a browser without CacheStorage', async () => {
    withCache(async () => {
      throw new DOMException('Quota exceeded', 'QuotaExceededError')
    })

    // Every image failed, but CacheStorage itself answered - so this is a storage problem the user
    // can fix by freeing space, not an unsupported browser. `unsupported` must stay false.
    await expect(
      cacheImageUrls(['https://cdn.example/one.jpg', 'https://cdn.example/two.jpg']),
    ).resolves.toEqual({ requested: 2, saved: 0, failed: 2, unsupported: false })
  })
})
