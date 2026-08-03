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

/** Select the latest completed same-exercise session without treating the current workout as history. */
export function selectPreviousExercisePerformance(
  candidates: PreviousExerciseCandidate[],
  currentWorkoutId: string,
): PreviousExercisePerformance | null {
  const eligible = candidates
    .filter((candidate) => (
      candidate.workout.id !== currentWorkoutId &&
      candidate.workout.status === 'completed' &&
      candidate.sets.length > 0
    ))
    .map((candidate) => ({
      workoutId: candidate.workout.id,
      workoutName: candidate.workout.name,
      date: sessionDate(candidate),
      sets: candidate.sets,
    }))
    .sort((a, b) => b.date - a.date)

  return eligible[0] ?? null
}
