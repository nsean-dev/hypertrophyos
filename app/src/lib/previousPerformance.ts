import type { ExerciseSet, Workout, WorkoutExercise } from '../types'
import { filterSetsAt, isWorkoutVisibleAt } from './historyTime'

export interface PreviousExerciseCandidate {
  workout: Workout
  sets: ExerciseSet[]
}

export interface PreviousExercisePerformance {
  workoutId: string
  workoutName: string
  date: number
  sets: ExerciseSet[]
}

function sessionDate(candidate: PreviousExerciseCandidate): number {
  if (candidate.workout.completedAt != null) return candidate.workout.completedAt
  if (candidate.workout.startedAt != null) return candidate.workout.startedAt
  return candidate.sets.reduce((latest, set) => Math.max(latest, set.loggedAt), 0)
}

/** Select the latest completed same-exercise session as of an optional evaluation time. */
/**
 * Group already-fetched rows into candidate sessions for `selectPreviousExercisePerformance`.
 *
 * Pure so the batched hook is testable without a database. It preserves the original exclusions
 * exactly: the slot being viewed, any slot from the workout being viewed, workouts that are not
 * completed or were not fetched, and slots with no logged sets. Set ordering is left to the
 * caller's existing sort, which orders by `loggedAt` then `setIndex`.
 */
export function buildPreviousExerciseCandidates(
  relatedSlots: readonly Pick<WorkoutExercise, 'id' | 'workoutId'>[],
  workoutsById: ReadonlyMap<string, Workout>,
  setsBySlotId: ReadonlyMap<string, readonly ExerciseSet[]>,
  current: { id: string; workoutId: string },
): PreviousExerciseCandidate[] {
  const byWorkout = new Map<string, PreviousExerciseCandidate>()

  for (const slot of relatedSlots) {
    if (slot.id === current.id || slot.workoutId === current.workoutId) continue
    const workout = workoutsById.get(slot.workoutId)
    if (!workout || workout.status !== 'completed') continue
    const sets = setsBySlotId.get(slot.id)
    if (!sets || sets.length === 0) continue

    const existing = byWorkout.get(workout.id)
    if (existing) existing.sets.push(...sets)
    else byWorkout.set(workout.id, { workout, sets: [...sets] })
  }

  return [...byWorkout.values()]
}
export function selectPreviousExercisePerformance(
  candidates: PreviousExerciseCandidate[],
  currentWorkoutId: string,
  asOf?: number,
): PreviousExercisePerformance | null {
  const eligible = candidates
    .filter((candidate) => (
      candidate.workout.id !== currentWorkoutId &&
      candidate.workout.status === 'completed' &&
      (asOf == null || isWorkoutVisibleAt(candidate.workout, asOf))
    ))
    .map((candidate) => {
      const sets = asOf == null
        ? candidate.sets
        : filterSetsAt(candidate.sets, asOf)
      const asOfCandidate = { ...candidate, sets }
      return {
        workoutId: candidate.workout.id,
        workoutName: candidate.workout.name,
        date: sessionDate(asOfCandidate),
        sets,
      }
    })
    .filter((candidate) => (
      candidate.sets.length > 0 &&
      (asOf == null || candidate.date <= asOf)
    ))
    .sort((a, b) => b.date - a.date)

  return eligible[0] ?? null
}
