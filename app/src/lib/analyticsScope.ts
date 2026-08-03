import type { ExerciseSet, Workout, WorkoutExercise } from '../types'

/** Dashboard-derived cards can use the complete log or only the active program log. */
export type DashboardAnalyticsScope = 'all_workouts' | 'active_program'

/**
 * Select logged sets for a dashboard scope without changing the source rows.
 * `undefined` means all logged workouts; `null` means an active-program scope was selected but
 * no active program is available, so it must stay empty rather than silently falling back to all.
 */
export function selectAnalyticsSets(
  sets: ExerciseSet[],
  workoutExercises: WorkoutExercise[],
  workouts: Workout[],
  programId: string | null | undefined,
): ExerciseSet[] {
  if (programId === undefined) return sets
  if (programId === null) return []

  const programWorkoutIds = new Set(
    workouts.filter((workout) => workout.programId === programId).map((workout) => workout.id),
  )
  const programWorkoutExerciseIds = new Set(
    workoutExercises
      .filter((workoutExercise) => programWorkoutIds.has(workoutExercise.workoutId))
      .map((workoutExercise) => workoutExercise.id),
  )
  return sets.filter((set) => programWorkoutExerciseIds.has(set.workoutExerciseId))
}
