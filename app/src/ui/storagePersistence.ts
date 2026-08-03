export type StoragePersistenceStatus = 'persistent' | 'best-effort' | 'unsupported' | 'error'

export const STORAGE_WARNING_PERCENT = 80

export interface StorageEstimateValue {
  usageBytes: number
  quotaBytes: number
  percentUsed: number
}

export type StorageEstimateStatus = StorageEstimateValue | 'unsupported' | 'error'

type StorageManagerLike = {
  persisted?: () => Promise<boolean>
  persist?: () => Promise<boolean>
  estimate?: () => Promise<{ usage?: number; quota?: number }>
}

function browserStorage(): StorageManagerLike | null {
  if (typeof navigator === 'undefined') return null
  return navigator.storage ?? null
}

/** Read the browser's current persistence state without requesting permission. */
export async function inspectStoragePersistence(
  manager: StorageManagerLike | null = browserStorage(),
): Promise<StoragePersistenceStatus> {
  if (typeof manager?.persisted !== 'function') return 'unsupported'

  try {
    return (await manager.persisted()) ? 'persistent' : 'best-effort'
  } catch {
    return 'error'
  }
}

/** Best-effort protection for the local IndexedDB source of truth. */
export async function requestStoragePersistence(
  manager: StorageManagerLike | null = browserStorage(),
): Promise<StoragePersistenceStatus> {
  const current = await inspectStoragePersistence(manager)
  if (current !== 'best-effort') return current
  if (typeof manager?.persist !== 'function') return 'unsupported'

  try {
    return (await manager.persist()) ? 'persistent' : 'best-effort'
  } catch {
    return 'error'
  }
}

/** Read the browser's origin-wide usage/quota estimate without requesting permission. */
export async function inspectStorageEstimate(
  manager: StorageManagerLike | null = browserStorage(),
): Promise<StorageEstimateStatus> {
  if (typeof manager?.estimate !== 'function') return 'unsupported'

  try {
    const estimate = await manager.estimate()
    const usageBytes = estimate.usage
    const quotaBytes = estimate.quota
    if (
      !Number.isFinite(usageBytes) ||
      usageBytes == null ||
      usageBytes < 0 ||
      !Number.isFinite(quotaBytes) ||
      quotaBytes == null ||
      quotaBytes <= 0
    ) {
      return 'error'
    }
    return {
      usageBytes,
      quotaBytes,
      percentUsed: Math.min(100, Math.max(0, Math.round((usageBytes / quotaBytes) * 100))),
    }
  } catch {
    return 'error'
  }
}
