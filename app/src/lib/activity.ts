import type { Exercise, WorkoutExercise } from '../types'

export type ActivityMode = 'timed' | 'cardio'

export interface ActivityConfig {
  secondsPerMinute: number
  maxTimerSeconds: number
}

/** Tunables for time-based activity entry and display. */
export const ACTIVITY_CONFIG: ActivityConfig = {
  secondsPerMinute: 60,
  maxTimerSeconds: 24 * 60 * 60,
}

export function activityModeForExercise(
  exercise: Pick<Exercise, 'category'>,
): ActivityMode | null {
  if (exercise.category === 'cardio') return 'cardio'
  if (exercise.category === 'stretching') return 'timed'
  return null
}

/** Route generated strength timed intervals through the same duration logger as stretching. */
export function activityModeForWorkoutExercise(
  exercise: Pick<Exercise, 'category'>,
  workoutExercise: Pick<WorkoutExercise, 'targetDurationS'>,
): ActivityMode | null {
  const existingMode = activityModeForExercise(exercise)
  if (existingMode != null) return existingMode

  if (
    workoutExercise.targetDurationS != null &&
    Number.isFinite(workoutExercise.targetDurationS) &&
    workoutExercise.targetDurationS > 0
  ) {
    return 'timed'
  }
  return null
}

export function formatActivityDuration(seconds: number): string {
  const safeSeconds = Number.isFinite(seconds) ? Math.max(0, Math.floor(seconds)) : 0
  const minutes = Math.floor(safeSeconds / ACTIVITY_CONFIG.secondsPerMinute)
  const remainder = safeSeconds % ACTIVITY_CONFIG.secondsPerMinute
  return `${minutes}:${String(remainder).padStart(2, '0')}`
}

export function activityDurationFromInput(value: number | null): number | null {
  if (value == null || !Number.isFinite(value) || value <= 0) return null
  return Math.min(Math.max(1, Math.floor(value)), ACTIVITY_CONFIG.maxTimerSeconds)
}
