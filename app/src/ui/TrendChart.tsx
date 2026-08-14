import Sparkline from './Sparkline'
import type { SeriesPoint } from '../engines/strength'

const TIMEFRAMES = [
  { label: '1M', weeks: 5 },
  { label: '3M', weeks: 13 },
  { label: '6M', weeks: 26 },
  { label: '1Y', weeks: 52 },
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

  return (
    <div className="ol-card p-4">
      <div className="mb-3 flex items-center justify-between">
        <p className="eyebrow">{title}</p>
        <div className="inline-flex rounded-lg bg-base-deep p-0.5">
          {TIMEFRAMES.map((t) => (
            <button
              key={t.weeks}
              onClick={() => onWeeks(t.weeks)}
              className={`rounded-md px-2 py-0.5 text-[11px] font-medium ${
                weeks === t.weeks ? 'bg-accent text-accent-ink' : 'text-muted'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {series === undefined ? (
        <p className="py-6 text-center text-xs text-muted-deep">Loading...</p>
      ) : values.length < 2 ? (
        <p className="py-6 text-center text-xs text-muted-deep">Not enough history in this range yet. Log more workouts to see a trend.</p>
      ) : (
        <>
          <Sparkline values={values} />
          <div className="mt-3 grid grid-cols-3 gap-2 text-center">
            <div>
              <p className="text-lg font-bold tabular-nums text-ink">{format(current)}</p>
              <p className="text-[11px] text-muted">Current</p>
            </div>
            <div>
              <p className="text-lg font-bold tabular-nums text-ink">{format(avg)}</p>
              <p className="text-[11px] text-muted">Average</p>
            </div>
            <div>
              <p className="text-lg font-bold tabular-nums text-brand">{format(pr)}</p>
              <p className="text-[11px] text-muted">Personal record</p>
            </div>
          </div>
        </>
      )}
    </div>
  )
}
