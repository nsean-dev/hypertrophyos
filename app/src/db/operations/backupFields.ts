import {
DEFAULT_PLAN
} from '../db'
import { clamp,sanitizeNonNegative } from '../../lib/num'
import type {
Settings,PlanMuscleFocus,
Units,
Experience,
TrainingSplit,
Goal,
FitnessDiscipline,
Variability
} from '../../types'
import { BACKUP_TABLE_INTRODUCED_IN_VERSION } from './shared'

// ---- Full JSON backup / restore -------------------------------------------

const UNIT_VALUES: Units[] = ['kg', 'lb']
export const EXPERIENCE_VALUES: Experience[] = ['beginner', 'intermediate', 'advanced']
export const SPLIT_VALUES: TrainingSplit[] = [
  'full_body', 'upper_lower', 'push_pull_legs', 'push_pull_hinge_squat', 'push_pull_legs_upper_lower',
]
export const GOAL_VALUES: Goal[] = ['build_muscle', 'strength', 'endurance', 'general']
export const FITNESS_DISCIPLINE_VALUES: FitnessDiscipline[] = [
  'general_fitness',
  'bodybuilding',
  'powerlifting',
  'olympic_weightlifting',
]
export const VARIABILITY_VALUES: Variability[] = ['consistent', 'balanced', 'varied']
export const PROGRESSION_ACTION_VALUES = [
  'add_reps',
  'increase_weight',
  'hold',
  'deload',
  'blocked',
] as const
export const PROGRESSION_MODE_VALUES = ['reps_first', 'weight_first'] as const

export function asRecord(value: unknown, label: string): Record<string, unknown> {
  if (typeof value !== 'object' || value == null || Array.isArray(value)) {
    throw new Error(`${label} must be an object.`)
  }
  return value as Record<string, unknown>
}

export function stringField(obj: Record<string, unknown>, key: string, label: string): string {
  const value = obj[key]
  if (typeof value !== 'string' || value.trim() === '') {
    throw new Error(`${label}.${key} must be a non-empty string.`)
  }
  return value
}

export function boolField(obj: Record<string, unknown>, key: string, label: string): boolean {
  const value = obj[key]
  if (typeof value !== 'boolean') throw new Error(`${label}.${key} must be a boolean.`)
  return value
}

export function optionalBoolField(
  obj: Record<string, unknown>,
  key: string,
  label: string,
  fallback: boolean,
): boolean {
  const value = obj[key]
  if (value == null) return fallback
  if (typeof value !== 'boolean') throw new Error(`${label}.${key} must be a boolean.`)
  return value
}

export function optionalNullableStringField(
  obj: Record<string, unknown>,
  key: string,
  label: string,
): string | null {
  const value = obj[key]
  if (value == null) return null
  if (typeof value !== 'string') throw new Error(`${label}.${key} must be a string or null.`)
  return value.trim() || null
}

export function optionalFiniteNumberField(
  obj: Record<string, unknown>,
  key: string,
  label: string,
  fallback: number,
): number {
  const value = obj[key]
  if (value == null) return fallback
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new Error(`${label}.${key} must be a finite number.`)
  }
  return value
}

export function finiteNumberField(obj: Record<string, unknown>, key: string, label: string): number {
  const value = obj[key]
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new Error(`${label}.${key} must be a finite number.`)
  }
  return value
}

export function nullableFiniteField(
  obj: Record<string, unknown>,
  key: string,
  label: string,
): number | null {
  const value = obj[key]
  if (value == null) return null
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new Error(`${label}.${key} must be a finite number or null.`)
  }
  return value
}

export function nullableStringField(
  obj: Record<string, unknown>,
  key: string,
  label: string,
): string | null {
  const value = obj[key]
  if (value == null) return null
  if (typeof value !== 'string') throw new Error(`${label}.${key} must be a string or null.`)
  return value
}

export function oneOf<T extends string>(
  value: unknown,
  values: readonly T[],
  label: string,
): T {
  if (typeof value === 'string' && (values as readonly string[]).includes(value)) {
    return value as T
  }
  throw new Error(`${label} has an unsupported value.`)
}

export function singletonIdField(obj: Record<string, unknown>, label: string): void {
  if (obj.id !== 'singleton') throw new Error(`${label}.id must be singleton.`)
}

export function tableArray<T>(
  obj: Record<string, unknown>,
  key: string,
  mapper: (value: unknown, label: string) => T,
): T[] {
  const value = obj[key]
  if (!Array.isArray(value)) throw new Error(`backup.data.${key} must be an array.`)
  return value.map((item, index) => mapper(item, `backup.data.${key}[${index}]`))
}

export function requiredField(obj: Record<string, unknown>, key: string, label: string): unknown {
  if (!Object.prototype.hasOwnProperty.call(obj, key) || obj[key] == null) {
    throw new Error(`${label}.${key} is required.`)
  }
  return obj[key]
}

export function versionedBackupTableArray<T>(
  obj: Record<string, unknown>,
  key: keyof typeof BACKUP_TABLE_INTRODUCED_IN_VERSION,
  mapper: (value: unknown, label: string) => T,
  backupVersion: number,
): T[] {
  // An omitted additive table is an empty-table default only before its format version introduced
  // it. Once the version promises this key, require the array so a malformed backup cannot erase
  // that local table during whole-database replacement.
  if (
    backupVersion < BACKUP_TABLE_INTRODUCED_IN_VERSION[key] &&
    !Object.prototype.hasOwnProperty.call(obj, key)
  ) return []
  return tableArray(obj, key, mapper)
}

export function optionalArrayField(
  obj: Record<string, unknown>,
  key: string,
  label: string,
): unknown[] | null {
  const value = obj[key]
  if (value == null) return null
  if (!Array.isArray(value)) throw new Error(`${label}.${key} must be an array.`)
  return value
}

export function optionalStringArrayField(
  obj: Record<string, unknown>,
  key: string,
  label: string,
): string[] {
  const value = obj[key]
  if (value == null) return []
  if (!Array.isArray(value)) throw new Error(`${label}.${key} must be an array.`)
  return value.map((item, index) => {
    if (typeof item !== 'string') throw new Error(`${label}.${key}[${index}] must be a string.`)
    return item
  }).filter((item) => item.trim() !== '')
}

export function uniqueWholeNumbers(
  values: unknown[] | null,
  min: number,
  max: number,
  limit: number,
  fallback: number[] = [],
): number[] {
  if (!values) return fallback
  const seen = new Set<number>()
  for (const item of values) {
    if (typeof item !== 'number' || !Number.isFinite(item)) continue
    const whole = Math.round(item)
    if (whole < min || whole > max) continue
    seen.add(whole)
    if (seen.size >= limit) break
  }
  const out = [...seen].sort((a, b) => a - b)
  return out.length > 0 ? out : fallback
}

export function uniqueStringIds(values: string[] | null, limit: number, fallback: string[] = []): string[] {
  if (!values) return fallback
  const seen = new Set<string>()
  for (const value of values) {
    const id = value.trim()
    if (!id) continue
    seen.add(id)
    if (seen.size >= limit) break
  }
  return [...seen]
}

export function normalizePlanFocusTargets(values: unknown[] | null): PlanMuscleFocus[] {
  if (!values) return DEFAULT_PLAN.focusMuscleTargets
  const out: PlanMuscleFocus[] = []
  const seen = new Set<number>()
  let remaining = 5
  for (const item of values) {
    const record = asRecord(item, 'backup.data.planConfig.focusMuscleTargets[]')
    const muscleGroupId = Math.round(
      finiteNumberField(record, 'muscleGroupId', 'backup.data.planConfig.focusMuscleTargets[]'),
    )
    const points = Math.round(
      finiteNumberField(record, 'points', 'backup.data.planConfig.focusMuscleTargets[]'),
    )
    if (muscleGroupId < 1 || muscleGroupId > 14 || seen.has(muscleGroupId) || remaining <= 0) {
      continue
    }
    const safePoints = clamp(points, 1, remaining)
    out.push({ muscleGroupId, points: safePoints })
    seen.add(muscleGroupId)
    remaining -= safePoints
  }
  return out.sort((a, b) => a.muscleGroupId - b.muscleGroupId)
}

export function roundKg(value: number): number {
  return Math.round(value * 1000) / 1000
}

export function normalizeAvailableWeights(values: unknown[] | null): number[] {
  if (!values) return DEFAULT_PLAN.availableWeightsKg
  const seen = new Set<number>()
  for (const item of values) {
    if (typeof item !== 'number' || !Number.isFinite(item) || item <= 0 || item > 1000) continue
    seen.add(roundKg(item))
  }
  return [...seen].sort((a, b) => a - b)
}

export function normalizeAvailablePlates(values: unknown[] | null): number[] {
  if (!values) return DEFAULT_PLAN.availablePlatesKg
  const seen = new Set<number>()
  for (const item of values) {
    if (typeof item !== 'number' || !Number.isFinite(item) || item <= 0 || item > 100) continue
    seen.add(roundKg(item))
  }
  const out = [...seen].sort((a, b) => b - a)
  return out.length > 0 ? out : DEFAULT_PLAN.availablePlatesKg
}

export function normalizeBackupSettings(value: unknown): Settings {
  const obj = asRecord(value, 'backup.data.settings')
  singletonIdField(obj, 'backup.data.settings')
  const rawOnboardingCompletedAt = obj.onboardingCompletedAt
  const onboardingCompletedAt =
    rawOnboardingCompletedAt == null
      ? null
      : sanitizeNonNegative(
          finiteNumberField(obj, 'onboardingCompletedAt', 'backup.data.settings'),
        )
  return {
    id: 'singleton',
    units: oneOf(obj.units, UNIT_VALUES, 'backup.data.settings.units'),
    defaultRestSeconds: clamp(
      Math.round(finiteNumberField(obj, 'defaultRestSeconds', 'backup.data.settings')),
      0,
      3600,
    ),
    bodyweightKg: clamp(finiteNumberField(obj, 'bodyweightKg', 'backup.data.settings'), 0, 1000),
    onboardingCompletedAt,
    hapticsEnabled: optionalBoolField(obj, 'hapticsEnabled', 'backup.data.settings', true),
  }
}
