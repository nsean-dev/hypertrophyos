import type { ExerciseSet, WarmupSetPrescription } from '../types'

/** Remove one matching plan ramp for each already-logged warm-up row, including duplicate ramps. */
export function remainingWarmupPrescriptions(
  prescriptions: readonly WarmupSetPrescription[],
  loggedSets: readonly Pick<ExerciseSet, 'reps' | 'weightKg' | 'isWarmup'>[],
): WarmupSetPrescription[] {
  const unmatchedWarmups = loggedSets.filter(set => set.isWarmup).slice()

  return prescriptions.filter(prescription => {
    const matchingIndex = unmatchedWarmups.findIndex(set =>
      set.reps === prescription.reps && set.weightKg === prescription.weightKg,
    )
    if (matchingIndex === -1) return true
    unmatchedWarmups.splice(matchingIndex, 1)
    return false
  })
}

/** Default ramp when no warm-up plan is authored: 5 reps at 50%, then 3 at 75% of the working load. */
export const DEFAULT_WARMUP_RAMP = [
  { reps: 5, fraction: 0.5 },
  { reps: 3, fraction: 0.75 },
] as const

/**
 * Warm-ups still to do before the first working set, in order: the remaining authored plan, else the
 * default ramp from the working target. Empty once a working set is logged or with no target load.
 * The manual Warm-up toggle suggests the head of this queue and turns itself off after the last one.
 */
export function upcomingWarmups(
  authored: readonly WarmupSetPrescription[] | null | undefined,
  targetWeightKg: number | null | undefined,
  loggedSets: readonly Pick<ExerciseSet, 'reps' | 'weightKg' | 'isWarmup'>[],
  roundKg: (kg: number) => number = (kg) => kg,
): WarmupSetPrescription[] {
  if (loggedSets.some((set) => !set.isWarmup)) return []
  if (authored && authored.length > 0) return remainingWarmupPrescriptions(authored, loggedSets)
  if (targetWeightKg == null || !(targetWeightKg > 0)) return []
  const logged = loggedSets.filter((set) => set.isWarmup).length
  return DEFAULT_WARMUP_RAMP.slice(logged).map(({ reps, fraction }) => ({
    reps,
    weightKg: Math.min(roundKg(targetWeightKg * fraction), targetWeightKg),
  }))
}
