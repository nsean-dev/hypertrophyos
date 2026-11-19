import { describe, expect, it } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import { ProgramMuscleSetSummary } from './ProgramMuscleSetSummary'
import type { WorkoutTemplate } from '../../types'

const day = (isRestDay: boolean, sets: [number, number][]) => ({
  template: { id: Math.random().toString(), isRestDay } as WorkoutTemplate,
  muscleSets: new Map(sets),
})

describe('ProgramMuscleSetSummary', () => {
  it('shows weekly planned sets per muscle against the goal target and flags low volume', () => {
    render(
      <ProgramMuscleSetSummary
        program={{ goal: 'general', workoutsPerWeek: 3 }}
        days={[day(false, [[1, 4]]), day(false, [[1, 2], [9, 1]]), day(true, [])]}
      />,
    )
    const list = within(screen.getByRole('list', { name: 'Planned weekly sets per muscle' }))
    // (4 + 2) chest sets over 2 training days, scaled to 3 workouts a week = 9, target 14.
    expect(list.getByText('Chest').nextSibling?.textContent).toBe('9 / 14 sets')
    expect(list.getByText('Quadriceps').nextSibling?.textContent).toBe('1.5 / 14 sets · low')
  })

  it('renders nothing for a program with only rest days', () => {
    const { container } = render(
      <ProgramMuscleSetSummary program={{ goal: 'general', workoutsPerWeek: 3 }} days={[day(true, [])]} />,
    )
    expect(container.innerHTML).toBe("")
  })
})
