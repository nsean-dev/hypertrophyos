import { useLiveQuery } from 'dexie-react-hooks'
import { Link } from 'react-router-dom'
import { db } from '../../db/db'
import { getExercise } from '../../db/content'
import { useSettings, useAchievements } from '../../ui/hooks'
import { effectiveLoad } from '../../lib/volume'
import { formatWeight } from '../../lib/units'
import { estimateCalories } from '../../engines/calories'
import { localDayKey } from '../../lib/date'
import { MedalIcon } from '../../ui/icons'
import Calendar from './Calendar'

interface Summary {
  id: string
  name: string
  date: number
  exerciseCount: number
  setCount: number
  volumeKg: number
  calories: number
  preview: string[]
}

export default function Log() {
  const settings = useSettings()
  const ach = useAchievements()
  const summaries = useLiveQuery(async () => {
    // Three bulk reads + in-memory grouping, instead of ~2N+1 nested queries that
    // were observably slow at hundreds of workouts.
    const [workouts, allWes, allSets] = await Promise.all([
      db.workouts.where('status').equals('completed').toArray(),
      db.workoutExercises.toArray(),
      db.exerciseSets.toArray(),
    ])
    const wesByWorkout = new Map<string, typeof allWes>()
    for (const we of allWes) {
      const arr = wesByWorkout.get(we.workoutId)
      if (arr) arr.push(we)
      else wesByWorkout.set(we.workoutId, [we])
    }
    const setsByWe = new Map<string, typeof allSets>()
    for (const s of allSets) {
      const arr = setsByWe.get(s.workoutExerciseId)
      if (arr) arr.push(s)
      else setsByWe.set(s.workoutExerciseId, [s])
    }
    const result: Summary[] = []
    for (const w of workouts) {
      const wes = (wesByWorkout.get(w.id) ?? []).sort((a, b) => a.orderIndex - b.orderIndex)
      const sets = wes.flatMap((e) => setsByWe.get(e.id) ?? [])
      result.push({
        id: w.id,
        name: w.name,
        date: w.completedAt ?? w.startedAt ?? 0,
        exerciseCount: wes.length,
        setCount: sets.length,
        volumeKg: sets.reduce((s, x) => s + effectiveLoad(x), 0),
        calories: estimateCalories(sets, settings.bodyweightKg),
        preview: wes.slice(0, 3).map((e) => getExercise(e.exerciseId)?.name ?? '-'),
      })
    }
    return result.sort((a, b) => b.date - a.date)
  }, [settings.bodyweightKg])

  if (summaries === undefined) {
    return <div className="p-6 text-center text-sm text-muted-deep">Loading...</div>
  }
  const list = summaries

  const earnedBadges = (ach?.badges ?? []).filter((b) => b.earned)
  const workoutDays = new Set(list.map((s) => localDayKey(s.date)))

  return (
    <div className="flex flex-col gap-3 px-4 py-4">
      {ach && (
        <div className="ol-card p-4">
          <div className="grid grid-cols-3 gap-2 text-center">
            <div>
              <p className="font-display text-2xl tabular-nums text-ink">{ach.totalWorkouts}</p>
              <p className="text-[11px] text-muted-deep">workouts</p>
            </div>
            <div>
              <p className="font-display text-2xl tabular-nums text-success">{ach.currentStreakWeeks}</p>
              <p className="text-[11px] text-muted-deep">week streak</p>
            </div>
            <div>
              <p className="font-display text-2xl tabular-nums text-ink">
                {ach.thisWeek.done}
                <span className="text-base text-muted-deep">/{ach.thisWeek.goal}</span>
              </p>
              <p className="text-[11px] text-muted-deep">this week</p>
            </div>
          </div>
          {earnedBadges.length > 0 && (
            <div className="mt-3 flex flex-wrap gap-1.5">
              {earnedBadges.map((b) => (
                <span
                  key={b.id}
                  title={b.detail}
                  className="inline-flex items-center gap-1 rounded-md bg-brand/10 px-2 py-0.5 text-[11px] text-brand"
                >
                  <MedalIcon className="h-3.5 w-3.5" />
                  {b.label}
                </span>
              ))}
            </div>
          )}
        </div>
      )}

      <Calendar workoutDays={workoutDays} />

      <div className="flex items-baseline justify-between">
        <h1 className="font-display text-2xl tracking-tight text-ink">History</h1>
        <span className="text-xs text-muted-deep">{list.length} workouts</span>
      </div>

      {list.length === 0 ? (
        <p className="rounded-card border border-dashed border-ink/10 p-6 text-center text-sm text-muted-deep">
          No completed workouts yet.
        </p>
      ) : (
        <ul className="flex flex-col gap-2">
          {list.map((s) => (
            <li key={s.id}>
              <Link
                to={`/log/${s.id}`}
                className="ol-card block p-3"
              >
                <div className="flex items-baseline justify-between">
                  <p className="text-sm font-semibold text-ink">{s.name}</p>
                  <p className="text-xs text-muted-deep">
                    {s.date ? new Date(s.date).toLocaleDateString() : ''}
                  </p>
                </div>
                <p className="mt-1 text-xs text-muted">
                  {s.exerciseCount} exercises - {s.setCount} sets -{' '}
                  {formatWeight(s.volumeKg, settings.units, 0)} volume
                  {s.calories > 0 && ` - ${s.calories} kcal`}
                </p>
                {s.preview.length > 0 && (
                  <p className="mt-1 truncate text-xs text-muted-deep">{s.preview.join(' - ')}</p>
                )}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
