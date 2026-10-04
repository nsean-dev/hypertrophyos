import type { SetSegment, Units } from '../types'
import { parseFinite } from './num'
import { displayToKg, kgToDisplay } from './units'
import { WORKING_SET_TYPE_VALUES, type WorkingSetType } from './setType'

export type GroupedSetType = 'drop' | 'myo'
export type LoggableSetType = WorkingSetType | GroupedSetType
export const LOGGABLE_SET_TYPE_VALUES = [...WORKING_SET_TYPE_VALUES, 'drop', 'myo'] as const
export const GROUPED_SET_ENTRY_CONFIG = { myoRestSeconds: 15, dropRestSeconds: null } as const

/** Authored-field guidance safe to show; storage exceptions still use the generic error surface. */
export class GroupedSetValidationError extends Error {
  override name = 'GroupedSetValidationError'
}

export function isGroupedSetType(value: unknown): value is GroupedSetType {
  return value === 'drop' || value === 'myo'
}

export function parsePlannedSetType(value: unknown): LoggableSetType | null {
  if (typeof value !== 'string') return null
  return (LOGGABLE_SET_TYPE_VALUES as readonly string[]).includes(value) ? value as LoggableSetType : null
}

/**
 * Normalize a slot's default working-set type. Unlike `normalizeWorkingSetType`, this also
 * accepts `drop`/`myo`: a program/template slot may prescribe a grouped default, which seeds the
 * standard/guided logger's first bout when a fresh workout starts. The actual logged
 * `ExerciseSet.setType` (and its `SetSegment` children, if any) remains the source of truth.
 */
export function normalizePlannedSetType(value: unknown, label = 'setType'): LoggableSetType | null {
  if (value == null || value === '') return null
  const parsed = parsePlannedSetType(value)
  if (parsed == null) {
    throw new Error(`${label} must be one of: ${LOGGABLE_SET_TYPE_VALUES.join(', ')}`)
  }
  return parsed
}

export interface BoutDraft {
  reps: string
  partialReps: string
  weight: string
  rir: string
  hitFailure: boolean
  restSeconds: string
}

type BoutFields = Pick<SetSegment, 'reps' | 'partialReps' | 'weightKg' | 'rir' | 'restSeconds' | 'hitFailure'>

export function newBoutDraft(type: GroupedSetType, weight = ''): BoutDraft {
  const rest = type === 'myo' ? GROUPED_SET_ENTRY_CONFIG.myoRestSeconds : GROUPED_SET_ENTRY_CONFIG.dropRestSeconds
  return { reps: '', partialReps: '', weight, rir: '', hitFailure: false, restSeconds: rest == null ? '' : String(rest) }
}

/** Validate authored values before normalization can silently discard or round them. */
export function validateGroupedBout(
  data: Partial<Omit<BoutFields, 'reps'>> & { reps?: number | null },
  label: string,
): void {
  if (data.reps == null || !Number.isSafeInteger(data.reps) || data.reps <= 0) {
    throw new GroupedSetValidationError(`${label} reps must be a positive whole number.`)
  }
  for (const [value, name, max] of [
    [data.partialReps, 'partial reps', Number.MAX_SAFE_INTEGER],
    [data.rir, 'RIR', 10],
    [data.restSeconds, 'rest seconds', Number.MAX_SAFE_INTEGER],
  ] as const) {
    if (value != null && (!Number.isSafeInteger(value) || value < 0 || value > max)) {
      throw new GroupedSetValidationError(`${label} ${name} must be a non-negative whole number${max === 10 ? ' from 0 to 10' : ''}.`)
    }
  }
  if (data.weightKg != null && (!Number.isFinite(data.weightKg) || data.weightKg < 0)) {
    throw new GroupedSetValidationError(`${label} weight must be finite and non-negative.`)
  }
  if (data.hitFailure !== undefined && typeof data.hitFailure !== 'boolean') {
    throw new GroupedSetValidationError(`${label} failure status must be a boolean.`)
  }
}

export function parseBoutDraft(draft: BoutDraft, units: Units, label: string): BoutFields {
  const numeric = (raw: string, field: string) => {
    if (raw.trim() === '') return null
    const value = parseFinite(raw)
    if (value == null) throw new GroupedSetValidationError(`${label} ${field} must be a valid number.`)
    return value
  }
  const weight = numeric(draft.weight, 'weight')
  const bout = {
    reps: numeric(draft.reps, 'reps'),
    partialReps: numeric(draft.partialReps, 'partial reps'),
    weightKg: weight == null ? null : displayToKg(weight, units),
    rir: numeric(draft.rir, 'RIR'),
    restSeconds: numeric(draft.restSeconds, 'rest seconds'),
    hitFailure: draft.hitFailure,
  }
  validateGroupedBout(bout, label)
  return { ...bout, reps: bout.reps! }
}

export function copyBoutDrafts(segments: readonly SetSegment[], units: Units): BoutDraft[] {
  return [...segments]
    .sort((a, b) => a.segmentIndex - b.segmentIndex || a.id.localeCompare(b.id))
    .map((segment) => ({
      reps: String(segment.reps),
      partialReps: segment.partialReps == null ? '' : String(segment.partialReps),
      weight: segment.weightKg == null ? '' : String(Number(kgToDisplay(segment.weightKg, units).toFixed(2))),
      rir: segment.rir == null ? '' : String(segment.rir),
      hitFailure: segment.hitFailure,
      restSeconds: segment.restSeconds == null ? '' : String(segment.restSeconds),
    }))
}
