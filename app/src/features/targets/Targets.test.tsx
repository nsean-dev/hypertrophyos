// @vitest-environment jsdom

import '@testing-library/jest-dom/vitest'
import { render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  useWeeklyTargetHistory,
  useWeeklyTargets,
} from '../../ui/hooks'
import type { MuscleTargetProgress, WeeklyTargetSummary } from '../../engines/targets'
import Targets from './Targets'

const DAY_MS = 86_400_000
const NOW = new Date(2024, 0, 10, 12).getTime()
const CURRENT_WEEK_START = new Date(2024, 0, 8).getTime()
const PRIOR_WEEK_START = new Date(2024, 0, 1).getTime()

vi.mock('../../ui/hooks', () => ({
  useWeeklyTargetHistory: vi.fn(),
  useWeeklyTargets: vi.fn(),
}))

function muscle(muscleGroupId: number, target: number, completed: number): MuscleTargetProgress {
  return { muscleGroupId, target, completed }
}

function weekSummary(weekStart: number, overallPct: number): WeeklyTargetSummary {
  return {
    weekStart,
    weekEnd: weekStart + 7 * DAY_MS,
    target: 10,
    completed: 5,
    cappedCompleted: 5,
    overallPct,
    goalsHit: 0,
    muscleCount: 1,
  }
}

function renderTargets() {
  return render(
    <MemoryRouter>
      <Targets />
    </MemoryRouter>,
  )
}

function muscleCard(name: string): HTMLElement {
  const card = screen.getByText(name, { exact: true }).closest('.ol-card')
  if (!(card instanceof HTMLElement)) throw new Error(`${name} card was not rendered`)
  return card
}

describe('Targets view', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(NOW)
    vi.mocked(useWeeklyTargets).mockReset().mockReturnValue({ muscles: [], overallPct: 0 })
    vi.mocked(useWeeklyTargetHistory).mockReset().mockReturnValue([])
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('shows a loading state while weekly target data is unresolved', () => {
    vi.mocked(useWeeklyTargets).mockReturnValue(undefined)

    renderTargets()

    expect(screen.getByRole('status', { name: 'Loading weekly targets' })).toBeVisible()
    expect(screen.queryByRole('heading', { name: 'Weekly targets' })).not.toBeInTheDocument()
  })

  it('shows a loading state while target history is unresolved', () => {
    vi.mocked(useWeeklyTargetHistory).mockReturnValue(undefined)

    renderTargets()

    const recentWeeks = screen.getByRole('heading', { name: 'Recent weeks' }).closest('section')
    if (!recentWeeks) throw new Error('Recent weeks section was not rendered')
    expect(within(recentWeeks).getByRole('status', { name: 'Loading target history' })).toBeVisible()
    expect(within(recentWeeks).queryByTestId('empty-state')).not.toBeInTheDocument()
  })

  it('renders an actionable empty state when no target history exists', () => {
    renderTargets()

    const recentWeeks = screen.getByRole('heading', { name: 'Recent weeks' }).closest('section')
    if (!recentWeeks) throw new Error('Recent weeks section was not rendered')
    expect(within(recentWeeks).getByText('0 weeks')).toBeVisible()

    const emptyState = within(recentWeeks).getByTestId('empty-state')
    expect(within(emptyState).getByText('No target history yet')).toBeVisible()
    expect(
      within(emptyState).getByText('Complete logged working sets to build weekly target history.'),
    ).toBeVisible()
    expect(within(emptyState).getByRole('link', { name: 'Start a workout' })).toHaveAttribute('href', '/')
  })

  it('renders a zero-state overview when there are no muscle targets', () => {
    renderTargets()

    expect(screen.getByRole('heading', { name: 'Weekly targets' })).toBeVisible()
    expect(screen.getByRole('heading', { name: '0 of 0 target sets' })).toBeVisible()
    expect(screen.getByText('0/0 goals hit')).toBeVisible()
    expect(screen.getByText('0% overall', { exact: true })).toBeVisible()
    // Muscle-weighted credit (primary 1.0 + secondary 0.5), not a count of logged sets.
    expect(screen.getByText('Target sets credited')).toBeVisible()
    expect(screen.queryByText('Sets logged')).toBeNull()
  })

  it('counts remaining local calendar days without an extra day at fall-back', () => {
    vi.setSystemTime(new Date(2024, 10, 3, 0, 30).getTime())

    renderTargets()

    expect(screen.getByText('1 days left')).toBeVisible()
  })

  it('renders region and muscle completed/target values with the counting note', () => {
    vi.mocked(useWeeklyTargets).mockReturnValue({
      muscles: [
        muscle(1, 10, 7),
        muscle(2, 8, 8),
        muscle(4, 12, 3),
        muscle(9, 10, 5),
        muscle(14, 6, 6),
      ],
      overallPct: 52,
    })

    renderTargets()

    const regions = screen.getByRole('heading', { name: 'Training regions' }).closest('section')
    if (!regions) throw new Error('Training regions section was not rendered')
    expect(within(regions).getByText('15 / 18 sets · 3 left')).toBeVisible()
    expect(within(regions).getByText('3 / 12 sets · 9 left')).toBeVisible()
    expect(within(regions).getByText('5 / 10 sets · 5 left')).toBeVisible()
    expect(within(regions).getByText('6 / 6 sets · complete')).toBeVisible()

    expect(screen.getByText('7 / 10 sets')).toBeVisible()
    expect(screen.getByText('8 / 8 sets')).toBeVisible()
    expect(screen.getByText('3 / 12 sets')).toBeVisible()
    expect(screen.getByText('Primary involvement: 1.0 · secondary involvement: 0.5')).toBeVisible()
  })

  it('clamps percentage displays and never shows a negative remaining count', () => {
    vi.mocked(useWeeklyTargets).mockReturnValue({
      muscles: [muscle(1, 10, -2), muscle(4, 10, 20)],
      overallPct: 40,
    })

    renderTargets()

    const regions = screen.getByRole('heading', { name: 'Training regions' }).closest('section')
    if (!regions) throw new Error('Training regions section was not rendered')
    const push = within(regions).getByText('Push', { exact: true }).parentElement?.parentElement
    const pull = within(regions).getByText('Pull', { exact: true }).parentElement?.parentElement
    if (!push || !pull) throw new Error('Region cards were not rendered')
    expect(within(push).getByText('0%', { exact: true })).toBeVisible()
    expect(within(pull).getByText('100%', { exact: true })).toBeVisible()

    expect(screen.getByText('-2 / 10 sets')).toBeVisible()
    expect(screen.getByText('20 / 10 sets')).toBeVisible()
    expect(screen.getByText('12 to go')).toBeVisible()
    expect(screen.getByText('Complete')).toBeVisible()
    expect(screen.queryByText(/-\d+(?:\.\d+)? (?:to go|left)/)).not.toBeInTheDocument()

    expect(muscleCard('Chest').querySelector('div[style]')).toHaveStyle({ width: '0%' })
    expect(muscleCard('Upper Back').querySelector('div[style]')).toHaveStyle({ width: '100%' })
  })

  it('renders the current-week history label and prior week date label', () => {
    vi.mocked(useWeeklyTargetHistory).mockReturnValue([
      weekSummary(CURRENT_WEEK_START, 75),
      weekSummary(PRIOR_WEEK_START, 50),
    ])

    renderTargets()

    const recentWeeks = screen.getByRole('heading', { name: 'Recent weeks' }).closest('section')
    if (!recentWeeks) throw new Error('Recent weeks section was not rendered')
    expect(within(recentWeeks).getByText('This week')).toBeVisible()
    expect(
      within(recentWeeks).getByText(
        new Date(PRIOR_WEEK_START).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }),
      ),
    ).toBeVisible()
    expect(within(recentWeeks).getByText('75%')).toBeVisible()
    expect(within(recentWeeks).getByText('50%')).toBeVisible()
  })
})
