import { volumeMixForSet } from './volume'
import type { ExerciseSet } from '../types'

export interface ExerciseHistoryMetrics {
  totalVolumeKg: number
  bestSetVolumeKg: number
  heaviestWeightKg: number
  totalReps: number
  bestSetReps: number
  totalSets: number
}

/** Summarize one exercise's logged working sets using the shared volume contract. */
export function summarizeExerciseHistory(
  sets: ExerciseSet[],
  exerciseId: string,
  bodyweightKg: number,
): ExerciseHistoryMetrics {
  const summary: ExerciseHistoryMetrics = {
    totalVolumeKg: 0,
    bestSetVolumeKg: 0,
    heaviestWeightKg: 0,
    totalReps: 0,
    bestSetReps: 0,
    totalSets: 0,
  }

  for (const set of sets) {
    if (set.isWarmup || set.reps == null || set.reps <= 0) continue

    const mix = volumeMixForSet(set, exerciseId, bodyweightKg)
    const multiplier = Math.max(0, set.multiplier || 1)
    const externalWeightKg = Math.max(0, set.weightKg ?? 0) * multiplier
    summary.totalVolumeKg += mix.totalKg
    summary.bestSetVolumeKg = Math.max(summary.bestSetVolumeKg, mix.totalKg)
    summary.heaviestWeightKg = Math.max(summary.heaviestWeightKg, externalWeightKg)
    summary.totalReps += set.reps
    summary.bestSetReps = Math.max(summary.bestSetReps, set.reps)
    summary.totalSets += 1
  }

  return summary
}
