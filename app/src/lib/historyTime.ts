import type { ExerciseSet, Workout } from '../types'

/** Whether a workout's authored timestamps are available at the evaluation time. */
export function isWorkoutVisibleAt(
  workout: Pick<Workout, 'startedAt' | 'completedAt'>,
  asOf: number,
): boolean {
  if (!Number.isFinite(asOf)) return false
  return (workout.startedAt == null || (Number.isFinite(workout.startedAt) && workout.startedAt <= asOf)) &&
    (workout.completedAt == null || (Number.isFinite(workout.completedAt) && workout.completedAt <= asOf))
}

/** Keep timestamped source rows that have occurred by the evaluation time, including the boundary. */
export function filterTimestampedAt<T>(
  rows: readonly T[],
  timestamp: (row: T) => number,
  asOf: number,
): T[] {
  if (!Number.isFinite(asOf)) return []
  return rows.filter((row) => {
    const value = timestamp(row)
    return Number.isFinite(value) && value <= asOf
  })
}

export function filterRowsAt<T extends { loggedAt: number }>(rows: readonly T[], asOf: number): T[] {
  return filterTimestampedAt(rows, (row) => row.loggedAt, asOf)
}

/** Keep source set rows that have occurred by the evaluation time, including the boundary. */
export function filterSetsAt<T extends Pick<ExerciseSet, 'loggedAt'>>(sets: readonly T[], asOf: number): T[] {
  return filterRowsAt(sets, asOf)
}

/** Completed workout reports use their completion time; live rows evaluate against the current time. */
export function workoutReportAsOf(
  workout: Pick<Workout, 'completedAt'>,
  now: number,
): number {
  return workout.completedAt != null && Number.isFinite(workout.completedAt)
    ? workout.completedAt
    : now
}
