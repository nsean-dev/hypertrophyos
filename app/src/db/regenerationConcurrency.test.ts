// @vitest-environment node

import 'fake-indexeddb/auto'
import Dexie from 'dexie'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { db, DEFAULT_PLAN, DEFAULT_SETTINGS, WorkoutDB } from './db'
import { EXERCISES, hydrateCustomExercises } from './content'
import {
  addProgramDay,
  addProgramTemplateExercise,
  createProgramFromScratch,
  createWorkoutFromProgramNextDay,
  deleteProgram,
  deleteProgramDay,
  exportHypertrophyOSBackup,
  logGroupedSet,
  parseHypertrophyOSBackupJson,
  regenerateGeneratedProgram,
  renameProgram,
  renameProgramDay,
  setActiveProgram,
  updateProgramTemplateExercisePrescription,
} from './operations'

async function seedProgram() {
  await db.planConfig.put(DEFAULT_PLAN)
  await db.settings.put(DEFAULT_SETTINGS)
  const programId = await createProgramFromScratch({
    ...DEFAULT_PLAN, name: 'Regeneration fixture', workoutsPerWeek: 1, cycleCount: 4,
  })
  const dayId = await addProgramDay(programId, 'Original day')
  const slotId = await addProgramTemplateExercise(programId, dayId,
    EXERCISES.find((row) => row.category === 'strength')!.id)
  await db.programs.update(programId, { source: 'generated' })
  await setActiveProgram(programId)
  return { programId, dayId, slotId }
}

async function allRows() {
  return Promise.all(db.tables.map((table) => table.toArray()))
}

/** Run another committed operation after source reads, while generator context is loading. */
function duringGeneration(edit: () => Promise<void>) {
  const read = db.exerciseFeedback.toArray.bind(db.exerciseFeedback)
  return vi.spyOn(db.exerciseFeedback, 'toArray').mockImplementationOnce(() => {
    expect(Dexie.currentTransaction).toBeNull()
    return Dexie.Promise.resolve(edit()).then(() => read())
  })
}

describe('regeneration optimistic concurrency with real Dexie', () => {
  let peer: WorkoutDB | undefined
  beforeEach(async () => {
    await db.delete()
    await db.open()
    // Distinct operations must remain safe even when their wall-clock timestamps collide.
    vi.spyOn(Date, 'now').mockReturnValue(1_700_000_000_000)
  })
  afterEach(async () => {
    vi.restoreAllMocks()
    peer?.close()
    peer = undefined
    await db.delete()
    hydrateCustomExercises([])
  })

  it.each(['metadata', 'prescription', 'existing overlay', 'regeneration', 'day name',
    'new day', 'deleted day', 'warm-up order', 'first overlay', 'first workout', 'status', 'pointer'] as const)(
    'rejects stale generation after a same-timestamp %s save without changing the winner', async (kind) => {
      const { programId, dayId, slotId } = await seedProgram()
      if (kind === 'deleted day') await addProgramDay(programId, 'Surviving day')
      if (kind === 'existing overlay') {
        await updateProgramTemplateExercisePrescription(programId, slotId, { targetReps: 11 }, 'current_cycle')
      }
      if (kind === 'warm-up order') {
        await db.templateExercises.update(slotId, { warmupSets: [{ reps: 5, weightKg: 20 }, { reps: 3, weightKg: 30 }] })
      }
      let winner: Awaited<ReturnType<typeof allRows>> | undefined
      duringGeneration(async () => {
        if (kind === 'metadata') await renameProgram(programId, 'Concurrent name')
        if (kind === 'prescription') {
          await updateProgramTemplateExercisePrescription(programId, slotId, { targetReps: 17 })
        }
        if (kind === 'existing overlay') {
          await updateProgramTemplateExercisePrescription(programId, slotId, { targetReps: 17 }, 'current_cycle')
        }
        if (kind === 'regeneration') await regenerateGeneratedProgram(programId)
        if (kind === 'day name') await renameProgramDay(programId, dayId, 'Concurrent day')
        if (kind === 'new day') await addProgramDay(programId, 'Concurrent day')
        if (kind === 'deleted day') await deleteProgramDay(programId, dayId)
        if (kind === 'warm-up order') {
          await db.templateExercises.update(slotId, { warmupSets: [{ reps: 3, weightKg: 30 }, { reps: 5, weightKg: 20 }] })
        }
        if (kind === 'first overlay') {
          await updateProgramTemplateExercisePrescription(programId, slotId, { targetReps: 17 }, 'current_cycle')
        }
        if (kind === 'first workout') await createWorkoutFromProgramNextDay(programId)
        if (kind === 'status') await db.programs.update(programId, { status: 'archived' })
        if (kind === 'pointer') await db.programs.update(programId, { currentCycleIndex: 1 })
        winner = await allRows()
      })

      await expect(regenerateGeneratedProgram(programId)).rejects.toThrow(
        'Program changed while it was being regenerated. Reload and try again.',
      )
      expect(winner).toBeDefined()
      expect(await allRows()).toEqual(winner)
    },
  )

  it('locks all source tables for the initial snapshot against a second connection', async () => {
    const { programId, slotId } = await seedProgram()
    const slot = (await db.templateExercises.get(slotId))!
    peer = new WorkoutDB(db.name)
    await peer.open()
    const backend = peer.backendDB()
    const original = db.core.transaction.bind(db.core)
    let write: Promise<void> | undefined
    const scopes: string[][] = []
    vi.spyOn(db.core, 'transaction').mockImplementation((stores, mode, options) => {
      const read = original(stores, mode, options)
      if (mode === 'readonly' && stores.includes('programs')) {
        scopes.push([...stores].sort())
        if (!write) {
          const writer = backend.transaction(['templateExercises'], 'readwrite')
          write = new Promise<void>((resolve, reject) => {
            writer.oncomplete = () => resolve()
            writer.onabort = () => reject(writer.error)
          })
          writer.objectStore('templateExercises').put({ ...slot, targetReps: 17 })
        }
      }
      return read
    })

    await expect(regenerateGeneratedProgram(programId)).rejects.toThrow(/Program changed/)
    await write
    expect(scopes[0]).toEqual([
      'programCycleOverrides', 'programs', 'templateExercises', 'workoutTemplates', 'workouts',
    ])
    expect(await db.templateExercises.get(slotId)).toEqual({ ...slot, targetReps: 17 })
    expect(await db.workoutTemplates.count()).toBe(1)
  })

  it('accepts equivalent records with reordered keys including nested warm-up fields', async () => {
    const { programId, slotId } = await seedProgram()
    await db.templateExercises.update(slotId, { warmupSets: [{ reps: 5, weightKg: 20 }] })
    duringGeneration(async () => {
      const program = (await db.programs.get(programId))!
      const slot = (await db.templateExercises.get(slotId))!
      await db.programs.put(Object.fromEntries(Object.entries(program).reverse()) as typeof program)
      await db.templateExercises.put({ ...slot, warmupSets: [{ weightKg: 20, reps: 5 }] })
    })
    await regenerateGeneratedProgram(programId)
    expect(await db.programs.get(programId)).toMatchObject({ revision: 0 })
    expect(await db.templateExercises.get(slotId)).toBeUndefined()
  })

  it('does not reject unrelated program or historical source edits', async () => {
    const { programId, dayId, slotId } = await seedProgram()
    const day = (await db.workoutTemplates.get(dayId))!
    const slot = (await db.templateExercises.get(slotId))!
    await db.programs.update(programId, { revision: 1 })
    await db.workoutTemplates.add({ ...day, id: 'current-day', programRevision: 1 })
    await db.templateExercises.add({ ...slot, id: 'current-slot', templateId: 'current-day' })
    const other = await createProgramFromScratch({ ...DEFAULT_PLAN, name: 'Unrelated', cycleCount: 4 })
    duringGeneration(async () => {
      await renameProgram(other, 'Unrelated edit')
      await db.templateExercises.update(slotId, { targetReps: 17 })
    })
    await regenerateGeneratedProgram(programId)
    expect(await db.programs.get(other)).toMatchObject({ name: 'Unrelated edit' })
    expect(await db.templateExercises.get(slotId)).toMatchObject({ targetReps: 17 })
    expect(await db.workoutTemplates.get(dayId)).toEqual(day)
    expect(await db.programs.get(programId)).toMatchObject({ revision: 1 })
  })

  it('retains existing history and overlays while allowing later history-only edits', async () => {
    const { programId, dayId, slotId } = await seedProgram()
    const workoutId = await createWorkoutFromProgramNextDay(programId)
    const [workoutSlot] = await db.workoutExercises.where({ workoutId }).toArray()
    await logGroupedSet(workoutSlot.id, { setType: 'drop', reps: 8, weightKg: 40 }, [{ reps: 6, weightKg: 30 }])
    const logged = await Promise.all([db.workoutExercises.toArray(), db.exerciseSets.toArray(), db.exerciseSetSegments.toArray()])
    await updateProgramTemplateExercisePrescription(programId, slotId, { targetReps: 17 }, 'current_cycle')
    const before = await Promise.all([db.workoutTemplates.toArray(), db.templateExercises.toArray(),
      db.programCycleOverrides.toArray()])
    duringGeneration(async () => { await db.workouts.update(workoutId, { name: 'Corrected history title' }) })
    await regenerateGeneratedProgram(programId)
    expect(await db.workouts.get(workoutId)).toMatchObject({ name: 'Corrected history title', programTemplateId: dayId })
    expect(await db.workoutTemplates.get(dayId)).toEqual(before[0][0])
    expect(await db.templateExercises.get(slotId)).toEqual(before[1][0])
    expect(await db.programCycleOverrides.toArray()).toEqual(before[2])
    expect(await Promise.all([db.workoutExercises.toArray(), db.exerciseSets.toArray(), db.exerciseSetSegments.toArray()])).toEqual(logged)
    expect(await db.programs.get(programId)).toMatchObject({ revision: 1, currentCycleIndex: 0, currentTemplateIndex: 0 })
    parseHypertrophyOSBackupJson(await exportHypertrophyOSBackup())
  })

  it('rolls back source deletion when replacement insertion fails', async () => {
    const { programId } = await seedProgram()
    const before = await allRows()
    vi.spyOn(db.templateExercises, 'bulkPut').mockRejectedValueOnce(new Error('Storage failure'))
    await expect(regenerateGeneratedProgram(programId)).rejects.toThrow('Storage failure')
    expect(await allRows()).toEqual(before)
  })

  it('leaves a concurrently deleted program deleted', async () => {
    const { programId } = await seedProgram()
    let winner: Awaited<ReturnType<typeof allRows>> | undefined
    duringGeneration(async () => {
      await deleteProgram(programId)
      winner = await allRows()
    })
    await expect(regenerateGeneratedProgram(programId)).rejects.toThrow('Program not found.')
    expect(await allRows()).toEqual(winner)
  })

  it('does not load generator context or mutate source when snapshot capture fails', async () => {
    const { programId } = await seedProgram()
    const before = await allRows()
    const context = vi.spyOn(db.exerciseFeedback, 'toArray')
    vi.spyOn(db.templateExercises, 'toArray').mockRejectedValueOnce(new Error('Read failure'))
    await expect(regenerateGeneratedProgram(programId)).rejects.toThrow('Read failure')
    expect(context).not.toHaveBeenCalled()
    expect(await allRows()).toEqual(before)
  })
})
