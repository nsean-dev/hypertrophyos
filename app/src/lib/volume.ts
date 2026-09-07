// Effective load and workout volume. Per Data-Model.md, load-based volume uses the shared
// effective rep credit: full reps plus 0.5 load-rep credit per recorded partial.
import { getExercise } from '../db/content'
import { bodyweightWorkingLoadKg, isBodyweightExercise } from './bodyweightLoad'
import { effectiveRepCredit } from './reps'
import type { ExerciseSet } from '../types'

function hasFiniteLoadInputs(set: ExerciseSet): boolean {
  return Number.isFinite(set.multiplier) &&
    set.multiplier >= 0 &&
    (set.weightKg == null || (Number.isFinite(set.weightKg) && set.weightKg >= 0))
}

function normalizedMultiplier(set: ExerciseSet): number {
  return set.multiplier || 1
}

/** Effective load (kg-reps) for a single set. Partial reps add conservative load credit. */
export function effectiveLoad(set: ExerciseSet): number {
  if (set.weightKg == null || !hasFiniteLoadInputs(set)) return 0
  const reps = effectiveRepCredit(set)
  if (reps <= 0) return 0
  return reps * set.weightKg * normalizedMultiplier(set)
}

/** True if the set is a working (non-warmup) set with reps logged. */
export function isWorkingSet(set: ExerciseSet): boolean {
  return !set.isWarmup && hasFiniteLoadInputs(set) && effectiveRepCredit(set) > 0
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
  if (!isWorkingSet(set)) return EMPTY_VOLUME_MIX
  const exercise = getExercise(exerciseId)
  if (!exercise) return EMPTY_VOLUME_MIX

  const multiplier = normalizedMultiplier(set)
  const reps = effectiveRepCredit(set)
  if (reps <= 0) return EMPTY_VOLUME_MIX
  const externalLoadKg = reps * (set.weightKg ?? 0) * multiplier
  if (!isBodyweightExercise(exercise)) {
    return { externalLoadKg, bodyweightProxyKg: 0, totalKg: externalLoadKg }
  }

  const bodyweightProxyKg = reps * bodyweightWorkingLoadKg(
    exerciseId,
    Number.isFinite(bodyweightKg) && bodyweightKg > 0 ? bodyweightKg : 0,
    null,
    1,
    undefined,
    exercise.bodyweightLoadFraction,
  )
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
    const exerciseId = exerciseIdByWe.get(set.workoutExerciseId)
    if (!exerciseId || !getExercise(exerciseId) || !isWorkingSet(set)) continue
    summary.workingSets += 1
    const mix = volumeMixForSet(set, exerciseId, bodyweightKg)
    summary.externalLoadKg += mix.externalLoadKg
    summary.bodyweightProxyKg += mix.bodyweightProxyKg
    summary.totalKg += mix.totalKg
  }
  return summary
}
