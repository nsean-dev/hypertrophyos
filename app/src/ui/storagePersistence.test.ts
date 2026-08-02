import { describe, expect, it, vi } from 'vitest'
import { requestStoragePersistence } from './storagePersistence'

describe('requestStoragePersistence', () => {
  it('reports unsupported when the browser has no persistence API', async () => {
    await expect(requestStoragePersistence(null)).resolves.toBe('unsupported')
    await expect(requestStoragePersistence({})).resolves.toBe('unsupported')
  })

  it('does not request permission when storage is already persistent', async () => {
    const persist = vi.fn().mockResolvedValue(false)
    await expect(
      requestStoragePersistence({ persisted: vi.fn().mockResolvedValue(true), persist }),
    ).resolves.toBe('persistent')
    expect(persist).not.toHaveBeenCalled()
  })

  it('reports granted and denied browser requests', async () => {
    await expect(
      requestStoragePersistence({ persisted: vi.fn().mockResolvedValue(false), persist: vi.fn().mockResolvedValue(true) }),
    ).resolves.toBe('persistent')
    await expect(
      requestStoragePersistence({ persisted: vi.fn().mockResolvedValue(false), persist: vi.fn().mockResolvedValue(false) }),
    ).resolves.toBe('best-effort')
  })

  it('treats browser API failures as advisory errors', async () => {
    await expect(
      requestStoragePersistence({ persisted: vi.fn().mockRejectedValue(new Error('blocked')) }),
    ).resolves.toBe('error')
  })
})
