// @vitest-environment jsdom

import '@testing-library/jest-dom/vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { ReactNode } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useLiveQuery } from 'dexie-react-hooks'
import type { Settings } from '../../types'
import { localDateInputToMs, localDateInputValue } from '../../lib/date'
import { getExercise } from '../../db/content'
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

/*
 * The history list's ordering lives INSIDE the `useLiveQuery` callback, which the tests above mock
 * away wholesale - so it has never been exercised. These mocks give that callback a real database
 * to read, so it can be driven directly.
 */
const dbMock = vi.hoisted(() => ({
  workouts: { where: vi.fn() },
  workoutExercises: { toArray: vi.fn(async () => [] as unknown[]) },
  exerciseSets: { toArray: vi.fn(async () => [] as unknown[]) },
}))

vi.mock('../../db/db', () => ({ db: dbMock }))

vi.mock('../../db/content', () => ({
  getExercise: vi.fn(),
}))

vi.mock('../../db/operations', () => ({
  createPastWorkout: mocks.createPastWorkout,
  setSegmentsBySet: async () => new Map<string, unknown[]>(),
}))

vi.mock('../../ui/errors', () => ({
  reportError: vi.fn(),
}))

/*
 * The settings object is mutable so tests can switch display units. It was a fixed kg literal, which
 * is precisely why the pounds branch of this screen's volume formatting had never rendered.
 */
const settingsMock = vi.hoisted(() => ({
  current: {
    id: 'singleton',
    units: 'kg' as 'kg' | 'lb',
    defaultRestSeconds: 90,
    bodyweightKg: 80,
    onboardingCompletedAt: null,
  },
}))

vi.mock('../../ui/hooks', () => ({
  useSettings: () => settingsMock.current as Settings,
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

/*
 * The history list is the lifter's record of what they actually did. Two orderings decide whether
 * it reads correctly, and both live inside the `useLiveQuery` callback that the suite above
 * replaces with a fixed array - so neither had ever run under test.
 *
 * NOTE: this component has no filter or search. There is no "filter matched nothing" state to tell
 * apart from an empty history, so that is not tested; `list` is the summaries straight through.
 */
describe('Log history ordering', () => {
  const NOW = new Date(2026, 7, 14, 12).getTime()

  function workout(id: string, name: string, completedAt: number) {
    return { id, name, status: 'completed', completedAt, startedAt: completedAt }
  }

  async function summariesFrom(
    workouts: unknown[],
    workoutExercises: unknown[] = [],
  ): Promise<Array<{ id: string; preview: string[] }>> {
    vi.setSystemTime(NOW)
    dbMock.workouts.where.mockReturnValue({
      equals: () => ({ toArray: async () => workouts }),
    })
    dbMock.workoutExercises.toArray.mockResolvedValue(workoutExercises)
    dbMock.exerciseSets.toArray.mockResolvedValue([])

    let captured: (() => unknown) | undefined
    vi.mocked(useLiveQuery).mockImplementation((querier: () => unknown) => {
      captured = querier
      return undefined
    })
    render(<Log />)
    return (await captured?.()) as Array<{ id: string; preview: string[] }>
  }

  beforeEach(() => {
    vi.useFakeTimers()
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.mocked(useLiveQuery).mockReset()
  })

  it('puts the most recent workout first whatever order the rows arrive in', async () => {
    const summaries = await summariesFrom([
      workout('middle', 'Tuesday', NOW - 2 * 86_400_000),
      workout('oldest', 'Monday', NOW - 5 * 86_400_000),
      workout('newest', 'Wednesday', NOW - 1 * 86_400_000),
    ])

    // Newest first: a history that reads oldest-first, or in insertion order, misrepresents the
    // most recent session as old work.
    expect(summaries.map((s) => s.id)).toEqual(['newest', 'middle', 'oldest'])
  })

  it('lists a workout exercises in the order they were performed', async () => {
    vi.mocked(getExercise).mockImplementation((id: string) => ({ id, name: id }) as ReturnType<typeof getExercise>)
    const summaries = await summariesFrom(
      [workout('w1', 'Upper', NOW - 86_400_000)],
      [
        { id: 'we-3', workoutId: 'w1', exerciseId: 'Row', orderIndex: 2 },
        { id: 'we-1', workoutId: 'w1', exerciseId: 'Bench', orderIndex: 0 },
        { id: 'we-2', workoutId: 'w1', exerciseId: 'Press', orderIndex: 1 },
      ],
    )

    // The preview is the first three exercises, so it is only meaningful if they are the first
    // three the lifter actually did.
    expect(summaries[0].preview).toEqual(['Bench', 'Press', 'Row'])
  })
})

/*
 * Closes the last of the kg-only files found by task 501's sweep. The class is verified, not
 * speculative: the same gap hid a real bug in `BodyCompositionWidget`, where a delta subtracted
 * kilograms and labelled the result pounds.
 */
describe('Log history in pounds', () => {
  afterEach(() => {
    settingsMock.current.units = 'kg'
  })

  it('converts each session volume into the unit being displayed', () => {
    settingsMock.current.units = 'lb'
    vi.mocked(useLiveQuery).mockReset().mockReturnValue([summary])

    render(<Log />)

    // 480 kg is 1058 lb.
    // The number and the word "volume" are separate text nodes, so match the formatted value.
    expect(screen.getByText(/1058 lb/)).toBeVisible()
    expect(screen.queryByText(/480 lb/)).toBeNull()
  })
})
