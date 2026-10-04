// @vitest-environment jsdom

import '@testing-library/jest-dom/vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import Calendar from './Calendar'

const FIXED_TODAY = new Date(2024, 0, 15, 12, 0, 0, 0)

function monthLabel(date: Date): string {
  return date.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })
}

function dayCell(day: number): HTMLElement {
  return screen.getByText(String(day), { exact: true })
}

describe('Calendar', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(FIXED_TODAY)
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('renders the current month label and every day in that month', () => {
    render(<Calendar workoutDays={new Set()} />)

    expect(screen.getByText(monthLabel(FIXED_TODAY))).toBeVisible()
    for (let day = 1; day <= 31; day += 1) {
      expect(dayCell(day)).toBeVisible()
    }
  })

  it('marks a day that appears in workoutDays', () => {
    render(<Calendar workoutDays={new Set(['2024-01-08'])} />)

    const workoutDay = dayCell(8)
    expect(workoutDay).toHaveClass('bg-accent/15', 'font-medium', 'text-accent')
    expect(workoutDay.querySelector('span')).toHaveClass(
      'mt-0.5',
      'h-1',
      'w-1',
      'rounded-full',
      'bg-accent',
    )
  })

  it('gives today the current-day ring', () => {
    render(<Calendar workoutDays={new Set()} />)

    expect(dayCell(15)).toHaveClass('ring-1', 'ring-accent')
  })

  it('navigates across the January and December boundary', () => {
    render(<Calendar workoutDays={new Set()} />)

    fireEvent.click(screen.getByRole('button', { name: 'Previous month' }))
    expect(screen.getByText(monthLabel(new Date(2023, 11, 15)))).toBeVisible()

    fireEvent.click(screen.getByRole('button', { name: 'Next month' }))
    expect(screen.getByText(monthLabel(new Date(2024, 0, 15)))).toBeVisible()
  })
})

/*
 * The month grid derives its shape from two pieces of date arithmetic - `new Date(y, m + 1, 0)` for
 * the day count and `first.getDay()` for the leading blanks - and neither was pinned. These fix the
 * system clock to the month under test rather than clicking there, so each case states the date it
 * depends on instead of depending on where a sequence of clicks happens to land.
 */
describe('Calendar: month shapes and key isolation', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] })
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  function renderAt(date: Date, workoutDays = new Set<string>()) {
    vi.setSystemTime(date)
    return render(<Calendar workoutDays={workoutDays} />)
  }

  /** Leading empty cells before day 1 - i.e. the weekday the month starts on. */
  function leadingBlanks(): number {
    const grid = dayCell(1).parentElement as HTMLElement
    return [...grid.children].indexOf(dayCell(1))
  }

  function lastDayRendered(): number {
    for (let day = 31; day >= 28; day -= 1) {
      if (screen.queryByText(String(day), { exact: true })) return day
    }
    return 0
  }

  it.each([
    ['a leap February', new Date(2024, 1, 10, 12), 29],
    ['a common February', new Date(2023, 1, 10, 12), 28],
    // 2100 is divisible by 4 but not 400, so it is NOT a leap year - the case a naive %4 rule gets wrong.
    ['the 2100 century non-leap February', new Date(2100, 1, 10, 12), 28],
    ['a 30-day month', new Date(2024, 3, 10, 12), 30],
    ['a 31-day month', new Date(2024, 6, 10, 12), 31],
  ] as const)('renders exactly the days in %s', (_label, date, expectedDays) => {
    renderAt(date)

    expect(lastDayRendered()).toBe(expectedDays)
    expect(screen.queryByText(String(expectedDays + 1), { exact: true })).toBeNull()
  })

  it.each([
    ['Thursday', new Date(2024, 1, 10, 12), 4],
    ['Monday', new Date(2024, 3, 10, 12), 1],
    ['Wednesday', new Date(2023, 1, 10, 12), 3],
  ] as const)('offsets day 1 to the weekday the month starts on (%s)', (_label, date, blanks) => {
    renderAt(date)
    expect(leadingBlanks()).toBe(blanks)
  })

  it('marks a day only in its own month, not the same date in another one', () => {
    // The day key carries year and month; were it day-of-month alone, the dot would bleed across.
    renderAt(new Date(2024, 0, 15, 12), new Set(['2024-01-08']))
    expect(dayCell(8)).toHaveClass('bg-accent/15')

    fireEvent.click(screen.getByRole('button', { name: 'Next month' }))
    expect(dayCell(8)).not.toHaveClass('bg-accent/15')
  })

  it('marks the same date in a different year only for the year that has the workout', () => {
    renderAt(new Date(2024, 0, 15, 12), new Set(['2023-01-08']))
    expect(dayCell(8)).not.toHaveClass('bg-accent/15')

    // Step back twelve months to January 2023, where that workout does live.
    for (let i = 0; i < 12; i += 1) {
      fireEvent.click(screen.getByRole('button', { name: 'Previous month' }))
    }
    expect(screen.getByText(monthLabel(new Date(2023, 0, 15)))).toBeVisible()
    expect(dayCell(8)).toHaveClass('bg-accent/15')
  })

  it('rings today only while the current month is on screen', () => {
    renderAt(new Date(2024, 0, 15, 12))
    expect(dayCell(15)).toHaveClass('ring-accent')

    fireEvent.click(screen.getByRole('button', { name: 'Next month' }))
    expect(dayCell(15)).not.toHaveClass('ring-accent')

    fireEvent.click(screen.getByRole('button', { name: 'Previous month' }))
    expect(dayCell(15)).toHaveClass('ring-accent')
  })

  it('keeps the year in step when stepping a full cycle forward and back', () => {
    renderAt(new Date(2024, 0, 15, 12))

    for (let i = 0; i < 12; i += 1) fireEvent.click(screen.getByRole('button', { name: 'Next month' }))
    expect(screen.getByText(monthLabel(new Date(2025, 0, 15)))).toBeVisible()

    for (let i = 0; i < 12; i += 1) fireEvent.click(screen.getByRole('button', { name: 'Previous month' }))
    expect(screen.getByText(monthLabel(new Date(2024, 0, 15)))).toBeVisible()
  })

  it('renders a month whose local midday is unaffected by a DST transition', () => {
    // March 2024 contains a US DST spring-forward (Mar 10). The grid is built from Y/M/D parts, so
    // the transition must not drop or duplicate a day.
    renderAt(new Date(2024, 2, 15, 12))
    expect(lastDayRendered()).toBe(31)
    expect(dayCell(10)).toBeVisible()
    expect(dayCell(11)).toBeVisible()
  })
})
