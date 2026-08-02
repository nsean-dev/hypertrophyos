export const RUNTIME_CACHE_NAME = 'hypertrophyos-runtime-v1'
export const LIBRARY_OFFLINE_EXERCISE_LIMIT = 50

export interface OfflineImageCacheResult {
  requested: number
  saved: number
  failed: number
  unsupported: boolean
}

function emptyResult(requested: number, unsupported: boolean): OfflineImageCacheResult {
  return { requested, saved: 0, failed: requested, unsupported }
}

/** Save a deduplicated set of resolved exercise image URLs in browser CacheStorage. */
export async function cacheImageUrls(urls: readonly string[]): Promise<OfflineImageCacheResult> {
  const uniqueUrls = [...new Set(urls.filter(Boolean))]

  if (uniqueUrls.length === 0) {
    return { requested: 0, saved: 0, failed: 0, unsupported: false }
  }

  if (!('caches' in globalThis)) {
    return emptyResult(uniqueUrls.length, true)
  }

  let cache: Cache
  try {
    cache = await globalThis.caches.open(RUNTIME_CACHE_NAME)
  } catch {
    return emptyResult(uniqueUrls.length, true)
  }

  let saved = 0
  let failed = 0

  await Promise.all(
    uniqueUrls.map(async (url) => {
      try {
        const request = new Request(url, { method: 'GET' })
        const existing = await cache.match(request)
        if (existing) {
          saved += 1
          return
        }

        const response = await fetch(request)
        if (!response.ok) throw new Error(`Could not cache ${url}`)

        await cache.put(request, response.clone())
        saved += 1
      } catch {
        failed += 1
      }
    }),
  )

  return { requested: uniqueUrls.length, saved, failed, unsupported: false }
}
