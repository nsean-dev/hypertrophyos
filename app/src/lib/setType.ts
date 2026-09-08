import type { ExerciseSet, SetType } from '../types'

export const SET_TYPE_VALUES = ['normal', 'warmup', 'backoff', 'timed', 'amrap', 'drop', 'myo'] as const
export const WORKING_SET_TYPE_VALUES = ['normal', 'backoff', 'amrap'] as const

export type WorkingSetType = (typeof WORKING_SET_TYPE_VALUES)[number]

export const SET_TYPE_LABELS: Record<SetType, string> = {
  normal: 'Normal',
  warmup: 'Warm-up',
  backoff: 'Back-off',
  timed: 'Timed',
  amrap: 'AMRAP',
  drop: 'Drop set',
  myo: 'Myo-reps',
}

export function parseSetType(value: unknown): SetType | null {
  if (typeof value !== 'string') return null
  return (SET_TYPE_VALUES as readonly string[]).includes(value) ? value as SetType : null
}

/** Return null for an absent value; reject a non-empty unsupported value at a data boundary. */
export function normalizeSetType(value: unknown, label = 'setType'): SetType | null {
  if (value == null || value === '') return null
  const parsed = parseSetType(value)
  if (parsed == null) {
    throw new Error(`${label} must be one of: ${SET_TYPE_VALUES.join(', ')}`)
  }
  return parsed
}

export function parseWorkingSetType(value: unknown): WorkingSetType | null {
  if (typeof value !== 'string') return null
  return (WORKING_SET_TYPE_VALUES as readonly string[]).includes(value)
    ? value as WorkingSetType
    : null
}

/** Normalize a planned working-set default without allowing warm-up/timed categories. */
export function normalizeWorkingSetType(value: unknown, label = 'setType'): WorkingSetType | null {
  if (value == null || value === '') return null
  const parsed = parseWorkingSetType(value)
  if (parsed == null) {
    throw new Error(`${label} must be one of: ${WORKING_SET_TYPE_VALUES.join(', ')}`)
  }
  return parsed
}

export function inferSetType(input: Pick<ExerciseSet, 'isWarmup' | 'durationS'>): SetType {
  if (input.isWarmup) return 'warmup'
  if (input.durationS != null && input.durationS > 0) return 'timed'
  return 'normal'
}

/** Resolve the canonical display/type value for a current or legacy set row. */
export function effectiveSetType(
  input: Pick<ExerciseSet, 'setType' | 'isWarmup' | 'durationS'>,
): SetType {
  return normalizeSetType(input.setType) ?? inferSetType(input)
}

/** Resolve a new/normalized row, preferring an explicit valid setType when present. */
export function canonicalSetType(
  input: { setType?: unknown; isWarmup?: boolean; durationS?: number | null },
  label = 'setType',
): SetType {
  return normalizeSetType(input.setType, label) ?? inferSetType({
    isWarmup: input.isWarmup === true,
    durationS: input.durationS ?? null,
  })
}
