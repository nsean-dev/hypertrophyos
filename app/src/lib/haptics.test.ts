import { beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({ native: false, impact: vi.fn(), notification: vi.fn() }))
vi.mock('@capacitor/core', () => ({ Capacitor: { isNativePlatform: () => mocks.native } }))
vi.mock('@capacitor/haptics', () => ({
  Haptics: { impact: mocks.impact, notification: mocks.notification },
  ImpactStyle: { Medium: 'MEDIUM' },
  NotificationType: { Success: 'SUCCESS' },
}))
const { hapticRestComplete, hapticSetLogged } = await import('./haptics')

describe('haptics', () => {
  beforeEach(() => {
    mocks.impact.mockReset().mockResolvedValue(undefined)
    mocks.notification.mockReset().mockResolvedValue(undefined)
  })

  it('uses the Taptic Engine in the native app', () => {
    mocks.native = true
    hapticSetLogged()
    hapticRestComplete()
    expect(mocks.impact).toHaveBeenCalledWith({ style: 'MEDIUM' })
    expect(mocks.notification).toHaveBeenCalledWith({ type: 'SUCCESS' })
  })

  it('falls back to vibration in a browser and never calls the native plugin', () => {
    mocks.native = false
    const vibrate = vi.fn()
    vi.stubGlobal('navigator', { vibrate })
    try {
      hapticSetLogged()
      hapticRestComplete()
      expect(vibrate).toHaveBeenNthCalledWith(1, 30)
      expect(vibrate).toHaveBeenNthCalledWith(2, [120, 80, 120])
      expect(mocks.impact).not.toHaveBeenCalled()
    } finally {
      vi.unstubAllGlobals()
    }
  })

  it('swallows a native failure', async () => {
    mocks.native = true
    mocks.impact.mockRejectedValue(new Error('no engine'))
    expect(() => hapticSetLogged()).not.toThrow()
    await Promise.resolve()
  })
})
