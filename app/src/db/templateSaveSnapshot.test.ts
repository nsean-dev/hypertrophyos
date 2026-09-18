// @vitest-environment node

import 'fake-indexeddb/auto'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { db, WorkoutDB } from './db'
import { EXERCISES, hydrateCustomExercises } from './content'
import { saveWorkoutAsTemplate } from './operations'
import type { Workout, WorkoutExercise } from '../types'

async function seedWorkout() {
  const exercise = EXERCISES.find((candidate) => candidate.category === 'strength')!
  const workout: Workout = {
    id: 'w-template-snapshot',
    name: 'Before edit',
    status: 'completed',
    source: 'manual',
    startedAt: 1,
    completedAt: 2,
    programId: null,
    programTemplateId: null,
    programCycleIndex: null,
  }
  const workoutExercise: WorkoutExercise = {
    id: 'we-template-snapshot',
    workoutId: workout.id,
    exerciseId: exercise.id,
    orderIndex: 0,
    isFocus: false,
    supersetGroup: null,
    targetSets: 3,
    targetReps: 8,
    targetWeightKg: 40,
    restSeconds: 90,
    progressionAction: null,
    progressionReasons: [],
  }
  await db.workouts.put(workout)
  await db.workoutExercises.put(workoutExercise)
  return { workout, workoutExercise }
}

describe('saved-workout template save snapshots', () => {
  let peer: WorkoutDB | undefined

  beforeEach(async () => {
    await db.delete()
    await db.open()
  })

  afterEach(async () => {
    vi.restoreAllMocks()
    peer?.close()
    peer = undefined
    await db.delete()
    hydrateCustomExercises([])
  })

  it('keeps template metadata and prescriptions wholly before an atomic source edit', async () => {
    const seeded = await seedWorkout()
    peer = new WorkoutDB(db.name)
    await peer.open()
    const backend = peer.backendDB()
    const original = db.core.transaction.bind(db.core)
    let write: Promise<void> | undefined
    const transaction = vi.spyOn(db.core, 'transaction').mockImplementation((stores, mode, options) => {
      const read = original(stores, mode, options)
      if (
        write == null &&
        mode === 'readonly' &&
        stores.includes('workouts') &&
        stores.includes('workoutExercises')
      ) {
        const writer = backend.transaction(['workouts', 'workoutExercises'], 'readwrite')
        write = new Promise<void>((resolve, reject) => {
          writer.oncomplete = () => resolve()
          writer.onabort = () => reject(writer.error)
        })
        writer.objectStore('workouts').put({ ...seeded.workout, name: 'After edit' })
        writer.objectStore('workoutExercises').put({ ...seeded.workoutExercise, targetReps: 17 })
      }
      return read
    })

    const templateId = await saveWorkoutAsTemplate(seeded.workout.id)

    expect(write).toBeDefined()
    await write
    transaction.mockRestore()

    const template = await db.workoutTemplates.get(templateId)
    const [templateExercise] = await db.templateExercises.where({ templateId }).toArray()
    expect(template).toMatchObject({
      name: 'Before edit',
      source: 'from_workout',
      sourceWorkoutId: seeded.workout.id,
    })
    expect(templateExercise).toMatchObject({ targetReps: 8, targetWeightKg: 40 })
    expect(await db.workouts.get(seeded.workout.id)).toMatchObject({ name: 'After edit' })
    expect(await db.workoutExercises.get(seeded.workoutExercise.id)).toMatchObject({ targetReps: 17 })
  })
})
