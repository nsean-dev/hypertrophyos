import { beforeEach, describe, expect, it, vi } from 'vitest'
import { loggedSet } from '../db/operations/testing/fixtures'

const mocks = vi.hoisted(() => ({
  native: true,
  isAvailable: vi.fn(),
  requestAuthorization: vi.fn(),
  saveWorkout: vi.fn(),
}))

vi.mock('@capacitor/core', () => ({
  Capacitor: { isNativePlatform: () => mocks.native },
  registerPlugin: () => ({
    isAvailable: mocks.isAvailable,
    requestAuthorization: mocks.requestAuthorization,
    saveWorkout: mocks.saveWorkout,
  }),
}))

const { appleHealthAvailable, connectAppleHealth, healthWorkoutSample, saveWorkoutToAppleHealth } = await import('./appleHealth')

const finished = { status: 'completed' as const, startedAt: 1_000_000, completedAt: 1_000_000 + 40 * 60_000 }

describe('healthWorkoutSample', () => {
  it('uses the real session window and the app calorie estimate', () => {
    const sample = healthWorkoutSample(finished, [loggedSet(), loggedSet({ id: 's2' })], 80)
    expect(sample).toMatchObject({ startedAt: finished.startedAt, endedAt: finished.completedAt })
    // 40 min at MET-based resistance training for 80 kg: a positive, whole number.
    expect(sample!.kcal).toBeGreaterThan(0)
    expect(Number.isInteger(sample!.kcal)).toBe(true)
  })

  it('falls back to the set-count duration when the start time is missing or inverted', () => {
    const sample = healthWorkoutSample({ ...finished, startedAt: null }, [loggedSet()], 80)!
    expect(sample.endedAt).toBe(finished.completedAt)
    expect(sample.startedAt).toBeLessThan(sample.endedAt)
    const inverted = healthWorkoutSample({ ...finished, startedAt: finished.completedAt + 1 }, [loggedSet()], 80)!
    expect(inverted.startedAt).toBeLessThan(inverted.endedAt)
  })

  it('saves nothing for unfinished or empty workouts, or warm-up-only logs', () => {
    expect(healthWorkoutSample({ ...finished, status: 'in_progress' }, [loggedSet()], 80)).toBeNull()
    expect(healthWorkoutSample({ ...finished, completedAt: null }, [loggedSet()], 80)).toBeNull()
    expect(healthWorkoutSample(finished, [], 80)).toBeNull()
    expect(healthWorkoutSample(finished, [loggedSet({ isWarmup: true })], 80)).toBeNull()
  })
})

describe('Apple Health bridge', () => {
  beforeEach(() => {
    mocks.native = true
    mocks.isAvailable.mockReset().mockResolvedValue({ available: true })
    mocks.requestAuthorization.mockReset().mockResolvedValue({ granted: true })
    mocks.saveWorkout.mockReset().mockResolvedValue({ saved: true })
  })

  it('sends whole kilocalories with the workout window', async () => {
    await expect(saveWorkoutToAppleHealth('w1', { startedAt: 1, endedAt: 2, kcal: 123.6 })).resolves.toBe(true)
    expect(mocks.saveWorkout).toHaveBeenCalledWith({ workoutId: 'w1', startedAt: 1, endedAt: 2, kcal: 124 })
  })

  it('does nothing on the web or for an empty or inverted sample', async () => {
    await expect(saveWorkoutToAppleHealth('w1', null)).resolves.toBe(false)
    await expect(saveWorkoutToAppleHealth('w1', { startedAt: 5, endedAt: 5, kcal: 10 })).resolves.toBe(false)
    mocks.native = false
    await expect(saveWorkoutToAppleHealth('w1', { startedAt: 1, endedAt: 2, kcal: 10 })).resolves.toBe(false)
    await expect(appleHealthAvailable()).resolves.toBe(false)
    await expect(connectAppleHealth()).resolves.toBe(false)
    expect(mocks.saveWorkout).not.toHaveBeenCalled()
    expect(mocks.requestAuthorization).not.toHaveBeenCalled()
  })

  it('never throws when the native side fails', async () => {
    mocks.saveWorkout.mockRejectedValue(new Error('denied'))
    mocks.isAvailable.mockRejectedValue(new Error('not implemented'))
    mocks.requestAuthorization.mockRejectedValue(new Error('not implemented'))
    await expect(saveWorkoutToAppleHealth('w1', { startedAt: 1, endedAt: 2, kcal: 10 })).resolves.toBe(false)
    await expect(appleHealthAvailable()).resolves.toBe(false)
    await expect(connectAppleHealth()).resolves.toBe(false)
  })
})
