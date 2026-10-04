import type { ExerciseSet } from '../types'
import { effectiveRepCredit } from './reps'
import { volumeMixForSet, type SetSegmentsBySet } from './volume'

export interface TopExerciseSummary {
  exerciseId: string
  exerciseName: string
  workingSets: number
  reps: number
  volumeKg: number
}

export interface TopExerciseOptions {
  bodyweightKg: number
  segmentsBySet?: SetSegmentsBySet
  /** Inclusive source-row boundary for this derived view. */
  asOf: number
  limit?: number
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

function isValidInsightSet(set: ExerciseSet, asOf: number): set is ExerciseSet & { reps: number } {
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
 * Rank current-scope exercise work by derived total volume. The volume includes the same
 * bodyweight proxy used by the volume-mix, recovery, and strength contracts, while the logged
 * full-rep count remains the only rep count used for the summary.
 */
export function summarizeTopExercises(
  sets: readonly ExerciseSet[],
  exerciseIdByWorkoutExercise: ReadonlyMap<string, string>,
  exerciseNameById: ReadonlyMap<string, string>,
  options: TopExerciseOptions,
): TopExerciseSummary[] {
  if (!Number.isFinite(options.asOf)) return []
  const maxItems = Number.isFinite(options.limit ?? 3)
    ? Math.max(0, Math.floor(options.limit ?? 3))
    : 3
  if (maxItems === 0) return []

  const byExercise = new Map<string, TopExerciseSummary>()
  const bodyweightKg = Number.isFinite(options.bodyweightKg) && options.bodyweightKg > 0
    ? options.bodyweightKg
    : 0

  for (const set of sets.filter((row) => isValidInsightSet(row, options.asOf)).sort(compareSets)) {
    const exerciseId = exerciseIdByWorkoutExercise.get(set.workoutExerciseId)
    const exerciseName = exerciseId == null ? undefined : exerciseNameById.get(exerciseId)
    if (!exerciseId || !exerciseName?.trim()) continue

    const mix = volumeMixForSet(
      set,
      exerciseId,
      bodyweightKg,
      options.segmentsBySet?.get(set.id) ?? [],
      options.asOf,
    )
    if (!Number.isFinite(mix.totalKg) || mix.totalKg <= 0) continue

    const existing = byExercise.get(exerciseId) ?? {
      exerciseId,
      exerciseName: exerciseName.trim(),
      workingSets: 0,
      reps: 0,
      volumeKg: 0,
    }

    const reps = existing.reps + set.reps
    const volumeKg = existing.volumeKg + mix.totalKg
    if (!Number.isFinite(reps) || !Number.isFinite(volumeKg)) continue

    existing.workingSets += 1
    existing.reps = reps
    existing.volumeKg = volumeKg
    byExercise.set(exerciseId, existing)
  }

  return [...byExercise.values()]
    .sort((a, b) =>
      b.volumeKg - a.volumeKg ||
      b.workingSets - a.workingSets ||
      b.reps - a.reps ||
      compareText(a.exerciseName, b.exerciseName) ||
      compareText(a.exerciseId, b.exerciseId),
    )
    .slice(0, maxItems)
}
