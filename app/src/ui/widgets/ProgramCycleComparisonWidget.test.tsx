// @vitest-environment jsdom

import '@testing-library/jest-dom/vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ProgramCycleComparisonWidget } from './ProgramCycleComparisonWidget'

const mocks = vi.hoisted(() => ({
  liveValues: [] as unknown[],
  useLiveQuery: vi.fn(),
  loadAnalyticsSets: vi.fn(),
  useSettings: vi.fn(),
}))

vi.mock('dexie-react-hooks', () => ({
  useLiveQuery: mocks.useLiveQuery,
}))

vi.mock('../../db/db', () => ({
  db: {
    programs: { where: vi.fn() },
    workouts: { toArray: vi.fn() },
    workoutExercises: { toArray: vi.fn() },
    exerciseSets: { toArray: vi.fn() },
  },
}))

vi.mock('../hooks', () => ({
  loadAnalyticsSets: (...args: unknown[]) => mocks.loadAnalyticsSets(...args),
  useSettings: () => mocks.useSettings(),
}))

describe('ProgramCycleComparisonWidget', () => {
  beforeEach(() => {
    mocks.liveValues = []
    mocks.useLiveQuery.mockReset().mockImplementation(() => mocks.liveValues.shift())
    mocks.loadAnalyticsSets.mockReset().mockResolvedValue([])
    mocks.useSettings.mockReset().mockReturnValue({ units: 'kg', bodyweightKg: 80 })
  })

  afterEach(() => cleanup())

  it('shows the latest and previous logged cycle summaries', () => {
    mocks.liveValues = [
      { id: 'program-1', name: 'Strength Base' },
      {
        latest: { cycleIndex: 1, workoutCount: 2, workingSets: 12, reps: 96, volumeKg: 7680 },
        previous: { cycleIndex: 0, workoutCount: 2, workingSets: 10, reps: 80, volumeKg: 6400 },
      },
    ]

    render(<ProgramCycleComparisonWidget />)

    expect(screen.getByText('Strength Base · latest logged cycle vs previous')).toBeVisible()
    expect(screen.getByText('Cycle 2')).toBeVisible()
    expect(screen.getByText('Cycle 1')).toBeVisible()
    expect(screen.getByText('7,680 kg-reps')).toBeVisible()
    expect(screen.getByText('6,400 kg-reps')).toBeVisible()
    expect(screen.getByText('Rep-based working sets only · warm-ups and timed rows excluded')).toBeVisible()
  })

  it('explains the single-cycle state', () => {
    mocks.liveValues = [
      { id: 'program-1', name: 'Strength Base' },
      {
        latest: { cycleIndex: 0, workoutCount: 1, workingSets: 3, reps: 24, volumeKg: 1920 },
        previous: null,
      },
    ]

    render(<ProgramCycleComparisonWidget />)

    expect(screen.getByText('Another logged cycle is needed to show a comparison.')).toBeVisible()
  })

  it('does not render a card without an active program', () => {
    mocks.liveValues = [null, null]

    const { container } = render(<ProgramCycleComparisonWidget />)

    expect(container).toBeEmptyDOMElement()
  })
})
