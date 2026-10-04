// @vitest-environment jsdom

import '@testing-library/jest-dom/vitest'
import { render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { TopExercisesWidget } from './TopExercisesWidget'

const useSettings = vi.hoisted(() => vi.fn())
const useTopExercises = vi.hoisted(() => vi.fn())

vi.mock('../hooks', () => ({
  useSettings: () => useSettings(),
  useTopExercises: (programId?: string | null) => useTopExercises(programId),
}))

describe('TopExercisesWidget', () => {
  it('renders a visible loading state while the ranked exercise result is unresolved', () => {
    useSettings.mockReturnValue({ units: 'kg' })
    useTopExercises.mockReturnValue(undefined)

    render(<TopExercisesWidget />)

    expect(screen.getByRole('status', { name: 'Loading top exercises' })).toBeVisible()
    expect(screen.queryByTestId('empty-state')).toBeNull()
    expect(screen.queryByText('No rep-based exercise work this week')).toBeNull()
  })

  it('shows ranked current-week exercise volume for its scope', () => {
    useSettings.mockReturnValue({ units: 'kg' })
    useTopExercises.mockReturnValue([
      { exerciseId: 'bench', exerciseName: 'Bench press', workingSets: 3, reps: 24, volumeKg: 1920 },
      { exerciseId: 'pushups', exerciseName: 'Push-ups', workingSets: 2, reps: 30, volumeKg: 1560 },
    ])

    render(<TopExercisesWidget programId="program-1" scope="active_program" />)

    expect(screen.getByText('This week · Active program')).toBeVisible()
    expect(screen.getByText('Bench press')).toBeVisible()
    expect(screen.getByText('3 working sets · 24 reps')).toBeVisible()
    expect(screen.getByText('1,920 kg-reps')).toBeVisible()
    expect(screen.getByText('1,560 kg-reps')).toBeVisible()
    expect(useTopExercises).toHaveBeenCalledWith('program-1')
  })

  it('explains the empty current-week state', () => {
    useSettings.mockReturnValue({ units: 'lb' })
    useTopExercises.mockReturnValue([])

    render(<TopExercisesWidget />)

    expect(screen.getByText('No rep-based exercise work this week')).toBeVisible()
    expect(screen.getByText('Log working sets to rank your top exercises by derived volume.')).toBeVisible()
    expect(screen.getByText('Ranked by derived volume · warm-ups and timed sets excluded')).toBeVisible()
    expect(screen.getByTestId('empty-state')).toBeVisible()
    expect(screen.queryByRole('status')).toBeNull()
  })

  it('keeps a single ranked exercise singular and without a truncation notice', () => {
    useSettings.mockReturnValue({ units: 'kg' })
    useTopExercises.mockReturnValue([
      { exerciseId: 'bench', exerciseName: 'Bench press', workingSets: 1, reps: 8, volumeKg: 640 },
    ])

    render(<TopExercisesWidget />)

    expect(screen.getByText('Bench press')).toBeVisible()
    expect(screen.getByText('1 working set · 8 reps')).toBeVisible()
    expect(screen.queryByText('Only the top 3 exercises are shown; additional exercises are omitted.')).toBeNull()
  })

  it('labels the producer-capped three-row list as incomplete', () => {
    useSettings.mockReturnValue({ units: 'kg' })
    useTopExercises.mockReturnValue([
      { exerciseId: 'bench', exerciseName: 'Bench press', workingSets: 3, reps: 24, volumeKg: 1920 },
      { exerciseId: 'pushups', exerciseName: 'Push-ups', workingSets: 2, reps: 30, volumeKg: 1560 },
      { exerciseId: 'row', exerciseName: 'Cable row', workingSets: 2, reps: 20, volumeKg: 1200 },
    ])

    render(<TopExercisesWidget />)

    expect(screen.getByText('Only the top 3 exercises are shown; additional exercises are omitted.')).toBeVisible()
  })
})
