import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { useNavigate, useParams } from 'react-router-dom'
import { db } from '../../db/db'
import { getExercise } from '../../db/content'
import { useSettings, useExercise1RMSeries } from '../../ui/hooks'
import { kgToDisplay } from '../../lib/units'
import { setEst1RM, findPRSetIds, STRENGTH_CONFIG } from '../../engines/strength'
import TrendChart from '../../ui/TrendChart'
import type { ExerciseSet } from '../../types'

interface Session {
  date: number
  workoutName: string
  sets: ExerciseSet[]
}

export default function ExerciseHistory() {
  const { exerciseId } = useParams()
  const navigate = useNavigate()
  const settings = useSettings()
  const exercise = exerciseId ? getExercise(exerciseId) : undefined

  const sessions = useLiveQuery(async () => {
    if (!exerciseId) return []
    const wes = await db.workoutExercises.where('exerciseId').equals(exerciseId).toArray()
    const out: Session[] = []
    for (const we of wes) {
      const sets = await db.exerciseSets.where('workoutExerciseId').equals(we.id).sortBy('setIndex')
      if (sets.length === 0) continue
      const workout = await db.workouts.get(we.workoutId)
      out.push({
        date: workout?.completedAt ?? workout?.startedAt ?? sets[0].loggedAt,
        workoutName: workout?.name ?? 'Workout',
        sets,
      })
    }
    return out.sort((a, b) => b.date - a.date)
  }, [exerciseId])

  const [weeks, setWeeks] = useState(26)
  const series = useExercise1RMSeries(exerciseId, weeks)

  if (!exercise) return <div className="p-6 text-center text-sm text-muted-deep">Exercise not found.</div>
  if (sessions === undefined) return <div className="p-6 text-center text-sm text-muted-deep">Loading…</div>
  const list = sessions
  const prIds = findPRSetIds(list.flatMap((s) => s.sets), exercise.id, settings.bodyweightKg)
  const e1 = (v: number) => `${Number(kgToDisplay(v, settings.units).toFixed(1))} ${settings.units}`

  return (
    <div className="flex flex-col gap-4 px-4 py-4">
      <button onClick={() => navigate(-1)} className="self-start text-sm text-muted">
        ← Back
      </button>
      <h1 className="font-display text-2xl tracking-tight text-ink">{exercise.name}</h1>
      <p className="-mt-2 text-xs text-muted-deep">{list.length} logged sessions</p>

      <TrendChart title="Est. 1RM trend" series={series} weeks={weeks} onWeeks={setWeeks} format={e1} />

      {list.length === 0 ? (
        <p className="rounded-card border border-dashed border-ink/10 p-6 text-center text-sm text-muted-deep">
          No history yet for this exercise.
        </p>
      ) : (
        <ul className="flex flex-col gap-2">
          {list.map((s, i) => {
            const working = s.sets.filter((x) => !x.isWarmup)
            // reduce, not Math.max(...spread): a session with tens of thousands of
            // imported sets would blow the argument-count limit and throw RangeError.
            const topWeight = working.reduce((m, x) => Math.max(m, x.weightKg ?? 0), 0)
            const best1RM = working.reduce(
              (m, x) => Math.max(m, setEst1RM(x, exercise.id, settings.bodyweightKg, STRENGTH_CONFIG)),
              0,
            )
            const isPR = s.sets.some((x) => prIds.has(x.id))
            return (
              <li key={i} className="rounded-xl border border-slate-800 bg-slate-900 p-3">
                <div className="flex items-baseline justify-between">
                  <span className="text-sm font-medium">
                    {s.workoutName}
                    {isPR && <span className="ml-1.5 text-amber-400" title="Personal record">🏆</span>}
                  </span>
                  <span className="text-xs text-slate-500">{new Date(s.date).toLocaleDateString()}</span>
                </div>
                {best1RM > 0 && (
                  <p className="mt-0.5 text-xs text-slate-500">
                    Est. 1RM {Number(kgToDisplay(best1RM, settings.units).toFixed(1))} {settings.units}
                  </p>
                )}
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {s.sets.map((x) => (
                    <span
                      key={x.id}
                      className={`rounded-md px-2 py-0.5 text-xs ${
                        x.isWarmup
                          ? 'bg-amber-500/10 text-amber-300/70'
                          : x.weightKg === topWeight && topWeight > 0
                            ? 'bg-emerald-500/15 text-emerald-300'
                            : 'bg-slate-800 text-slate-300'
                      }`}
                    >
                      {x.reps ?? '—'}
                      {x.weightKg != null && x.weightKg > 0
                        ? ` × ${Number(kgToDisplay(x.weightKg, settings.units).toFixed(1))}`
                        : ''}
                    </span>
                  ))}
                </div>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
