// @vitest-environment jsdom

import '@testing-library/jest-dom/vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { ReactNode } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useLiveQuery } from 'dexie-react-hooks'
import type { Settings } from '../../types'
import { localDateInputToMs, localDateInputValue } from '../../lib/date'
import Log from './Log'

const mocks = vi.hoisted(() => ({
  createPastWorkout: vi.fn(),
  navigate: vi.fn(),
}))

vi.mock('dexie-react-hooks', () => ({
  useLiveQuery: vi.fn(),
}))

vi.mock('react-router', () => ({
  Link: ({ to, children }: { to: string; children: ReactNode }) => <a href={to}>{children}</a>,
  useNavigate: () => mocks.navigate,
}))

vi.mock('../../db/db', () => ({ db: {} }))

vi.mock('../../db/content', () => ({
  getExercise: vi.fn(),
}))

vi.mock('../../db/operations', () => ({
  createPastWorkout: mocks.createPastWorkout,
}))

vi.mock('../../ui/errors', () => ({
  reportError: vi.fn(),
}))

vi.mock('../../ui/hooks', () => ({
  useSettings: () => ({
    id: 'singleton',
    units: 'kg',
    defaultRestSeconds: 90,
    bodyweightKg: 80,
    onboardingCompletedAt: null,
  } satisfies Settings),
  useAchievements: () => undefined,
}))

vi.mock('./Calendar', () => ({
  default: () => null,
}))

const summary = {
  id: 'w-existing',
  name: 'Upper Body',
  date: 1_754_236_800_000,
  exerciseCount: 2,
  setCount: 6,
  volumeKg: 480,
  calories: 210,
  preview: ['Barbell Bench Press'],
}

const FIXED_NOW = new Date(2026, 7, 14, 23, 59, 59, 999)

describe('Log past-workout flow', () => {
  beforeEach(() => {
    mocks.createPastWorkout.mockReset().mockResolvedValue('w-past')
    mocks.navigate.mockReset()
    vi.mocked(useLiveQuery).mockReset().mockReturnValue([summary])
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
  })

  it('creates a dated past workout and opens its logger', async () => {
    const user = userEvent.setup()
    render(<Log />)

    await user.click(screen.getByRole('button', { name: '+ Add past workout' }))
    await user.clear(screen.getByLabelText('Workout name'))
    await user.type(screen.getByLabelText('Workout name'), 'Saturday Push')
    fireEvent.change(screen.getByLabelText('Workout date'), { target: { value: '2026-08-01' } })
    await user.click(screen.getByRole('button', { name: 'Create past workout' }))

    await waitFor(() => {
      expect(mocks.createPastWorkout).toHaveBeenCalledWith(
        'Saturday Push',
        localDateInputToMs('2026-08-01'),
      )
      expect(mocks.navigate).toHaveBeenCalledWith('/workout/w-past')
    })
  })

  it('reports an invalid calendar date without creating a workout', async () => {
    const user = userEvent.setup()
    render(<Log />)

    await user.click(screen.getByRole('button', { name: '+ Add past workout' }))
    fireEvent.change(screen.getByLabelText('Workout date'), { target: { value: '' } })
    await user.click(screen.getByRole('button', { name: 'Create past workout' }))

    expect(screen.getByRole('alert')).toHaveTextContent('Choose a valid workout date.')
    expect(mocks.createPastWorkout).not.toHaveBeenCalled()
  })

  it('accepts the inclusive local-today boundary and keeps a rejected creation recoverable', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(FIXED_NOW)
    mocks.createPastWorkout.mockRejectedValueOnce(new Error('database unavailable'))

    const user = userEvent.setup()
    render(<Log />)

    await user.click(screen.getByRole('button', { name: '+ Add past workout' }))
    const nameInput = screen.getByLabelText('Workout name')
    const dateInput = screen.getByLabelText('Workout date')
    const workoutName = '  Boundary workout  '
    const boundaryDate = localDateInputValue(FIXED_NOW.getTime())
    const completedAt = localDateInputToMs(boundaryDate)

    expect(dateInput).toHaveAttribute('max', boundaryDate)
    await user.clear(nameInput)
    await user.type(nameInput, workoutName)
    fireEvent.change(dateInput, { target: { value: boundaryDate } })
    await user.click(screen.getByRole('button', { name: 'Create past workout' }))

    await waitFor(() => {
      expect(mocks.createPastWorkout).toHaveBeenCalledWith(workoutName, completedAt)
      expect(screen.getByRole('alert')).toHaveTextContent(
        'Your existing history is safe. Try again.',
      )
    })

    expect(mocks.createPastWorkout.mock.calls[0]?.[0].trim()).toBe('Boundary workout')
    expect(nameInput).toHaveValue(workoutName)
    expect(dateInput).toHaveValue(boundaryDate)
    expect(screen.getByRole('button', { name: 'Create past workout' })).toBeEnabled()
    expect(mocks.navigate).not.toHaveBeenCalled()
  })
})

/*
 * The history list renders a capped window rather than the whole log. Measured with three years of
 * training seeded in (625 workouts / 15,000 sets), rendering every row produced 4,559 DOM nodes and
 * grew linearly with training history - on the one screen a long-term lifter opens most. Capping
 * brought that to 537.
 *
 * The header stats and calendar deliberately keep using the FULL list, so counts, streaks and
 * marked days stay correct; only the mounted rows are limited.
 */
describe('Log history windowing', () => {
  const many = Array.from({ length: 120 }, (_, i) => ({
    ...summary,
    id: `w-${i}`,
    name: `Session ${i}`,
    date: summary.date - i * 86_400_000,
  }))

  beforeEach(() => {
    vi.useFakeTimers()
    vi.setSystemTime(FIXED_NOW)
    vi.mocked(useLiveQuery).mockReset().mockReturnValue(many)
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('mounts only the most recent window and says how many it is showing', () => {
    render(<Log />)

    expect(screen.getByText('Session 0')).toBeVisible()
    expect(screen.getByText('Session 49')).toBeVisible()
    expect(screen.queryByText('Session 50')).toBeNull()
    expect(screen.getByText(/Showing your 50 most recent workouts of 120/)).toBeVisible()
  })

  it('reveals the next window on request', () => {
    render(<Log />)

    fireEvent.click(screen.getByRole('button', { name: /Show 50 more/ }))

    expect(screen.getByText('Session 50')).toBeVisible()
    expect(screen.getByText('Session 99')).toBeVisible()
    expect(screen.queryByText('Session 100')).toBeNull()
  })
})
