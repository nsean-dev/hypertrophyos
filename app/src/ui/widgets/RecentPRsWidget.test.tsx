// @vitest-environment jsdom

import '@testing-library/jest-dom/vitest'
import { render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { RecentPRsWidget } from './RecentPRsWidget'

const mocks = vi.hoisted(() => ({
  useLiveQuery: vi.fn(),
  useSettings: vi.fn(),
}))

vi.mock('dexie-react-hooks', () => ({
  useLiveQuery: mocks.useLiveQuery,
}))

vi.mock('../../db/db', () => ({
  db: {},
}))

vi.mock('../../db/content', () => ({
  getExercise: vi.fn(),
}))

vi.mock('../../lib/recentPRs', () => ({
  findRecentPersonalRecords: vi.fn(),
}))

vi.mock('../hooks', () => ({
  loadAnalyticsSets: vi.fn(),
  useSettings: mocks.useSettings,
}))

vi.mock('../icons', () => ({
  MedalIcon: () => <span aria-hidden="true" />,
}))

describe('RecentPRsWidget', () => {
  beforeEach(() => {
    mocks.useSettings.mockReset().mockReturnValue({ units: 'kg', bodyweightKg: 80 })
    mocks.useLiveQuery.mockReset().mockReturnValue([])
  })

  it('renders the selected recent records with display-unit formatting', () => {
    mocks.useSettings.mockReturnValue({ units: 'lb', bodyweightKg: 80 })
    mocks.useLiveQuery.mockReturnValue([
      {
        set: { id: 'set-pr', loggedAt: Date.now(), reps: 5, weightKg: 90 },
        est1RM: 105,
        exerciseName: 'Bench press',
      },
    ])

    render(<RecentPRsWidget scope="active_program" />)

    expect(screen.getByText('Active program')).toBeVisible()
    expect(screen.getByText('Bench press')).toBeVisible()
    expect(screen.getByText(/5 reps × 198 lb/)).toBeVisible()
    expect(screen.getByText('231 lb')).toBeVisible()
  })

  it('keeps the empty state when no validated records are recent', () => {
    render(<RecentPRsWidget />)

    expect(screen.getByText('No recent personal records')).toBeVisible()
    expect(screen.getByText(/Log working sets to track new records/)).toBeVisible()
  })

  it('labels unloaded records as bodyweight instead of displaying a zero load', () => {
    mocks.useLiveQuery.mockReturnValue([
      {
        set: { id: 'pullup-pr', loggedAt: Date.now(), reps: 5, weightKg: null },
        est1RM: 93.33,
        exerciseName: 'Pull-ups',
      },
    ])

    render(<RecentPRsWidget />)

    expect(screen.getByText(/5 reps × bodyweight/)).toBeVisible()
    expect(screen.getByText('93 kg')).toBeVisible()
  })
})
