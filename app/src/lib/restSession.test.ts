// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({ cancel: vi.fn(), cancelForWorkout: vi.fn() }))
vi.mock('./nativeRestAlert', () => ({
  cancelNativeRestAlert: mocks.cancel,
  cancelNativeRestAlertForWorkout: mocks.cancelForWorkout,
}))

const { endRestForWorkout } = await import('./restSession')
const { REST_TIMER_STORAGE_KEY, saveRestTimer } = await import('./restTimerPersistence')

describe('endRestForWorkout', () => {
  beforeEach(() => {
    localStorage.clear()
    mocks.cancel.mockReset().mockResolvedValue(undefined)
    mocks.cancelForWorkout.mockReset().mockResolvedValue(undefined)
  })

  it('clears a running rest and its native alert when that workout is finished or discarded', () => {
    saveRestTimer({ deadlineMs: Date.now() + 60_000, totalSeconds: 90, workoutId: 'w1' })
    endRestForWorkout('w1')
    expect(localStorage.getItem(REST_TIMER_STORAGE_KEY)).toBeNull()
    expect(mocks.cancelForWorkout).toHaveBeenCalledWith('w1', true)
  })

  it("keeps another workout's rest period and alert", () => {
    saveRestTimer({ deadlineMs: Date.now() + 60_000, totalSeconds: 90, workoutId: 'w2' })
    endRestForWorkout('w1')
    expect(localStorage.getItem(REST_TIMER_STORAGE_KEY)).not.toBeNull()
    expect(mocks.cancelForWorkout).toHaveBeenCalledWith('w1', false)
  })
})
