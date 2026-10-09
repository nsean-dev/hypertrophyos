import { useEffect, useRef, useState } from 'react'
import { dayKeyYMD } from '../../lib/date'
import { ChevronLeftIcon, ChevronRightIcon } from '../../ui/icons'

const WEEKDAYS = [
  { short: 'S', full: 'Sunday' },
  { short: 'M', full: 'Monday' },
  { short: 'T', full: 'Tuesday' },
  { short: 'W', full: 'Wednesday' },
  { short: 'T', full: 'Thursday' },
  { short: 'F', full: 'Friday' },
  { short: 'S', full: 'Saturday' },
]

/** Monthly calendar with workout markers and known total session time. */
export default function Calendar({
  workoutDays,
  workoutMinutesByDay,
}: {
  workoutDays: Set<string>
  workoutMinutesByDay?: Map<string, number>
}) {
  // oxlint-disable-next-line react/purity -- the initial month and today marker are as of this render
  const [today, setToday] = useState(() => new Date())
  const [ym, setYm] = useState({ y: today.getFullYear(), m: today.getMonth() })
  const previousToday = useRef(today)

  useEffect(() => {
    let midnightTimer = 0

    function scheduleNextMidnight() {
      window.clearTimeout(midnightTimer)
      const now = new Date()
      const nextMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1)
      midnightTimer = window.setTimeout(
        refreshToday,
        Math.max(0, nextMidnight.getTime() - now.getTime() + 50),
      )
    }

    function refreshToday() {
      setToday(new Date())
      scheduleNextMidnight()
    }

    function refreshWhenVisible() {
      if (document.visibilityState === 'hidden') return
      refreshToday()
    }

    scheduleNextMidnight()
    window.addEventListener('focus', refreshWhenVisible)
    window.addEventListener('pageshow', refreshWhenVisible)
    document.addEventListener('visibilitychange', refreshWhenVisible)
    return () => {
      window.clearTimeout(midnightTimer)
      window.removeEventListener('focus', refreshWhenVisible)
      window.removeEventListener('pageshow', refreshWhenVisible)
      document.removeEventListener('visibilitychange', refreshWhenVisible)
    }
  }, [])

  useEffect(() => {
    const previous = previousToday.current
    if (
      ym.y === previous.getFullYear() &&
      ym.m === previous.getMonth() &&
      (today.getFullYear() !== previous.getFullYear() || today.getMonth() !== previous.getMonth())
    ) {
      setYm({ y: today.getFullYear(), m: today.getMonth() })
    }
    previousToday.current = today
  }, [today, ym.y, ym.m])

  const first = new Date(ym.y, ym.m, 1)
  const startDow = first.getDay()
  const daysInMonth = new Date(ym.y, ym.m + 1, 0).getDate()
  const monthLabel = first.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })
  const todayKey = dayKeyYMD(today.getFullYear(), today.getMonth(), today.getDate())

  const cells: (number | null)[] = []
  for (let i = 0; i < startDow; i++) cells.push(null)
  for (let d = 1; d <= daysInMonth; d++) cells.push(d)
  while (cells.length % 7 !== 0) cells.push(null)
  const weeks: (number | null)[][] = []
  for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7))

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
        <span
          aria-live="polite"
          aria-atomic="true"
          className="text-sm font-medium text-ink"
        >
          {monthLabel}
        </span>
        <button
          onClick={() => shift(1)}
          aria-label="Next month"
          title="Next month"
          className="grid h-8 w-8 place-items-center rounded-lg text-muted hover:bg-surface-2 hover:text-ink"
        >
          <ChevronRightIcon className="h-4 w-4" />
        </button>
      </div>
      <div role="table" aria-label={`${monthLabel} workout calendar`}>
        <div role="rowgroup">
          <div role="row" className="grid grid-cols-7 gap-1 text-center text-eyebrow text-muted-deep">
            {WEEKDAYS.map(({ short, full }) => (
              <span key={full} role="columnheader" aria-label={full}>
                {short}
              </span>
            ))}
          </div>
        </div>
        <div role="rowgroup" className="mt-1 space-y-1">
          {weeks.map((week, weekIndex) => (
            <div key={weekIndex} role="row" className="grid grid-cols-7 gap-1">
              {week.map((d, cellIndex) => {
                if (d == null) {
                  return <span key={`${weekIndex}-${cellIndex}`} role="cell" aria-hidden="true" />
                }
                const key = dayKeyYMD(ym.y, ym.m, d)
                const has = workoutDays.has(key)
                const isToday = key === todayKey
                const sessionMinutes = workoutMinutesByDay?.get(key)
                const roundedMinutes =
                  sessionMinutes == null ? undefined : Math.max(1, Math.round(sessionMinutes))
                const durationLabel =
                  roundedMinutes == null
                    ? ''
                    : `Training time, ${roundedMinutes} minute${roundedMinutes === 1 ? '' : 's'}`
                const dateLabel = new Date(ym.y, ym.m, d).toLocaleDateString(undefined, {
                  weekday: 'long',
                  month: 'long',
                  day: 'numeric',
                  year: 'numeric',
                })
                const status = [has ? 'Completed workout' : '', durationLabel, isToday ? 'Today' : '']
                  .filter(Boolean)
                  .join(', ')
                return (
                  <div
                    key={`${weekIndex}-${cellIndex}`}
                    role="cell"
                    aria-label={status ? `${dateLabel}, ${status}` : dateLabel}
                    className={`flex aspect-square flex-col items-center justify-center rounded-md text-xs ${
                      isToday ? 'ring-1 ring-accent' : ''
                    } ${has ? 'bg-accent/15 font-medium text-accent' : 'text-muted-deep'}`}
                  >
                    {d}
                    {has && (
                      <div aria-hidden="true" className="flex items-center gap-1">
                        <span className="mt-0.5 h-1 w-1 rounded-full bg-accent" />
                        {roundedMinutes != null && (
                          <span className="text-[0.6rem] leading-none">{roundedMinutes}m</span>
                        )}
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
