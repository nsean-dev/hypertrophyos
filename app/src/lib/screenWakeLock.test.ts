// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({ native: false, keepAwake: vi.fn(), allowSleep: vi.fn() }))
vi.mock('./platform', () => ({ isNativeApp: () => mocks.native }))
vi.mock('@capacitor-community/keep-awake', () => ({
  KeepAwake: { keepAwake: mocks.keepAwake, allowSleep: mocks.allowSleep },
}))

const { keepScreenAwakeWhileWorkoutIsOpen } = await import('./screenWakeLock')

function stubWakeLock() {
  const release = vi.fn(async () => {})
  const request = vi.fn(async () => ({ addEventListener: vi.fn(), release }))
  Object.defineProperty(navigator, 'wakeLock', { value: { request }, configurable: true })
  return { request, release }
}

describe('keepScreenAwakeWhileWorkoutIsOpen', () => {
  beforeEach(() => {
    mocks.native = false
    mocks.keepAwake.mockReset().mockResolvedValue(undefined)
    mocks.allowSleep.mockReset().mockResolvedValue(undefined)
  })

  afterEach(() => {
    Reflect.deleteProperty(navigator, 'wakeLock')
  })

  it('disables the iOS idle timer in the native app and restores it on cleanup', () => {
    mocks.native = true
    const { request } = stubWakeLock()
    const stop = keepScreenAwakeWhileWorkoutIsOpen()
    expect(mocks.keepAwake).toHaveBeenCalledOnce()
    expect(request).not.toHaveBeenCalled()
    stop()
    expect(mocks.allowSleep).toHaveBeenCalledOnce()
  })

  it('requests and releases a Screen Wake Lock in the browser', async () => {
    const { request, release } = stubWakeLock()
    const stop = keepScreenAwakeWhileWorkoutIsOpen()
    await vi.waitFor(() => expect(request).toHaveBeenCalledWith('screen'))
    await Promise.resolve()
    stop()
    await vi.waitFor(() => expect(release).toHaveBeenCalled())
    expect(mocks.keepAwake).not.toHaveBeenCalled()
  })

  it('does nothing in a browser without Screen Wake Lock', () => {
    expect(() => keepScreenAwakeWhileWorkoutIsOpen()()).not.toThrow()
  })
})
