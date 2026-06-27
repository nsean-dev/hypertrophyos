// Calorie estimation — a transparent per-workout kcal estimate. Strength training
// energy cost is dominated by time-under-tension + rest, so we estimate an active
// duration from the working-set count and apply the standard MET formula. All magic
// numbers live in CALORIES_CONFIG. (Refine later with real start/finish timestamps.)
import type { ExerciseSet } from '../types'

export interface CaloriesConfig {
  /** MET for resistance training (vigorous ~6, moderate ~3.5; 5 is a middle value). */
  met: number
  /** Seconds of work per set. */
  secondsPerSet: number
  /** Seconds of rest between sets. */
  restSeconds: number
}

export const CALORIES_CONFIG: CaloriesConfig = { met: 5, secondsPerSet: 40, restSeconds: 75 }

/** Estimated active minutes for a workout from its working-set count. */
export function estimateDurationMin(workingSets: number, cfg: CaloriesConfig = CALORIES_CONFIG): number {
  return (workingSets * (cfg.secondsPerSet + cfg.restSeconds)) / 60
}

/**
 * Estimated kcal burned for a workout's sets. Uses the MET formula
 * kcal/min = MET x 3.5 x bodyweightKg / 200 over the estimated active duration.
 * `durationMin`, when known from real timestamps, overrides the set-count estimate.
 */
export function estimateCalories(
  sets: ExerciseSet[],
  bodyweightKg: number,
  durationMin?: number,
  cfg: CaloriesConfig = CALORIES_CONFIG,
): number {
  if (bodyweightKg <= 0) return 0
  const workingSets = sets.filter((s) => !s.isWarmup && s.reps != null).length
  if (workingSets === 0) return 0
  const minutes = durationMin != null && durationMin > 0 ? durationMin : estimateDurationMin(workingSets, cfg)
  const kcalPerMin = (cfg.met * 3.5 * bodyweightKg) / 200
  return Math.round(kcalPerMin * minutes)
}
