import type { ExerciseSet } from '../types'
import { isWorkingSet, volumeMixForSet } from './volume'

export interface TopExerciseSummary {
  exerciseId: string
  exerciseName: string
  workingSets: number
  reps: number
  volumeKg: number
}

/**
 * Rank current-scope exercise work by derived total volume. The volume includes the same
 * bodyweight proxy used by the volume-mix, recovery, and strength contracts, while the logged
 * full-rep count remains the only rep count used for the summary.
 */
export function summarizeTopExercises(
  sets: ExerciseSet[],
  exerciseIdByWorkoutExercise: Map<string, string>,
  exerciseNameById: Map<string, string>,
  bodyweightKg: number,
  limit = 3,
): TopExerciseSummary[] {
  const byExercise = new Map<string, TopExerciseSummary>()

  for (const set of sets) {
    if (!isWorkingSet(set) || set.reps == null || set.reps <= 0) continue
    const exerciseId = exerciseIdByWorkoutExercise.get(set.workoutExerciseId)
    const exerciseName = exerciseId == null ? undefined : exerciseNameById.get(exerciseId)
    if (!exerciseId || !exerciseName) continue

    const existing = byExercise.get(exerciseId) ?? {
      exerciseId,
      exerciseName,
      workingSets: 0,
      reps: 0,
      volumeKg: 0,
    }
    const mix = volumeMixForSet(set, exerciseId, bodyweightKg)
    existing.workingSets += 1
    existing.reps += set.reps
    existing.volumeKg += mix.totalKg
    byExercise.set(exerciseId, existing)
  }

  const maxItems = Number.isFinite(limit) ? Math.max(0, Math.floor(limit)) : 3
  return [...byExercise.values()]
    .sort((a, b) =>
      b.volumeKg - a.volumeKg ||
      b.workingSets - a.workingSets ||
      b.reps - a.reps ||
      a.exerciseName.localeCompare(b.exerciseName) ||
      a.exerciseId.localeCompare(b.exerciseId),
    )
    .slice(0, maxItems)
}
