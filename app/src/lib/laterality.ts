import type { ExerciseSetSide } from '../types'

export const EXERCISE_SET_SIDES = ['left', 'right'] as const

/** Keep imported or edited set-side metadata within the small supported contract. */
export function normalizeExerciseSetSide(value: unknown): ExerciseSetSide | null {
  return value === 'left' || value === 'right' ? value : null
}
