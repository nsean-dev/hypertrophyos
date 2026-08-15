// @vitest-environment jsdom

import '@testing-library/jest-dom/vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { useLiveQuery } from 'dexie-react-hooks'
import { useMuscleScoreSeries, useRecovery, useStrength, useStrengthSeries } from '../../ui/hooks'
import type { MuscleRecoveryState } from '../../types'
import Body from './Body'
import MuscleStrengthDetail from './MuscleStrengthDetail'

vi.mock('dexie-react-hooks', () => ({
  useLiveQuery: vi.fn(),
}))

vi.mock('../../db/db', () => ({
  db: {},
}))

vi.mock('../../db/operations', () => ({
  createBodyMetric: vi.fn(),
  createProgressPhoto: vi.fn(),
  deleteBodyMetric: vi.fn(),
  deleteProgressPhoto: vi.fn(),
  listProgressPhotos: vi.fn(),
}))

vi.mock('../../ui/errors', () => ({
  reportError: vi.fn(),
  surface: vi.fn(),
}))

vi.mock('../../ui/hooks', () => ({
  useMuscleScoreSeries: vi.fn(),
  useRecovery: vi.fn(),
  useStrength: vi.fn(),
  useStrengthSeries: vi.fn(),
}))

function recoveryState(muscleGroupId: number, recoveredPct: number): MuscleRecoveryState {
  return {
    muscleGroupId,
    fatigue: 1 - recoveredPct / 100,
    recoveredPct,
    lastTrainedAt: null,
  }
}

function renderBody({ withMuscleDetail = false, initialEntry = '/body' }: { withMuscleDetail?: boolean; initialEntry?: string } = {}) {
  return render(
    <MemoryRouter initialEntries={[initialEntry]}>
      <Routes>
        <Route path="/body" element={<Body />} />
        <Route
          path="/body/muscle/:muscleId"
          element={withMuscleDetail ? <MuscleStrengthDetail /> : <h1>Muscle detail route</h1>}
        />
      </Routes>
    </MemoryRouter>,
  )
}

describe('Body recovery and muscle navigation', () => {
  beforeEach(() => {
    vi.mocked(useLiveQuery).mockReset().mockReturnValue([])
    vi.mocked(useRecovery).mockReset().mockReturnValue([])
    vi.mocked(useStrength).mockReset().mockReturnValue(undefined)
    vi.mocked(useStrengthSeries).mockReset().mockReturnValue(undefined)
    vi.mocked(useMuscleScoreSeries).mockReset().mockReturnValue(undefined)
  })

  it('shows a loading state while recovery data is unresolved', () => {
    vi.mocked(useRecovery).mockReturnValue(undefined)
    vi.mocked(useLiveQuery).mockReturnValue(undefined)

    renderBody()

    expect(screen.getByRole('status', { name: 'Loading recovery' })).toBeVisible()
    expect(screen.queryByRole('img', { name: 'Front muscle recovery' })).not.toBeInTheDocument()
  })

  it('shows a loading state while body composition data is unresolved', () => {
    vi.mocked(useLiveQuery).mockReturnValue(undefined)

    renderBody({ initialEntry: '/body?view=composition' })

    expect(screen.getByRole('status', { name: 'Loading body composition' })).toBeVisible()
    expect(screen.queryByText('No body snapshots yet')).not.toBeInTheDocument()
  })

  it('shows a loading state while strength data is unresolved', () => {
    renderBody({ initialEntry: '/body?view=strength' })

    expect(screen.getByRole('status', { name: 'Loading strength' })).toBeVisible()
    expect(screen.queryByText('Overall strength score')).not.toBeInTheDocument()
  })

  it('opens directly on the composition view when requested by the dashboard', () => {
    renderBody({ initialEntry: '/body?view=composition' })

    expect(screen.getByRole('button', { name: 'composition' })).toHaveClass('bg-accent')
    expect(screen.getByText('Trends')).toBeVisible()
    expect(screen.getByText('Not enough weight history')).toBeVisible()
    expect(screen.getByText('Add another snapshot to see a weight trend.')).toBeVisible()
    expect(screen.getByText('Not enough body-fat history')).toBeVisible()
    expect(screen.getByText('Add another snapshot with body-fat data to see a trend.')).toBeVisible()
    expect(screen.getByText('No body snapshots yet')).toBeVisible()
    expect(screen.getByText('Your body history is empty because no snapshot has been saved.')).toBeVisible()
    expect(screen.queryByRole('img', { name: 'Front muscle recovery' })).not.toBeInTheDocument()
  })

  it('renders recovery values by region and lets the user return to the body map after changing views', async () => {
    const user = userEvent.setup()
    vi.mocked(useRecovery).mockReturnValue([
      recoveryState(1, 35),
      recoveryState(2, 92),
      recoveryState(9, 68),
    ])

    renderBody()

    expect(screen.getByRole('img', { name: 'Front muscle recovery' })).toBeVisible()
    expect(screen.getByRole('img', { name: 'Back muscle recovery' })).toBeVisible()
    expect(screen.getByText('Push')).toBeVisible()
    expect(screen.getByText('Pull')).toBeVisible()
    expect(screen.getByText('Legs')).toBeVisible()
    expect(screen.getByText('Core')).toBeVisible()
    expect(screen.getByText('35%')).toBeVisible()
    expect(screen.getByText('92%')).toBeVisible()
    expect(screen.getByText('68%')).toBeVisible()
    expect(screen.getByText('fresh muscle groups').previousElementSibling).toHaveTextContent('1/14')

    await user.click(screen.getByRole('button', { name: 'strength' }))
    expect(screen.queryByRole('img', { name: 'Front muscle recovery' })).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'recovery' }))
    expect(screen.getByRole('img', { name: 'Front muscle recovery' })).toBeVisible()
  })

  it('drills from a per-muscle strength row into that muscle detail route', async () => {
    const user = userEvent.setup()
    vi.mocked(useStrength).mockReturnValue({
      overall: 71,
      perMuscle: [{ muscleGroupId: 1, score: 71 }],
      perExercise: new Map(),
    })
    vi.mocked(useStrengthSeries).mockReturnValue([])

    renderBody()
    await user.click(screen.getByRole('button', { name: 'strength' }))

    const chestLink = screen.getByRole('link', { name: /Chest.*71/ })
    expect(chestLink).toHaveAttribute('href', '/body/muscle/1')

    await user.click(chestLink)

    expect(screen.getByRole('heading', { name: 'Muscle detail route' })).toBeVisible()
  })

  it('shows the selected muscle score, trend empty state, and est-1RM explanation in muscle detail', async () => {
    const user = userEvent.setup()
    vi.mocked(useStrength).mockReturnValue({
      overall: 71,
      perMuscle: [{ muscleGroupId: 1, score: 71 }],
      perExercise: new Map(),
    })
    vi.mocked(useStrengthSeries).mockReturnValue([])
    vi.mocked(useMuscleScoreSeries).mockReturnValue([])

    renderBody({ withMuscleDetail: true })
    await user.click(screen.getByRole('button', { name: 'strength' }))
    await user.click(screen.getByRole('link', { name: /Chest.*71/ }))

    expect(screen.getByRole('heading', { name: 'Chest' })).toBeVisible()
    expect(screen.getByText('Current Chest strength').previousElementSibling).toHaveTextContent('71')
    expect(screen.getByText('Strength score over time')).toBeVisible()
    expect(screen.getByText('Not enough history for this trend')).toBeVisible()
    expect(screen.getByText('Log more workouts in this range to see the trend.')).toBeVisible()
    expect(
      screen.getByText('Based on recent weighted lifts for Chest, normalized to bodyweight and faded over time.'),
    ).toBeVisible()
  })

  it('returns from strength detail to the recovery body map', async () => {
    const user = userEvent.setup()
    vi.mocked(useRecovery).mockReturnValue([recoveryState(1, 35)])
    vi.mocked(useStrength).mockReturnValue({
      overall: 71,
      perMuscle: [{ muscleGroupId: 1, score: 71 }],
      perExercise: new Map(),
    })
    vi.mocked(useStrengthSeries).mockReturnValue([])
    vi.mocked(useMuscleScoreSeries).mockReturnValue([])

    renderBody({ withMuscleDetail: true })
    await user.click(screen.getByRole('button', { name: 'strength' }))
    await user.click(screen.getByRole('link', { name: /Chest.*71/ }))
    expect(screen.getByRole('heading', { name: 'Chest' })).toBeVisible()

    await user.click(screen.getByRole('button', { name: 'Back' }))

    expect(screen.getByRole('button', { name: 'recovery' })).toHaveClass('bg-accent')
    expect(screen.getByRole('img', { name: 'Front muscle recovery' })).toBeVisible()
    expect(screen.getByRole('img', { name: 'Back muscle recovery' })).toBeVisible()
  })

  it('explains that weighted sets are needed when no muscle groups have a score', async () => {
    const user = userEvent.setup()
    vi.mocked(useStrength).mockReturnValue({
      overall: 0,
      perMuscle: [],
      perExercise: new Map(),
    })
    vi.mocked(useStrengthSeries).mockReturnValue([])
    vi.mocked(useMuscleScoreSeries).mockReturnValue([])

    renderBody({ withMuscleDetail: true })
    await user.click(screen.getByRole('button', { name: 'strength' }))

    expect(screen.getByText('Overall strength score').previousElementSibling).toHaveTextContent('—')
    expect(screen.getByText('No strength score yet. Log weighted sets to build it.')).toBeVisible()
    expect(screen.getByText('0/14 muscle groups scored — tap a muscle for its trend.')).toBeVisible()

    const chestLink = screen.getByRole('link', { name: /^Chest —$/ })
    expect(chestLink).toBeEnabled()
    await user.click(chestLink)

    expect(screen.getByRole('heading', { name: 'Chest' })).toBeVisible()
    expect(screen.getByText('Current Chest strength').previousElementSibling).toHaveTextContent('—')
  })
})
