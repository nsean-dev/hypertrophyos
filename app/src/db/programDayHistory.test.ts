// @vitest-environment node

import 'fake-indexeddb/auto'
import Dexie from 'dexie'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { db, DEFAULT_PLAN } from './db'
import { EXERCISES, hydrateCustomExercises } from './content'
import {
  addProgramDay,
  addProgramRestDay,
  addProgramTemplateExercise,
  buildProgramCycleOverrideRecord,
  buildProgramDayRevisionRecords,
  createProgramFromScratch,
  createWorkoutFromProgramNextDay,
  deleteProgramDay,
  exportHypertrophyOSBackup,
  exportProgramJson,
  getTemplateExercisesForProgramCycle,
  listProgramDaySummaries,
  logGroupedSet,
  parseHypertrophyOSBackupJson,
  parseProgramExportJson,
  restoreHypertrophyOSBackup,
  setActiveProgram,
} from './operations'

async function seedProgram() {
  await db.planConfig.put(DEFAULT_PLAN)
  const programId = await createProgramFromScratch({ ...DEFAULT_PLAN, name: 'History fixture', cycleCount: 4 })
  const firstDay = await addProgramDay(programId, 'First day')
  const secondDay = await addProgramDay(programId, 'Second day')
  const exercise = EXERCISES.find((candidate) => candidate.category === 'strength')!
  const firstSlot = await addProgramTemplateExercise(programId, firstDay, exercise.id)
  const secondSlot = await addProgramTemplateExercise(programId, secondDay, exercise.id)
  await setActiveProgram(programId)
  return { programId, firstDay, secondDay, firstSlot, secondSlot }
}

async function startAndLog(programId: string) {
  const workoutId = await createWorkoutFromProgramNextDay(programId)
  const [slot] = await db.workoutExercises.where({ workoutId }).toArray()
  await logGroupedSet(slot.id, { setType: 'drop', reps: 8, weightKg: 40 }, [
    { reps: 6, weightKg: 30 },
    { reps: 4, weightKg: 20, restSeconds: 5 },
  ])
  return workoutId
}

async function historyRows() {
  return Promise.all([db.workouts, db.workoutExercises, db.exerciseSets, db.exerciseSetSegments]
    .map((table) => table.toArray()))
}

async function allRows() {
  return Promise.all(db.tables.map((table) => table.toArray()))
}

describe('program-day deletion with real Dexie history', () => {
  beforeEach(async () => {
    await db.delete()
    await db.open()
  })

  afterEach(async () => {
    vi.restoreAllMocks()
    await db.delete()
    hydrateCustomExercises([])
  })

  it('keeps used-day provenance and a restorable full backup without changing grouped logs', async () => {
    const { programId, firstDay, secondDay } = await seedProgram()
    await startAndLog(programId)
    const history = await historyRows()
    const originalDays = await db.workoutTemplates.toArray()
    const originalSlots = await db.templateExercises.toArray()

    await deleteProgramDay(programId, firstDay)

    const backup = parseHypertrophyOSBackupJson(await exportHypertrophyOSBackup())
    expect(await historyRows()).toEqual(history)
    expect(await db.workoutTemplates.bulkGet(originalDays.map((day) => day.id))).toEqual(originalDays)
    expect(await db.templateExercises.bulkGet(originalSlots.map((slot) => slot.id))).toEqual(originalSlots)
    const current = await listProgramDaySummaries(programId)
    expect(current).toHaveLength(1)
    expect(current[0].template).toMatchObject({ name: 'Second day', programRevision: 1, programOrderIndex: 0 })
    expect(current[0].template.id).not.toBe(secondDay)
    expect(await db.programs.get(programId)).toMatchObject({ revision: 1, currentCycleIndex: 0, currentTemplateIndex: 0 })

    await restoreHypertrophyOSBackup(JSON.stringify(backup))
    expect(parseHypertrophyOSBackupJson(await exportHypertrophyOSBackup()).data).toEqual(backup.data)
    expect(await historyRows()).toEqual(history)
  })

  it('deletes an unused day in place even when another day has history', async () => {
    const { programId, firstDay, secondDay, secondSlot } = await seedProgram()
    await startAndLog(programId)
    const history = await historyRows()

    await deleteProgramDay(programId, secondDay)

    expect(await db.workoutTemplates.get(secondDay)).toBeUndefined()
    expect(await db.templateExercises.get(secondSlot)).toBeUndefined()
    expect((await listProgramDaySummaries(programId)).map(({ template }) => template.id)).toEqual([firstDay])
    expect(await db.programs.get(programId)).toMatchObject({ revision: 0, currentTemplateIndex: 0 })
    expect(await historyRows()).toEqual(history)
    parseHypertrophyOSBackupJson(await exportHypertrophyOSBackup())
  })

  it('copies every surviving prescription and overlay, exports only the new block, and starts it', async () => {
    const { programId, firstDay, secondDay, firstSlot, secondSlot } = await seedProgram()
    const timedDay = await addProgramDay(programId, 'Timed day')
    const restDay = await addProgramRestDay(programId, 'Rest day')
    const base = (await db.templateExercises.get(secondSlot))!
    const replacement = EXERCISES.find((candidate) => candidate.category === 'strength' && candidate.id !== base.exerciseId)!
    const timedSlot = await addProgramTemplateExercise(programId, timedDay, base.exerciseId)
    await db.templateExercises.update(secondSlot, {
      targetSets: 4, targetReps: 8, targetWeightKg: 40, minReps: 6, maxReps: 10,
      setType: 'amrap', progressionMode: 'reps_first', tempoNotes: 'Controlled', targetRir: 2,
      isFocus: true, supersetGroup: 1, restSeconds: 90, warmupSets: [{ reps: 5, weightKg: 20 }],
    })
    await db.templateExercises.update(timedSlot, {
      targetSets: 2, targetReps: null, targetWeightKg: null, targetDurationS: 45,
      roundDurationsS: [45, 60], roundRestSeconds: [10, 20], warmupSets: null,
    })
    const prescribed = (await db.templateExercises.get(secondSlot))!
    const overlays = [0, 2, 3].map((cycleIndex) => buildProgramCycleOverrideRecord(
      programId, cycleIndex, secondSlot,
      { ...prescribed, exerciseId: replacement.id, targetSets: 5, targetWeightKg: 25 },
      { now: 50 + cycleIndex, makeId: () => `pco-strength-${cycleIndex}`, baseExerciseId: base.exerciseId },
    ))
    // Legacy absence must keep warm-up inheritance, not turn it into an explicit clear.
    delete overlays[0].warmupSets
    overlays[1].warmupSets = null
    const timed = (await db.templateExercises.get(timedSlot))!
    overlays.push(buildProgramCycleOverrideRecord(programId, 2, timedSlot, timed,
      { now: 60, makeId: () => 'pco-timed' }))
    overlays.push(buildProgramCycleOverrideRecord(programId, 2, firstSlot, prescribed,
      { now: 61, makeId: () => 'pco-removed' }))
    await db.programCycleOverrides.bulkAdd(overlays)
    await db.programs.update(programId, { currentCycleIndex: 2 })
    await startAndLog(programId)
    const before = parseHypertrophyOSBackupJson(await exportHypertrophyOSBackup()).data
    const retainedProgram = (await db.programs.get(programId))!
    const retainedTemplates = await db.workoutTemplates.toArray()
    const retainedSlots = await db.templateExercises.toArray()
    const retainedOverlays = await db.programCycleOverrides.toArray()
    const history = await historyRows()

    await deleteProgramDay(programId, firstDay)

    expect(await db.programs.get(programId)).toEqual({
      ...retainedProgram, revision: 1, currentTemplateIndex: 0, updatedAt: expect.any(Number),
    })
    expect(await db.workoutTemplates.bulkGet(retainedTemplates.map((row) => row.id))).toEqual(retainedTemplates)
    expect(await db.templateExercises.bulkGet(retainedSlots.map((row) => row.id))).toEqual(retainedSlots)
    expect(await db.programCycleOverrides.bulkGet(retainedOverlays.map((row) => row.id))).toEqual(retainedOverlays)
    expect(await historyRows()).toEqual(history)
    const pack = parseProgramExportJson(await exportProgramJson(programId)).data
    expect(pack.workoutTemplates.map((row) => row.name)).toEqual(['Second day', 'Timed day', 'Rest day'])
    expect(pack.workoutTemplates.map((row) => row.programRevision)).toEqual([1, 1, 1])
    const oldDays = [secondDay, timedDay, restDay]
    for (const [index, row] of pack.workoutTemplates.entries()) {
      const original = retainedTemplates.find((candidate) => candidate.id === oldDays[index])!
      expect(row.id).not.toBe(original.id)
      expect(row).toEqual({ ...original, id: row.id, programRevision: 1, programOrderIndex: index,
        createdAt: expect.any(Number), updatedAt: expect.any(Number) })
    }
    const slots = pack.workoutTemplates.slice(0, 2).map((day) => pack.templateExercises.find((row) => row.templateId === day.id)!)
    for (const [index, slot] of slots.entries()) {
      const original = retainedSlots.find((row) => row.id === [secondSlot, timedSlot][index])!
      expect(slot.id).not.toBe(original.id)
      expect(slot).toEqual({ ...original, id: slot.id, templateId: pack.workoutTemplates[index].id })
      // Historical revisions cannot be edited as current days.
      await expect(getTemplateExercisesForProgramCycle(programId, oldDays[index], 2)).rejects.toThrow('Program day not found.')
      const copied = pack.programCycleOverrides!.filter((row) => row.templateExerciseId === slot.id)
      const originalOverlays = retainedOverlays.filter((row) => row.templateExerciseId === original.id)
      expect(copied).toHaveLength(originalOverlays.length)
      for (const overlay of copied) {
        const originalOverlay = originalOverlays.find((row) => row.cycleIndex === overlay.cycleIndex)!
        expect(overlay.id).not.toBe(originalOverlay.id)
        expect(overlay).toEqual({ ...originalOverlay, id: overlay.id, templateExerciseId: slot.id,
          createdAt: expect.any(Number), updatedAt: expect.any(Number) })
      }
    }
    expect(pack.programCycleOverrides).toHaveLength(4)
    const after = parseHypertrophyOSBackupJson(await exportHypertrophyOSBackup()).data
    expect(after.workoutTemplates).toHaveLength(before.workoutTemplates.length + 3)
    expect(after.programCycleOverrides).toHaveLength(before.programCycleOverrides.length + 4)

    const workoutId = await createWorkoutFromProgramNextDay(programId)
    expect(await db.workouts.get(workoutId)).toMatchObject({ programTemplateId: pack.workoutTemplates[0].id, programCycleIndex: 2 })
    expect(await db.workoutExercises.where({ workoutId }).toArray()).toEqual([
      expect.objectContaining({ exerciseId: replacement.id, targetSets: 5, targetWeightKg: 25, warmupSets: null }),
    ])
    expect(await db.exerciseSets.count()).toBe(1)
    expect(await db.exerciseSetSegments.count()).toBe(2)
    // A second deletion of another used day retains both earlier source revisions.
    await deleteProgramDay(programId, pack.workoutTemplates[0].id)
    expect(await db.programs.get(programId)).toMatchObject({ revision: 2, currentCycleIndex: 2, currentTemplateIndex: 0 })
    parseHypertrophyOSBackupJson(await exportHypertrophyOSBackup())
  })

  it.each([
    [1, 1, 'Third day'],
    [2, 2, 'Second day'],
    [0, 2, 'Third day'],
    [2, 0, 'First day'],
  ] as const)('preserves the next-day pointer when removing used day %s at pointer %s', async (removed, pointer, expectedName) => {
    const { programId, firstDay, secondDay } = await seedProgram()
    const thirdDay = await addProgramDay(programId, 'Third day')
    await addProgramTemplateExercise(programId, thirdDay, EXERCISES.find((row) => row.category === 'strength')!.id)
    await db.programs.update(programId, { currentTemplateIndex: removed })
    await createWorkoutFromProgramNextDay(programId) // No sets: provenance alone requires preservation.
    await db.programs.update(programId, { currentCycleIndex: 2, currentTemplateIndex: pointer, status: 'completed' })
    const history = await historyRows()

    await deleteProgramDay(programId, [firstDay, secondDay, thirdDay][removed])

    const program = (await db.programs.get(programId))!
    const days = await listProgramDaySummaries(programId)
    expect(program).toMatchObject({ revision: 1, currentCycleIndex: 2, status: 'completed' })
    expect(days[program.currentTemplateIndex].template.name).toBe(expectedName)
    expect(await historyRows()).toEqual(history)
    expect(await db.exerciseSets.count()).toBe(0)
    parseHypertrophyOSBackupJson(await exportHypertrophyOSBackup())
  })

  it.each([false, true])('rolls back every plan write after a late failure (used day: %s)', async (used) => {
    const { programId, firstDay } = await seedProgram()
    if (used) await startAndLog(programId)
    const before = await allRows()
    const failure = new Error('Injected final program write failure')
    vi.spyOn(db.programs, 'put').mockImplementationOnce(() => Dexie.Promise.reject(failure))

    await expect(deleteProgramDay(programId, firstDay)).rejects.toBe(failure)

    expect(await allRows()).toEqual(before)
  })

  it.each(['start-first', 'delete-first'] as const)('serializes a concurrent start and deletion (%s)', async (order) => {
    const { programId, firstDay, secondDay } = await seedProgram()
    const transaction = vi.spyOn(db.core, 'transaction')
    const jobs = order === 'start-first'
      ? [createWorkoutFromProgramNextDay(programId), deleteProgramDay(programId, firstDay)]
      : [deleteProgramDay(programId, firstDay), createWorkoutFromProgramNextDay(programId)]

    await Promise.all(jobs)

    const backup = parseHypertrophyOSBackupJson(await exportHypertrophyOSBackup()).data
    expect(backup.workouts).toHaveLength(1)
    expect(backup.workouts[0].programTemplateId).toBe(order === 'start-first' ? firstDay : secondDay)
    expect(backup.programs[0].revision).toBe(order === 'start-first' ? 1 : 0)
    expect((await listProgramDaySummaries(programId)).map(({ template }) => template.name)).toEqual(['Second day'])
    expect(backup.exerciseSets).toHaveLength(0)
    const writes = transaction.mock.calls.filter(([, mode]) => mode === 'readwrite')
    expect(writes).toHaveLength(2)
    expect(writes.every(([stores]) => stores.includes('programs') && stores.includes('workouts'))).toBe(true)
  })

  it('rejects a copied-id collision rather than overwriting retained source rows', async () => {
    const { programId, firstDay } = await seedProgram()
    await startAndLog(programId)
    const before = await allRows()
    const add = db.workoutTemplates.bulkAdd.bind(db.workoutTemplates)
    vi.spyOn(db.workoutTemplates, 'bulkAdd').mockImplementationOnce((rows) =>
      add(rows.map((row, index) => index === 0 ? { ...row, id: firstDay } : row)),
    )

    await expect(deleteProgramDay(programId, firstDay)).rejects.toThrow(/ConstraintError/i)

    expect(await allRows()).toEqual(before)
  })

  it('rejects stale, foreign, missing, and final-day deletions without writing source rows', async () => {
    const { programId, firstDay } = await seedProgram()
    await startAndLog(programId)
    await deleteProgramDay(programId, firstDay)
    const current = await listProgramDaySummaries(programId)
    const other = await seedProgram()
    const before = await allRows()

    await expect(deleteProgramDay(programId, firstDay)).rejects.toThrow('Program day not found.')
    await expect(deleteProgramDay(programId, other.firstDay)).rejects.toThrow('Program day not found.')
    await expect(deleteProgramDay('missing-program', current[0].template.id)).rejects.toThrow('Program not found.')
    await expect(deleteProgramDay(programId, current[0].template.id)).rejects.toThrow('A program needs at least one day.')

    expect(await allRows()).toEqual(before)
  })

  it('handles legacy revision-zero records and makes deterministic independent prescription copies', async () => {
    const { programId, firstDay, secondDay, secondSlot } = await seedProgram()
    await db.programs.update(programId, { revision: undefined })
    await db.workoutTemplates.update(firstDay, { programRevision: undefined })
    await db.workoutTemplates.update(secondDay, { programRevision: undefined })
    await db.templateExercises.update(secondSlot, { warmupSets: [{ reps: 5, weightKg: 20 }] })
    const program = (await db.programs.get(programId))!
    const survivors = [(await db.workoutTemplates.get(secondDay))!]
    const slots = await db.templateExercises.toArray()
    const overlay = buildProgramCycleOverrideRecord(programId, 0, secondSlot, slots.find((row) => row.id === secondSlot)!)
    const before = structuredClone({ program, survivors, slots, overlay })
    const build = () => {
      let serial = 0
      return buildProgramDayRevisionRecords(program, survivors, slots, [overlay], { now: 123, makeId: (prefix) => `${prefix}-${++serial}` })
    }
    const built = build()
    expect(built).toEqual(build())
    expect(built.program.revision).toBe(1)
    expect(built.workoutTemplates[0]).toMatchObject({ id: 'wt-1', programOrderIndex: 0, programRevision: 1, createdAt: 123 })
    expect(built.templateExercises[0]).toMatchObject({ id: 'te-2', templateId: 'wt-1' })
    expect(built.programCycleOverrides[0]).toMatchObject({ id: 'pco-3', templateExerciseId: 'te-2' })
    built.program.scheduleDays.push(6)
    built.templateExercises[0].warmupSets![0].weightKg = 999
    built.programCycleOverrides[0].warmupSets![0].weightKg = 999
    expect({ program, survivors, slots, overlay }).toEqual(before)

    await startAndLog(programId)
    await deleteProgramDay(programId, firstDay)
    expect(await db.programs.get(programId)).toMatchObject({ revision: 1 })
    parseHypertrophyOSBackupJson(await exportHypertrophyOSBackup())
  })
})
