import { afterEach, describe, expect, it, vi } from 'vitest'
import { cacheImageUrls, RUNTIME_CACHE_NAME } from './offlineImages'

describe('cacheImageUrls', () => {
  afterEach(() => {
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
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
})
