export type StoragePersistenceStatus = 'persistent' | 'best-effort' | 'unsupported' | 'error'

type StorageManagerLike = {
  persisted?: () => Promise<boolean>
  persist?: () => Promise<boolean>
}

function browserStorage(): StorageManagerLike | null {
  if (typeof navigator === 'undefined') return null
  return navigator.storage ?? null
}

/** Best-effort protection for the local IndexedDB source of truth. */
export async function requestStoragePersistence(
  manager: StorageManagerLike | null = browserStorage(),
): Promise<StoragePersistenceStatus> {
  if (typeof manager?.persisted !== 'function') return 'unsupported'

  try {
    if (await manager.persisted()) return 'persistent'
    if (typeof manager.persist !== 'function') return 'unsupported'
    return (await manager.persist()) ? 'persistent' : 'best-effort'
  } catch {
    return 'error'
  }
}
