import { useEffect, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, type WorkoutDB } from '../../db/db'
import { countCompletedExerciseSessions } from '../../lib/exerciseFrequency'
import { isWorkoutVisibleAt } from '../../lib/historyTime'

export interface ExerciseFrequencySnapshot {
  counts: Map<string, number>
  nextBoundary: number | null
}

function nextFutureBoundary(asOf: number, values: readonly (number | null)[]): number | null {
  const next = values.reduce<number>(
    (nearest, value) => value !== null && Number.isFinite(value) && value > asOf
      ? Math.min(nearest, value)
      : nearest,
    Number.POSITIVE_INFINITY,
  )
  return Number.isFinite(next) ? next : null
}

/** Read one coherent log snapshot; no frequency counter is stored or added to backups. */
export async function loadExerciseFrequencySnapshot(
  asOf: number,
  database: WorkoutDB = db,
): Promise<ExerciseFrequencySnapshot> {
  if (!Number.isFinite(asOf)) return { counts: new Map(), nextBoundary: null }

  return database.transaction('r', database.workouts, database.workoutExercises, database.exerciseSets, async () => {
    const completedWorkouts = await database.workouts.where('status').equals('completed').toArray()
    const workoutBoundary = nextFutureBoundary(asOf, completedWorkouts.flatMap((workout) =>
      [workout.startedAt, workout.completedAt]))
    const workouts = completedWorkouts
      .filter((workout) => isWorkoutVisibleAt(workout, asOf))
    if (workouts.length === 0) return { counts: new Map(), nextBoundary: workoutBoundary }

    const slots = await database.workoutExercises.where('workoutId')
      .anyOf(workouts.map((workout) => workout.id)).toArray()
    if (slots.length === 0) return { counts: new Map(), nextBoundary: workoutBoundary }

    const sets = await database.exerciseSets.where('workoutExerciseId')
      .anyOf(slots.map((slot) => slot.id)).toArray()
    const setBoundary = nextFutureBoundary(asOf, sets.map((set) => set.loggedAt))
    return {
      counts: countCompletedExerciseSessions(workouts, slots, sets, asOf),
      nextBoundary: nextFutureBoundary(asOf, [workoutBoundary, setBoundary]),
    }
  })
}

export function useCompletedExerciseCounts(database: WorkoutDB = db): Map<string, number> | undefined {
  // This state invalidates the live query when time crosses a source-row boundary.
  // Database-triggered reruns still evaluate against their own current time.
  const [asOf, setAsOf] = useState(() => Date.now())
  const snapshot = useLiveQuery(async () => {
    try {
      return await loadExerciseFrequencySnapshot(Date.now(), database)
    } catch (error) {
      // Browsing still works if local history is temporarily unreadable.
      console.error('[HypertrophyOS] Could not rank exercises by completed workouts', error)
      return { counts: new Map<string, number>(), nextBoundary: null }
    }
  }, [asOf, database])

  useEffect(() => {
    if (snapshot?.nextBoundary == null) return
    const delay = Math.max(0, Math.min(2_147_483_647, snapshot.nextBoundary - Date.now()))
    const timeoutId = window.setTimeout(() => setAsOf(Date.now()), delay)
    return () => window.clearTimeout(timeoutId)
  }, [snapshot?.nextBoundary])

  useEffect(() => {
    const refresh = () => setAsOf(Date.now())
    window.addEventListener('focus', refresh)
    document.addEventListener('visibilitychange', refresh)
    return () => {
      window.removeEventListener('focus', refresh)
      document.removeEventListener('visibilitychange', refresh)
    }
  }, [])

  return snapshot?.counts
}
