// @vitest-environment node

// The destructive operation is tested only against fake IndexedDB, never a user's origin.
import 'fake-indexeddb/auto'
import Dexie from 'dexie'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { REST_TIMER_STORAGE_KEY } from '../lib/restTimerPersistence'
import { exportHypertrophyOSBackup, restoreHypertrophyOSBackup } from './operations'
import { db, eraseLocalUserData, WorkoutDB } from './db'

const LEGACY_NAME = 'workout-app'

describe('same-device user-data erasure with real Dexie behavior', () => {
  const timerValues = new Map<string, string>()

  beforeEach(async () => {
    await db.delete()
    await Dexie.delete(LEGACY_NAME)
    await db.open()
    timerValues.clear()
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => timerValues.get(key) ?? null,
      setItem: (key: string, value: string) => { timerValues.set(key, value) },
      removeItem: (key: string) => { timerValues.delete(key) },
    })
  })

  afterEach(async () => {
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
    await db.delete()
    await Dexie.delete(LEGACY_NAME)
  })

  it('removes every source table, legacy copy, and rest-timer record', async () => {
    // A whole-database deletion must keep pace as more user-owned tables are added.
    expect(db.tables).toHaveLength(16)
    await Promise.all(db.tables.map((table) => table.put({ id: `seed-${table.name}` } as never)))
    const legacy = new WorkoutDB(LEGACY_NAME)
    await legacy.workouts.put({ id: 'old-workout' } as never)
    legacy.close()
    timerValues.set(REST_TIMER_STORAGE_KEY, '{"workoutId":"old-workout"}')

    await eraseLocalUserData()

    expect(await Dexie.exists(LEGACY_NAME)).toBe(false)
    expect(await Dexie.exists('hypertrophyos')).toBe(false)
    expect(timerValues.has(REST_TIMER_STORAGE_KEY)).toBe(false)
  })

  it('keeps both databases if rest-timer storage rejects removal', async () => {
    await db.workouts.put({ id: 'current-workout' } as never)
    const legacy = new WorkoutDB(LEGACY_NAME)
    await legacy.workouts.put({ id: 'old-workout' } as never)
    legacy.close()
    vi.stubGlobal('localStorage', { removeItem: () => { throw new Error('blocked') } })

    await expect(eraseLocalUserData()).rejects.toThrow('Could not clear local rest-timer storage')

    expect(await Dexie.exists('hypertrophyos')).toBe(true)
    expect(await Dexie.exists(LEGACY_NAME)).toBe(true)
    expect(await db.workouts.get('current-workout')).toBeDefined()
  })

  it('does not delete current records when deleting the legacy copy fails', async () => {
    await db.workouts.put({ id: 'current-workout' } as never)
    const legacy = new WorkoutDB(LEGACY_NAME)
    await legacy.workouts.put({ id: 'old-workout' } as never)
    legacy.close()
    const deletion = vi.spyOn(Dexie, 'delete').mockRejectedValueOnce(new Error('legacy blocked'))

    await expect(eraseLocalUserData()).rejects.toThrow('legacy blocked')

    expect(deletion).toHaveBeenCalledWith(LEGACY_NAME)
    expect(await db.workouts.get('current-workout')).toBeDefined()
  })

  it('waits for a blocked legacy connection before touching the current database', async () => {
    await db.workouts.put({ id: 'current-workout' } as never)
    const legacy = new WorkoutDB(LEGACY_NAME)
    await legacy.workouts.put({ id: 'old-workout' } as never)
    legacy.close()

    // A raw connection deliberately ignores versionchange, like another tab that has not closed.
    const openRequest = indexedDB.open(LEGACY_NAME)
    const hold = await new Promise<IDBDatabase>((resolve, reject) => {
      openRequest.onsuccess = () => resolve(openRequest.result)
      openRequest.onerror = () => reject(openRequest.error)
    })
    let signalBlock: () => void = () => undefined
    const blocked = new Promise<void>((resolve) => { signalBlock = resolve })
    hold.onversionchange = () => signalBlock()

    const erase = eraseLocalUserData()
    try {
      await blocked
      expect(await db.workouts.get('current-workout')).toBeDefined()
      expect(hold.name).toBe(LEGACY_NAME)
    } finally {
      hold.close()
    }

    await erase
    expect(await Dexie.exists('hypertrophyos')).toBe(false)
    expect(await Dexie.exists(LEGACY_NAME)).toBe(false)
  })

  it('can restore a pre-erasure backup without changing its format', async () => {
    await db.settings.put({
      id: 'singleton', units: 'lb', defaultRestSeconds: 90, bodyweightKg: 81,
      onboardingCompletedAt: 1,
    })
    const backup = await exportHypertrophyOSBackup()

    await eraseLocalUserData()
    expect(await Dexie.exists('hypertrophyos')).toBe(false)

    // The UI reloads after erasure; reopening here models the fresh app instance.
    await db.open()
    await restoreHypertrophyOSBackup(backup)
    expect(await db.settings.get('singleton')).toMatchObject({ bodyweightKg: 81, units: 'lb' })
  })
})
