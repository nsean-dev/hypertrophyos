import type { ExerciseSet, Workout } from '../types'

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

function workoutIsVisibleAt(workout: Workout, asOf: number | undefined): boolean {
  if (asOf == null) return true
  return (workout.startedAt == null || workout.startedAt <= asOf) &&
    (workout.completedAt == null || workout.completedAt <= asOf)
}

/** Select the latest completed same-exercise session as of an optional evaluation time. */
export function selectPreviousExercisePerformance(
  candidates: PreviousExerciseCandidate[],
  currentWorkoutId: string,
  asOf?: number,
): PreviousExercisePerformance | null {
  const eligible = candidates
    .filter((candidate) => (
      candidate.workout.id !== currentWorkoutId &&
      candidate.workout.status === 'completed' &&
      workoutIsVisibleAt(candidate.workout, asOf)
    ))
    .map((candidate) => {
      const sets = asOf == null
        ? candidate.sets
        : candidate.sets.filter((set) => set.loggedAt <= asOf)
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
