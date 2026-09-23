import { describe, expect, it } from 'vitest'
import { dayKeyYMD, localDateInputToMs, localDateInputValue, localDayKey } from './date'

const newYorkDateFormatter = new Intl.DateTimeFormat('en-US', {
  timeZone: 'America/New_York',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
})

function newYorkDateParts(ms: number): { year: number; month: number; day: number; hour: number } {
  const parts = new Map(
    newYorkDateFormatter.formatToParts(ms).map(({ type, value }) => [type, value]),
  )
  return {
    year: Number(parts.get('year')),
    month: Number(parts.get('month')),
    day: Number(parts.get('day')),
    hour: Number(parts.get('hour')),
  }
}

describe('date keys', () => {
  it('changes the key at local midnight instead of UTC midnight', () => {
    const beforeMidnight = new Date(2026, 2, 8, 23, 59, 59, 999)
    const atMidnight = new Date(2026, 2, 9, 0, 0, 0, 0)
    const beforeLocalKey = dayKeyYMD(
      beforeMidnight.getFullYear(),
      beforeMidnight.getMonth(),
      beforeMidnight.getDate(),
    )
    const atLocalKey = dayKeyYMD(atMidnight.getFullYear(), atMidnight.getMonth(), atMidnight.getDate())

    expect(beforeLocalKey).toBe('2026-03-08')
    expect(atLocalKey).toBe('2026-03-09')
    expect(localDayKey(beforeMidnight.getTime())).toBe(beforeLocalKey)
    expect(localDayKey(atMidnight.getTime())).toBe(atLocalKey)
  })

  it('keeps a late local date when UTC has crossed into tomorrow', () => {
    const timestamp = Date.parse('2026-03-08T23:30:00-04:00')
    const local = newYorkDateParts(timestamp)
    const utc = new Date(timestamp)

    expect(dayKeyYMD(local.year, local.month - 1, local.day)).toBe('2026-03-08')
    expect(dayKeyYMD(utc.getUTCFullYear(), utc.getUTCMonth(), utc.getUTCDate())).toBe('2026-03-09')
  })

  it('keeps the local date stable on either side of the spring DST change', () => {
    const beforeSpringForward = newYorkDateParts(Date.parse('2026-03-08T06:59:59.999Z'))
    const afterSpringForward = newYorkDateParts(Date.parse('2026-03-08T07:00:00.000Z'))

    expect(beforeSpringForward.hour).toBe(1)
    expect(afterSpringForward.hour).toBe(3)
    expect(dayKeyYMD(beforeSpringForward.year, beforeSpringForward.month - 1, beforeSpringForward.day)).toBe('2026-03-08')
    expect(dayKeyYMD(afterSpringForward.year, afterSpringForward.month - 1, afterSpringForward.day)).toBe('2026-03-08')
  })
})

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
