import Sparkline from './Sparkline'
import EmptyState from './EmptyState'
import LoadingState from './LoadingState'
import { Button } from './Button'
import type { SeriesPoint } from '../engines/strength'

const TIMEFRAMES = [
  { label: '1M', description: 'Last month', weeks: 5 },
  { label: '3M', description: 'Last 3 months', weeks: 13 },
  { label: '6M', description: 'Last 6 months', weeks: 26 },
  { label: '1Y', description: 'Last year', weeks: 52 },
]

/** A trend card: timeframe tabs + sparkline + Current / Average / Personal-record. */
export default function TrendChart({
  title,
  series,
  weeks,
  onWeeks,
  format = (v) => String(Math.round(v)),
}: {
  title: string
  series: SeriesPoint[] | undefined
  weeks: number
  onWeeks: (weeks: number) => void
  format?: (v: number) => string
}) {
  const values = (series ?? []).map((p) => p.value)
  const current = values.length ? values[values.length - 1] : 0
  const pr = values.reduce((m, v) => Math.max(m, v), 0)
  const avg = values.length ? values.reduce((s, v) => s + v, 0) / values.length : 0
  const hasTrend = series !== undefined && values.length >= 2
  const formattedCurrent = hasTrend ? format(current) : ''
  const formattedAverage = hasTrend ? format(avg) : ''
  const formattedPersonalRecord = hasTrend ? format(pr) : ''
  const formattedStart = hasTrend ? format(values[0]) : ''
  const direction = current > values[0] ? 'rose' : current < values[0] ? 'fell' : null
  const trendChangeSummary = direction
    ? `${direction} from ${formattedStart} to ${formattedCurrent}`
    : `stayed level at ${formattedCurrent}`
  const chartLabel = hasTrend
    ? `${title} line chart. ${values.length} training days; ${trendChangeSummary}.`
    : ''

  return (
    <div className="ol-card p-4">
      <div className="mb-3 flex items-center justify-between">
        <p className="eyebrow">{title}</p>
        <div
          role="group"
          aria-label="Trend range"
          className="inline-flex rounded-lg bg-base-deep p-0.5"
        >
          {TIMEFRAMES.map((t) => (
            <Button
              key={t.weeks}
              variant={weeks === t.weeks ? 'primary' : 'ghost'}
              size="xs"
              radius="md"
              aria-pressed={weeks === t.weeks}
              aria-label={`${t.label}, ${t.description.toLowerCase()}`}
              onClick={() => onWeeks(t.weeks)}
            >
              {t.label}
            </Button>
          ))}
        </div>
      </div>

      {series === undefined ? (
        <LoadingState
          label={`Loading ${title.toLowerCase()}`}
          variant="skeleton"
          className="border-0 bg-transparent p-0"
        />
      ) : values.length < 2 ? (
        <EmptyState
          className="mt-3"
          title="Not enough history for this trend"
          description="Log more workouts in this range to see the trend."
        />
      ) : (
        <>
          <div role="img" aria-label={chartLabel}>
            <Sparkline values={values} />
          </div>
          <div className="mt-3 grid grid-cols-3 gap-2 text-center">
            <div>
              <p className="ol-numeric-readout text-ink">{formattedCurrent}</p>
              <p className="ol-secondary text-muted">Current</p>
            </div>
            <div>
              <p className="ol-numeric-readout text-ink">{formattedAverage}</p>
              <p className="ol-secondary text-muted">Average</p>
            </div>
            <div>
              <p className="ol-numeric-readout text-brand">{formattedPersonalRecord}</p>
              <p className="ol-secondary text-muted">Personal record</p>
            </div>
          </div>
        </>
      )}
    </div>
  )
}
