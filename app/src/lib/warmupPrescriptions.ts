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
