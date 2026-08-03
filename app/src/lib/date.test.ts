import { describe, expect, it } from 'vitest'
import { localDateInputToMs, localDateInputValue } from './date'

describe('local date input helpers', () => {
  it('round-trips a local calendar date without shifting the day', () => {
    const timestamp = localDateInputToMs('2026-08-03')

    expect(timestamp).not.toBeNull()
    expect(localDateInputValue(timestamp!)).toBe('2026-08-03')
    expect(new Date(timestamp!).getHours()).toBe(12)
  })

  it('rejects malformed and impossible calendar dates', () => {
    expect(localDateInputToMs('2026-8-3')).toBeNull()
    expect(localDateInputToMs('2026-02-30')).toBeNull()
    expect(localDateInputToMs('not-a-date')).toBeNull()
  })
})
