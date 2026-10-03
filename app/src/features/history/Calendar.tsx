import { useState } from 'react'
import { dayKeyYMD } from '../../lib/date'
import { ChevronLeftIcon, ChevronRightIcon } from '../../ui/icons'

const WEEKDAYS = ['S', 'M', 'T', 'W', 'T', 'F', 'S']

/** Monthly calendar with a dot on days that have a completed workout. */
export default function Calendar({ workoutDays }: { workoutDays: Set<string> }) {
  // oxlint-disable-next-line react/purity -- the initial month and today marker are as of this render
  const today = new Date()
  const [ym, setYm] = useState({ y: today.getFullYear(), m: today.getMonth() })

  const first = new Date(ym.y, ym.m, 1)
  const startDow = first.getDay()
  const daysInMonth = new Date(ym.y, ym.m + 1, 0).getDate()
  const monthLabel = first.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })
  const todayKey = dayKeyYMD(today.getFullYear(), today.getMonth(), today.getDate())

  const cells: (number | null)[] = []
  for (let i = 0; i < startDow; i++) cells.push(null)
  for (let d = 1; d <= daysInMonth; d++) cells.push(d)

  function shift(delta: number) {
    const nm = ym.m + delta
    setYm({ y: ym.y + Math.floor(nm / 12), m: ((nm % 12) + 12) % 12 })
  }

  return (
    <div className="ol-card p-3">
      <div className="mb-2 flex items-center justify-between">
        <button
          onClick={() => shift(-1)}
          aria-label="Previous month"
          title="Previous month"
          className="grid h-8 w-8 place-items-center rounded-lg text-muted hover:bg-surface-2 hover:text-ink"
        >
          <ChevronLeftIcon className="h-4 w-4" />
        </button>
        <span className="text-sm font-medium text-ink">{monthLabel}</span>
        <button
          onClick={() => shift(1)}
          aria-label="Next month"
          title="Next month"
          className="grid h-8 w-8 place-items-center rounded-lg text-muted hover:bg-surface-2 hover:text-ink"
        >
          <ChevronRightIcon className="h-4 w-4" />
        </button>
      </div>
      <div className="grid grid-cols-7 gap-1 text-center text-eyebrow text-muted-deep">
        {WEEKDAYS.map((d, i) => (
          <span key={i}>{d}</span>
        ))}
      </div>
      <div className="mt-1 grid grid-cols-7 gap-1">
        {cells.map((d, i) => {
          if (d == null) return <span key={i} />
          const key = dayKeyYMD(ym.y, ym.m, d)
          const has = workoutDays.has(key)
          const isToday = key === todayKey
          return (
            <div
              key={i}
              className={`flex aspect-square flex-col items-center justify-center rounded-md text-xs ${
                isToday ? 'ring-1 ring-accent' : ''
              } ${has ? 'bg-accent/15 font-medium text-accent' : 'text-muted-deep'}`}
            >
              {d}
              {has && <span className="mt-0.5 h-1 w-1 rounded-full bg-accent" />}
            </div>
          )
        })}
      </div>
    </div>
  )
}
