// @vitest-environment jsdom

import '@testing-library/jest-dom/vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { BodyCompositionWidget } from './BodyCompositionWidget'
import type { BodyMetric } from '../../types'

const mocks = vi.hoisted(() => ({
  liveValues: [] as unknown[],
  useLiveQuery: vi.fn(),
  settings: { units: 'kg' as const },
  db: { bodyMetrics: { orderBy: vi.fn() } },
}))

vi.mock('dexie-react-hooks', () => ({
  useLiveQuery: mocks.useLiveQuery,
}))

vi.mock('../../db/db', () => ({
  db: mocks.db,
}))

vi.mock('../hooks', () => ({
  useSettings: () => mocks.settings,
}))

function metric(id: string, loggedAt: number, bodyweightKg: number | null, bodyFatPct: number | null): BodyMetric {
  return {
    id,
    loggedAt,
    bodyweightKg,
    bodyFatPct,
    chestCm: null,
    waistCm: null,
    hipsCm: null,
    armCm: null,
    thighCm: null,
    note: null,
  }
}

describe('BodyCompositionWidget', () => {
  beforeEach(() => {
    mocks.liveValues = []
    mocks.useLiveQuery.mockReset().mockImplementation(() => mocks.liveValues.shift())
    mocks.settings.units = 'kg'
    mocks.db.bodyMetrics.orderBy.mockReset().mockReturnValue({
      reverse: vi.fn().mockReturnValue({ toArray: vi.fn().mockResolvedValue([]) }),
    })
  })

  afterEach(() => {
    vi.restoreAllMocks()
    cleanup()
  })

  it('shows the local composition trend and links to the Body composition view', () => {
    mocks.liveValues = [{
      asOf: 3,
      metrics: [
        metric('new', 3, 83, 20),
        metric('old', 2, 82, 18),
      ],
    }]

    render(
      <MemoryRouter>
        <BodyCompositionWidget />
      </MemoryRouter>,
    )

    expect(screen.getByText('83 kg')).toBeVisible()
    expect(screen.getByText('+1 kg')).toBeVisible()
    expect(screen.getByText('20%')).toBeVisible()
    expect(screen.getByText('+2%')).toBeVisible()
    expect(screen.getByLabelText('Weight trend')).toBeVisible()
    expect(screen.getByRole('link', { name: 'Open body composition' })).toHaveAttribute(
      'href',
      '/body?view=composition',
    )
  })

  it('explains the empty local state without inventing measurements', () => {
    mocks.liveValues = [{ asOf: 10, metrics: [] }]

    render(
      <MemoryRouter>
        <BodyCompositionWidget />
      </MemoryRouter>,
    )

    expect(screen.getByText('No body snapshot yet')).toBeVisible()
    expect(screen.getByText('Add a snapshot in Body to track weight and body-fat trends.')).toBeVisible()
    expect(screen.queryByText('0 kg')).toBeNull()
  })

  it('does not promote a future snapshot into the current trend', () => {
    mocks.liveValues = [{
      asOf: 10,
      metrics: [
        metric('future', 11, 99, 30),
        metric('current', 10, 83, 20),
      ],
    }]

    render(
      <MemoryRouter>
        <BodyCompositionWidget />
      </MemoryRouter>,
    )

    expect(screen.getByText('83 kg')).toBeVisible()
    expect(screen.getByText('20%')).toBeVisible()
    expect(screen.queryByText('99 kg')).toBeNull()
    expect(screen.queryByText('30%')).toBeNull()
  })

  it('captures one boundary before reading body metrics', async () => {
    const events: string[] = []
    const toArray = vi.fn().mockImplementation(async () => {
      events.push('read')
      return []
    })
    mocks.db.bodyMetrics.orderBy.mockReturnValue({
      reverse: vi.fn().mockReturnValue({ toArray }),
    })
    let query: (() => Promise<unknown>) | undefined
    mocks.useLiveQuery.mockImplementation((candidate: () => Promise<unknown>) => {
      query = candidate
      return undefined
    })
    const clock = vi.spyOn(Date, 'now').mockImplementation(() => {
      events.push('clock')
      return 10
    })

    render(<MemoryRouter><BodyCompositionWidget /></MemoryRouter>)
    await expect(query?.()).resolves.toEqual({ asOf: 10, metrics: [] })

    expect(clock).toHaveBeenCalledTimes(1)
    expect(events).toEqual(['clock', 'read'])
  })
})
