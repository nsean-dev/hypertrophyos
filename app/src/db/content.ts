// Read-only exercise content, normalized once from exercises.json at module load.
// Static library data lives in memory (873 rows); only user data goes to IndexedDB.
import rawExercises from '../data/exercises.json'
import { canonicalMuscleId } from '../lib/muscleMap'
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
  for (const m of raw.secondaryMuscles ?? []) add(m, 'secondary', 0.5)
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
      : null
  return {
    id: raw.id,
    name: raw.name,
    force: raw.force ?? null,
    level,
    mechanic,
    equipment: raw.equipment ?? EQUIPMENT_BACKFILL[raw.id] ?? null,
    category: raw.category,
    instructions: raw.instructions ?? [],
    images: raw.images ?? [],
    muscles: buildMuscles(raw),
    isCustom: raw.isCustom ?? false,
    source: raw.source ?? 'free-exercise-db',
  }
}

export const EXERCISES: Exercise[] = (rawExercises as RawExercise[]).map(normalize)

const BY_ID = new Map(EXERCISES.map((e) => [e.id, e]))
const BY_NAME = new Map(EXERCISES.map((e) => [e.name.toLowerCase(), e]))

/**
 * Normalize a name to a token multiset: lowercase, strip punctuation,
 * singularize trailing 's', sort tokens. Makes "Leg Extension" == "Leg Extensions"
 * and "Dumbbell Incline Bench Press" == "Incline Dumbbell Bench Press".
 */
function normalizeName(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9 ]/g, ' ')
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => w.replace(/s$/, ''))
    .sort()
    .join(' ')
}

const BY_NORM = new Map<string, Exercise>()
for (const e of EXERCISES) {
  const k = normalizeName(e.name)
  if (!BY_NORM.has(k)) BY_NORM.set(k, e)
}

export function getExercise(id: string): Exercise | undefined {
  return BY_ID.get(id)
}

/**
 * Match an exercise to a (possibly foreign) name, used by CSV import. Tries, in
 * order: exact name → curated alias map → normalized token-set. Returns undefined
 * if none match, so the caller can report it honestly.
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
  return BY_NORM.get(normalizeName(name))
}

/** Distinct equipment labels present in the dataset, sorted. */
export const EQUIPMENT: string[] = [...new Set(EXERCISES.map((e) => e.equipment).filter(Boolean) as string[])].sort()

// Pinned to an immutable commit SHA (not @main) so upstream/compromised content
// can't silently change for users, and image URLs stay reproducible. Bump
// deliberately when intentionally adopting newer dataset images.
const IMAGE_REF = 'b0eed061e1c832b3ed815fbaa4b45b3cdc14df49'

/** jsDelivr CDN URL for a dataset image path (pinned ref). */
export function imageUrl(path: string): string {
  // Encode each path segment so a stray space / ? / # / .. in a (possibly custom)
  // exercise image path can't break out of the URL; slashes stay as separators.
  const safe = path.split('/').map(encodeURIComponent).join('/')
  return `https://cdn.jsdelivr.net/gh/yuhonas/free-exercise-db@${IMAGE_REF}/exercises/${safe}`
}
