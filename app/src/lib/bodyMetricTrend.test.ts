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

  it('filters non-finite snapshot values before selecting trend points', () => {
    const metrics = [
      metric('invalid-newest', 4, Number.NaN, Number.POSITIVE_INFINITY),
      metric('valid-newest', 3, 83, 21),
      metric('invalid-middle', 2, Number.NEGATIVE_INFINITY, Number.NaN),
      metric('valid-oldest', 1, 80, 18),
    ]

    expect(summarizeBodyMetrics(metrics)).toEqual({
      latestSnapshotAt: 4,
      snapshotCount: 4,
      bodyweightKg: { latest: 83, previous: 80, series: [80, 83] },
      bodyFatPct: { latest: 21, previous: 18, series: [18, 21] },
    })
  })

  it('keeps snapshot metadata when every numeric value is absent or invalid', () => {
    const metrics = [
      metric('newest-invalid', 30, null, Number.POSITIVE_INFINITY),
      metric('middle-invalid', 20, Number.NaN, null),
      metric('oldest-invalid', 10, Number.NEGATIVE_INFINITY, Number.NaN),
    ]

    expect(summarizeBodyMetrics(metrics)).toEqual({
      latestSnapshotAt: 30,
      snapshotCount: 3,
      bodyweightKg: { latest: null, previous: null, series: [] },
      bodyFatPct: { latest: null, previous: null, series: [] },
    })
  })

  it('selects latest and previous values independently across null gaps and bounds chronological series', () => {
    const metrics = [
      metric('newest', 5, null, 30),
      metric('weight-latest', 4, 84, null),
      metric('fat-middle', 3, null, 28),
      metric('weight-previous', 2, 82, null),
      metric('oldest', 1, 80, 26),
    ]

    expect(summarizeBodyMetrics(metrics, 2)).toEqual({
      latestSnapshotAt: 5,
      snapshotCount: 5,
      bodyweightKg: { latest: 84, previous: 82, series: [82, 84] },
      bodyFatPct: { latest: 30, previous: 28, series: [28, 30] },
    })
  })

  it('uses ids as a deterministic tie-breaker without mutating input order', () => {
    const metrics = [
      metric('tie-a', 10, 80, 18),
      metric('older', 9, 82, 19),
      metric('tie-z', 10, 83, 20),
    ]

    const result = summarizeBodyMetrics(metrics)

    expect(result).toEqual({
      latestSnapshotAt: 10,
      snapshotCount: 3,
      bodyweightKg: { latest: 83, previous: 80, series: [82, 80, 83] },
      bodyFatPct: { latest: 20, previous: 18, series: [19, 18, 20] },
    })
    expect(summarizeBodyMetrics([...metrics].reverse())).toEqual(result)
    expect(metrics.map(({ id }) => id)).toEqual(['tie-a', 'older', 'tie-z'])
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

  it.each([0, -3, 0.9])('clamps unusual finite point limits to one point: %s', (maxPoints) => {
    const metrics = [
      metric('old', 1, 80, 18),
      metric('middle', 2, 82, 19),
      metric('new', 3, 83, 20),
    ]

    const result = summarizeBodyMetrics(metrics, maxPoints)

    expect(result.bodyweightKg.series).toEqual([83])
    expect(result.bodyFatPct.series).toEqual([20])
  })

  it.each([Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY])(
    'uses the default point limit for non-finite limits: %s',
    (maxPoints) => {
      const metrics = [
        metric('old', 1, 80, 18),
        metric('middle', 2, 82, 19),
        metric('new', 3, 83, 20),
      ]

      const result = summarizeBodyMetrics(metrics, maxPoints)

      expect(result.bodyweightKg.series).toEqual([80, 82, 83])
      expect(result.bodyFatPct.series).toEqual([18, 19, 20])
    },
  )

  it('does not mutate a frozen query result array while sorting snapshots', () => {
    const metrics = Object.freeze([
      metric('old', 1, 80, 18),
      metric('new', 3, 83, 20),
      metric('middle', 2, 82, 19),
    ])

    expect(summarizeBodyMetrics(metrics)).toEqual({
      latestSnapshotAt: 3,
      snapshotCount: 3,
      bodyweightKg: { latest: 83, previous: 82, series: [80, 82, 83] },
      bodyFatPct: { latest: 20, previous: 19, series: [18, 19, 20] },
    })
    expect(metrics.map(({ id }) => id)).toEqual(['old', 'new', 'middle'])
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
