import {
  findPRSetIds,
  setEst1RM,
  STRENGTH_CONFIG,
  type StrengthConfig,
} from '../engines/strength'
import type { ExerciseSet } from '../types'

export interface RecentPersonalRecord {
  set: ExerciseSet
  exerciseId: string
  est1RMKg: number
}

/**
 * Select the latest all-time running est-1RM record for each exercise that falls inside the
 * requested recent window. The window is a presentation filter; the running record must still
 * see older sets or a recent set could be mislabeled after an older best is forgotten. Rows after
 * `asOf` are not yet visible to the derived record and are ignored before PR detection.
 */
export function findRecentPersonalRecords(
  sets: ExerciseSet[],
  exerciseIdByWorkoutExercise: Map<string, string>,
  bodyweightKg: number,
  minLoggedAt: number,
  limit = 3,
  cfg: StrengthConfig = STRENGTH_CONFIG,
  asOf = Date.now(),
): RecentPersonalRecord[] {
  if (!Number.isFinite(bodyweightKg) || !Number.isFinite(minLoggedAt) || !Number.isFinite(asOf)) return []

  const setsByExercise = new Map<string, ExerciseSet[]>()
  for (const set of sets) {
    if (
      !Number.isFinite(set.loggedAt) ||
      !Number.isFinite(set.reps) ||
      (set.weightKg != null && !Number.isFinite(set.weightKg)) ||
      !Number.isFinite(set.multiplier) ||
      set.multiplier < 0 ||
      set.loggedAt > asOf
    ) continue
    const exerciseId = exerciseIdByWorkoutExercise.get(set.workoutExerciseId)
    if (!exerciseId) continue
    const exerciseSets = setsByExercise.get(exerciseId) ?? []
    exerciseSets.push(set)
    setsByExercise.set(exerciseId, exerciseSets)
  }

  const latestByExercise = new Map<string, RecentPersonalRecord>()
  for (const [exerciseId, exerciseSets] of setsByExercise) {
    const prSetIds = findPRSetIds(exerciseSets, exerciseId, bodyweightKg, cfg)
    for (const set of exerciseSets) {
      if (!prSetIds.has(set.id) || set.loggedAt <= minLoggedAt) continue
      const est1RMKg = setEst1RM(set, exerciseId, bodyweightKg, cfg)
      if (est1RMKg <= 0) continue
      const candidate = { set, exerciseId, est1RMKg }
      const existing = latestByExercise.get(exerciseId)
      if (
        !existing ||
        set.loggedAt > existing.set.loggedAt ||
        (set.loggedAt === existing.set.loggedAt && set.id.localeCompare(existing.set.id) > 0)
      ) {
        latestByExercise.set(exerciseId, candidate)
      }
    }
  }

  const maxItems = Number.isFinite(limit) ? Math.max(0, Math.floor(limit)) : 3
  return [...latestByExercise.values()]
    .sort((a, b) =>
      b.set.loggedAt - a.set.loggedAt ||
      a.exerciseId.localeCompare(b.exerciseId) ||
      a.set.id.localeCompare(b.set.id),
    )
    .slice(0, maxItems)
}
