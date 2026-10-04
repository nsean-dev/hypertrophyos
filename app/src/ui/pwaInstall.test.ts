// @vitest-environment jsdom

import '@testing-library/jest-dom/vitest'
import { afterEach, describe, expect, it, vi } from 'vitest'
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

/*
 * The module keeps its state at module scope - `state`, `initialized`, `listeners` - so a test that
 * dispatches an install event leaves that state behind for the next one. Every test below therefore
 * takes a FRESH module instance via resetModules + dynamic import, which is also what lets
 * standalone detection be tested at all: `isStandaloneDisplayMode()` runs once at module init, so
 * the globals it reads have to be in place before the import rather than before the call.
 */
async function freshModule() {
  vi.resetModules()
  return import('./pwaInstall')
}

function installEventWith(overrides: Record<string, unknown>) {
  return Object.assign(new Event('beforeinstallprompt', { cancelable: true }), overrides)
}

describe('pwa install: the paths the happy path does not reach', () => {
  const originalMatchMedia = window.matchMedia
  const originalStandalone = Object.getOwnPropertyDescriptor(navigator, 'standalone')

  afterEach(() => {
    if (originalMatchMedia) window.matchMedia = originalMatchMedia
    else Reflect.deleteProperty(window, 'matchMedia')
    if (originalStandalone) Object.defineProperty(navigator, 'standalone', originalStandalone)
    else Reflect.deleteProperty(navigator, 'standalone')
    vi.restoreAllMocks()
  })

  it('clears the deferred prompt on dismissal without marking the app installed', async () => {
    const mod = await freshModule()
    const event = installEventWith({
      prompt: vi.fn<() => Promise<void>>().mockResolvedValue(undefined),
      userChoice: Promise.resolve({ outcome: 'dismissed' as const }),
    })
    mod.initializePwaInstall()
    window.dispatchEvent(event)

    await expect(mod.promptPwaInstall()).resolves.toBe('dismissed')
    // Dismissing is not installing, and the spent prompt cannot be shown twice.
    expect(mod.getPwaInstallState()).toEqual({ installEvent: null, installed: false })
  })

  it('swallows a failing browser prompt and reports no outcome rather than an exception', async () => {
    const mod = await freshModule()
    const event = installEventWith({
      prompt: vi.fn<() => Promise<void>>().mockRejectedValue(new Error('NotAllowedError: user gesture required')),
      userChoice: Promise.resolve({ outcome: 'accepted' as const }),
    })
    mod.initializePwaInstall()
    window.dispatchEvent(event)

    // Best-effort: no throw, no raw exception, and the dead prompt is discarded.
    await expect(mod.promptPwaInstall()).resolves.toBeNull()
    expect(mod.getPwaInstallState()).toEqual({ installEvent: null, installed: false })
  })

  it('returns null when asked to prompt with nothing deferred, and shows no dialog', async () => {
    const mod = await freshModule()
    await expect(mod.promptPwaInstall()).resolves.toBeNull()
    expect(mod.getPwaInstallState().installEvent).toBeNull()
  })

  it('ignores a malformed beforeinstallprompt instead of deferring it', async () => {
    const mod = await freshModule()
    mod.initializePwaInstall()

    const noPrompt = installEventWith({ userChoice: Promise.resolve({ outcome: 'accepted' as const }) })
    const noChoice = installEventWith({ prompt: vi.fn() })
    window.dispatchEvent(noPrompt)
    window.dispatchEvent(noChoice)

    // Neither is usable, so neither is captured - and neither is preventDefault()ed, which would
    // suppress the browser's own banner in exchange for a prompt the app cannot actually show.
    expect(mod.getPwaInstallState().installEvent).toBeNull()
    expect(noPrompt.defaultPrevented).toBe(false)
    expect(noChoice.defaultPrevented).toBe(false)
  })

  it('marks the app installed when the browser reports appinstalled', async () => {
    const mod = await freshModule()
    const listener = vi.fn()
    mod.initializePwaInstall()
    window.dispatchEvent(installEventWith({
      prompt: vi.fn<() => Promise<void>>().mockResolvedValue(undefined),
      userChoice: Promise.resolve({ outcome: 'accepted' as const }),
    }))
    const unsubscribe = mod.subscribePwaInstall(listener)

    window.dispatchEvent(new Event('appinstalled'))

    expect(mod.getPwaInstallState()).toEqual({ installEvent: null, installed: true })
    expect(listener).toHaveBeenLastCalledWith({ installEvent: null, installed: true })
    unsubscribe()
  })

  it('detects an already-installed app from the standalone display mode at import time', async () => {
    window.matchMedia = vi.fn().mockImplementation((query: string) => ({
      matches: query === '(display-mode: standalone)',
      media: query, onchange: null,
      addEventListener: vi.fn(), removeEventListener: vi.fn(), dispatchEvent: vi.fn(),
      addListener: vi.fn(), removeListener: vi.fn(),
    })) as unknown as typeof window.matchMedia

    const mod = await freshModule()
    expect(mod.getPwaInstallState().installed).toBe(true)
  })

  it('detects an already-installed app from the iOS navigator.standalone flag', async () => {
    // iOS Safari never fires beforeinstallprompt and exposes this instead.
    window.matchMedia = vi.fn().mockReturnValue({ matches: false }) as unknown as typeof window.matchMedia
    Object.defineProperty(navigator, 'standalone', { value: true, configurable: true })

    const mod = await freshModule()
    expect(mod.getPwaInstallState().installed).toBe(true)
  })

  it('reports a browser-tab session as not installed', async () => {
    window.matchMedia = vi.fn().mockReturnValue({ matches: false }) as unknown as typeof window.matchMedia
    Object.defineProperty(navigator, 'standalone', { value: false, configurable: true })

    const mod = await freshModule()
    expect(mod.getPwaInstallState().installed).toBe(false)
  })

  it('stops notifying an unsubscribed listener', async () => {
    const mod = await freshModule()
    const listener = vi.fn()
    const unsubscribe = mod.subscribePwaInstall(listener)
    expect(listener).toHaveBeenCalledTimes(1) // replays current state on subscribe
    unsubscribe()

    window.dispatchEvent(installEventWith({
      prompt: vi.fn<() => Promise<void>>().mockResolvedValue(undefined),
      userChoice: Promise.resolve({ outcome: 'accepted' as const }),
    }))
    expect(listener).toHaveBeenCalledTimes(1)
  })

  it('registers its window listeners once however often it is initialized', async () => {
    const mod = await freshModule()
    const addSpy = vi.spyOn(window, 'addEventListener')
    mod.initializePwaInstall()
    mod.initializePwaInstall()
    mod.initializePwaInstall()

    const registered = addSpy.mock.calls.filter(([type]) =>
      type === 'beforeinstallprompt' || type === 'appinstalled')
    expect(registered).toHaveLength(2)
  })
})
