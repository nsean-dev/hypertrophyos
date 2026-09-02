import type { Exercise, LimitationTag } from '../types'

export const LIMITATION_TAGS: readonly LimitationTag[]

export function exerciseMatchesLimitationText(
  exercise: Exercise,
  tag: LimitationTag,
): boolean
