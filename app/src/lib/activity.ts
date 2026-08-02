import type { Exercise } from '../types'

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

export function formatActivityDuration(seconds: number): string {
  const safeSeconds = Number.isFinite(seconds) ? Math.max(0, Math.floor(seconds)) : 0
  const minutes = Math.floor(safeSeconds / ACTIVITY_CONFIG.secondsPerMinute)
  const remainder = safeSeconds % ACTIVITY_CONFIG.secondsPerMinute
  return `${minutes}:${String(remainder).padStart(2, '0')}`
}

export function activityDurationFromInput(value: number | null): number | null {
  if (value == null || !Number.isFinite(value) || value <= 0) return null
  return Math.min(Math.floor(value), ACTIVITY_CONFIG.maxTimerSeconds)
}
