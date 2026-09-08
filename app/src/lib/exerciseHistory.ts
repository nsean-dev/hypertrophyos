import { getExercise } from '../db/content'
import { effectiveRepCredit } from './reps'
import { volumeMixForSet, type SetSegmentsBySet } from './volume'
import type { ExerciseSet } from '../types'

export interface ExerciseHistoryMetrics {
  totalVolumeKg: number
  bestSetVolumeKg: number
  heaviestWeightKg: number
  totalReps: number
  bestSetReps: number
  totalSets: number
}

export interface ExerciseHistoryOptions {
  bodyweightKg: number
  segmentsBySet?: SetSegmentsBySet
  /** Inclusive source-row boundary for this derived view. */
  asOf: number
}

const EMPTY_METRICS: ExerciseHistoryMetrics = {
  totalVolumeKg: 0,
  bestSetVolumeKg: 0,
  heaviestWeightKg: 0,
  totalReps: 0,
  bestSetReps: 0,
  totalSets: 0,
}

function sourceOrder(value: number): number {
  return Number.isInteger(value) && value >= 0 ? value : Number.POSITIVE_INFINITY
}

function compareText(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0
}

function compareSets(a: ExerciseSet, b: ExerciseSet): number {
  return a.loggedAt - b.loggedAt ||
    sourceOrder(a.setIndex) - sourceOrder(b.setIndex) ||
    compareText(a.id, b.id)
}

function isValidHistorySet(set: ExerciseSet, asOf: number): set is ExerciseSet & { reps: number } {
  return Number.isFinite(set.loggedAt) &&
    set.loggedAt <= asOf &&
    set.reps != null &&
    Number.isInteger(set.reps) &&
    set.reps > 0 &&
    (set.weightKg == null || (Number.isFinite(set.weightKg) && set.weightKg >= 0)) &&
    Number.isFinite(set.multiplier) &&
    set.multiplier > 0 &&
    (set.partialReps == null || (Number.isInteger(set.partialReps) && set.partialReps >= 0)) &&
    effectiveRepCredit(set) > 0
}

/**
 * Summarize one exercise's logged working sets through an explicit inclusive evaluation time.
 * Source order is normalized before aggregation so equal-time rows have stable results.
 */
export function summarizeExerciseHistory(
  sets: readonly ExerciseSet[],
  exerciseId: string,
  options: ExerciseHistoryOptions,
): ExerciseHistoryMetrics {
  if (!Number.isFinite(options.asOf) || !getExercise(exerciseId)) return { ...EMPTY_METRICS }

  const summary = { ...EMPTY_METRICS }
  const bodyweightKg = Number.isFinite(options.bodyweightKg) && options.bodyweightKg > 0
    ? options.bodyweightKg
    : 0

  for (const set of sets.filter((row) => isValidHistorySet(row, options.asOf)).sort(compareSets)) {
    const mix = volumeMixForSet(
      set,
      exerciseId,
      bodyweightKg,
      options.segmentsBySet?.get(set.id) ?? [],
      options.asOf,
    )
    if (!Number.isFinite(mix.totalKg) || mix.totalKg < 0) continue

    const externalWeightKg = (set.weightKg ?? 0) * set.multiplier
    const totalVolumeKg = summary.totalVolumeKg + mix.totalKg
    const totalReps = summary.totalReps + set.reps
    if (!Number.isFinite(externalWeightKg) || !Number.isFinite(totalVolumeKg) || !Number.isFinite(totalReps)) {
      continue
    }

    summary.totalVolumeKg = totalVolumeKg
    summary.bestSetVolumeKg = Math.max(summary.bestSetVolumeKg, mix.totalKg)
    summary.heaviestWeightKg = Math.max(summary.heaviestWeightKg, externalWeightKg)
    summary.totalReps = totalReps
    summary.bestSetReps = Math.max(summary.bestSetReps, set.reps)
    summary.totalSets += 1
  }

  return summary
}
