// @vitest-environment jsdom

import '@testing-library/jest-dom/vitest'
import { render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { StrengthTrendWidget } from './StrengthTrendWidget'

const useStrength = vi.hoisted(() => vi.fn())
const useStrengthSeries = vi.hoisted(() => vi.fn())

vi.mock('../hooks', () => ({
  useStrength: () => useStrength(),
  useStrengthSeries: (weeks: number) => useStrengthSeries(weeks),
}))

vi.mock('../Sparkline', () => ({ default: () => null }))

describe('StrengthTrendWidget — muscle labelling', () => {
  // Regression: this widget rendered the raw taxonomy id ("Muscle 2") instead of the muscle
  // name, so the main dashboard read "Muscle 2 / Muscle 1 / Muscle 3" where every other surface
  // (Targets, Body) correctly said "Shoulders / Chest / Triceps". CLAUDE.md invariant 3 requires
  // the 14-group canonical taxonomy from lib/muscleMap everywhere.
  it('names the top muscles instead of printing their group ids', () => {
    useStrength.mockReturnValue({
      overall: 87,
      perMuscle: [
        { muscleGroupId: 1, score: 78 },
        { muscleGroupId: 2, score: 99 },
        { muscleGroupId: 3, score: 0 },
      ],
      perExercise: new Map(),
    })
    // The widget shows a loading card until the series has at least one point.
    useStrengthSeries.mockReturnValue([
      { date: 1_700_000_000_000, overall: 80 },
      { date: 1_700_600_000_000, overall: 87 },
    ])

    render(<StrengthTrendWidget />)

    expect(screen.getByText('Shoulders')).toBeVisible()
    expect(screen.getByText('Chest')).toBeVisible()
    expect(screen.getByText('Triceps')).toBeVisible()
    // The bug: raw ids leaking into the UI.
    expect(screen.queryByText(/^Muscle \d+$/)).toBeNull()
  })
})
