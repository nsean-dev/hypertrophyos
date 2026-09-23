// @vitest-environment jsdom

import '@testing-library/jest-dom/vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { RecentPRsWidget } from './RecentPRsWidget'

const mocks = vi.hoisted(() => ({
  useLiveQuery: vi.fn(),
  useSettings: vi.fn(),
  loadAnalyticsSets: vi.fn(),
  bulkGet: vi.fn(),
  getExercise: vi.fn(),
  findRecentPersonalRecords: vi.fn(),
}))

vi.mock('dexie-react-hooks', () => ({
  useLiveQuery: mocks.useLiveQuery,
}))

vi.mock('../../db/db', () => ({
  db: { workoutExercises: { bulkGet: mocks.bulkGet } },
}))

vi.mock('../../db/content', () => ({
  getExercise: mocks.getExercise,
}))

vi.mock('../../lib/recentPRs', () => ({
  findRecentPersonalRecords: mocks.findRecentPersonalRecords,
}))

vi.mock('../hooks', () => ({
  loadAnalyticsSets: (...args: unknown[]) => mocks.loadAnalyticsSets(...args),
  useSettings: mocks.useSettings,
}))

vi.mock('../icons', () => ({
  MedalIcon: () => <span aria-hidden="true" />,
}))

describe('RecentPRsWidget', () => {
  const asOf = 1_700_000_000_000

  beforeEach(() => {
    mocks.useSettings.mockReset().mockReturnValue({ units: 'kg', bodyweightKg: 80 })
    mocks.useLiveQuery.mockReset().mockReturnValue({ asOf, records: [] })
    mocks.loadAnalyticsSets.mockReset().mockResolvedValue([])
    mocks.bulkGet.mockReset().mockResolvedValue([])
    mocks.getExercise.mockReset()
    mocks.findRecentPersonalRecords.mockReset().mockReturnValue([])
  })

  afterEach(() => {
    cleanup()
    vi.restoreAllMocks()
  })

  it('shows loading only while the PR snapshot is unresolved', () => {
    mocks.useLiveQuery.mockReturnValue(undefined)

    render(<RecentPRsWidget />)

    expect(screen.getByRole('status', { name: 'Loading recent personal records' })).toBeVisible()
    expect(screen.getByTestId('loading-state')).toBeVisible()
    expect(screen.queryByTestId('empty-state')).toBeNull()
    expect(screen.queryByText('No recent personal records')).toBeNull()
  })

  it('renders the selected recent records with display-unit formatting', () => {
    mocks.useSettings.mockReturnValue({ units: 'lb', bodyweightKg: 80 })
    mocks.useLiveQuery.mockReturnValue({
      asOf,
      records: [{
        set: { id: 'set-pr', loggedAt: asOf, reps: 5, weightKg: 90 },
        est1RM: 105,
        exerciseName: 'Bench press',
      }],
    })

    render(<RecentPRsWidget scope="active_program" />)

    expect(screen.getByText('Active program')).toBeVisible()
    expect(screen.getByText('Bench press')).toBeVisible()
    expect(screen.getByText(/5 reps × 198 lb/)).toBeVisible()
    expect(screen.getByText('231 lb')).toBeVisible()
  })

  it('labels the three-record result when older records may be omitted', () => {
    mocks.useLiveQuery.mockReturnValue({
      asOf,
      records: [
        { set: { id: 'set-1', loggedAt: asOf, reps: 5, weightKg: 90 }, est1RM: 105, exerciseName: 'Bench press' },
        { set: { id: 'set-2', loggedAt: asOf - 86_400_000, reps: 8, weightKg: 70 }, est1RM: 88.67, exerciseName: 'Cable row' },
        { set: { id: 'set-3', loggedAt: asOf - 2 * 86_400_000, reps: 10, weightKg: 50 }, est1RM: 66.67, exerciseName: 'Goblet squat' },
      ],
    })

    render(<RecentPRsWidget />)

    expect(screen.getByText('Only the 3 most recent personal records are shown; additional records are omitted.')).toBeVisible()
  })

  it('keeps the empty state when no validated records are recent', () => {
    render(<RecentPRsWidget />)

    expect(screen.getByText('No recent personal records')).toBeVisible()
    expect(screen.getByText(/Log working sets to track new records/)).toBeVisible()
    expect(screen.getByTestId('empty-state')).toBeVisible()
    expect(screen.queryByRole('status')).toBeNull()
  })

  it('labels unloaded records as bodyweight instead of displaying a zero load', () => {
    mocks.useLiveQuery.mockReturnValue({
      asOf,
      records: [{
        set: { id: 'pullup-pr', loggedAt: asOf, reps: 5, weightKg: null },
        est1RM: 93.33,
        exerciseName: 'Pull-ups',
      }],
    })

    render(<RecentPRsWidget />)

    expect(screen.getByText(/5 reps × bodyweight/)).toBeVisible()
    expect(screen.getByText('93 kg')).toBeVisible()
  })

  it('keeps the record date anchored to the query snapshot', () => {
    vi.spyOn(Date, 'now').mockReturnValue(asOf + 90 * 86_400_000)
    mocks.useLiveQuery.mockReturnValue({
      asOf,
      records: [{
        set: { id: 'yesterday-pr', loggedAt: asOf - 86_400_000, reps: 5, weightKg: 90 },
        est1RM: 105,
        exerciseName: 'Bench press',
      }],
    })

    render(<RecentPRsWidget />)

    expect(screen.getByText(/Yesterday • 5 reps/)).toBeVisible()
  })

  it('resolves a missing exercise link to the empty state instead of rendering a nameless record', async () => {
    let query: (() => Promise<unknown>) | undefined
    mocks.useLiveQuery.mockImplementation((candidate: () => Promise<unknown>) => {
      query = candidate
      return undefined
    })
    mocks.findRecentPersonalRecords.mockReturnValue([{
      set: { id: 'unresolved-pr', loggedAt: asOf, reps: 5, weightKg: 90 },
      exerciseId: 'missing-exercise',
      est1RMKg: 105,
    }])
    const clock = vi.spyOn(Date, 'now').mockReturnValue(asOf)

    const view = render(<RecentPRsWidget />)
    const resolved = await query?.()

    expect(resolved).toEqual({ asOf, records: [] })

    mocks.useLiveQuery.mockReturnValue(resolved)
    view.rerender(<RecentPRsWidget />)
    expect(screen.getByText('No recent personal records')).toBeVisible()
    expect(screen.queryByText('undefined')).toBeNull()
    clock.mockRestore()
  })

  it('threads one captured boundary through loading and PR selection', async () => {
    let query: (() => Promise<unknown>) | undefined
    mocks.useLiveQuery.mockImplementation((candidate: () => Promise<unknown>) => {
      query = candidate
      return undefined
    })
    const clock = vi.spyOn(Date, 'now').mockReturnValue(asOf)

    render(<RecentPRsWidget programId="program-1" />)
    const result = await query?.()

    expect(clock).toHaveBeenCalledTimes(1)
    expect(mocks.loadAnalyticsSets).toHaveBeenCalledWith('program-1', undefined, asOf)
    expect(result).toEqual({ asOf, records: [] })
  })
})
