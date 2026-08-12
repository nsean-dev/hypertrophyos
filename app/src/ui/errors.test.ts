import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { reportError, subscribeError, surface } from './errors'

describe('error surface helpers', () => {
  beforeEach(() => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('formats Error and non-Error values with optional context', () => {
    const listener = vi.fn()
    const unsubscribe = subscribeError(listener)
    const error = new Error('IndexedDB rejected')

    try {
      reportError(error, 'Could not save workout')
      reportError('plain rejection')

      expect(listener).toHaveBeenNthCalledWith(1, 'Could not save workout: IndexedDB rejected')
      expect(listener).toHaveBeenNthCalledWith(2, 'plain rejection')
      expect(console.error).toHaveBeenNthCalledWith(
        1,
        '[HypertrophyOS]',
        'Could not save workout',
        error,
      )
      expect(console.error).toHaveBeenNthCalledWith(2, '[HypertrophyOS]', '', 'plain rejection')
    } finally {
      unsubscribe()
    }
  })

  it('notifies active listeners and stops notifying removed listeners', () => {
    const first = vi.fn()
    const second = vi.fn()
    const unsubscribeFirst = subscribeError(first)
    const unsubscribeSecond = subscribeError(second)

    try {
      reportError('first report')
      unsubscribeFirst()
      reportError('second report')

      expect(first).toHaveBeenCalledTimes(1)
      expect(second).toHaveBeenNthCalledWith(1, 'first report')
      expect(second).toHaveBeenNthCalledWith(2, 'second report')
    } finally {
      unsubscribeFirst()
      unsubscribeSecond()
    }
  })

  it('surfaces rejected promises and resolves without rethrowing', async () => {
    const listener = vi.fn()
    const unsubscribe = subscribeError(listener)
    const error = new Error('Quota exceeded')

    try {
      const result = await surface(Promise.reject(error), 'Could not save backup')

      expect(result).toBeUndefined()
      expect(listener).toHaveBeenCalledWith('Could not save backup: Quota exceeded')
      expect(console.error).toHaveBeenCalledWith('[HypertrophyOS]', 'Could not save backup', error)
    } finally {
      unsubscribe()
    }
  })
})
