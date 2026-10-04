// @vitest-environment jsdom

import '@testing-library/jest-dom/vitest'
import { act, cleanup, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import RestTimer from './RestTimer'
import { cancelNativeRestAlert, REST_ALERT_NOTIFICATION_ID } from '../../lib/nativeRestAlert'
import { endRestForWorkout } from '../../lib/restSession'
import { REST_TIMER_STORAGE_KEY, saveRestTimer } from '../../lib/restTimerPersistence'

const native = vi.hoisted(() => ({
  pending: new Set<number>(), cancellation: null as Promise<void> | null,
  extras: new Map<number, { workoutId?: string }>(),
  pendingRead: null as Promise<void> | null, reads: 0,
  cancels: 0, schedules: 0,
}))
vi.mock('../../lib/platform', () => ({ isNativeApp: () => true }))
vi.mock('@capacitor/local-notifications', () => ({
  LocalNotifications: {
    checkPermissions: async () => ({ display: 'granted' }),
    getPending: async () => {
      native.reads++
      if (native.pendingRead) await native.pendingRead
      return { notifications: [...native.pending].map(id => ({ id, extra: native.extras.get(id) })) }
    },
    cancel: async ({ notifications }: { notifications: { id: number }[] }) => {
      native.cancels++
      if (native.cancellation) await native.cancellation
      for (const notification of notifications) {
        native.pending.delete(notification.id)
        native.extras.delete(notification.id)
      }
    },
    schedule: async ({ notifications }: { notifications: { id: number; extra?: { workoutId: string } }[] }) => {
      native.schedules++
      for (const notification of notifications) {
        native.pending.add(notification.id)
        native.extras.set(notification.id, notification.extra ?? {})
      }
    },
  },
}))

describe('ending native rest when timer storage fails', () => {
  beforeEach(async () => {
    await cancelNativeRestAlert()
    localStorage.clear()
    native.cancels = 0
    native.schedules = 0
    native.reads = 0
  })

  afterEach(async () => {
    cleanup()
    native.cancellation = null
    native.pendingRead = null
    vi.restoreAllMocks()
    await cancelNativeRestAlert()
  })

  function blockTimerWrites() {
    const setItem = Storage.prototype.setItem
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(function (this: Storage, key, value) {
      if (key === REST_TIMER_STORAGE_KEY) throw new DOMException('Full', 'QuotaExceededError')
      setItem.call(this, key, value)
    })
  }

  async function startRest(workoutId = 'active') {
    await act(async () => { render(<RestTimer seconds={60} startToken={1} workoutId={workoutId} />) })
    await vi.waitFor(() => expect(native.pending.has(REST_ALERT_NOTIFICATION_ID)).toBe(true))
    expect(screen.getByText('Resting')).toBeVisible()
  }

  it('cancels the running workout alert after a quota failure without breaking its countdown', async () => {
    blockTimerWrites()
    await startRest()
    expect(localStorage.getItem(REST_TIMER_STORAGE_KEY)).toBeNull()

    endRestForWorkout('active')

    await vi.waitFor(() => expect(native.pending.size).toBe(0))
  })

  it('cancels the running workout alert when storage cannot be read', async () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('Unavailable') })
    await startRest()

    endRestForWorkout('active')

    await vi.waitFor(() => expect(native.pending.size).toBe(0))
  })

  it('keeps another workout alert when no persisted record is available', async () => {
    blockTimerWrites()
    await startRest()

    endRestForWorkout('other')
    // Drain the real queue before asserting that no cancellation changed the simulated OS state.
    await act(async () => {})

    expect(native.pending.has(REST_ALERT_NOTIFICATION_ID)).toBe(true)
    expect(native.cancels).toBe(1) // Only the replacement cancel that precedes scheduling.
  })

  it('does not cancel the new alert when a failed write left an older workout record behind', async () => {
    saveRestTimer({ workoutId: 'older', deadlineMs: Date.now() + 60_000, totalSeconds: 60 })
    blockTimerWrites()
    await startRest()

    endRestForWorkout('older')
    await act(async () => {})

    expect(localStorage.getItem(REST_TIMER_STORAGE_KEY)).toBeNull()
    expect(native.pending.has(REST_ALERT_NOTIFICATION_ID)).toBe(true)
  })

  it('still cancels a persisted workout alert after an app relaunch lost the live identity', async () => {
    saveRestTimer({ workoutId: 'active', deadlineMs: Date.now() + 60_000, totalSeconds: 60 })
    native.pending.add(REST_ALERT_NOTIFICATION_ID)
    await act(async () => { render(<RestTimer seconds={60} startToken={0} workoutId="active" />) })

    endRestForWorkout('active')

    await vi.waitFor(() => expect(native.pending.size).toBe(0))
    expect(localStorage.getItem(REST_TIMER_STORAGE_KEY)).toBeNull()
  })

  it('cancels its OS alert after relaunch even when no timer record could be saved', async () => {
    blockTimerWrites()
    await startRest()
    cleanup()
    vi.resetModules()
    const { endRestForWorkout: endAfterRelaunch } = await import('../../lib/restSession')

    endAfterRelaunch('active')

    await vi.waitFor(() => expect(native.pending.size).toBe(0))
  })

  it('keeps the newer OS alert after relaunch when an older timer record survived a failed write', async () => {
    saveRestTimer({ workoutId: 'older', deadlineMs: Date.now() + 60_000, totalSeconds: 60 })
    blockTimerWrites()
    await startRest()
    cleanup()
    vi.resetModules()
    const { endRestForWorkout: endAfterRelaunch } = await import('../../lib/restSession')

    await act(async () => { endAfterRelaunch('older') })

    expect(localStorage.getItem(REST_TIMER_STORAGE_KEY)).toBeNull()
    expect(native.pending.has(REST_ALERT_NOTIFICATION_ID)).toBe(true)
  })

  it('keeps a new rest that starts while relaunch cleanup is reading pending OS alerts', async () => {
    blockTimerWrites()
    await startRest()
    cleanup()
    vi.resetModules()
    const { endRestForWorkout: endAfterRelaunch } = await import('../../lib/restSession')
    const { scheduleNativeRestAlert } = await import('../../lib/nativeRestAlert')
    let release: () => void = () => undefined
    native.pendingRead = new Promise<void>((resolve) => { release = resolve })
    endAfterRelaunch('active')
    await vi.waitFor(() => expect(native.reads).toBe(1))

    const nextRest = scheduleNativeRestAlert(Date.now() + 60_000, 'next')
    release()
    await nextRest

    expect(native.pending.has(REST_ALERT_NOTIFICATION_ID)).toBe(true)
    expect(native.extras.get(REST_ALERT_NOTIFICATION_ID)?.workoutId).toBe('next')
    expect(native.cancels).toBe(2) // Replacement cancellations for the two starts only.
  })

  it('supersedes an in-flight schedule when its workout ends without persistence', async () => {
    blockTimerWrites()
    let release: () => void = () => undefined
    native.cancellation = new Promise<void>((resolve) => { release = resolve })
    await act(async () => { render(<RestTimer seconds={60} startToken={1} workoutId="active" />) })
    await vi.waitFor(() => expect(native.cancels).toBe(1))

    try { endRestForWorkout('active') }
    finally { release() }

    await vi.waitFor(() => expect(native.cancels).toBe(2))
    expect(native.schedules).toBe(0)
    expect(native.pending.size).toBe(0)
  })
})
