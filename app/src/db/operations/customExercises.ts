import {
db,
newId
} from '../db'
import {
findExerciseByName,normalizeExerciseName,removeCustomExercise as removeCustomExerciseContent,
upsertCustomExercise
} from '../content'
import { customExerciseHasReferences } from '../../lib/customExerciseReferences'
import {
buildCustomExerciseRecord,type CustomExerciseInput
} from '../../lib/customExercise'
import type {
Exercise
} from '../../types'
import { exerciseFeedbackId } from './exerciseFeedback'

// ---- Custom exercise library ---------------------------------------------

export async function listCustomExercises(): Promise<Exercise[]> {
  return db.customExercises.orderBy('name').toArray()
}

/** Reject canonical names and aliases that would resolve to another exercise. */
export function assertCustomExerciseNamesAvailable(exercise: Exercise, existingId?: string): void {
  for (const name of [exercise.name, ...(exercise.aliases ?? [])]) {
    const match = findExerciseByName(name)
    if (!match || match.id === existingId) continue
    if (name === exercise.name) throw new Error('An exercise with this name already exists.')
    throw new Error(`Alternate name "${name}" already matches another exercise.`)
  }
}

/** Include persisted custom rows so validation remains correct before another tab hydrates its cache. */
export function assertPersistedCustomExerciseNamesAvailable(
  exercise: Exercise,
  existingId: string | undefined,
  persistedExercises: readonly Exercise[],
): void {
  assertCustomExerciseNamesAvailable(exercise, existingId)

  const occupied = new Map<string, Exercise>()
  const addKeys = (name: string, owner: Exercise) => {
    const exact = name.trim().toLowerCase()
    if (exact) occupied.set(exact, owner)
    const normalized = normalizeExerciseName(name)
    if (normalized) occupied.set(normalized, owner)
  }
  for (const persisted of persistedExercises) {
    if (persisted.id === existingId) continue
    addKeys(persisted.name, persisted)
    for (const alias of persisted.aliases ?? []) addKeys(alias, persisted)
  }

  for (const name of [exercise.name, ...(exercise.aliases ?? [])]) {
    const exact = name.trim().toLowerCase()
    const normalized = normalizeExerciseName(name)
    if (!occupied.has(exact) && (!normalized || !occupied.has(normalized))) continue
    if (name === exercise.name) throw new Error('An exercise with this name already exists.')
    throw new Error(`Alternate name "${name}" already matches another exercise.`)
  }
}

/** Validate a portable pack against persisted rows and against every earlier row in the same pack. */
export function assertPersistedCustomExerciseBatchNamesAvailable(
  exercises: readonly Exercise[],
  persistedExercises: readonly Exercise[],
): void {
  const seen = [...persistedExercises]
  for (const exercise of exercises) {
    assertPersistedCustomExerciseNamesAvailable(exercise, undefined, seen)
    seen.push(exercise)
  }
}

export async function createCustomExercise(input: CustomExerciseInput): Promise<string> {
  const id = newId('custom')
  const exercise = buildCustomExerciseRecord(input, id)
  await db.transaction('rw', db.customExercises, async () => {
    const persistedExercises = await db.customExercises.toArray()
    assertPersistedCustomExerciseNamesAvailable(exercise, undefined, persistedExercises)
    await db.customExercises.add(exercise)
  })
  upsertCustomExercise(exercise)
  return id
}

export async function updateCustomExercise(id: string, input: CustomExerciseInput): Promise<void> {
  const exercise = buildCustomExerciseRecord(input, id)
  await db.transaction('rw', db.customExercises, async () => {
    const existing = await db.customExercises.get(id)
    if (!existing) throw new Error('Custom exercise not found.')
    const persistedExercises = await db.customExercises.toArray()
    assertPersistedCustomExerciseNamesAvailable(exercise, id, persistedExercises)
    await db.customExercises.put(exercise)
  })
  upsertCustomExercise(exercise)
}

export async function deleteCustomExercise(id: string): Promise<void> {
  await db.transaction(
    'rw',
    [
      db.customExercises,
      db.exerciseFeedback,
      db.workoutExercises,
      db.templateExercises,
      db.programCycleOverrides,
      db.planConfig,
      db.gymProfiles,
      db.programs,
    ],
    async () => {
      const existing = await db.customExercises.get(id)
      if (!existing) throw new Error('Custom exercise not found.')
      const [workoutUseCount, templateExercises, programCycleOverrides, planConfig, gymProfiles, programs] = await Promise.all([
        db.workoutExercises.where('exerciseId').equals(id).count(),
        db.templateExercises.toArray(),
        db.programCycleOverrides.toArray(),
        db.planConfig.get('singleton'),
        db.gymProfiles.toArray(),
        db.programs.toArray(),
      ])
      if (customExerciseHasReferences(id, {
        workoutUseCount,
        templateExercises,
        programCycleOverrides,
        planConfig,
        gymProfiles,
        programs,
      })) {
        throw new Error('This custom exercise is still referenced by a workout, program, plan setting, or machine station and cannot be deleted.')
      }
      await db.customExercises.delete(id)
      await db.exerciseFeedback.delete(exerciseFeedbackId(id))
    },
  )
  removeCustomExerciseContent(id)
}
