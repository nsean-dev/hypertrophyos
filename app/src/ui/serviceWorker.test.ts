import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  applyPendingServiceWorkerUpdate,
  hasPendingServiceWorkerUpdate,
  registerServiceWorker,
  SERVICE_WORKER_UPDATE_EVENT,
} from './serviceWorker'

function createEventTarget() {
  const listeners = new Map<string, Set<(event: Event) => void>>()
  const addEventListener = vi.fn((type: string, listener: (event: Event) => void) => {
    const typeListeners = listeners.get(type) ?? new Set<(event: Event) => void>()
    typeListeners.add(listener)
    listeners.set(type, typeListeners)
  })
  const removeEventListener = vi.fn((type: string, listener: (event: Event) => void) => {
    listeners.get(type)?.delete(listener)
  })
  const dispatchEvent = vi.fn((event: Event) => {
    for (const listener of listeners.get(event.type) ?? []) listener(event)
    return true
  })

  return {
    addEventListener,
    removeEventListener,
    dispatchEvent,
    emit(type: string) {
      dispatchEvent(new Event(type))
    },
  }
}

function stubBrowser(serviceWorker?: object) {
  const windowEvents = createEventTarget()
  vi.stubGlobal('window', windowEvents)
  vi.stubGlobal('navigator', serviceWorker ? { serviceWorker } : {})
  return windowEvents
}

async function flushPromises(): Promise<void> {
  await Promise.resolve()
  await Promise.resolve()
}

describe('service worker update helpers', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
    vi.useRealTimers()
  })

  it('treats missing service-worker support as no pending update', async () => {
    stubBrowser()

    expect(await hasPendingServiceWorkerUpdate()).toBe(false)
    expect(await applyPendingServiceWorkerUpdate(vi.fn())).toBe(false)
  })

  it('posts the activation message to a waiting worker', async () => {
    const postMessage = vi.fn()
    const serviceWorkerEvents = createEventTarget()
    const windowEvents = stubBrowser({
      controller: {},
      getRegistration: vi.fn().mockResolvedValue({ waiting: { postMessage } }),
      addEventListener: serviceWorkerEvents.addEventListener,
      removeEventListener: serviceWorkerEvents.removeEventListener,
    })

    const onControllerChange = vi.fn()
    expect(await hasPendingServiceWorkerUpdate()).toBe(true)
    const activation = applyPendingServiceWorkerUpdate(onControllerChange)
    let finished = false
    void activation.then(() => { finished = true })
    await flushPromises()
    expect(serviceWorkerEvents.addEventListener).toHaveBeenCalledWith(
      'controllerchange', expect.any(Function), { once: true },
    )
    expect(postMessage).toHaveBeenCalledWith({ type: 'SKIP_WAITING' })
    expect(finished).toBe(false)
    serviceWorkerEvents.emit('controllerchange')
    expect(await activation).toBe(true)
    expect(onControllerChange).toHaveBeenCalledOnce()
    expect(serviceWorkerEvents.removeEventListener).toHaveBeenCalledWith(
      'controllerchange', expect.any(Function),
    )
    expect(windowEvents.dispatchEvent).not.toHaveBeenCalled()
  })

  it('does not retain a reload listener when the activation message fails', async () => {
    const serviceWorkerEvents = createEventTarget()
    stubBrowser({
      controller: {},
      getRegistration: vi.fn().mockResolvedValue({
        waiting: { postMessage: vi.fn(() => { throw new Error('worker stopped') }) },
      }),
      addEventListener: serviceWorkerEvents.addEventListener,
      removeEventListener: serviceWorkerEvents.removeEventListener,
    })
    const onControllerChange = vi.fn()

    await expect(applyPendingServiceWorkerUpdate(onControllerChange)).resolves.toBe(false)
    serviceWorkerEvents.emit('controllerchange')

    expect(onControllerChange).not.toHaveBeenCalled()
    expect(serviceWorkerEvents.removeEventListener).toHaveBeenCalledWith(
      'controllerchange', expect.any(Function),
    )
  })

  it('releases the retry action at timeout but reloads after a late controller change', async () => {
    vi.useFakeTimers()
    const serviceWorkerEvents = createEventTarget()
    stubBrowser({
      controller: {},
      getRegistration: vi.fn().mockResolvedValue({ waiting: { postMessage: vi.fn() } }),
      addEventListener: serviceWorkerEvents.addEventListener,
      removeEventListener: serviceWorkerEvents.removeEventListener,
    })
    const onControllerChange = vi.fn()
    const activation = applyPendingServiceWorkerUpdate(onControllerChange)
    await flushPromises()

    await vi.advanceTimersByTimeAsync(30_000)

    await expect(activation).resolves.toBe(false)
    serviceWorkerEvents.emit('controllerchange')
    serviceWorkerEvents.emit('controllerchange')
    expect(onControllerChange).toHaveBeenCalledOnce()
    expect(serviceWorkerEvents.removeEventListener).toHaveBeenCalledWith(
      'controllerchange', expect.any(Function),
    )
  })

  it('replaces a timed-out listener when the user retries', async () => {
    vi.useFakeTimers()
    const serviceWorkerEvents = createEventTarget()
    const postMessage = vi.fn()
    stubBrowser({
      controller: {},
      getRegistration: vi.fn().mockResolvedValue({ waiting: { postMessage } }),
      addEventListener: serviceWorkerEvents.addEventListener,
      removeEventListener: serviceWorkerEvents.removeEventListener,
    })
    const firstReload = vi.fn()
    const secondReload = vi.fn()

    const firstActivation = applyPendingServiceWorkerUpdate(firstReload)
    await flushPromises()
    await vi.advanceTimersByTimeAsync(30_000)
    await expect(firstActivation).resolves.toBe(false)

    const retry = applyPendingServiceWorkerUpdate(secondReload)
    await flushPromises()
    serviceWorkerEvents.emit('controllerchange')

    await expect(retry).resolves.toBe(true)
    expect(postMessage).toHaveBeenCalledTimes(2)
    expect(firstReload).not.toHaveBeenCalled()
    expect(secondReload).toHaveBeenCalledOnce()
  })

  it('settles an in-flight attempt when a new attempt replaces it', async () => {
    const serviceWorkerEvents = createEventTarget()
    stubBrowser({
      controller: {},
      getRegistration: vi.fn().mockResolvedValue({ waiting: { postMessage: vi.fn() } }),
      addEventListener: serviceWorkerEvents.addEventListener,
      removeEventListener: serviceWorkerEvents.removeEventListener,
    })
    const firstReload = vi.fn()
    const secondReload = vi.fn()

    const firstActivation = applyPendingServiceWorkerUpdate(firstReload)
    await flushPromises()
    const secondActivation = applyPendingServiceWorkerUpdate(secondReload)
    await flushPromises()
    await expect(firstActivation).resolves.toBe(false)

    serviceWorkerEvents.emit('controllerchange')
    await expect(secondActivation).resolves.toBe(true)
    expect(firstReload).not.toHaveBeenCalled()
    expect(secondReload).toHaveBeenCalledOnce()
  })

  it('registers on load and watches a successful registration', async () => {
    const registrationEvents = createEventTarget()
    const registration = {
      waiting: null,
      installing: null,
      addEventListener: registrationEvents.addEventListener,
    }
    const register = vi.fn().mockResolvedValue(registration)
    const windowEvents = stubBrowser({ controller: null, register })
    const onError = vi.fn()

    registerServiceWorker(onError)

    expect(register).not.toHaveBeenCalled()
    expect(() => windowEvents.emit('load')).not.toThrow()
    await flushPromises()

    expect(register).toHaveBeenCalledOnce()
    expect(register).toHaveBeenCalledWith('/sw.js')
    expect(registrationEvents.addEventListener).toHaveBeenCalledWith('updatefound', expect.any(Function))
    expect(onError).not.toHaveBeenCalled()
  })

  it('reports a rejected registration without throwing from the load handler', async () => {
    const error = new Error('registration failed')
    const register = vi.fn().mockRejectedValue(error)
    const windowEvents = stubBrowser({ controller: null, register })
    const onError = vi.fn()

    registerServiceWorker(onError)

    expect(() => windowEvents.emit('load')).not.toThrow()
    await flushPromises()

    expect(onError).toHaveBeenCalledOnce()
    expect(onError).toHaveBeenCalledWith(error)
  })

  it('announces a waiting worker when an update reaches installed state', async () => {
    const registrationEvents = createEventTarget()
    const installingEvents = createEventTarget()
    const installing = {
      state: 'installing' as ServiceWorkerState,
      addEventListener: installingEvents.addEventListener,
    }
    const registration = {
      waiting: null as object | null,
      installing: null as typeof installing | null,
      addEventListener: registrationEvents.addEventListener,
    }
    const register = vi.fn().mockResolvedValue(registration)
    const windowEvents = stubBrowser({ controller: {}, register })
    const onUpdate = vi.fn()
    windowEvents.addEventListener(SERVICE_WORKER_UPDATE_EVENT, onUpdate)

    registerServiceWorker(vi.fn())
    windowEvents.emit('load')
    await flushPromises()

    registration.installing = installing
    registrationEvents.emit('updatefound')
    registration.waiting = {}
    installing.state = 'installed'
    installingEvents.emit('statechange')

    expect(onUpdate).toHaveBeenCalledOnce()
    expect(onUpdate).toHaveBeenCalledWith(
      expect.objectContaining({ type: SERVICE_WORKER_UPDATE_EVENT }),
    )
  })

  it('returns false when pending-registration queries reject', async () => {
    const getRegistration = vi.fn().mockRejectedValue(new Error('query failed'))
    const addEventListener = vi.fn()
    const serviceWorker = { controller: {}, getRegistration, addEventListener }
    stubBrowser(serviceWorker)
    const onControllerChange = vi.fn()

    await expect(hasPendingServiceWorkerUpdate()).resolves.toBe(false)
    await expect(applyPendingServiceWorkerUpdate(onControllerChange)).resolves.toBe(false)

    expect(getRegistration).toHaveBeenNthCalledWith(1, '/sw.js')
    expect(getRegistration).toHaveBeenNthCalledWith(2, '/sw.js')
    expect(addEventListener).not.toHaveBeenCalled()
  })
})
