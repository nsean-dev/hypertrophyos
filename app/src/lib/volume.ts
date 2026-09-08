// Effective load and workout volume. Per Data-Model.md, load-based volume uses the shared
// effective rep credit: full reps plus 0.5 load-rep credit per recorded partial.
import { getExercise } from '../db/content'
import { bodyweightWorkingLoadKg, isBodyweightExercise } from './bodyweightLoad'
import { effectiveRepCredit } from './reps'
import type { ExerciseSet, SetSegment } from '../types'

export type SetSegmentsBySet = ReadonlyMap<string, readonly SetSegment[]>

function hasFiniteLoadInputs(set: ExerciseSet): boolean {
  return Number.isFinite(set.multiplier) &&
    set.multiplier >= 0 &&
    (set.weightKg == null || (Number.isFinite(set.weightKg) && set.weightKg >= 0))
}

function normalizedMultiplier(set: ExerciseSet): number {
  return set.multiplier || 1
}

function isGroupedParent(set: ExerciseSet): boolean {
  return !set.isWarmup &&
    (set.setType === 'drop' || set.setType === 'myo') &&
    !(set.durationS != null && set.durationS > 0)
}

/** Ignore children that do not actually belong to a valid grouped parent. */
export function segmentsForSet(
  set: ExerciseSet,
  segments: readonly SetSegment[] = [],
  asOf?: number,
): readonly SetSegment[] {
  if (!isGroupedParent(set) || (asOf != null && !Number.isFinite(asOf))) return []
  return segments.filter((segment) =>
    segment.exerciseSetId === set.id &&
    Number.isFinite(segment.loggedAt) &&
    (asOf == null || segment.loggedAt <= asOf))
}

/** Effective full-plus-partial rep credit for one child bout. */
export function effectiveSegmentRepCredit(segment: SetSegment): number {
  return effectiveRepCredit({
    isWarmup: false,
    reps: segment.reps,
    partialReps: segment.partialReps,
    durationS: null,
    setType: 'normal',
  })
}

/** External load (kg-reps) for one child bout, using the parent set's multiplier. */
export function segmentLoad(segment: SetSegment, multiplier = 1): number {
  if (
    segment.weightKg == null ||
    !Number.isFinite(segment.weightKg) ||
    segment.weightKg < 0 ||
    !Number.isFinite(multiplier) ||
    multiplier < 0
  ) return 0
  const reps = effectiveSegmentRepCredit(segment)
  if (reps <= 0) return 0
  return reps * segment.weightKg * (multiplier || 1)
}

/** Effective external load for one logical set, including valid grouped child bouts. */
export function effectiveLoad(
  set: ExerciseSet,
  segments: readonly SetSegment[] = [],
  asOf?: number,
): number {
  let load = 0
  if (set.weightKg != null && hasFiniteLoadInputs(set)) {
    const reps = effectiveRepCredit(set)
    if (reps > 0) load = reps * set.weightKg * normalizedMultiplier(set)
  }
  if (!isWorkingSet(set)) return load
  for (const segment of segmentsForSet(set, segments, asOf)) {
    load += segmentLoad(segment, normalizedMultiplier(set))
  }
  return load
}

/** Parent-bout-only external load for strength/PR callers that explicitly require it. */
export function parentEffectiveLoad(set: ExerciseSet): number {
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
export function totalVolumeKg(
  sets: readonly ExerciseSet[],
  segmentsBySet?: SetSegmentsBySet,
  asOf?: number,
): number {
  return sets.reduce(
    (sum, set) => sum + effectiveLoad(set, segmentsBySet?.get(set.id) ?? [], asOf),
    0,
  )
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
  segments: readonly SetSegment[] = [],
  asOf?: number,
): VolumeMix {
  if (!isWorkingSet(set)) return EMPTY_VOLUME_MIX
  const exercise = getExercise(exerciseId)
  if (!exercise) return EMPTY_VOLUME_MIX

  const multiplier = normalizedMultiplier(set)
  const parentReps = effectiveRepCredit(set)
  if (parentReps <= 0) return EMPTY_VOLUME_MIX
  let externalLoadKg = parentReps * (set.weightKg ?? 0) * multiplier
  const groupedSegments = segmentsForSet(set, segments, asOf)
  for (const segment of groupedSegments) externalLoadKg += segmentLoad(segment, multiplier)
  if (!isBodyweightExercise(exercise)) {
    return { externalLoadKg, bodyweightProxyKg: 0, totalKg: externalLoadKg }
  }

  const proxyPerRep = bodyweightWorkingLoadKg(
    exerciseId,
    Number.isFinite(bodyweightKg) && bodyweightKg > 0 ? bodyweightKg : 0,
    null,
    1,
    undefined,
    exercise.bodyweightLoadFraction,
  )
  let bodyweightProxyKg = parentReps * proxyPerRep
  for (const segment of groupedSegments) {
    bodyweightProxyKg += effectiveSegmentRepCredit(segment) * proxyPerRep
  }
  return {
    externalLoadKg,
    bodyweightProxyKg,
    totalKg: externalLoadKg + bodyweightProxyKg,
  }
}

/** Sum the current derived load split for a collection of logged sets. */
export function summarizeVolumeMix(
  sets: readonly ExerciseSet[],
  exerciseIdByWe: Map<string, string>,
  bodyweightKg: number,
  segmentsBySet?: SetSegmentsBySet,
  asOf?: number,
): VolumeMixSummary {
  const summary: VolumeMixSummary = { ...EMPTY_VOLUME_MIX, workingSets: 0 }
  for (const set of sets) {
    const exerciseId = exerciseIdByWe.get(set.workoutExerciseId)
    if (!exerciseId || !getExercise(exerciseId) || !isWorkingSet(set)) continue
    summary.workingSets += 1
    const mix = volumeMixForSet(
      set,
      exerciseId,
      bodyweightKg,
      segmentsBySet?.get(set.id) ?? [],
      asOf,
    )
    summary.externalLoadKg += mix.externalLoadKg
    summary.bodyweightProxyKg += mix.bodyweightProxyKg
    summary.totalKg += mix.totalKg
  }
  return summary
}
