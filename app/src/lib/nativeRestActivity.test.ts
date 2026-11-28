import { beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
  native: true,
  calls: [] as string[],
  start: vi.fn(),
  end: vi.fn(),
}))

vi.mock('@capacitor/core', () => ({
  Capacitor: { isNativePlatform: () => mocks.native },
  registerPlugin: () => ({ start: mocks.start, end: mocks.end, isAvailable: vi.fn() }),
}))

const { endRestActivity, showRestActivity } = await import('./nativeRestActivity')

describe('native rest Live Activity', () => {
  beforeEach(() => {
    mocks.native = true
    mocks.calls = []
    mocks.start.mockReset().mockImplementation(async (o: { workoutId: string }) => {
      mocks.calls.push('start:' + o.workoutId)
      return { started: true }
    })
    mocks.end.mockReset().mockImplementation(async (o: { workoutId?: string }) => {
      mocks.calls.push('end:' + (o.workoutId ?? '*'))
    })
  })

  it('shows the rest window with epoch-millisecond dates and the workout id', async () => {
    const now = Date.now()
    await showRestActivity(now, now + 90_000, 'w1')
    expect(mocks.start).toHaveBeenCalledWith({ startedAt: now, endsAt: now + 90_000, workoutId: 'w1', detail: '' })
  })

  it('keeps start/end order and drops a start superseded before it ran', async () => {
    const now = Date.now()
    void showRestActivity(now, now + 60_000, 'w1')
    void endRestActivity('w1')
    await showRestActivity(now, now + 30_000, 'w2')
    // The first start was superseded by the end before the queue reached it.
    expect(mocks.calls).toEqual(['end:w1', 'start:w2'])
  })

  it('ignores past or inverted deadlines and does nothing outside the native app', async () => {
    const now = Date.now()
    await showRestActivity(now, now - 1, 'w1')
    await showRestActivity(now + 10_000, now + 5_000, 'w1')
    await showRestActivity(now, Number.NaN, 'w1')
    mocks.native = false
    await showRestActivity(now, now + 60_000, 'w1')
    await endRestActivity()
    expect(mocks.start).not.toHaveBeenCalled()
    expect(mocks.end).not.toHaveBeenCalled()
  })

  it('never rejects when the native side fails or is missing', async () => {
    mocks.start.mockRejectedValue(new Error('not implemented'))
    mocks.end.mockRejectedValue(new Error('not implemented'))
    const now = Date.now()
    await expect(showRestActivity(now, now + 60_000, 'w1')).resolves.toBeUndefined()
    await expect(endRestActivity()).resolves.toBeUndefined()
    // A failure does not wedge the queue for later calls.
    mocks.end.mockResolvedValue(undefined)
    await endRestActivity('w1')
    expect(mocks.end).toHaveBeenLastCalledWith({ workoutId: 'w1' })
  })
})
