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
