import { describe, expect, it } from 'vitest'
import { summarizeBodyMetrics } from './bodyMetricTrend'
import type { BodyMetric } from '../types'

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

describe('summarizeBodyMetrics', () => {
  it('returns latest values, deltas, and chronological bounded series', () => {
    const metrics = [
      metric('newest', 3, 83, null),
      metric('middle', 2, 82, 20),
      metric('oldest', 1, 80, 18),
    ]

    expect(summarizeBodyMetrics(metrics)).toEqual({
      latestSnapshotAt: 3,
      snapshotCount: 3,
      bodyweightKg: { latest: 83, previous: 82, series: [80, 82, 83] },
      bodyFatPct: { latest: 20, previous: 18, series: [18, 20] },
    })
  })

  it('does not mutate input order and bounds each metric series independently', () => {
    const metrics = [
      metric('old', 1, 80, 18),
      metric('new', 3, 83, 20),
      metric('middle', 2, 82, null),
    ]

    const result = summarizeBodyMetrics(metrics, 2)

    expect(metrics.map(({ id }) => id)).toEqual(['old', 'new', 'middle'])
    expect(result.bodyweightKg.series).toEqual([82, 83])
    expect(result.bodyFatPct.series).toEqual([18, 20])
  })

  it('returns an empty summary when no snapshots have been recorded', () => {
    expect(summarizeBodyMetrics([])).toEqual({
      latestSnapshotAt: null,
      snapshotCount: 0,
      bodyweightKg: { latest: null, previous: null, series: [] },
      bodyFatPct: { latest: null, previous: null, series: [] },
    })
  })
})
