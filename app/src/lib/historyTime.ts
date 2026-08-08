import type { ExerciseSet, Workout } from '../types'

/** Whether a workout's authored timestamps are available at the evaluation time. */
export function isWorkoutVisibleAt(
  workout: Pick<Workout, 'startedAt' | 'completedAt'>,
  asOf: number,
): boolean {
  return (workout.startedAt == null || workout.startedAt <= asOf) &&
    (workout.completedAt == null || workout.completedAt <= asOf)
}

/** Keep source set rows that have occurred by the evaluation time, including the boundary. */
export function filterSetsAt<T extends Pick<ExerciseSet, 'loggedAt'>>(sets: T[], asOf: number): T[] {
  return sets.filter((set) => set.loggedAt <= asOf)
}
