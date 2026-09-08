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
  db: {
    programs: { where: vi.fn() },
    workouts: { toArray: vi.fn() },
    workoutExercises: { toArray: vi.fn() },
  },
}))

vi.mock('dexie-react-hooks', () => ({
  useLiveQuery: mocks.useLiveQuery,
}))

vi.mock('../../db/db', () => ({
  db: mocks.db,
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
    mocks.db.workouts.toArray.mockReset().mockResolvedValue([])
    mocks.db.workoutExercises.toArray.mockReset().mockResolvedValue([])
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

    expect(screen.getByText('Log another program cycle to show a comparison.')).toBeVisible()
  })

  it('does not render a card without an active program', () => {
    mocks.liveValues = [null, null]

    const { container } = render(<ProgramCycleComparisonWidget />)

    expect(container).toBeEmptyDOMElement()
  })

  it('uses one captured timestamp for set loading and cycle summarization', async () => {
    const now = 1_700_000_000_000
    const queries: Array<() => Promise<unknown>> = []
    mocks.liveValues = [{ id: 'program-1', name: 'Strength Base' }, null]
    mocks.useLiveQuery.mockImplementation((query: () => Promise<unknown>) => {
      queries.push(query)
      return mocks.liveValues.shift()
    })
    const clock = vi.spyOn(Date, 'now').mockReturnValue(now)

    try {
      render(<ProgramCycleComparisonWidget />)
      await queries[1]()

      expect(clock).toHaveBeenCalledTimes(1)
      expect(mocks.loadAnalyticsSets).toHaveBeenCalledWith('program-1', undefined, now)
    } finally {
      clock.mockRestore()
    }
  })

  /*
   * Two cycles side by side is evidence a lifter uses to decide whether a program is working, so
   * the two things that must not go wrong are the units the volume is stated in and which column is
   * which. The existing tests cover the kg path and that both cycle numbers appear - but not that
   * they appear on the RIGHT cards, and not the pounds path at all.
   */

  const TWO_CYCLES = {
    latest: { cycleIndex: 1, workoutCount: 2, workingSets: 12, reps: 96, volumeKg: 7680 },
    previous: { cycleIndex: 0, workoutCount: 2, workingSets: 10, reps: 80, volumeKg: 6400 },
  }

  function cardFor(label: string): HTMLElement {
    const heading = screen.getByText(label)
    const card = heading.parentElement
    if (!(card instanceof HTMLElement)) throw new Error(`Missing the ${label} card`)
    return card
  }

  it('converts cycle volume into the units being displayed', () => {
    mocks.useSettings.mockReturnValue({ units: 'lb', bodyweightKg: 80 })
    mocks.liveValues = [{ id: 'program-1', name: 'Strength Base' }, TWO_CYCLES]

    render(<ProgramCycleComparisonWidget />)

    // 7,680 kg-reps is 16,932 lb-reps. Relabelling the kg figure would overstate nothing and
    // understate everything by 2.2x, which is exactly the bug found in BodyCompositionWidget.
    expect(screen.getByText('16,932 lb-reps')).toBeVisible()
    expect(screen.queryByText('7,680 lb-reps')).toBeNull()
  })

  it('puts the newer cycle under Latest and the older one under Previous', () => {
    mocks.liveValues = [{ id: 'program-1', name: 'Strength Base' }, TWO_CYCLES]

    render(<ProgramCycleComparisonWidget />)

    /*
     * Asserting only that "Cycle 2" and "Cycle 1" both appear cannot tell the two apart: swapping
     * the cards leaves that green while inverting the comparison the lifter is reading.
     */
    expect(cardFor('Latest logged')).toHaveTextContent('Cycle 2')
    expect(cardFor('Latest logged')).toHaveTextContent('7,680 kg-reps')
    expect(cardFor('Previous logged')).toHaveTextContent('Cycle 1')
    expect(cardFor('Previous logged')).toHaveTextContent('6,400 kg-reps')
  })
})
