import type { WorkoutExercise } from '../../types'

export type ResolvedLoggedSet =
  | { ok: true; reps: number | null; weightKg: number | null }
  | { ok: false; message: string }

export const EMPTY_SET_MESSAGE = 'Enter reps or weight before logging this set.'
export const INVALID_SET_MESSAGE = 'Reps and weight must be zero or more.'

/**
 * What a working set logs when the lifter taps Log set without typing everything.
 *
 * The draft fields show the prescription as placeholder text, so a *blank* field means "as shown":
 * blank reps take the target reps and blank weight takes the exact target load (kg, not the rounded
 * display value). Typed text that is not a valid non-negative number is refused rather than silently
 * replaced. Warm-ups never inherit the working target. RIR is never assumed, because effort is
 * exactly what the lifter reports. A set that would still have neither reps nor weight is refused
 * rather than saved as an empty row in history.
 */
export function resolveLoggedRepsAndWeight(
  typed: {
    repsText: string
    weightText: string
    reps: number | null
    weightKg: number | null
    isWarmup: boolean
  },
  prescription: Pick<WorkoutExercise, 'targetReps' | 'targetWeightKg'>,
): ResolvedLoggedSet {
  const invalid = (text: string, parsed: number | null) => text.trim() !== '' && parsed == null
  if (invalid(typed.repsText, typed.reps) || invalid(typed.weightText, typed.weightKg)) {
    return { ok: false, message: INVALID_SET_MESSAGE }
  }
  const reps = typed.reps ?? (typed.isWarmup ? null : prescription.targetReps ?? null)
  const weightKg = typed.weightKg ?? (typed.isWarmup ? null : prescription.targetWeightKg ?? null)
  if (reps == null && weightKg == null) return { ok: false, message: EMPTY_SET_MESSAGE }
  return { ok: true, reps, weightKg }
}
