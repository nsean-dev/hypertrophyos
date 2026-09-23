import { muscleGroupById } from './muscleMap'
import { normalizeBodyweightLoadFraction } from './bodyweightLoad'
import type { CustomExerciseTrackingMetric, Exercise, ExerciseLaterality, ExerciseMuscle } from '../types'

export const CUSTOM_EXERCISE_CATEGORIES = ['strength', 'cardio', 'stretching'] as const
export type CustomExerciseCategory = typeof CUSTOM_EXERCISE_CATEGORIES[number]
export const CUSTOM_EXERCISE_CATEGORY: CustomExerciseCategory = 'strength'
export const CUSTOM_EXERCISE_TRACKING_METRICS = ['reps', 'weight'] as const
export const CUSTOM_EXERCISE_DEFAULT_TRACKING_METRIC: CustomExerciseTrackingMetric = 'reps'
export const CUSTOM_EXERCISE_LATERALITIES = ['bilateral', 'unilateral'] as const
export const CUSTOM_EXERCISE_DEFAULT_LATERALITY: ExerciseLaterality = 'bilateral'
export const CUSTOM_EXERCISE_ID_PREFIX = 'custom_'
export const MAX_CUSTOM_SECONDARY_MUSCLES = 13

export interface CustomExerciseInput {
  name: string
  note?: string | null
  aliases?: readonly string[] | null
  category?: CustomExerciseCategory
  force?: string | null
  level: Exercise['level']
  mechanic: Exercise['mechanic']
  equipment?: string | null
  bodyweightLoadFraction?: number | null
  trackingMetric?: CustomExerciseTrackingMetric | null
  laterality?: ExerciseLaterality | null
  instructions?: readonly string[]
  primaryMuscleGroupId: number
  secondaryMuscleGroupIds?: readonly number[]
}

const LEVELS = new Set<Exercise['level']>(['beginner', 'intermediate', 'expert'])
const MECHANICS = new Set<NonNullable<Exercise['mechanic']>>(['compound', 'isolation'])

export function isCustomExerciseCategory(value: unknown): value is CustomExerciseCategory {
  return typeof value === 'string' && (CUSTOM_EXERCISE_CATEGORIES as readonly string[]).includes(value)
}

function cleanNullableText(value: string | null | undefined): string | null {
  return typeof value === 'string' ? value.trim() || null : null
}

function normalizeAliasKey(value: string): string {
  return value.trim().replace(/\s+/g, ' ').toLowerCase()
}

/** Normalize custom alternate names while preserving the user's first casing choice. */
export function normalizeCustomExerciseAliases(
  values: readonly string[] | null | undefined,
  canonicalName: string,
): string[] {
  const canonicalKey = normalizeAliasKey(canonicalName)
  const seen = new Set<string>()
  const aliases: string[] = []
  for (const value of values ?? []) {
    const alias = value.trim().replace(/\s+/g, ' ')
    const key = alias.toLowerCase()
    if (!alias || key === canonicalKey || seen.has(key)) continue
    seen.add(key)
    aliases.push(alias)
  }
  return aliases
}

function canonicalMuscles(input: CustomExerciseInput): ExerciseMuscle[] {
  if (!Number.isInteger(input.primaryMuscleGroupId) || !muscleGroupById(input.primaryMuscleGroupId)) {
    throw new Error('Choose a valid primary muscle group.')
  }
  const secondary = new Set<number>()
  for (const id of input.secondaryMuscleGroupIds ?? []) {
    if (!Number.isInteger(id) || !muscleGroupById(id) || id === input.primaryMuscleGroupId) continue
    secondary.add(id)
    if (secondary.size >= MAX_CUSTOM_SECONDARY_MUSCLES) break
  }
  return [
    { muscleGroupId: input.primaryMuscleGroupId, role: 'primary', weight: 1 },
    ...[...secondary]
      .sort((a, b) => a - b)
      .map((muscleGroupId) => ({ muscleGroupId, role: 'secondary' as const, weight: 0.5 })),
  ]
}

/** Build the normalized, generator-compatible content row for a user exercise. */
export function buildCustomExerciseRecord(input: CustomExerciseInput, id: string): Exercise {
  const name = input.name.trim()
  if (!name) throw new Error('Custom exercise name is required.')
  const cleanId = id.trim()
  if (!cleanId.startsWith(CUSTOM_EXERCISE_ID_PREFIX)) {
    throw new Error('Custom exercise ids must use the custom_ prefix.')
  }
  const category = input.category ?? CUSTOM_EXERCISE_CATEGORY
  if (!isCustomExerciseCategory(category)) throw new Error('Choose a valid custom exercise category.')
  if (!LEVELS.has(input.level)) throw new Error('Choose a valid exercise level.')
  if (input.mechanic != null && !MECHANICS.has(input.mechanic)) {
    throw new Error('Choose a valid exercise mechanic.')
  }
  if (
    input.trackingMetric != null &&
    !(CUSTOM_EXERCISE_TRACKING_METRICS as readonly string[]).includes(input.trackingMetric)
  ) {
    throw new Error('Choose a valid custom exercise tracking metric.')
  }
  if (category !== 'strength' && input.trackingMetric != null) {
    throw new Error('Tracking metric is only available for custom strength exercises.')
  }
  if (
    input.laterality != null &&
    !(CUSTOM_EXERCISE_LATERALITIES as readonly string[]).includes(input.laterality)
  ) {
    throw new Error('Choose a valid custom exercise laterality.')
  }
  if (category !== 'strength' && input.laterality != null) {
    throw new Error('Laterality is only available for custom strength exercises.')
  }
  const aliases = normalizeCustomExerciseAliases(input.aliases, name)
  const note = cleanNullableText(input.note)
  const bodyweightLoadFraction = normalizeBodyweightLoadFraction(input.bodyweightLoadFraction)

  return {
    id: cleanId,
    name,
    force: cleanNullableText(input.force),
    level: input.level,
    mechanic: input.mechanic,
    equipment: cleanNullableText(input.equipment),
    category,
    instructions: (input.instructions ?? [])
      .map((step) => step.trim())
      .filter((step) => step.length > 0),
    images: [],
    muscles: canonicalMuscles(input),
    ...(note ? { note } : {}),
    ...(aliases.length > 0 ? { aliases } : {}),
    ...(category === 'strength' && input.bodyweightLoadFraction !== undefined
      ? { bodyweightLoadFraction }
      : {}),
    ...(category === 'strength' && input.trackingMetric != null
      ? { trackingMetric: input.trackingMetric }
      : {}),
    ...(category === 'strength' && input.laterality != null
      ? { laterality: input.laterality }
      : {}),
    isCustom: true,
    source: 'user',
  }
}
