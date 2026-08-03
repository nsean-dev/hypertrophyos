import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  applyPendingServiceWorkerUpdate,
  hasPendingServiceWorkerUpdate,
} from './serviceWorker'

describe('service worker update helpers', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('treats missing service-worker support as no pending update', async () => {
    expect(await hasPendingServiceWorkerUpdate()).toBe(false)
    expect(await applyPendingServiceWorkerUpdate(vi.fn())).toBe(false)
  })

  it('posts the activation message to a waiting worker', async () => {
    const postMessage = vi.fn()
    const addEventListener = vi.fn()
    vi.stubGlobal('navigator', {
      serviceWorker: {
        controller: {},
        getRegistration: vi.fn().mockResolvedValue({ waiting: { postMessage } }),
        addEventListener,
      },
    })

    const onControllerChange = vi.fn()
    expect(await hasPendingServiceWorkerUpdate()).toBe(true)
    expect(await applyPendingServiceWorkerUpdate(onControllerChange)).toBe(true)
    expect(addEventListener).toHaveBeenCalledWith('controllerchange', onControllerChange, { once: true })
    expect(postMessage).toHaveBeenCalledWith({ type: 'SKIP_WAITING' })
  })
})
