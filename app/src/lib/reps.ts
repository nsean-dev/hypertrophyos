import type { ExerciseSet } from '../types'

/** Fixed load/fatigue credit for one recorded partial rep. */
export const PARTIAL_REP_LOAD_CREDIT = 0.5

/**
 * Effective rep credit for load-based volume and recovery. Partial reps remain separate from the
 * logged full-rep count and are intentionally not used by strength, PR, target, or progression
 * calculations.
 */
export function effectiveRepCredit(
  set: Pick<ExerciseSet, 'isWarmup' | 'reps' | 'partialReps'> &
    Partial<Pick<ExerciseSet, 'durationS' | 'setType'>>,
): number {
  if (
    set.isWarmup ||
    set.setType === 'warmup' ||
    set.setType === 'timed' ||
    (set.durationS != null && set.durationS > 0) ||
    set.reps == null ||
    !Number.isFinite(set.reps) ||
    set.reps <= 0
  ) return 0
  const partialReps =
    typeof set.partialReps === 'number' && Number.isFinite(set.partialReps) && set.partialReps > 0
      ? set.partialReps
      : 0
  return set.reps + partialReps * PARTIAL_REP_LOAD_CREDIT
}
