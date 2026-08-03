export type StoragePersistenceStatus = 'persistent' | 'best-effort' | 'unsupported' | 'error'

type StorageManagerLike = {
  persisted?: () => Promise<boolean>
  persist?: () => Promise<boolean>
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
