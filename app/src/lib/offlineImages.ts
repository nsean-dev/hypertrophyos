import { EXERCISE_PHOTOS_AVAILABLE } from './exercisePhotos'

export const RUNTIME_CACHE_NAME = 'hypertrophyos-runtime-v1'
export const LIBRARY_OFFLINE_EXERCISE_LIMIT = 50
const EXERCISE_CDN_ORIGIN = 'https://cdn.jsdelivr.net'
const EXERCISE_CDN_PATH_PREFIX = '/gh/yuhonas/free-exercise-db@'
const EXERCISE_BUNDLE_PATH_PREFIX = '/exercise-images/'

export interface OfflineImageCacheResult {
  requested: number
  saved: number
  failed: number
  unsupported: boolean
}

export interface OfflineImageClearResult {
  removed: number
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

  // Do not make even explicit photo requests from a distributable build.
  if (!EXERCISE_PHOTOS_AVAILABLE) return emptyResult(uniqueUrls.length, true)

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

function isExerciseImageRequest(request: Request): boolean {
  try {
    const url = new URL(request.url)
    const appOrigin = typeof globalThis.location === 'object' ? globalThis.location.origin : ''
    return (
      (url.origin === appOrigin && url.pathname.startsWith(EXERCISE_BUNDLE_PATH_PREFIX)) ||
      (url.origin === EXERCISE_CDN_ORIGIN &&
        url.pathname.startsWith(EXERCISE_CDN_PATH_PREFIX) &&
        url.pathname.includes('/exercises/'))
    )
  } catch {
    return false
  }
}

/** Remove only cached bundled or legacy exercise images, preserving other runtime entries. */
export async function clearCachedExerciseImages(): Promise<OfflineImageClearResult> {
  if (!('caches' in globalThis)) return { removed: 0, unsupported: true }

  try {
    const cache = await globalThis.caches.open(RUNTIME_CACHE_NAME)
    const requests = await cache.keys()
    const exerciseRequests = requests.filter(isExerciseImageRequest)
    const deleted = await Promise.all(exerciseRequests.map((request) => cache.delete(request)))
    return {
      removed: deleted.filter(Boolean).length,
      unsupported: false,
    }
  } catch {
    return { removed: 0, unsupported: true }
  }
}
