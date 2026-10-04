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
  // Widened from 'kg' as const so tests can exercise the pounds path, which is where the delta
  // conversion actually matters.
  settings: { units: 'kg' as 'kg' | 'lb' },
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

  /*
   * Bodyweight is stored in kg and rendered in the lifter's chosen units, so every number on this
   * card has to be converted on the way out. The delta was not: it subtracted the stored kilograms
   * and appended the display suffix, so a 1 kg gain read as "+1 lb" beneath a headline of
   * "178.6 lb" - understated 2.2x, with the two numbers on one card contradicting each other.
   */

  function renderWith(metrics: BodyMetric[], units: 'kg' | 'lb' = 'kg') {
    mocks.settings.units = units
    mocks.liveValues = [{ asOf: 1_700_000_000_000, metrics }]
    render(<MemoryRouter><BodyCompositionWidget /></MemoryRouter>)
  }

  const DAY = 86_400_000
  const T = 1_700_000_000_000

  it('states the weight change in the units it is displaying', () => {
    renderWith([metric('m2', T, 81, null), metric('m1', T - DAY, 80, null)], 'lb')

    // 80 kg -> 81 kg is 2.2 lb, not 1.
    expect(screen.getByText('+2.2 lb')).toBeVisible()
    expect(screen.queryByText('+1 lb')).toBeNull()
  })

  it('states the same change in kilograms when that is what is displayed', () => {
    renderWith([metric('m2', T, 81, null), metric('m1', T - DAY, 80, null)], 'kg')

    expect(screen.getByText('+1 kg')).toBeVisible()
  })

  it('leaves body fat in percent, which no unit setting converts', () => {
    renderWith([metric('m2', T, null, 18), metric('m1', T - DAY, null, 20)], 'lb')

    expect(screen.getByText('-2%')).toBeVisible()
  })

  it('offers no change from a single measurement', () => {
    renderWith([metric('m1', T, 80, null)], 'lb')

    /*
     * Nothing to compare against, so no delta is claimed at all.
     *
     * Asserted by counting: the card shows exactly ONE pounds figure, the headline. Checking only
     * for a leading "+" or "-" was not enough - a fabricated zero delta renders as "0 lb" and slips
     * through that, which a mutation proved.
     */
    expect(screen.getAllByText(/ lb$/)).toHaveLength(1)
    expect(screen.getAllByText('Add another snapshot for a trend.').length).toBeGreaterThan(0)
  })
})
