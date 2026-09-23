// Calorie estimation — a transparent per-workout kcal estimate. Strength training
// energy cost is dominated by time-under-tension + rest, so we estimate an active
// duration from the working-set count and apply the standard MET formula. All magic
// numbers live in CALORIES_CONFIG. (Refine later with real start/finish timestamps.)
import type { ExerciseSet } from '../types'
import { effectiveRepCredit } from '../lib/reps'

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
  const minutes = (workingSets * (cfg.secondsPerSet + cfg.restSeconds)) / 60
  return Number.isFinite(minutes) && minutes > 0 ? minutes : 0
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
  if (!Number.isFinite(bodyweightKg) || bodyweightKg <= 0) return 0
  const workingSets = sets.filter((s) => effectiveRepCredit(s) > 0).length
  if (workingSets === 0) return 0
  const minutes = durationMin != null && Number.isFinite(durationMin) && durationMin > 0
    ? durationMin
    : estimateDurationMin(workingSets, cfg)
  const kcalPerMin = (cfg.met * 3.5 * bodyweightKg) / 200
  const calories = kcalPerMin * minutes
  return Number.isFinite(calories) && calories > 0 ? Math.round(calories) : 0
}
