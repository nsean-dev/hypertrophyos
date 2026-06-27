// Effective load and workout volume. Per Data-Model.md:
// effective load for a set = reps x weight_kg x multiplier (working sets only).
import type { ExerciseSet } from '../types'

/** Effective load (kg-reps) for a single set. Warm-ups and non-rep sets contribute 0. */
export function effectiveLoad(set: ExerciseSet): number {
  if (set.isWarmup) return 0
  if (set.reps == null || set.weightKg == null) return 0
  return set.reps * set.weightKg * (set.multiplier || 1)
}

/** True if the set is a working (non-warmup) set with reps logged. */
export function isWorkingSet(set: ExerciseSet): boolean {
  return !set.isWarmup && set.reps != null
}

/** Total working-set volume (kg) across a collection of sets. */
export function totalVolumeKg(sets: ExerciseSet[]): number {
  return sets.reduce((sum, s) => sum + effectiveLoad(s), 0)
}

/** Count of working sets (excludes warm-ups). */
export function workingSetCount(sets: ExerciseSet[]): number {
  return sets.filter(isWorkingSet).length
}
