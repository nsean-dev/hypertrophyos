import { useId } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { Link } from 'react-router'
import { db } from '../../db/db'
import { summarizeBodyMetrics, type NumericBodyMetricTrend } from '../../lib/bodyMetricTrend'
import { filterRowsAt } from '../../lib/historyTime'
import { formatWeight, kgToDisplay } from '../../lib/units'
import { useSettings } from '../hooks'
import Sparkline from '../Sparkline'
import LoadingState from '../LoadingState'
import EmptyState from '../EmptyState'
import { LinkButton } from '../index'

function formatDate(ms: number | null): string {
  return ms == null
    ? 'Add a snapshot to begin'
    : new Date(ms).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
}

/*
 * The delta is computed in DISPLAY units, not storage units.
 *
 * Bodyweight is stored canonically in kg while the card renders it through `formatWeight`, so
 * subtracting the stored values and appending the display suffix labelled a kilogram difference as
 * pounds: 80 kg to 81 kg showed "+1 lb" underneath a headline reading "178.6 lb". The change was
 * understated 2.2x, and the two numbers on the same card disagreed with each other.
 *
 * Conversion is linear, so converting each side before subtracting gives the same answer as
 * converting the difference.
 */
function formatDelta(
  latest: number | null,
  previous: number | null,
  suffix: string,
  toDisplay: (value: number) => number,
): string | null {
  if (latest == null || previous == null) return null
  const delta = Number((toDisplay(latest) - toDisplay(previous)).toFixed(1))
  return `${delta > 0 ? '+' : ''}${delta}${suffix}`
}

function MetricTrend({
  label,
  trend,
  formatValue,
  toDisplay,
  suffix,
  color,
}: {
  label: string
  trend: NumericBodyMetricTrend
  formatValue: (value: number) => string
  toDisplay: (value: number) => number
  suffix: string
  color: string
}) {
  const delta = formatDelta(trend.latest, trend.previous, suffix, toDisplay)
  const trendDescriptionId = useId()
  const firstTrendValue = trend.series[0]
  const lastTrendValue = trend.series[trend.series.length - 1]
  const trendDescription = firstTrendValue == null || lastTrendValue == null
    ? `${label} trend`
    : `${label} trend across ${trend.series.length} snapshots, from ${formatValue(firstTrendValue)} to ${formatValue(lastTrendValue)}`
  return (
    <div className="min-w-0 rounded-lg bg-base-deep p-3">
      <div className="flex items-baseline justify-between gap-2">
        <p className="text-xs font-medium text-muted">{label}</p>
        {delta && <span className="ol-secondary tabular-nums text-muted-deep">{delta}</span>}
      </div>
      <p className="ol-numeric-readout mt-1 text-ink">
        {trend.latest == null ? '—' : formatValue(trend.latest)}
      </p>
      {trend.series.length >= 2 ? (
        <>
          <span id={trendDescriptionId} className="sr-only">{trendDescription}</span>
          <div
            className="mt-2 h-10"
            role="img"
            aria-label={`${label} trend`}
            aria-describedby={trendDescriptionId}
          >
            <Sparkline values={trend.series} height={40} color={color} />
          </div>
        </>
      ) : (
        <p className="ol-secondary mt-2 text-muted-deep">Add another snapshot for a trend.</p>
      )}
    </div>
  )
}

export function BodyCompositionWidget() {
  const snapshot = useLiveQuery(async () => {
    const asOf = Date.now()
    const metrics = await db.bodyMetrics.orderBy('loggedAt').reverse().toArray()
    return { asOf, metrics }
  }, [])
  const settings = useSettings()

  if (snapshot === undefined) {
    return <LoadingState label="Loading body composition" variant="skeleton" title="Body composition" />
  }

  const summary = summarizeBodyMetrics(filterRowsAt(snapshot.metrics, snapshot.asOf))
  const hasMetric = summary.bodyweightKg.latest != null || summary.bodyFatPct.latest != null

  return (
    <section className="rounded-card border border-ink/10 bg-surface p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
        <p className="eyebrow text-muted">Body composition</p>
          <p className="mt-1 text-xs text-muted-deep">Latest snapshot: {formatDate(summary.latestSnapshotAt)}</p>
        </div>
        <Link
          to="/body?view=composition"
          aria-label="Open body composition"
          className="ol-text-action shrink-0"
        >
          Open body
        </Link>
      </div>

      {!hasMetric ? (
        <EmptyState
          className="mt-4"
          title="No body snapshot yet"
          description="Add a snapshot in Body to track weight and body-fat trends."
          action={<LinkButton to="/body?view=composition" size="sm">Add snapshot</LinkButton>}
        />
      ) : (
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <MetricTrend
            label="Weight"
            trend={summary.bodyweightKg}
            formatValue={(value) => formatWeight(value, settings.units, 1)}
            toDisplay={(value) => kgToDisplay(value, settings.units)}
            suffix={` ${settings.units}`}
            color="#86B0FF"
          />
          <MetricTrend
            label="Body fat"
            trend={summary.bodyFatPct}
            formatValue={(value) => `${Number(value.toFixed(1))}%`}
            toDisplay={(value) => value}
            suffix="%"
            color="#5BD58A"
          />
        </div>
      )}
    </section>
  )
}
