// Bundled exercise content is normalized once from exercises.json at module load. The exported
// in-memory view also receives local custom rows after app startup hydration.
import rawExercises from '../data/exercises.json'
import { canonicalMuscleId } from '../lib/muscleMap'
import {
  FORCE_BACKFILL,
  INSTRUCTION_BACKFILL,
  MECHANIC_BACKFILL,
  SECONDARY_MUSCLE_BACKFILL,
} from './contentBackfill'
import { EQUIPMENT_BACKFILL } from './equipmentBackfill'
import { EXERCISE_ALIASES } from './exerciseAliases'
import type { Exercise, ExerciseMuscle } from '../types'

interface RawExercise {
  id: string
  name: string
  force: string | null
  level: string
  mechanic: string | null
  equipment: string | null
  category: string
  instructions?: string[]
  images?: string[]
  primaryMuscles?: string[]
  secondaryMuscles?: string[]
  isCustom?: boolean
  source?: string
}

function buildMuscles(raw: RawExercise): ExerciseMuscle[] {
  const byId = new Map<number, ExerciseMuscle>()
  const sourceSecondaryMuscles = raw.secondaryMuscles ?? []
  const add = (label: string, role: 'primary' | 'secondary', weight: number) => {
    const id = canonicalMuscleId(label)
    if (id == null) return
    const existing = byId.get(id)
    // Primary always wins over secondary if an exercise maps both to one group.
    if (!existing || weight > existing.weight) {
      byId.set(id, { muscleGroupId: id, role, weight })
    }
  }
  for (const m of raw.primaryMuscles ?? []) add(m, 'primary', 1.0)
  for (const m of sourceSecondaryMuscles) add(m, 'secondary', 0.5)
  if (sourceSecondaryMuscles.length === 0) {
    for (const m of SECONDARY_MUSCLE_BACKFILL[raw.id] ?? []) add(m, 'secondary', 0.5)
  }
  return [...byId.values()].sort((a, b) => b.weight - a.weight)
}

const LEVELS = new Set<Exercise['level']>(['beginner', 'intermediate', 'expert'])
const MECHANICS = new Set<NonNullable<Exercise['mechanic']>>(['compound', 'isolation'])

function normalize(raw: RawExercise): Exercise {
  // Validate enum-ish fields instead of blind `as` casts, so a renamed/new upstream
  // value degrades to a safe default rather than a phantom enum member.
  const level: Exercise['level'] = LEVELS.has(raw.level as Exercise['level'])
    ? (raw.level as Exercise['level'])
    : 'beginner'
  const mechanic: Exercise['mechanic'] =
    raw.mechanic != null && MECHANICS.has(raw.mechanic as NonNullable<Exercise['mechanic']>)
      ? (raw.mechanic as Exercise['mechanic'])
      : MECHANIC_BACKFILL[raw.id] ?? null
  const instructions =
    raw.instructions != null && raw.instructions.length > 0
      ? raw.instructions
      : INSTRUCTION_BACKFILL[raw.id] ?? []
  return {
    id: raw.id,
    name: raw.name,
    force: raw.force ?? FORCE_BACKFILL[raw.id] ?? null,
    level,
    mechanic,
    equipment: raw.equipment ?? EQUIPMENT_BACKFILL[raw.id] ?? null,
    category: raw.category,
    instructions,
    images: raw.images ?? [],
    muscles: buildMuscles(raw),
    isCustom: raw.isCustom ?? false,
    source: raw.source ?? 'free-exercise-db',
  }
}

const BUNDLED_EXERCISES: Exercise[] = (rawExercises as RawExercise[]).map(normalize)
const BUNDLED_IDS = new Set(BUNDLED_EXERCISES.map((exercise) => exercise.id))

/** Synchronous content view used by pure engines; custom rows are hydrated at app startup. */
export const EXERCISES: Exercise[] = [...BUNDLED_EXERCISES]

const BY_ID = new Map<string, Exercise>()
const BY_NAME = new Map<string, Exercise>()
const BY_NORM = new Map<string, Exercise>()
const BY_ALIAS = new Map<string, Exercise>()
const BY_ALIAS_NORM = new Map<string, Exercise>()
export const EQUIPMENT: string[] = []

/**
 * Normalize a name to a token multiset: lowercase, strip punctuation,
 * singularize trailing 's', sort tokens. Makes "Leg Extension" == "Leg Extensions"
 * and "Dumbbell Incline Bench Press" == "Incline Dumbbell Bench Press".
 */
export function normalizeExerciseName(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9 ]/g, ' ')
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => w.replace(/s$/, ''))
    .sort()
    .join(' ')
}

function rebuildIndexes(): void {
  BY_ID.clear()
  BY_NAME.clear()
  BY_NORM.clear()
  BY_ALIAS.clear()
  BY_ALIAS_NORM.clear()
  for (const e of EXERCISES) {
    BY_ID.set(e.id, e)
    BY_NAME.set(e.name.toLowerCase(), e)
    const k = normalizeExerciseName(e.name)
    if (!BY_NORM.has(k)) BY_NORM.set(k, e)
  }
  const curatedAliasKeys = new Set(Object.keys(EXERCISE_ALIASES).map((key) => key.toLowerCase()))
  for (const e of EXERCISES) {
    if (!e.isCustom) continue
    for (const alias of e.aliases ?? []) {
      const aliasKey = alias.toLowerCase()
      const normalizedAlias = normalizeExerciseName(alias)
      if (
        !aliasKey ||
        aliasKey === e.name.toLowerCase() ||
        curatedAliasKeys.has(aliasKey) ||
        BY_NAME.has(aliasKey) ||
        BY_ALIAS.has(aliasKey) ||
        BY_NORM.has(normalizedAlias) ||
        BY_ALIAS_NORM.has(normalizedAlias)
      ) continue
      BY_ALIAS.set(aliasKey, e)
      BY_ALIAS_NORM.set(normalizedAlias, e)
    }
  }
  const equipment = [...new Set(EXERCISES.map((e) => e.equipment).filter(Boolean) as string[])].sort()
  EQUIPMENT.splice(0, EQUIPMENT.length, ...equipment)
}

rebuildIndexes()

/** Replace the hydrated local custom rows while preserving the bundled dataset. */
export function hydrateCustomExercises(customExercises: Exercise[]): void {
  const safeCustom = customExercises.filter(
    (exercise) => exercise.isCustom && exercise.source === 'user' && !BUNDLED_IDS.has(exercise.id),
  )
  EXERCISES.splice(0, EXERCISES.length, ...BUNDLED_EXERCISES, ...safeCustom)
  rebuildIndexes()
}

/** Add or replace one local custom row after a successful write. */
export function upsertCustomExercise(exercise: Exercise): void {
  if (!exercise.isCustom || exercise.source !== 'user' || BUNDLED_IDS.has(exercise.id)) return
  const index = EXERCISES.findIndex((item) => item.id === exercise.id)
  if (index >= 0) EXERCISES[index] = exercise
  else EXERCISES.push(exercise)
  rebuildIndexes()
}

/** Remove one local custom row after a successful delete. */
export function removeCustomExercise(id: string): void {
  const index = EXERCISES.findIndex((exercise) => exercise.isCustom && exercise.id === id)
  if (index < 0) return
  EXERCISES.splice(index, 1)
  rebuildIndexes()
}

export function getExercise(id: string): Exercise | undefined {
  return BY_ID.get(id)
}

/**
 * Match an exercise to a (possibly foreign) name, used by CSV import. Tries, in
 * order: exact name → curated alias map → custom alias → normalized canonical name
 * → normalized custom alias. Returns undefined if none match, so the caller can
 * report it honestly.
 */
export function findExerciseByName(name: string): Exercise | undefined {
  const key = name.trim().toLowerCase()
  const exact = BY_NAME.get(key)
  if (exact) return exact
  // Own-key check: a CSV name like "__proto__"/"constructor" must not resolve to
  // an inherited prototype value and short-circuit the normalized-token fallback.
  if (Object.prototype.hasOwnProperty.call(EXERCISE_ALIASES, key)) {
    const alias = BY_ID.get(EXERCISE_ALIASES[key])
    if (alias) return alias
  }
  const customAlias = BY_ALIAS.get(key)
  if (customAlias) return customAlias
  const normalized = normalizeExerciseName(name)
  return BY_NORM.get(normalized) ?? BY_ALIAS_NORM.get(normalized)
}

/** Match against bundled content only, independent of the current local custom library. */
export function findBundledExerciseByName(name: string): Exercise | undefined {
  const key = name.trim().toLowerCase()
  const exact = BUNDLED_EXERCISES.find((exercise) => exercise.name.toLowerCase() === key)
  if (exact) return exact
  if (Object.prototype.hasOwnProperty.call(EXERCISE_ALIASES, key)) {
    const alias = BUNDLED_IDS.has(EXERCISE_ALIASES[key])
      ? BUNDLED_EXERCISES.find((exercise) => exercise.id === EXERCISE_ALIASES[key])
      : undefined
    if (alias) return alias
  }
  const normalized = normalizeExerciseName(name)
  return BUNDLED_EXERCISES.find((exercise) => normalizeExerciseName(exercise.name) === normalized)
}

const BUNDLED_IMAGE_PREFIX = '/exercise-images/'

function encodeImagePathSegment(segment: string): string {
  const encoded = encodeURIComponent(segment)
  // encodeURIComponent intentionally leaves periods readable, but literal dot
  // segments would still be interpreted as URL traversal by a browser/server.
  return segment === '.' || segment === '..' ? encoded.replaceAll('.', '%2E') : encoded
}

/** Same-origin URL for a bundled dataset image path. */
export function imageUrl(path: string): string {
  // Encode each path segment so a stray space / ? / # / .. in a (possibly custom)
  // exercise image path can't break out of the URL; slashes stay as separators.
  const safe = path.split('/').map(encodeImagePathSegment).join('/')
  return `${BUNDLED_IMAGE_PREFIX}${safe}`
}
