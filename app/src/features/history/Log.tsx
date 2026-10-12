import { useEffect, useRef, useState, type FormEvent } from 'react'
import { plural } from '../../lib/plural'
import { useLiveQuery } from 'dexie-react-hooks'
import { Link, useNavigate } from 'react-router'
import { db } from '../../db/db'
import { getExercise } from '../../db/content'
import { createPastWorkout, setSegmentsBySet } from '../../db/operations'
import { useSettings, useAchievements } from '../../ui/hooks'
import { reportError } from '../../ui/errors'
import EmptyState from '../../ui/EmptyState'
import LoadingState from '../../ui/LoadingState'
import { effectiveLoad } from '../../lib/volume'
import { formatWeight } from '../../lib/units'
import { estimateCalories, workoutDurationMin } from '../../engines/calories'
import { localDateInputToMs, localDateInputValue, localDayKey } from '../../lib/date'
import { filterSetsAt, isWorkoutVisibleAt } from '../../lib/historyTime'
import { MedalIcon } from '../../ui/icons'
import Calendar from './Calendar'
import { Button } from '../../ui'

interface Summary {
  id: string
  name: string
  date: number
  exerciseCount: number
  setCount: number
  volumeKg: number
  calories: number
  durationMin: number | undefined
  preview: string[]
  searchText?: string
}

/*
 * Render a recent window rather than the whole log.
 *
 * Measured with three years of training seeded in (625 workouts / 15,000 sets), this screen mounted
 * every one of 625 rows - 4,559 DOM nodes, growing linearly with training history, on the one
 * screen a long-term lifter opens most. Capping brings that to 537.
 *
 * Same idiom the Library already uses for its 875-exercise catalog: show a capped window and say so
 * plainly. The header stats and the calendar keep using the FULL list, so streaks, counts and marked
 * days stay correct - only the rendered rows are limited.
 *
 * Module scope on purpose: it seeds the initial state AND sizes each reveal, so a local constant
 * would let the two drift apart the moment someone changed one of them.
 */
const VISIBLE_STEP = 50
const MAX_TIMEOUT_MS = 2_147_483_647
export default function Log() {
  const navigate = useNavigate()
  const settings = useSettings()
  const ach = useAchievements()
  const [pastFormOpen, setPastFormOpen] = useState(false)
  const [pastName, setPastName] = useState('Past workout')
  const [pastDate, setPastDate] = useState(() => localDateInputValue())
  const [pastSaving, setPastSaving] = useState(false)
  const [visibleCount, setVisibleCount] = useState(VISIBLE_STEP)
  const [historyQuery, setHistoryQuery] = useState('')
  const [pastError, setPastError] = useState<string | null>(null)
  const [historyRevision, setHistoryRevision] = useState(0)
  const nextBoundaryRef = useRef<number | null>(null)
  const summaries = useLiveQuery<Summary[]>(async () => {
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
    const visibleWorkoutIds = new Set(workouts.map((workout) => workout.id))
    const visibleExerciseIds = new Set(
      allWes.filter((exercise) => visibleWorkoutIds.has(exercise.workoutId)).map((exercise) => exercise.id),
    )
    const nextBoundary = [
      ...queriedWorkouts.flatMap((workout) => [workout.startedAt, workout.completedAt]),
      ...queriedSets
        .filter((set) => visibleExerciseIds.has(set.workoutExerciseId))
        .map((set) => set.loggedAt),
    ].reduce<number>(
      (nearest, timestamp) =>
        timestamp != null && Number.isFinite(timestamp) && timestamp > now
          ? Math.min(nearest, timestamp)
          : nearest,
      Number.POSITIVE_INFINITY,
    )
    nextBoundaryRef.current = Number.isFinite(nextBoundary) ? nextBoundary : null
    const segmentsBySet = await setSegmentsBySet(allSets.map((set) => set.id))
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
      const exerciseNames = wes.map((exercise) => getExercise(exercise.exerciseId)?.name ?? exercise.exerciseId)
      const sets = wes.flatMap((e) => setsByWe.get(e.id) ?? [])
      const durationMin = workoutDurationMin(w.startedAt, w.completedAt)
      result.push({
        id: w.id,
        name: w.name,
        date: w.completedAt ?? w.startedAt ?? 0,
        exerciseCount: wes.length,
        setCount: sets.length,
        volumeKg: sets.reduce(
          (sum, set) => sum + effectiveLoad(set, segmentsBySet.get(set.id) ?? [], now),
          0,
        ),
        calories: estimateCalories(sets, settings.bodyweightKg, durationMin),
        durationMin,
        preview: wes.slice(0, 3).map((e) => getExercise(e.exerciseId)?.name ?? '—'),
        searchText: [w.name, ...exerciseNames].join(' '),
      })
    }
    return result.sort((a, b) => b.date - a.date)
  }, [settings.bodyweightKg, historyRevision])

  useEffect(() => {
    function refreshHistory() {
      if (document.visibilityState === 'hidden') return
      setHistoryRevision((revision) => revision + 1)
    }

    window.addEventListener('focus', refreshHistory)
    window.addEventListener('pageshow', refreshHistory)
    document.addEventListener('visibilitychange', refreshHistory)
    return () => {
      window.removeEventListener('focus', refreshHistory)
      window.removeEventListener('pageshow', refreshHistory)
      document.removeEventListener('visibilitychange', refreshHistory)
    }
  }, [])

  useEffect(() => {
    const nextBoundary = nextBoundaryRef.current
    if (nextBoundary == null) return
    const delay = Math.max(0, Math.min(MAX_TIMEOUT_MS, nextBoundary - Date.now() + 25))
    const timeoutId = window.setTimeout(() => {
      setHistoryRevision((revision) => revision + 1)
    }, delay)
    return () => window.clearTimeout(timeoutId)
  }, [summaries])

  if (summaries === undefined) {
    return <LoadingState label="Loading workout history" />
  }
  const list = summaries
  const normalizedHistoryQuery = historyQuery.trim().toLowerCase()
  const filteredList = normalizedHistoryQuery
    ? list.filter((summary) =>
        (summary.searchText ?? [summary.name, ...summary.preview].join(' '))
          .toLowerCase()
          .includes(normalizedHistoryQuery),
      )
    : list
  const visible = filteredList.slice(0, visibleCount)
  const hiddenCount = filteredList.length - visible.length

  const earnedBadges = (ach?.badges ?? []).filter((b) => b.earned)
  const workoutDays = new Set<string>()
  const workoutMinutesByDay = new Map<string, number>()
  const daysWithUnknownDuration = new Set<string>()
  for (const workout of list) {
    const key = localDayKey(workout.date)
    workoutDays.add(key)
    if (workout.durationMin == null) {
      daysWithUnknownDuration.add(key)
    } else {
      workoutMinutesByDay.set(key, (workoutMinutesByDay.get(key) ?? 0) + workout.durationMin)
    }
  }
  for (const key of daysWithUnknownDuration) workoutMinutesByDay.delete(key)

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
              <p className="ol-numeric-readout text-ink">{ach.totalWorkouts}</p>
              <p className="ol-secondary text-muted-deep">{ach.totalWorkouts === 1 ? 'workout' : 'workouts'}</p>
            </div>
            <div>
              <p className="ol-numeric-readout text-success">{ach.currentStreakWeeks}</p>
              <p className="ol-secondary text-muted-deep">week streak</p>
            </div>
            <div>
              <p className="ol-numeric-readout text-ink">
                {ach.thisWeek.done}
                <span className="ol-secondary text-muted-deep">/{ach.thisWeek.goal}</span>
              </p>
              <p className="ol-secondary text-muted-deep">this week</p>
            </div>
          </div>
          {earnedBadges.length > 0 && (
            <div className="mt-3 flex flex-wrap gap-1.5">
              {earnedBadges.map((b) => (
                <span
                  key={b.id}
                  title={b.detail}
                  className="inline-flex items-center gap-1 rounded-md bg-brand/10 px-2 py-0.5 ol-secondary text-ink"
                >
                  <MedalIcon className="h-3.5 w-3.5" />
                  {b.label}
                </span>
              ))}
            </div>
          )}
        </div>
      )}

      <Calendar workoutDays={workoutDays} workoutMinutesByDay={workoutMinutesByDay} />

      {/*
        The 34px serif "History" leaves roughly 120px beside it at 375px, which is not enough for
        the count and the button: the count stacked into "0" over "workouts" and the button label
        broke across two lines. `flex-wrap` plus `whitespace-nowrap` on both children lets the pair
        drop to its own line instead of shredding their text, and they stay inline once there is
        room for them.
      */}
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-2">
        <h1 className="ol-screen-title text-ink">History</h1>
        <div className="flex items-center gap-2">
          <span className="whitespace-nowrap text-xs text-muted-deep">
            {normalizedHistoryQuery
              ? `${plural(filteredList.length, 'workout')} of ${plural(list.length, 'workout')}`
              : plural(list.length, 'workout')}
          </span>
          <Button
            className="whitespace-nowrap"
            size="sm"
            type="button"
            aria-expanded={pastFormOpen}
            aria-controls="past-workout-form"
            onClick={() => {
              setPastFormOpen((open) => !open)
              setPastError(null)
            }}
          >
            {pastFormOpen ? 'Close' : '+ Add past workout'}
          </Button>
        </div>
      </div>

      {pastFormOpen && (
        <form
          id="past-workout-form"
          onSubmit={(event) => void submitPastWorkout(event)}
          className="rounded-card border border-accent/20 bg-focus p-4"
        >
          <h2 className="ol-card-title text-ink">Add past workout</h2>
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
            <Button
              size="sm"
              type="submit"
              disabled={pastSaving}>
              {pastSaving ? 'Creating...' : 'Create past workout'}
            </Button>
            {pastError && <p role="alert" className="text-xs text-danger">{pastError}</p>}
          </div>
        </form>
      )}

      {list.length > 0 && (
        <input
          type="search"
          aria-label="Search workout history"
          value={historyQuery}
          onChange={(event) => {
            setHistoryQuery(event.target.value)
            setVisibleCount(VISIBLE_STEP)
          }}
          placeholder="Workout or exercise"
          className="min-h-11 w-full rounded-sm border border-ink/10 bg-base-deep px-3 py-2 text-sm text-ink placeholder:text-muted-deep"
        />
      )}
      {normalizedHistoryQuery && filteredList.length > 0 && (
        <p className="sr-only" role="status" aria-atomic="true">
          Found {filteredList.length} {filteredList.length === 1 ? 'workout' : 'workouts'} matching {historyQuery.trim()}.
        </p>
      )}

      {list.length === 0 ? (
        <EmptyState
          title="No completed workouts yet"
          description="History stays empty until a workout is completed."
          action={(
            <Button
              size="sm"
              type="button"
              onClick={() => setPastFormOpen(true)}>
              Add past workout
            </Button>
          )}
        />
      ) : filteredList.length === 0 ? (
        <div className="rounded-lg border border-ink/8 bg-surface p-3">
          <p className="text-sm text-muted" role="status">
            No workouts match “{historyQuery.trim()}”.
          </p>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            className="mt-2 min-h-11"
            onClick={() => {
              setHistoryQuery('')
              setVisibleCount(VISIBLE_STEP)
            }}
          >
            Clear search
          </Button>
        </div>
      ) : (
        <ul className="flex flex-col gap-2">
          {visible.map((s) => (
            <li key={s.id}>
              <Link
                to={`/log/${s.id}`}
                className="ol-card block p-3"
              >
                <div className="flex items-baseline justify-between gap-2">
                  <p className="min-w-0 wrap-break-word text-sm font-semibold text-ink">{s.name}</p>
                  <p className="shrink-0 text-xs text-muted-deep">
                    {s.date ? new Date(s.date).toLocaleDateString() : ''}
                  </p>
                </div>
                <p className="mt-1 text-xs text-muted">
                  {plural(s.exerciseCount, 'exercise')} · {plural(s.setCount, 'set')} ·{' '}
                  {formatWeight(s.volumeKg, settings.units, 0)} volume
                  {s.calories > 0 && ` · ${s.calories} kcal`}
                </p>
                {s.preview.length > 0 && (
                  <p className="mt-1 wrap-break-word text-xs text-muted-deep">{s.preview.join(' · ')}</p>
                )}
              </Link>
            </li>
          ))}
        </ul>
      )}
      {hiddenCount > 0 && (
        <div className="mt-3 flex flex-col items-center gap-2">
          <p className="ol-secondary text-muted-deep">
            {normalizedHistoryQuery
              ? `Showing your ${visible.length} most recent matching workouts of ${filteredList.length}`
              : `Showing your ${visible.length} most recent workouts of ${list.length}`}
          </p>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => setVisibleCount((count) => count + VISIBLE_STEP)}
          >
            Show {Math.min(VISIBLE_STEP, hiddenCount)} more
          </Button>
        </div>
      )}
    </div>
  )
}
