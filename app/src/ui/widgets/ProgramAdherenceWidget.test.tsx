// @vitest-environment jsdom

import '@testing-library/jest-dom/vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ProgramAdherenceWidget } from './ProgramAdherenceWidget'

const mocks = vi.hoisted(() => ({
  liveValues: [] as unknown[],
  useLiveQuery: vi.fn(),
  db: {
    programs: { where: vi.fn() },
    workouts: { where: vi.fn() },
  },
}))

vi.mock('dexie-react-hooks', () => ({
  useLiveQuery: mocks.useLiveQuery,
}))

vi.mock('../../db/db', () => ({
  db: mocks.db,
}))

describe('ProgramAdherenceWidget', () => {
  beforeEach(() => {
    mocks.liveValues = []
    mocks.useLiveQuery.mockReset().mockImplementation(() => mocks.liveValues.shift())
    mocks.db.programs.where.mockReset().mockReturnValue({
      equals: vi.fn().mockReturnValue({ toArray: vi.fn().mockResolvedValue([]) }),
    })
    mocks.db.workouts.where.mockReset().mockReturnValue({
      equals: vi.fn().mockReturnValue({ toArray: vi.fn().mockResolvedValue([]) }),
    })
    vi.useFakeTimers()
    vi.setSystemTime(new Date(2026, 7, 16, 12, 0, 0, 0))
  })

  afterEach(() => {
    vi.restoreAllMocks()
    vi.useRealTimers()
    cleanup()
  })

  it('shows the no-program state instead of inventing adherence data', () => {
    mocks.liveValues = [{
      asOf: Date.now(),
      activeProgram: null,
      completedWorkouts: [],
    }]

    render(<MemoryRouter><ProgramAdherenceWidget /></MemoryRouter>)

    expect(screen.getByText('No active program')).toBeVisible()
    expect(screen.getByText('Create or activate a program in My plan to track adherence.')).toBeVisible()
    expect(screen.queryByText(/sessions in 4 weeks/)).toBeNull()
  })

  it('renders deterministic program-scoped rate and day statuses', () => {
    mocks.liveValues = [{
      asOf: Date.now(),
      activeProgram: {
        id: 'program-1',
        name: 'Strength Base',
        workoutsPerWeek: 3,
        scheduleDays: [1, 3, 5],
        trainingSplit: 'full_body',
        goal: 'build_muscle',
      },
      completedWorkouts: [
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
    }]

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
    const snapshot = {
      asOf: Date.now(),
      activeProgram: {
        id: 'program-1',
        name: 'Strength Base',
        workoutsPerWeek: 3,
        scheduleDays: [1, 3, 5],
        trainingSplit: 'full_body',
        goal: 'build_muscle',
      },
      completedWorkouts: [],
    }
    mocks.liveValues = [snapshot, snapshot]

    const { rerender } = render(<MemoryRouter><ProgramAdherenceWidget /></MemoryRouter>)
    expect(screen.getByLabelText('Sun: rest day')).toBeVisible()

    rerender(<MemoryRouter><ProgramAdherenceWidget /></MemoryRouter>)

    expect(screen.getByLabelText('Sun: rest day')).toBeVisible()
    expect(screen.queryByLabelText('Sun: completed, 1 workout')).toBeNull()
  })

  it('captures one boundary before reading the program and workout rows', async () => {
    const events: string[] = []
    const programsToArray = vi.fn().mockImplementation(async () => {
      events.push('programs')
      return []
    })
    const workoutsToArray = vi.fn().mockImplementation(async () => {
      events.push('workouts')
      return []
    })
    mocks.db.programs.where.mockReturnValue({
      equals: vi.fn().mockReturnValue({ toArray: programsToArray }),
    })
    mocks.db.workouts.where.mockReturnValue({
      equals: vi.fn().mockReturnValue({ toArray: workoutsToArray }),
    })
    let query: (() => Promise<unknown>) | undefined
    mocks.useLiveQuery.mockImplementation((candidate: () => Promise<unknown>) => {
      query = candidate
      return undefined
    })
    const clock = vi.spyOn(Date, 'now').mockImplementation(() => {
      events.push('clock')
      return 10
    })

    render(<MemoryRouter><ProgramAdherenceWidget /></MemoryRouter>)
    await expect(query?.()).resolves.toEqual({
      asOf: 10,
      activeProgram: null,
      completedWorkouts: [],
    })

    expect(clock).toHaveBeenCalledTimes(1)
    expect(events[0]).toBe('clock')
    expect(events.slice(1).sort()).toEqual(['programs', 'workouts'])
  })
})
