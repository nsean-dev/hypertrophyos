// @vitest-environment node

import 'fake-indexeddb/auto'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { db, WorkoutDB } from './db'
import { EXERCISES, hydrateCustomExercises } from './content'
import { duplicateProgram } from './operations'
import type { Program, ProgramCycleOverride, TemplateExercise, WorkoutTemplate } from '../types'

async function seedProgram() {
  const program: Program = {
    id: 'prog-duplication-snapshot',
    name: 'Before edit',
    notes: null,
    status: 'library',
    source: 'manual',
    revision: 0,
    cycleCount: 2,
    currentCycleIndex: 0,
    currentTemplateIndex: 0,
    workoutsPerWeek: 1,
    scheduleDays: [1],
    sessionDurationMin: 60,
    trainingSplit: 'full_body',
    goal: 'build_muscle',
    focusMuscleTargets: [],
    deprioritizedMuscleGroupIds: [],
    focusExerciseIds: [],
    gymProfileId: null,
    deloadMode: 'none',
    createdAt: 1,
    updatedAt: 1,
  }
  const template: WorkoutTemplate = {
    id: 'wt-duplication-snapshot',
    name: 'Before day',
    notes: null,
    source: 'manual',
    sourceWorkoutId: null,
    programId: program.id,
    programOrderIndex: 0,
    programRevision: 0,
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
  const override: ProgramCycleOverride = {
    id: 'pco-duplication-snapshot',
    programId: program.id,
    cycleIndex: 0,
    templateExerciseId: templateExercise.id,
    exerciseId: null,
    targetSets: 4,
    targetReps: 9,
    targetWeightKg: 45,
    setType: null,
    minReps: null,
    maxReps: null,
    progressionMode: null,
    tempoNotes: null,
    targetRir: null,
    targetDurationS: null,
    roundDurationsS: null,
    roundRestSeconds: null,
    restSeconds: 90,
    createdAt: 1,
    updatedAt: 1,
  }
  await db.programs.put(program)
  await db.workoutTemplates.put(template)
  await db.templateExercises.put(templateExercise)
  await db.programCycleOverrides.put(override)
  return { program, template, templateExercise, override }
}

describe('program duplication source snapshots', () => {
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

  it('duplicates one complete source revision before an atomic program edit', async () => {
    const seeded = await seedProgram()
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
        stores.includes('programs') &&
        stores.includes('workoutTemplates') &&
        stores.includes('templateExercises') &&
        stores.includes('programCycleOverrides')
      ) {
        const writer = backend.transaction(
          ['programs', 'workoutTemplates', 'templateExercises', 'programCycleOverrides'],
          'readwrite',
        )
        write = new Promise<void>((resolve, reject) => {
          writer.oncomplete = () => resolve()
          writer.onabort = () => reject(writer.error)
        })
        writer.objectStore('programs').put({ ...seeded.program, name: 'After edit' })
        writer.objectStore('workoutTemplates').put({ ...seeded.template, name: 'After day' })
        writer.objectStore('templateExercises').put({ ...seeded.templateExercise, targetReps: 17 })
        writer.objectStore('programCycleOverrides').put({ ...seeded.override, targetSets: 9 })
      }
      return read
    })

    const copyId = await duplicateProgram(seeded.program.id)

    expect(write).toBeDefined()
    await write
    transaction.mockRestore()

    const copiedProgram = await db.programs.get(copyId)
    const [copiedTemplate] = await db.workoutTemplates.where('programId').equals(copyId).toArray()
    const [copiedExercise] = await db.templateExercises.where('templateId').equals(copiedTemplate.id).toArray()
    const [copiedOverride] = await db.programCycleOverrides.where('programId').equals(copyId).toArray()
    expect(copiedProgram).toMatchObject({ name: 'Before edit Copy', status: 'library', source: 'manual' })
    expect(copiedTemplate).toMatchObject({ name: 'Before day', programOrderIndex: 0 })
    expect(copiedExercise).toMatchObject({ targetReps: 8, targetWeightKg: 40 })
    expect(copiedOverride).toMatchObject({ targetSets: 4, targetReps: 9 })
    expect(await db.programs.get(seeded.program.id)).toMatchObject({ name: 'After edit' })
    expect(await db.workoutTemplates.get(seeded.template.id)).toMatchObject({ name: 'After day' })
    expect(await db.templateExercises.get(seeded.templateExercise.id)).toMatchObject({ targetReps: 17 })
    expect(await db.programCycleOverrides.get(seeded.override.id)).toMatchObject({ targetSets: 9 })
  })
})
