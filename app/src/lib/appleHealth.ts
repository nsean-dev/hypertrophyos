// Optional Apple Health write-through (iOS app only).
//
// When the lifter turns it on in Settings, each finished workout is saved to Apple Health as a
// Traditional Strength Training workout with its real start/end time and the same calorie
// estimate the app shows. Write-only: the app never reads Health data. Everything is best-effort;
// the workout is already saved in the app before anything is sent to Health.
import { registerPlugin } from '@capacitor/core'
import { estimateCalories, estimateDurationMin, workoutDurationMin } from '../engines/calories'
import { effectiveRepCredit } from './reps'
import { isNativeApp } from './platform'
import type { ExerciseSet, Workout } from '../types'

export interface AppleHealthPlugin {
  isAvailable(): Promise<{ available: boolean }>
  requestAuthorization(): Promise<{ granted: boolean }>
  saveWorkout(options: { workoutId: string; startedAt: number; endedAt: number; kcal: number }): Promise<{ saved: boolean }>
}

/** Implemented in Swift by `AppleHealthPlugin` (ios/App/App), registered by MainViewController. */
export const AppleHealth = registerPlugin<AppleHealthPlugin>('AppleHealth')

export interface HealthWorkoutSample {
  startedAt: number
  endedAt: number
  kcal: number
}

/**
 * The Health record for a finished workout, or null when there is nothing honest to save (not
 * finished, or no working sets). Missing or inverted start times fall back to the set-count
 * duration estimate, the same rule the calorie estimate uses.
 */
export function healthWorkoutSample(
  workout: Pick<Workout, 'status' | 'startedAt' | 'completedAt'>,
  sets: ExerciseSet[],
  bodyweightKg: number,
): HealthWorkoutSample | null {
  if (workout.status !== 'completed' || workout.completedAt == null || !Number.isFinite(workout.completedAt)) return null
  const workingSets = sets.filter((set) => !set.isWarmup && effectiveRepCredit(set) > 0)
  const hasTimedWork = sets.some((set) => set.durationS != null && set.durationS > 0)
  if (workingSets.length === 0 && !hasTimedWork) return null
  const measured = workoutDurationMin(workout.startedAt, workout.completedAt)
  const minutes = measured ?? estimateDurationMin(Math.max(1, workingSets.length))
  const endedAt = workout.completedAt
  const startedAt = measured != null && workout.startedAt != null ? workout.startedAt : endedAt - minutes * 60_000
  return {
    startedAt,
    endedAt,
    kcal: estimateCalories(sets, bodyweightKg, measured),
  }
}

export async function appleHealthAvailable(): Promise<boolean> {
  if (!isNativeApp()) return false
  try {
    return (await AppleHealth.isAvailable()).available
  } catch {
    return false
  }
}

/** Ask for write permission; only from an explicit Settings action. */
export async function connectAppleHealth(): Promise<boolean> {
  if (!isNativeApp()) return false
  try {
    return (await AppleHealth.requestAuthorization()).granted
  } catch {
    return false
  }
}

/** Save one finished workout to Health. Never throws; resolves whether it was saved. */
export async function saveWorkoutToAppleHealth(
  workoutId: string,
  sample: HealthWorkoutSample | null,
): Promise<boolean> {
  if (!isNativeApp() || sample == null || !(sample.endedAt > sample.startedAt)) return false
  try {
    const { saved } = await AppleHealth.saveWorkout({
      workoutId,
      startedAt: sample.startedAt,
      endedAt: sample.endedAt,
      kcal: Math.max(0, Math.round(sample.kcal)),
    })
    return saved
  } catch {
    return false
  }
}
