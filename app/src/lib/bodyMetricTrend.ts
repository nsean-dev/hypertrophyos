import type { BodyMetric } from '../types'

export interface NumericBodyMetricTrend {
  latest: number | null
  previous: number | null
  series: number[]
}

export interface BodyMetricTrendSummary {
  latestSnapshotAt: number | null
  snapshotCount: number
  bodyweightKg: NumericBodyMetricTrend
  bodyFatPct: NumericBodyMetricTrend
}

const EMPTY_TREND: NumericBodyMetricTrend = {
  latest: null,
  previous: null,
  series: [],
}

function numericValue(value: number | null): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null
}

function buildTrend(
  metrics: readonly BodyMetric[],
  key: 'bodyweightKg' | 'bodyFatPct',
  maxPoints: number,
): NumericBodyMetricTrend {
  const newestFirst = metrics
    .slice()
    .sort((a, b) => b.loggedAt - a.loggedAt || b.id.localeCompare(a.id))
    .map((metric) => numericValue(metric[key]))

  const values = newestFirst.filter((value): value is number => value != null)
  if (values.length === 0) return { ...EMPTY_TREND, series: [] }

  return {
    latest: values[0],
    previous: values[1] ?? null,
    series: values.slice(0, maxPoints).reverse(),
  }
}

/** Summarize local body snapshots without mutating the database query result. */
export function summarizeBodyMetrics(
  metrics: readonly BodyMetric[],
  maxPoints = 8,
): BodyMetricTrendSummary {
  const pointLimit = Number.isFinite(maxPoints) ? Math.max(1, Math.floor(maxPoints)) : 8
  const newest = metrics
    .slice()
    .sort((a, b) => b.loggedAt - a.loggedAt || b.id.localeCompare(a.id))[0]

  return {
    latestSnapshotAt: newest?.loggedAt ?? null,
    snapshotCount: metrics.length,
    bodyweightKg: buildTrend(metrics, 'bodyweightKg', pointLimit),
    bodyFatPct: buildTrend(metrics, 'bodyFatPct', pointLimit),
  }
}
