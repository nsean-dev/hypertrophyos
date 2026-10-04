// @vitest-environment node

import 'fake-indexeddb/auto'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { db, WorkoutDB } from './db'
import { EXERCISES, hydrateCustomExercises } from './content'
import { duplicateTemplate } from './operations'
import type { TemplateExercise, WorkoutTemplate } from '../types'

async function seedTemplate() {
  const template: WorkoutTemplate = {
    id: 'wt-duplication-snapshot',
    name: 'Before edit',
    notes: null,
    source: 'from_workout',
    sourceWorkoutId: 'w-source',
    programId: null,
    programOrderIndex: null,
    programRevision: null,
    isRestDay: false,
    createdAt: 1,
    updatedAt: 1,
  }
  const templateExercise: TemplateExercise = {
    id: 'te-duplication-snapshot',
    templateId: template.id,
    exerciseId: EXERCISES[0].id,
    orderIndex: 0,
    isFocus: false,
    supersetGroup: null,
    targetSets: 3,
    targetReps: 8,
    targetWeightKg: 40,
    restSeconds: 90,
  }
  await db.workoutTemplates.put(template)
  await db.templateExercises.put(templateExercise)
  return { template, templateExercise }
}

describe('saved-workout template duplication snapshots', () => {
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

  it('copies one complete source version before an atomic saved-workout edit', async () => {
    const seeded = await seedTemplate()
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
        stores.includes('workoutTemplates') &&
        stores.includes('templateExercises')
      ) {
        const writer = backend.transaction(['workoutTemplates', 'templateExercises'], 'readwrite')
        write = new Promise<void>((resolve, reject) => {
          writer.oncomplete = () => resolve()
          writer.onabort = () => reject(writer.error)
        })
        writer.objectStore('workoutTemplates').put({ ...seeded.template, name: 'After edit' })
        writer.objectStore('templateExercises').put({ ...seeded.templateExercise, targetReps: 17 })
      }
      return read
    })

    const copyId = await duplicateTemplate(seeded.template.id)

    expect(write).toBeDefined()
    await write
    transaction.mockRestore()

    const copy = await db.workoutTemplates.get(copyId)
    const [copyExercise] = await db.templateExercises.where({ templateId: copyId }).toArray()
    expect(copy).toMatchObject({
      name: 'Before edit Copy',
      source: 'manual',
      sourceWorkoutId: null,
      programId: null,
    })
    expect(copyExercise).toMatchObject({ targetReps: 8, targetWeightKg: 40 })
    expect(await db.workoutTemplates.get(seeded.template.id)).toMatchObject({ name: 'After edit' })
    expect(await db.templateExercises.get(seeded.templateExercise.id)).toMatchObject({ targetReps: 17 })
  })
})
