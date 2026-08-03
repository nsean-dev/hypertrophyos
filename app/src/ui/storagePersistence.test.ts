import { describe, expect, it, vi } from 'vitest'
import {
  inspectStorageEstimate,
  inspectStoragePersistence,
  requestStoragePersistence,
  STORAGE_WARNING_PERCENT,
} from './storagePersistence'

describe('inspectStoragePersistence', () => {
  it('reads the current state without requesting persistence', async () => {
    const persist = vi.fn().mockResolvedValue(true)
    const manager = { persisted: vi.fn().mockResolvedValue(false), persist }

    await expect(inspectStoragePersistence(manager)).resolves.toBe('best-effort')
    expect(persist).not.toHaveBeenCalled()
  })

  it('reports persistent, unsupported, and error states', async () => {
    await expect(inspectStoragePersistence({ persisted: vi.fn().mockResolvedValue(true) })).resolves.toBe('persistent')
    await expect(inspectStoragePersistence(null)).resolves.toBe('unsupported')
    await expect(inspectStoragePersistence({ persisted: vi.fn().mockRejectedValue(new Error('blocked')) })).resolves.toBe('error')
  })
})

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

describe('inspectStorageEstimate', () => {
  it('reads and normalizes the browser origin usage estimate', async () => {
    await expect(
      inspectStorageEstimate({ estimate: vi.fn().mockResolvedValue({ usage: 512, quota: 1000 }) }),
    ).resolves.toEqual({ usageBytes: 512, quotaBytes: 1000, percentUsed: 51 })
  })

  it('caps over-quota percentages and keeps the warning threshold explicit', async () => {
    expect(STORAGE_WARNING_PERCENT).toBe(80)
    await expect(
      inspectStorageEstimate({ estimate: vi.fn().mockResolvedValue({ usage: 1200, quota: 1000 }) }),
    ).resolves.toMatchObject({ usageBytes: 1200, quotaBytes: 1000, percentUsed: 100 })
  })

  it('reports unsupported and malformed browser estimates without throwing', async () => {
    await expect(inspectStorageEstimate(null)).resolves.toBe('unsupported')
    await expect(
      inspectStorageEstimate({ estimate: vi.fn().mockResolvedValue({ usage: 10 }) }),
    ).resolves.toBe('error')
    await expect(
      inspectStorageEstimate({ estimate: vi.fn().mockRejectedValue(new Error('blocked')) }),
    ).resolves.toBe('error')
  })
})
