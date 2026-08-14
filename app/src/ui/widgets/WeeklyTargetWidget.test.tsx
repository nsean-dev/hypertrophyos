// @vitest-environment jsdom

import '@testing-library/jest-dom/vitest'
import { cleanup, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { TARGETS_CONFIG, type MuscleTargetProgress } from '../../engines/targets'
import { MUSCLE_GROUPS } from '../../lib/muscleMap'
import { WeeklyTargetWidget } from './WeeklyTargetWidget'

const mocks = vi.hoisted(() => ({
  useWeeklyTargets: vi.fn(),
}))

vi.mock('../hooks', () => ({
  useWeeklyTargets: mocks.useWeeklyTargets,
}))

const completedByMuscleId: Record<number, number> = {
  1: 14,
  2: 12,
  3: 7,
  4: 7,
  5: 2,
  6: 4,
  7: 5,
  8: 0,
  9: 8,
  10: 3,
  11: 0,
  12: 2,
  13: 4,
  14: 5,
}

function targetFixture(): { muscles: MuscleTargetProgress[]; overallPct: number } {
  return {
    muscles: MUSCLE_GROUPS.map((group) => ({
      muscleGroupId: group.id,
      target: TARGETS_CONFIG.baseWeeklySets[group.id],
      completed: completedByMuscleId[group.id] ?? 0,
    })),
    overallPct: 51,
  }
}

function targetList(heading: 'Top performers' | 'Need attention'): HTMLElement {
  const headingElement = screen.getByText(heading, { exact: true })
  const grid = headingElement.parentElement?.nextElementSibling
  if (!(grid instanceof HTMLElement)) throw new Error(`${heading} grid was not rendered`)
  const list = heading === 'Top performers' ? grid.firstElementChild : grid.lastElementChild
  if (!(list instanceof HTMLElement)) throw new Error(`${heading} list was not rendered`)
  return list
}

function indicatorFor(label: HTMLElement): HTMLElement {
  const indicator = label.parentElement?.querySelector('div.h-2.w-2')
  if (!(indicator instanceof HTMLElement)) throw new Error('Target indicator was not rendered')
  return indicator
}

describe('WeeklyTargetWidget', () => {
  beforeEach(() => {
    mocks.useWeeklyTargets.mockReset()
  })

  afterEach(() => cleanup())

  it('shows the loading state while weekly target data is unresolved', () => {
    mocks.useWeeklyTargets.mockReturnValue(undefined)

    render(<WeeklyTargetWidget />)

    expect(screen.getByRole('status', { name: 'Loading weekly targets' })).toBeVisible()
    expect(screen.getByText('All logged workouts')).toBeVisible()
  })

  it('labels all logged workouts and the active program scope', () => {
    mocks.useWeeklyTargets.mockReturnValue(targetFixture())

    const allWorkouts = render(<WeeklyTargetWidget />)
    expect(screen.getByText('All logged workouts')).toBeVisible()
    expect(mocks.useWeeklyTargets).toHaveBeenCalledWith(undefined)

    allWorkouts.unmount()
    render(<WeeklyTargetWidget programId="program-1" scope="active_program" />)

    expect(screen.getByText('Active program')).toBeVisible()
    expect(mocks.useWeeklyTargets).toHaveBeenLastCalledWith('program-1')
  })

  it('renders completion summaries, canonical muscle names, and representative rankings', () => {
    mocks.useWeeklyTargets.mockReturnValue(targetFixture())

    render(<WeeklyTargetWidget />)

    expect(screen.getByText('2/14 muscles complete')).toBeVisible()
    expect(screen.getByText('51%', { exact: true })).toHaveClass('text-rose-500')
    expect(screen.getByText('51% of weekly volume')).toBeVisible()

    const top = targetList('Top performers')
    expect(within(top).getByText('Chest', { exact: true })).toBeVisible()
    expect(within(top).getByText('Shoulders', { exact: true })).toBeVisible()
    expect(within(top).getByText('Triceps', { exact: true })).toBeVisible()
    expect(within(top).getByText('14/14', { exact: true })).toBeVisible()
    expect(within(top).getByText('12/12', { exact: true })).toBeVisible()

    const attention = targetList('Need attention')
    expect(within(attention).getByText('Forearms', { exact: true })).toBeVisible()
    expect(within(attention).getByText('Glutes', { exact: true })).toBeVisible()
    expect(within(attention).getByText('Calves', { exact: true })).toBeVisible()
    expect(within(attention).getByText('0/6', { exact: true })).toBeVisible()
    expect(within(attention).getByText('0/12', { exact: true })).toBeVisible()
  })

  it('keeps zero-target row percentages finite and uses the behind-target class', () => {
    const fixture = targetFixture()
    const chestId = MUSCLE_GROUPS.find((group) => group.name === 'Chest')!.id
    const muscles = fixture.muscles.map((muscle) => (
      muscle.muscleGroupId === chestId ? { ...muscle, target: 0, completed: 1 } : muscle
    ))
    mocks.useWeeklyTargets.mockReturnValue({ ...fixture, muscles })

    render(<WeeklyTargetWidget />)

    for (const label of screen.getAllByText('Chest', { exact: true })) {
      expect(indicatorFor(label)).toHaveClass('bg-rose-500')
    }
    expect(document.body.innerHTML).not.toMatch(/NaN|Infinity/)
  })
})
