import { useLiveQuery } from 'dexie-react-hooks'
import { Link } from 'react-router'
import { db } from '../../db/db'
import { summarizeBodyMetrics, type NumericBodyMetricTrend } from '../../lib/bodyMetricTrend'
import { filterRowsAt } from '../../lib/historyTime'
import { formatWeight } from '../../lib/units'
import { useSettings } from '../hooks'
import Sparkline from '../Sparkline'
import LoadingState from '../LoadingState'
import EmptyState from '../EmptyState'

function formatDate(ms: number | null): string {
  return ms == null
    ? 'Add a snapshot to begin'
    : new Date(ms).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
}

function formatDelta(latest: number | null, previous: number | null, suffix: string): string | null {
  if (latest == null || previous == null) return null
  const delta = Number((latest - previous).toFixed(1))
  return `${delta > 0 ? '+' : ''}${delta}${suffix}`
}

function MetricTrend({
  label,
  trend,
  formatValue,
  suffix,
  color,
}: {
  label: string
  trend: NumericBodyMetricTrend
  formatValue: (value: number) => string
  suffix: string
  color: string
}) {
  const delta = formatDelta(trend.latest, trend.previous, suffix)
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
        <div className="mt-2 h-10" aria-label={`${label} trend`}>
          <Sparkline values={trend.series} height={40} color={color} />
        </div>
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
          action={<Link to="/body?view=composition" className="rounded-lg bg-accent px-3 py-2 text-xs font-semibold text-accent-ink">Add snapshot</Link>}
        />
      ) : (
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <MetricTrend
            label="Weight"
            trend={summary.bodyweightKg}
            formatValue={(value) => formatWeight(value, settings.units, 1)}
            suffix={` ${settings.units}`}
            color="#86B0FF"
          />
          <MetricTrend
            label="Body fat"
            trend={summary.bodyFatPct}
            formatValue={(value) => `${Number(value.toFixed(1))}%`}
            suffix="%"
            color="#5BD58A"
          />
        </div>
      )}
    </section>
  )
}
