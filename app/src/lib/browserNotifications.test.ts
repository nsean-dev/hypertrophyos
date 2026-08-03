import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  getBrowserNotificationPermission,
  requestBrowserNotificationPermission,
  showBrowserNotification,
} from './browserNotifications'

function stubNotification(permission: NotificationPermission = 'default') {
  const NotificationMock = vi.fn(function () {}) as unknown as typeof Notification
  Object.defineProperty(NotificationMock, 'permission', { configurable: true, value: permission, writable: true })
  NotificationMock.requestPermission = vi.fn(async () => {
    Object.defineProperty(NotificationMock, 'permission', { configurable: true, value: 'granted', writable: true })
    return 'granted' as NotificationPermission
  })
  vi.stubGlobal('Notification', NotificationMock)
  return NotificationMock
}

describe('browserNotifications', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('reports unsupported browsers without throwing', () => {
    expect(getBrowserNotificationPermission()).toBe('unsupported')
  })

  it('requests permission only while the browser decision is still default', async () => {
    const NotificationMock = stubNotification()

    expect(await requestBrowserNotificationPermission()).toBe('granted')
    expect(NotificationMock.requestPermission).toHaveBeenCalledOnce()
    expect(await requestBrowserNotificationPermission()).toBe('granted')
    expect(NotificationMock.requestPermission).toHaveBeenCalledOnce()
  })

  it('uses the service worker notification surface when available', async () => {
    const NotificationMock = stubNotification('granted')
    const showNotification = vi.fn().mockResolvedValue(undefined)
    vi.stubGlobal('navigator', { serviceWorker: { getRegistration: vi.fn().mockResolvedValue({ showNotification }) } })

    await expect(showBrowserNotification('Rest complete!', { body: 'Start your next round.' })).resolves.toBe(true)
    expect(showNotification).toHaveBeenCalledWith('Rest complete!', { body: 'Start your next round.' })
    expect(NotificationMock).not.toHaveBeenCalled()
  })

  it('falls back to a page notification and respects denied permission', async () => {
    const NotificationMock = stubNotification('granted')
    vi.stubGlobal('navigator', {})

    await expect(showBrowserNotification('Rest complete!')).resolves.toBe(true)
    expect(NotificationMock).toHaveBeenCalledWith('Rest complete!', undefined)

    Object.defineProperty(NotificationMock, 'permission', { configurable: true, value: 'denied', writable: true })
    expect(await showBrowserNotification('Blocked')).toBe(false)
    expect(NotificationMock).toHaveBeenCalledTimes(1)
  })
})
