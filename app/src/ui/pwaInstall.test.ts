// @vitest-environment jsdom

import '@testing-library/jest-dom/vitest'
import { describe, expect, it, vi } from 'vitest'
import {
  getPwaInstallState,
  initializePwaInstall,
  promptPwaInstall,
  subscribePwaInstall,
} from './pwaInstall'

describe('pwa install state', () => {
  it('captures an early prompt, replays it to a subscriber, and records acceptance', async () => {
    const prompt = vi.fn<() => Promise<void>>().mockResolvedValue(undefined)
    const installEvent = Object.assign(new Event('beforeinstallprompt', { cancelable: true }), {
      prompt,
      userChoice: Promise.resolve({ outcome: 'accepted' as const, platform: 'web' }),
    })
    const listener = vi.fn()

    initializePwaInstall()
    window.dispatchEvent(installEvent)
    const unsubscribe = subscribePwaInstall(listener)

    expect(installEvent.defaultPrevented).toBe(true)
    expect(getPwaInstallState().installEvent).toBe(installEvent)
    expect(listener).toHaveBeenLastCalledWith(expect.objectContaining({ installEvent }))

    await expect(promptPwaInstall()).resolves.toBe('accepted')
    expect(prompt).toHaveBeenCalledOnce()
    expect(getPwaInstallState()).toEqual({ installEvent: null, installed: true })

    unsubscribe()
  })
})
