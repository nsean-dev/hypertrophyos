// @vitest-environment jsdom

import '@testing-library/jest-dom/vitest'
import { render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { StrengthTrendWidget } from './StrengthTrendWidget'

const useStrengthTrend = vi.hoisted(() => vi.fn())

vi.mock('../hooks', () => ({
  useStrengthTrend: (weeks: number, programId?: string | null) => useStrengthTrend(weeks, programId),
}))

vi.mock('../Sparkline', () => ({ default: () => null }))

describe('StrengthTrendWidget — loading, empty state, and muscle labelling', () => {
  beforeEach(() => {
    useStrengthTrend.mockReset()
  })

  it('keeps the unresolved state as loading', () => {
    useStrengthTrend.mockReturnValue(undefined)

    render(<StrengthTrendWidget />)

    expect(screen.getByRole('status', { name: 'Loading strength trend' })).toBeVisible()
    expect(screen.queryByText('No strength trend yet')).toBeNull()
  })

  it('explains when the resolved scope has no strength history', () => {
    useStrengthTrend.mockReturnValue({
      strength: { overall: 0, perMuscle: [], perExercise: new Map() },
      series: [],
    })

    render(<StrengthTrendWidget programId="program-1" scope="active_program" />)

    expect(screen.getByText('No strength trend yet')).toBeVisible()
    expect(screen.getByText('Log working sets to build this trend · Active program.')).toBeVisible()
    expect(screen.queryByRole('status', { name: 'Loading strength trend' })).toBeNull()
    expect(screen.queryByText('Top muscles')).toBeNull()
    expect(useStrengthTrend).toHaveBeenCalledWith(8, 'program-1')
  })

  // Regression: this widget rendered the raw taxonomy id ("Muscle 2") instead of the muscle
  // name, so the main dashboard read "Muscle 2 / Muscle 1 / Muscle 3" where every other surface
  // (Targets, Body) correctly said "Shoulders / Chest / Triceps". CLAUDE.md invariant 3 requires
  // the 14-group canonical taxonomy from lib/muscleMap everywhere.
  it('names the top muscles instead of printing their group ids', () => {
    useStrengthTrend.mockReturnValue({
      strength: {
        overall: 87,
        perMuscle: [
          { muscleGroupId: 1, score: 78 },
          { muscleGroupId: 2, score: 99 },
          { muscleGroupId: 3, score: 0 },
        ],
        perExercise: new Map(),
      },
      series: [
        { date: 1_700_000_000_000, overall: 80 },
        { date: 1_700_600_000_000, overall: 87 },
      ],
    })

    render(<StrengthTrendWidget />)

    expect(screen.getByText('Shoulders')).toBeVisible()
    expect(screen.getByText('Chest')).toBeVisible()
    expect(screen.getByText('Triceps')).toBeVisible()
    // The bug: raw ids leaking into the UI.
    expect(screen.queryByText(/^Muscle \d+$/)).toBeNull()
  })

  /*
   * This widget draws a trend, and a trend is read as a claim about whether the lifter is
   * progressing. These pin that the claim matches the data: no comparison when there is nothing to
   * compare against, and a decline never dressed up as progress.
   */

  function trendOf(series: number[], overall = series[series.length - 1]) {
    useStrengthTrend.mockReturnValue({
      strength: { overall, perMuscle: [{ muscleGroupId: 1, score: 41 }], perExercise: new Map() },
      series: series.map((value, index) => ({ date: 1_700_000_000_000 + index * 86_400_000, overall: value })),
    })
    render(<StrengthTrendWidget />)
  }

  it('claims no comparison on the first active day', () => {
    trendOf([72])

    // One point compared against itself is exactly 0, which used to read as "0 (0%) vs previous
    // active day" - a comparison with a day that does not exist.
    expect(screen.getByText('First active day · no comparison yet')).toBeVisible()
    expect(screen.queryByText('vs previous active day')).toBeNull()
    expect(screen.queryByText('0 (0%)')).toBeNull()
    expect(screen.getByText('72')).toBeVisible()
  })

  it('shows a decline as a decline rather than progress', () => {
    trendOf([90, 80])

    const delta = screen.getByText('-10 (-11%)')
    expect(delta).toBeVisible()
    expect(delta).toHaveClass('text-danger')
    expect(screen.getByText('↘')).toBeVisible()
    expect(screen.queryByText('↗')).toBeNull()
  })

  it('shows a gain as a gain', () => {
    trendOf([80, 88])

    const delta = screen.getByText('+8 (+10%)')
    expect(delta).toBeVisible()
    expect(delta).toHaveClass('text-success')
    expect(screen.getByText('↗')).toBeVisible()
  })

  it('does not call a flat score a change in either direction', () => {
    trendOf([80, 80])

    const delta = screen.getByText('0 (0%)')
    expect(delta).toHaveClass('text-muted')
    expect(screen.getByText('→')).toBeVisible()
  })
})
