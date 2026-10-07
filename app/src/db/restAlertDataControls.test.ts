// @vitest-environment node

// Exercise the real Dexie operations and native alert queue against isolated storage.
import 'fake-indexeddb/auto'
import Dexie from 'dexie'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { db, eraseLocalUserData } from './db'
import { exportHypertrophyOSBackup, restoreHypertrophyOSBackup } from './operations/backup'
import { cancelNativeRestAlert, REST_ALERT_NOTIFICATION_ID, scheduleNativeRestAlert } from '../lib/nativeRestAlert'
import { REST_TIMER_STORAGE_KEY, saveRestTimer } from '../lib/restTimerPersistence'

const native = vi.hoisted(() => ({
  pending: new Set<number>(),
  cancellation: null as Promise<void> | null,
}))
vi.mock('../lib/platform', () => ({ isNativeApp: () => true }))
vi.mock('@capacitor/local-notifications', () => ({
  LocalNotifications: {
    checkPermissions: async () => ({ display: 'granted' }),
    schedule: async ({ notifications }: { notifications: { id: number }[] }) => {
      for (const notification of notifications) native.pending.add(notification.id)
    },
    cancel: async ({ notifications }: { notifications: { id: number }[] }) => {
      if (native.cancellation) await native.cancellation
      for (const notification of notifications) native.pending.delete(notification.id)
    },
  },
}))

describe('rest cleanup when replacing or erasing user data', () => {
  const storage = new Map<string, string>()

  beforeEach(async () => {
    await cancelNativeRestAlert()
    await db.delete()
    await Dexie.delete('workout-app')
    await db.open()
    storage.clear()
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => storage.get(key) ?? null,
      setItem: (key: string, value: string) => { storage.set(key, value) },
      removeItem: (key: string) => { storage.delete(key) },
    })
  })

  afterEach(async () => {
    vi.restoreAllMocks()
    native.cancellation = null
    await cancelNativeRestAlert()
    vi.unstubAllGlobals()
    await db.delete()
    await Dexie.delete('workout-app')
  })

  async function startRest() {
    await db.workouts.put({
      id: 'current', name: 'Current workout', source: 'manual', status: 'in_progress',
      startedAt: Date.now(), completedAt: null,
      programId: null, programTemplateId: null, programCycleIndex: null,
    })
    const deadlineMs = Date.now() + 60_000
    saveRestTimer({ workoutId: 'current', totalSeconds: 60, deadlineMs })
    await scheduleNativeRestAlert(deadlineMs)
    expect(native.pending.has(REST_ALERT_NOTIFICATION_ID)).toBe(true)
  }

  it('ends the current rest after a committed restore, even if the backup contains the same workout', async () => {
    await startRest()
    const backup = await exportHypertrophyOSBackup()

    await restoreHypertrophyOSBackup(backup)

    expect(await db.workouts.get('current')).toBeDefined()
    expect(storage.has(REST_TIMER_STORAGE_KEY)).toBe(false)
    await vi.waitFor(() => expect(native.pending.size).toBe(0))
  })

  it('cancels a native alert after restore even when the timer record is missing', async () => {
    const backup = await exportHypertrophyOSBackup()
    await startRest()
    storage.clear()

    await restoreHypertrophyOSBackup(backup)

    expect(await db.workouts.count()).toBe(0)
    await vi.waitFor(() => expect(native.pending.size).toBe(0))
  })

  it('preserves the current rest when a backup is rejected', async () => {
    await startRest()

    await expect(restoreHypertrophyOSBackup('{')).rejects.toThrow()

    expect(await db.workouts.get('current')).toBeDefined()
    expect(storage.has(REST_TIMER_STORAGE_KEY)).toBe(true)
    expect(native.pending.has(REST_ALERT_NOTIFICATION_ID)).toBe(true)
  })

  it('preserves the current rest when the restore transaction rolls back', async () => {
    await startRest()
    const backup = await exportHypertrophyOSBackup()
    vi.spyOn(db.workouts, 'bulkPut').mockRejectedValueOnce(new Error('write failed'))

    await expect(restoreHypertrophyOSBackup(backup)).rejects.toThrow('write failed')

    expect(await db.workouts.get('current')).toBeDefined()
    expect(storage.has(REST_TIMER_STORAGE_KEY)).toBe(true)
    expect(native.pending.has(REST_ALERT_NOTIFICATION_ID)).toBe(true)
  })

  it('cancels the pending alert after successful erasure', async () => {
    await startRest()

    await eraseLocalUserData()

    expect(await Dexie.exists('hypertrophyos')).toBe(false)
    expect(storage.has(REST_TIMER_STORAGE_KEY)).toBe(false)
    await vi.waitFor(() => expect(native.pending.size).toBe(0))
  })

  it('finishes native cancellation before erasure resolves and Settings can reload', async () => {
    await startRest()
    let release: () => void = () => undefined
    native.cancellation = new Promise<void>((resolve) => { release = resolve })
    let completed = false
    const erasure = eraseLocalUserData().then(() => { completed = true })

    try {
      await vi.waitFor(async () => expect(await Dexie.exists('hypertrophyos')).toBe(false))
      expect(completed).toBe(false)
      expect(native.pending.has(REST_ALERT_NOTIFICATION_ID)).toBe(true)
    } finally {
      release()
    }
    await erasure
    expect(native.pending.size).toBe(0)
  })

  it('keeps the alert and data when erasure fails before deleting the databases', async () => {
    await startRest()
    vi.stubGlobal('localStorage', { removeItem: () => { throw new Error('storage blocked') } })

    await expect(eraseLocalUserData()).rejects.toThrow('Could not clear local rest-timer storage')

    expect(await db.workouts.get('current')).toBeDefined()
    expect(native.pending.has(REST_ALERT_NOTIFICATION_ID)).toBe(true)
  })
})
