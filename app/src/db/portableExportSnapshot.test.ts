// @vitest-environment node

import 'fake-indexeddb/auto'
import Dexie from 'dexie'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { db, DEFAULT_PLAN, WorkoutDB } from './db'
import { EXERCISES, getExercise, hydrateCustomExercises } from './content'
import { buildCustomExerciseRecord } from '../lib/customExercise'
import {
  addProgramDay,
  addProgramTemplateExercise,
  createProgramFromScratch,
  buildProgramCycleOverrideRecord,
  exportProgramJson,
  exportWorkoutTemplateJson,
  importProgramJson,
  importWorkoutTemplateJson,
  parseProgramExportJson,
  parseWorkoutTemplateExportJson,
} from './operations'

async function seedCustomPack() {
  const definitions = ['base', 'focus', 'cycle', 'unrelated'].map((suffix) => buildCustomExerciseRecord({
    name: `Snapshot ${suffix} personal lift`, level: 'intermediate', mechanic: 'compound', primaryMuscleGroupId: 2,
  }, `custom_snapshot_${suffix}`))
  await db.customExercises.bulkAdd(definitions)
  // Do not hydrate: definitions must come from persisted source, not the tab's content cache.
  const programId = await createProgramFromScratch({ ...DEFAULT_PLAN, name: 'Custom pack', cycleCount: 4,
    focusExerciseIds: [definitions[1].id] })
  const dayId = await addProgramDay(programId, 'Custom day')
  const slotId = await addProgramTemplateExercise(programId, dayId, EXERCISES.find((row) => row.category === 'strength')!.id)
  await db.templateExercises.update(slotId, { exerciseId: definitions[0].id, targetWeightKg: 40,
    warmupSets: [{ reps: 5, weightKg: 20 }], targetReps: 8, setType: 'drop' })
  const slot = (await db.templateExercises.get(slotId))!
  const overlay = buildProgramCycleOverrideRecord(programId, 1, slotId, { ...slot, exerciseId: definitions[2].id, setType: 'myo' },
    { baseExerciseId: definitions[0].id })
  await db.programCycleOverrides.add(overlay)
  const saved = { ...(await db.workoutTemplates.get(dayId))!, id: 'custom-saved', programId: null,
    programOrderIndex: null, programRevision: null }
  const savedSlot = { ...slot, id: 'custom-saved-slot', templateId: saved.id }
  await db.workoutTemplates.add(saved)
  await db.templateExercises.add(savedSlot)
  return { programId, dayId, slot, saved, savedSlot, overlay, definitions }
}

describe('portable export snapshots with real Dexie transactions', () => {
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

  it.each(['program', 'template'] as const)('keeps a %s export wholly before an atomic concurrent edit', async (kind) => {
    const programId = await createProgramFromScratch({ ...DEFAULT_PLAN, name: 'Snapshot program', cycleCount: 4 })
    const firstDay = await addProgramDay(programId, 'First day')
    const secondDay = await addProgramDay(programId, 'Second day')
    const exercise = EXERCISES.find((row) => row.category === 'strength')!
    const firstSlot = await addProgramTemplateExercise(programId, firstDay, exercise.id)
    await addProgramTemplateExercise(programId, secondDay, exercise.id)
    const saved = { ...(await db.workoutTemplates.get(firstDay))!, id: 'saved', programId: null,
      programOrderIndex: null, programRevision: null, name: 'Before edit' }
    const savedSlot = { ...(await db.templateExercises.get(firstSlot))!, id: 'saved-slot', templateId: saved.id }
    await db.workoutTemplates.add(saved)
    await db.templateExercises.add(savedSlot)
    const readExport = () => kind === 'program' ? exportProgramJson(programId) : exportWorkoutTemplateJson(saved.id)
    const exportFile = readExport
    const parse = (text: string) => kind === 'program' ? parseProgramExportJson(text).data : parseWorkoutTemplateExportJson(text).data
    const before = parse(await exportFile())
    peer = new WorkoutDB(db.name)
    await peer.open()
    const backend = peer.backendDB()
    const original = db.core.transaction.bind(db.core)
    let write: Promise<void> | undefined
    const triggerStore = kind === 'program' ? 'programs' : 'workoutTemplates'
    const transaction = vi.spyOn(db.core, 'transaction').mockImplementation((stores, mode, options) => {
      const read = original(stores, mode, options)
      if (!write && mode === 'readonly' && stores.includes(triggerStore)) {
        const writer = backend.transaction(['programs', 'workoutTemplates', 'templateExercises'], 'readwrite')
        write = new Promise<void>((resolve, reject) => {
          writer.oncomplete = () => resolve()
          writer.onabort = () => reject(writer.error)
        })
        if (kind === 'program') {
          // Both states are valid: the writer removes an unused day and its only slot atomically.
          writer.objectStore('workoutTemplates').delete(secondDay)
          const slots = writer.objectStore('templateExercises').index('templateId').openCursor(secondDay)
          slots.onsuccess = () => {
            if (slots.result) {
              slots.result.delete()
              slots.result.continue()
            }
          }
          const request = writer.objectStore('programs').get(programId)
          request.onsuccess = () => writer.objectStore('programs').put({ ...request.result, name: 'After edit' })
        } else {
          writer.objectStore('workoutTemplates').put({ ...saved, name: 'After edit' })
          writer.objectStore('templateExercises').put({ ...savedSlot, targetReps: 17 })
        }
      }
      return read
    })

    const exported = await exportFile()
    expect(write).toBeDefined()
    await write
    transaction.mockRestore()
    expect(parse(exported)).toEqual(before)
    expect(parse(await exportFile())).not.toEqual(before)
  })

  it.each(['program', 'template'] as const)('captures referenced custom definitions in the same %s snapshot', async (kind) => {
    const seeded = await seedCustomPack()
    const read = () => kind === 'program' ? exportProgramJson(seeded.programId) : exportWorkoutTemplateJson(seeded.saved.id)
    const exportFile = read
    const before = JSON.parse(await exportFile()).data
    peer = new WorkoutDB(db.name)
    await peer.open()
    const backend = peer.backendDB()
    const original = db.core.transaction.bind(db.core)
    let write: Promise<void> | undefined
    const hook = vi.spyOn(db.core, 'transaction').mockImplementation((stores, mode, options) => {
      const transaction = original(stores, mode, options)
      // Queue an atomic prescription/definition change after the reader's slot boundary.
      if (!write && mode === 'readonly' && stores.includes('templateExercises')) {
        const writer = backend.transaction(['templateExercises', 'programCycleOverrides', 'customExercises'], 'readwrite')
        write = new Promise<void>((resolve, reject) => {
          writer.oncomplete = () => resolve()
          writer.onabort = () => reject(writer.error)
        })
        const slot = kind === 'program' ? seeded.slot : seeded.savedSlot
        writer.objectStore('templateExercises').put({ ...slot, targetReps: 17 })
        writer.objectStore('programCycleOverrides').put({ ...seeded.overlay, targetReps: 19 })
        for (const definition of seeded.definitions) {
          writer.objectStore('customExercises').put({ ...definition, name: `${definition.name} changed` })
        }
      }
      return transaction
    })

    const exported = await exportFile()
    expect(write).toBeDefined()
    await write
    hook.mockRestore()

    expect(JSON.parse(exported).data).toEqual(before)
    const parsed = kind === 'program' ? parseProgramExportJson(exported).data : parseWorkoutTemplateExportJson(exported).data
    expect(parsed.customExercises?.map((row) => row.id).sort()).toEqual(kind === 'program'
      ? seeded.definitions.slice(0, 3).map((row) => row.id).sort()
      : [seeded.definitions[0].id])
    expect(JSON.parse(await exportFile()).data).not.toEqual(before)
  })

  it.each(['program', 'template'] as const)('uses one read-only %s transaction and does not change any source table', async (kind) => {
    const seeded = await seedCustomPack()
    expect(seeded.definitions.map((row) => getExercise(row.id))).toEqual([undefined, undefined, undefined, undefined])
    const before = await Promise.all(db.tables.map((table) => table.toArray()))
    const transaction = vi.spyOn(db.core, 'transaction')
    const serializedInsideTransaction: boolean[] = []
    const stringify = JSON.stringify
    const serialization = vi.spyOn(JSON, 'stringify').mockImplementation((value, replacer, space) => {
      if (value?.app === 'HypertrophyOS' && value?.kind === (kind === 'program' ? 'program' : 'workout_template')) {
        serializedInsideTransaction.push(Dexie.currentTransaction != null)
      }
      return stringify(value, replacer, space)
    })

    const text = await (kind === 'program'
      ? exportProgramJson(seeded.programId) : exportWorkoutTemplateJson(seeded.saved.id))

    expect(transaction).toHaveBeenCalledTimes(1)
    const [stores, mode] = transaction.mock.calls[0]
    expect(mode).toBe('readonly')
    expect([...stores].sort()).toEqual((kind === 'program'
      ? ['programs', 'workoutTemplates', 'templateExercises', 'programCycleOverrides', 'customExercises']
      : ['workoutTemplates', 'templateExercises', 'customExercises']).sort())
    expect(JSON.parse(text)).toMatchObject({ app: 'HypertrophyOS', version: 1,
      kind: kind === 'program' ? 'program' : 'workout_template' })
    expect(text.endsWith('\n')).toBe(true)
    expect(serializedInsideTransaction).toEqual([false])
    serialization.mockRestore()
    transaction.mockRestore()
    expect(await Promise.all(db.tables.map((table) => table.toArray()))).toEqual(before)
    expect(seeded.definitions.map((row) => getExercise(row.id))).toEqual([undefined, undefined, undefined, undefined])
  })

  it.each(['program', 'template'] as const)('rejects failed custom-definition reads without returning a partial %s pack', async (kind) => {
    const seeded = await seedCustomPack()
    const before = await Promise.all(db.tables.map((table) => table.toArray()))
    const failure = new Error('Injected portable definition read failure')
    const read = vi.spyOn(db.customExercises, 'toArray').mockImplementationOnce(() => Dexie.Promise.reject(failure))

    await expect(kind === 'program'
      ? exportProgramJson(seeded.programId) : exportWorkoutTemplateJson(seeded.saved.id)).rejects.toBe(failure)

    read.mockRestore()
    expect(await Promise.all(db.tables.map((table) => table.toArray()))).toEqual(before)
  })

  it.each(['program', 'template'] as const)('keeps a missing %s export read-only and actionable', async (kind) => {
    const before = await Promise.all(db.tables.map((table) => table.toArray()))

    await expect(kind === 'program'
      ? exportProgramJson('missing') : exportWorkoutTemplateJson('missing'))
      .rejects.toThrow(kind === 'program' ? 'Program not found.' : 'Template not found.')

    expect(await Promise.all(db.tables.map((table) => table.toArray()))).toEqual(before)
  })

  it.each(['program', 'template'] as const)('rejects a missing custom definition in a %s snapshot', async (kind) => {
    const seeded = await seedCustomPack()
    await db.customExercises.delete(seeded.definitions[0].id)
    const before = await Promise.all(db.tables.map((table) => table.toArray()))

    await expect(kind === 'program' ? exportProgramJson(seeded.programId) : exportWorkoutTemplateJson(seeded.saved.id))
      .rejects.toThrow(`references missing custom exercise ${seeded.definitions[0].id}`)

    expect(await Promise.all(db.tables.map((table) => table.toArray()))).toEqual(before)
  })

  it.each(['program', 'template'] as const)('imports the snapshotted %s with fresh linked ids on an empty device', async (kind) => {
    const seeded = await seedCustomPack()
    const exported = await (kind === 'program'
      ? exportProgramJson(seeded.programId) : exportWorkoutTemplateJson(seeded.saved.id))
    // Simulate another device using only this process's in-memory IndexedDB implementation.
    await db.delete()
    await db.open()
    const importedId = kind === 'program' ? await importProgramJson(exported) : await importWorkoutTemplateJson(exported)
    const importedText = await (kind === 'program'
      ? exportProgramJson(importedId) : exportWorkoutTemplateJson(importedId))
    const custom = await db.customExercises.toArray()
    const base = custom.find((row) => row.name === seeded.definitions[0].name)!
    expect(base.id).not.toBe(seeded.definitions[0].id)
    const slots = await db.templateExercises.toArray()
    expect(slots).toHaveLength(1)
    expect(slots[0]).toMatchObject({ exerciseId: base.id, targetReps: 8, targetWeightKg: 40,
      warmupSets: [{ reps: 5, weightKg: 20 }], setType: 'drop' })
    expect(slots[0].id).not.toBe(kind === 'program' ? seeded.slot.id : seeded.savedSlot.id)
    if (kind === 'program') {
      const parsed = parseProgramExportJson(importedText).data
      const focus = custom.find((row) => row.name === seeded.definitions[1].name)!
      const cycle = custom.find((row) => row.name === seeded.definitions[2].name)!
      expect(importedId).not.toBe(seeded.programId)
      expect(parsed.program.focusExerciseIds).toEqual([focus.id])
      expect(parsed.programCycleOverrides).toEqual([
        expect.objectContaining({ programId: importedId, templateExerciseId: slots[0].id, exerciseId: cycle.id, cycleIndex: 1, setType: 'myo' }),
      ])
      expect(custom).toHaveLength(3)
    } else {
      const parsed = parseWorkoutTemplateExportJson(importedText).data
      expect(importedId).not.toBe(seeded.saved.id)
      expect(parsed.template).toMatchObject({ id: importedId, programId: null, sourceWorkoutId: null })
      expect(custom).toHaveLength(1)
    }
    expect(await db.workouts.count()).toBe(0)
    expect(await db.exerciseSets.count()).toBe(0)
  })
})
