import { beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
  native: true,
  schedule: vi.fn(),
  cancel: vi.fn(),
  checkPermissions: vi.fn(),
  requestPermissions: vi.fn(),
}))

vi.mock('@capacitor/core', () => ({ Capacitor: { isNativePlatform: () => mocks.native } }))
vi.mock('@capacitor/local-notifications', () => ({
  LocalNotifications: {
    schedule: mocks.schedule,
    cancel: mocks.cancel,
    checkPermissions: mocks.checkPermissions,
    requestPermissions: mocks.requestPermissions,
  },
}))

const {
  REST_ALERT_NOTIFICATION_ID,
  cancelNativeRestAlert,
  getNativeAlertPermission,
  scheduleNativeRestAlert,
} = await import('./nativeRestAlert')

describe('native rest alerts', () => {
  beforeEach(() => {
    mocks.native = true
    for (const fn of [mocks.schedule, mocks.cancel, mocks.checkPermissions, mocks.requestPermissions]) {
      fn.mockReset().mockResolvedValue(undefined)
    }
    mocks.checkPermissions.mockResolvedValue({ display: 'granted' })
  })

  it('replaces the single pending alert with one at the new deadline', async () => {
    const deadline = Date.now() + 90_000
    await scheduleNativeRestAlert(deadline)
    expect(mocks.cancel).toHaveBeenCalledWith({ notifications: [{ id: REST_ALERT_NOTIFICATION_ID }] })
    const [{ notifications: [alert] }] = mocks.schedule.mock.calls[0]
    expect(alert.id).toBe(REST_ALERT_NOTIFICATION_ID)
    expect(alert.schedule.at.getTime()).toBe(deadline)
  })

  it('does nothing in the browser or for a deadline already passed', async () => {
    mocks.native = false
    await scheduleNativeRestAlert(Date.now() + 90_000)
    await cancelNativeRestAlert()
    mocks.native = true
    await scheduleNativeRestAlert(Date.now() - 1)
    expect(mocks.schedule).not.toHaveBeenCalled()
    expect(mocks.cancel).not.toHaveBeenCalled()
  })

  it('never throws when the OS refuses', async () => {
    mocks.schedule.mockRejectedValue(new Error('not permitted'))
    await expect(scheduleNativeRestAlert(Date.now() + 1000)).resolves.toBeUndefined()
    mocks.checkPermissions.mockRejectedValue(new Error('no plugin'))
    await expect(getNativeAlertPermission()).resolves.toBe('unsupported')
  })

  it('maps OS permission states onto the browser vocabulary', async () => {
    mocks.checkPermissions.mockResolvedValueOnce({ display: 'granted' })
    await expect(getNativeAlertPermission()).resolves.toBe('granted')
    mocks.checkPermissions.mockResolvedValueOnce({ display: 'prompt' })
    await expect(getNativeAlertPermission()).resolves.toBe('default')
  })

  it('does not let a Skip racing an in-flight schedule leave an alert behind', async () => {
    // The schedule's own cancel is slow; Skip's cancel is requested meanwhile.
    let releaseFirstCancel: () => void = () => {}
    mocks.cancel.mockImplementationOnce(() => new Promise<void>((resolve) => { releaseFirstCancel = resolve }))
    const scheduled = scheduleNativeRestAlert(Date.now() + 90_000)
    await vi.waitFor(() => expect(mocks.cancel).toHaveBeenCalledTimes(1))
    const skipped = cancelNativeRestAlert()
    releaseFirstCancel()
    await Promise.all([scheduled, skipped])

    expect(mocks.schedule).not.toHaveBeenCalled()
    expect(mocks.cancel).toHaveBeenCalledTimes(2)
  })

  it('keeps alert operations in request order', async () => {
    const order: string[] = []
    mocks.cancel.mockImplementation(async () => { order.push('cancel') })
    mocks.schedule.mockImplementation(async () => { order.push('schedule') })
    await Promise.all([scheduleNativeRestAlert(Date.now() + 60_000), scheduleNativeRestAlert(Date.now() + 90_000)])
    // The first schedule is superseded before it runs, so only the second one schedules.
    expect(order).toEqual(['cancel', 'schedule'])
  })
})
