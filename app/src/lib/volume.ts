// Effective load and workout volume. Per Data-Model.md:
// effective load for a set = reps x weight_kg x multiplier (working sets only).
import { getExercise } from '../db/content'
import { bodyweightWorkingLoadKg, isBodyweightExercise } from './bodyweightLoad'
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

export interface VolumeMix {
  /** Load from an external weight, including added load on a bodyweight movement. */
  externalLoadKg: number
  /** Proxy bodyweight work for bodyweight movements, excluding added load. */
  bodyweightProxyKg: number
  /** External plus proxy volume in kg-reps. */
  totalKg: number
}

export interface VolumeMixSummary extends VolumeMix {
  workingSets: number
}

const EMPTY_VOLUME_MIX: VolumeMix = { externalLoadKg: 0, bodyweightProxyKg: 0, totalKg: 0 }

/**
 * Split one working set into external-load and bodyweight-proxy volume. The split is derived
 * from the normalized exercise metadata and the same per-exercise proxy-load table used by the
 * recovery and strength engines; warm-ups, timed rows, and unresolved exercises contribute zero.
 */
export function volumeMixForSet(
  set: ExerciseSet,
  exerciseId: string,
  bodyweightKg: number,
): VolumeMix {
  if (!isWorkingSet(set) || set.reps == null || set.reps <= 0) return EMPTY_VOLUME_MIX
  const exercise = getExercise(exerciseId)
  if (!exercise) return EMPTY_VOLUME_MIX

  const multiplier = Math.max(0, set.multiplier || 1)
  const reps = set.reps
  const externalLoadKg = reps * Math.max(0, set.weightKg ?? 0) * multiplier
  if (!isBodyweightExercise(exercise)) {
    return { externalLoadKg, bodyweightProxyKg: 0, totalKg: externalLoadKg }
  }

  const bodyweightProxyKg = reps * bodyweightWorkingLoadKg(exerciseId, bodyweightKg, null, 1)
  return {
    externalLoadKg,
    bodyweightProxyKg,
    totalKg: externalLoadKg + bodyweightProxyKg,
  }
}

/** Sum the current derived load split for a collection of logged sets. */
export function summarizeVolumeMix(
  sets: ExerciseSet[],
  exerciseIdByWe: Map<string, string>,
  bodyweightKg: number,
): VolumeMixSummary {
  const summary: VolumeMixSummary = { ...EMPTY_VOLUME_MIX, workingSets: 0 }
  for (const set of sets) {
    if (isWorkingSet(set)) summary.workingSets += 1
    const exerciseId = exerciseIdByWe.get(set.workoutExerciseId)
    if (!exerciseId) continue
    const mix = volumeMixForSet(set, exerciseId, bodyweightKg)
    summary.externalLoadKg += mix.externalLoadKg
    summary.bodyweightProxyKg += mix.bodyweightProxyKg
    summary.totalKg += mix.totalKg
  }
  return summary
}
