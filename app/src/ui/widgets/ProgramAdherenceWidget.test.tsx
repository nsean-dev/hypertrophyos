// @vitest-environment jsdom

import '@testing-library/jest-dom/vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ProgramAdherenceWidget } from './ProgramAdherenceWidget'

const mocks = vi.hoisted(() => ({
  liveValues: [] as unknown[],
  useLiveQuery: vi.fn(),
}))

vi.mock('dexie-react-hooks', () => ({
  useLiveQuery: mocks.useLiveQuery,
}))

vi.mock('../../db/db', () => ({
  db: {
    programs: { where: vi.fn() },
    workouts: { where: vi.fn() },
  },
}))

describe('ProgramAdherenceWidget', () => {
  beforeEach(() => {
    mocks.liveValues = []
    mocks.useLiveQuery.mockReset().mockImplementation(() => mocks.liveValues.shift())
    vi.useFakeTimers()
    vi.setSystemTime(new Date(2026, 7, 16, 12, 0, 0, 0))
  })

  afterEach(() => {
    vi.useRealTimers()
    cleanup()
  })

  it('shows the no-program state instead of inventing adherence data', () => {
    mocks.liveValues = [null, []]

    render(<MemoryRouter><ProgramAdherenceWidget /></MemoryRouter>)

    expect(screen.getByText('No active program')).toBeVisible()
    expect(screen.getByText('Create or activate a program in My plan to track adherence.')).toBeVisible()
    expect(screen.queryByText(/sessions in 4 weeks/)).toBeNull()
  })

  it('renders deterministic program-scoped rate and day statuses', () => {
    mocks.liveValues = [
      {
        id: 'program-1',
        name: 'Strength Base',
        workoutsPerWeek: 3,
        scheduleDays: [1, 3, 5],
        trainingSplit: 'full_body',
        goal: 'build_muscle',
      },
      [
        {
          id: 'workout-1',
          status: 'completed',
          completedAt: new Date(2026, 7, 16, 10).getTime(),
          programId: 'program-1',
        },
        {
          id: 'workout-2',
          status: 'completed',
          completedAt: new Date(2026, 7, 10, 10).getTime(),
          programId: 'program-1',
        },
        {
          id: 'other-program',
          status: 'completed',
          completedAt: new Date(2026, 7, 12, 10).getTime(),
          programId: 'program-2',
        },
      ],
    ]

    render(<MemoryRouter><ProgramAdherenceWidget /></MemoryRouter>)

    expect(screen.getByText('17%')).toBeVisible()
    expect(screen.getByText('1/3 workouts this week')).toBeVisible()
    expect(screen.getByText('2/12 workouts in the last four weeks')).toBeVisible()
    expect(screen.getByLabelText('Sun: completed, 1 workout')).toBeVisible()
    expect(screen.getByLabelText('Mon: upcoming scheduled workout')).toBeVisible()
    expect(screen.getByLabelText('Tue: rest day')).toBeVisible()
    expect(screen.getByText('Strength Base')).toBeVisible()
  })

  it('keeps the daily status tied to the supplied records across rerenders', () => {
    mocks.liveValues = [
      {
        id: 'program-1',
        name: 'Strength Base',
        workoutsPerWeek: 3,
        scheduleDays: [1, 3, 5],
        trainingSplit: 'full_body',
        goal: 'build_muscle',
      },
      [],
      {
        id: 'program-1',
        name: 'Strength Base',
        workoutsPerWeek: 3,
        scheduleDays: [1, 3, 5],
        trainingSplit: 'full_body',
        goal: 'build_muscle',
      },
      [],
    ]

    const { rerender } = render(<MemoryRouter><ProgramAdherenceWidget /></MemoryRouter>)
    expect(screen.getByLabelText('Sun: rest day')).toBeVisible()

    rerender(<MemoryRouter><ProgramAdherenceWidget /></MemoryRouter>)

    expect(screen.getByLabelText('Sun: rest day')).toBeVisible()
    expect(screen.queryByLabelText('Sun: completed, 1 workout')).toBeNull()
  })
})
