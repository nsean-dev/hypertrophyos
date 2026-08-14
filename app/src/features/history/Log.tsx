import { useState, type FormEvent } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { Link, useNavigate } from 'react-router'
import { db } from '../../db/db'
import { getExercise } from '../../db/content'
import { createPastWorkout } from '../../db/operations'
import { useSettings, useAchievements } from '../../ui/hooks'
import { reportError } from '../../ui/errors'
import EmptyState from '../../ui/EmptyState'
import LoadingState from '../../ui/LoadingState'
import { effectiveLoad } from '../../lib/volume'
import { formatWeight } from '../../lib/units'
import { estimateCalories } from '../../engines/calories'
import { localDateInputToMs, localDateInputValue, localDayKey } from '../../lib/date'
import { filterSetsAt, isWorkoutVisibleAt } from '../../lib/historyTime'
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
  const navigate = useNavigate()
  const settings = useSettings()
  const ach = useAchievements()
  const [pastFormOpen, setPastFormOpen] = useState(false)
  const [pastName, setPastName] = useState('Past workout')
  const [pastDate, setPastDate] = useState(() => localDateInputValue())
  const [pastSaving, setPastSaving] = useState(false)
  const [pastError, setPastError] = useState<string | null>(null)
  const summaries = useLiveQuery(async () => {
    const now = Date.now()
    // Three bulk reads + in-memory grouping, instead of ~2N+1 nested queries that
    // were observably slow at hundreds of workouts.
    const [queriedWorkouts, allWes, queriedSets] = await Promise.all([
      db.workouts.where('status').equals('completed').toArray(),
      db.workoutExercises.toArray(),
      db.exerciseSets.toArray(),
    ])
    const workouts = queriedWorkouts.filter((workout) => isWorkoutVisibleAt(workout, now))
    const allSets = filterSetsAt(queriedSets, now)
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
        preview: wes.slice(0, 3).map((e) => getExercise(e.exerciseId)?.name ?? '—'),
      })
    }
    return result.sort((a, b) => b.date - a.date)
  }, [settings.bodyweightKg])

  if (summaries === undefined) {
    return <LoadingState label="Loading workout history" />
  }
  const list = summaries

  const earnedBadges = (ach?.badges ?? []).filter((b) => b.earned)
  const workoutDays = new Set(list.map((s) => localDayKey(s.date)))

  async function savePastWorkout() {
    if (pastSaving) return
    const completedAt = localDateInputToMs(pastDate)
    if (completedAt == null) {
      setPastError('Choose a valid workout date. No workout was added.')
      return
    }
    setPastSaving(true)
    setPastError(null)
    try {
      const id = await createPastWorkout(pastName, completedAt)
      navigate(`/workout/${id}`)
    } catch (err) {
      const action = { label: 'Retry', onClick: () => void savePastWorkout() }
      reportError(err, 'Could not add past workout', action)
      setPastError('The past workout was not added. Your existing history is safe. Try again.')
    } finally {
      setPastSaving(false)
    }
  }

  function submitPastWorkout(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    void savePastWorkout()
  }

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

      <div className="flex items-baseline justify-between gap-3">
        <h1 className="font-display text-2xl tracking-tight text-ink">History</h1>
        <div className="flex items-center gap-2">
          <span className="text-xs text-muted-deep">{list.length} workouts</span>
          <button
            type="button"
            aria-expanded={pastFormOpen}
            aria-controls="past-workout-form"
            onClick={() => {
              setPastFormOpen((open) => !open)
              setPastError(null)
            }}
            className="rounded-lg bg-accent px-3 py-1.5 text-xs font-semibold text-accent-ink"
          >
            {pastFormOpen ? 'Close' : '+ Add past workout'}
          </button>
        </div>
      </div>

      {pastFormOpen && (
        <form
          id="past-workout-form"
          onSubmit={(event) => void submitPastWorkout(event)}
          className="rounded-card border border-accent/20 bg-focus p-4"
        >
          <h2 className="text-sm font-semibold text-ink">Add past workout</h2>
          <p className="mt-1 text-xs leading-5 text-muted-deep">
            Create a dated workout, then add exercises and log the sets in the usual workout editor.
          </p>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <label className="flex flex-col gap-1 text-xs font-medium text-muted">
              Workout name
              <input
                value={pastName}
                onChange={(event) => setPastName(event.target.value)}
                className="rounded-lg border border-ink/10 bg-base-deep px-3 py-2 text-sm text-ink"
              />
            </label>
            <label className="flex flex-col gap-1 text-xs font-medium text-muted">
              Workout date
              <input
                type="date"
                value={pastDate}
                max={localDateInputValue()}
                onChange={(event) => setPastDate(event.target.value)}
                className="rounded-lg border border-ink/10 bg-base-deep px-3 py-2 text-sm text-ink"
              />
            </label>
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <button
              type="submit"
              disabled={pastSaving}
              className="rounded-lg bg-accent px-3 py-2 text-xs font-semibold text-accent-ink disabled:opacity-50"
            >
              {pastSaving ? 'Creating...' : 'Create past workout'}
            </button>
            {pastError && <p role="alert" className="text-xs text-rose-400">{pastError}</p>}
          </div>
        </form>
      )}

      {list.length === 0 ? (
        <EmptyState
          title="No completed workouts yet"
          description="History stays empty until a workout is completed."
          action={(
            <button
              type="button"
              onClick={() => setPastFormOpen(true)}
              className="rounded-lg bg-accent px-3 py-2 text-xs font-semibold text-accent-ink"
            >
              Add past workout
            </button>
          )}
        />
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
                  {s.exerciseCount} exercises · {s.setCount} sets ·{' '}
                  {formatWeight(s.volumeKg, settings.units, 0)} volume
                  {s.calories > 0 && ` · ${s.calories} kcal`}
                </p>
                {s.preview.length > 0 && (
                  <p className="mt-1 truncate text-xs text-muted-deep">{s.preview.join(' · ')}</p>
                )}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
