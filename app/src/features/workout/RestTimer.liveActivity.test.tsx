// @vitest-environment jsdom

import '@testing-library/jest-dom/vitest'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const activity = vi.hoisted(() => ({ show: vi.fn(), end: vi.fn() }))
vi.mock('../../lib/nativeRestActivity', () => ({
  showRestActivity: activity.show,
  endRestActivity: activity.end,
}))

const { default: RestTimer } = await import('./RestTimer')

describe('RestTimer Live Activity lifecycle', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-11-27T12:00:00Z'))
    activity.show.mockReset().mockResolvedValue(undefined)
    activity.end.mockReset().mockResolvedValue(undefined)
    localStorage.clear()
  })

  afterEach(() => {
    cleanup()
    vi.useRealTimers()
  })

  it('shows the countdown on start, keeps its start across adjustments, and ends it on skip', () => {
    const start = Date.now()
    render(<RestTimer seconds={90} startToken={1} workoutId="w1" />)
    expect(activity.show).toHaveBeenLastCalledWith(start, start + 90_000, 'w1', '')

    act(() => { vi.advanceTimersByTime(10_000) })
    fireEvent.click(screen.getByRole('button', { name: 'Add 15 seconds' }))
    // Same rest period: the start stays put so the progress ring continues.
    expect(activity.show).toHaveBeenLastCalledWith(start, start + 105_000, 'w1', '')

    fireEvent.click(screen.getByRole('button', { name: 'Skip' }))
    expect(activity.end).toHaveBeenLastCalledWith('w1')
  })

  it('sends the next-set line and refreshes it when it catches up, keeping the same countdown', () => {
    const start = Date.now()
    const { rerender } = render(<RestTimer seconds={90} startToken={1} workoutId="w1" detail="" />)
    expect(activity.show).toHaveBeenLastCalledWith(start, start + 90_000, 'w1', '')

    act(() => { vi.advanceTimersByTime(2_000) })
    rerender(<RestTimer seconds={90} startToken={1} workoutId="w1" detail="Next: Bench Press, set 2 of 3" />)
    expect(activity.show).toHaveBeenLastCalledWith(start, start + 90_000, 'w1', 'Next: Bench Press, set 2 of 3')

    fireEvent.click(screen.getByRole('button', { name: 'Skip' }))
    const calls = activity.show.mock.calls.length
    rerender(<RestTimer seconds={90} startToken={1} workoutId="w1" detail="Next: Seated Cable Rows" />)
    // No rest running: a detail change must not resurrect the Lock Screen countdown.
    expect(activity.show.mock.calls.length).toBe(calls)
  })

  it('ends the countdown when the rest completes in the app', () => {
    render(<RestTimer seconds={5} startToken={1} workoutId="w2" />)
    act(() => { vi.advanceTimersByTime(6_000) })
    expect(screen.getByText('Rest complete.')).toBeVisible()
    expect(activity.end).toHaveBeenLastCalledWith('w2')
  })
})
