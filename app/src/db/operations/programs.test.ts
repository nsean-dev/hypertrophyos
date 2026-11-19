import { beforeEach,describe,expect,it,vi } from 'vitest'

const { atomicDb, idControl } = await vi.hoisted(() => import('./testing/memoryDb'))

vi.mock('../db', async () =>
  (await import('./testing/memoryDb')).mockDbModule(await vi.importActual<typeof import('../db')>('../db')),
)

beforeEach(() => {
  idControl.make = null
})

import {
addProgramDay,addProgramRestDay,
addProgramTemplateExercise,assertProgramCanBeActivated,advanceProgramPointer,buildProgramRecord,buildProgramGenerationPlan,buildProgramCycleOverrideRecord,
applyProgramSettingsPatch,archiveProgram,createWorkoutFromProgramNextDay,deleteProgram,
deleteProgramDay,duplicateProgram,
duplicateProgramDay,programRevisionOf,
normalizeProgramRevision,listProgramDaySummaries,moveProgramDay,moveProgramTemplateExercise,normalizeProgramFocusExerciseIds,removeProgramTemplateExercise,renameProgram,restartCompletedProgram,
restoreProgram,renameProgramDay,replaceProgramTemplateExercise,setActiveProgram,
setProgramDayRestStatus,setProgramRepScheme,setProgramRirRamp,updateProgramTemplateExercisePrescription
} from '../operations'
import { EXERCISES } from '../content'
import { DEFAULT_PLAN } from '../db'
import type {
Program
} from '../../types'
import { idGen,we,tpl,te,ATOMIC_EXERCISE_ID,atomicWorkoutRecord,atomicProgramRecord,atomicSet,atomicTransactionTables,programSourceSnapshot,loggedSourceSnapshot,seedProgramDayEditorState,seedLifecycleProgram } from './testing/fixtures'

describe('structured program lifecycle boundaries', () => {
  beforeEach(() => {
    atomicDb.reset()
  })

  it('activates a library program, demotes the previous active program, and rejects empty shells', async () => {
    const current = await seedLifecycleProgram({ id: 'prog-current', status: 'active' })
    const library = await seedLifecycleProgram({ id: 'prog-library', status: 'library' })

    await setActiveProgram(library.program.id)

    expect((await atomicDb.programs.get(current.program.id))?.status).toBe('library')
    expect((await atomicDb.programs.get(library.program.id))?.status).toBe('active')
    expect(await atomicDb.programs.where('status').equals('active').count()).toBe(1)
    expect(atomicTransactionTables()).toEqual(['programs', 'workoutTemplates'])
    expect(await atomicDb.workoutTemplates.get(library.days[0].id)).toEqual(library.days[0])
    expect(await atomicDb.templateExercises.get(library.slots[0].id)).toEqual(library.slots[0])

    const empty = await seedLifecycleProgram(
      { id: 'prog-empty-shell', status: 'library' },
      { dayCount: 0 },
    )
    const beforeEmptyActivation = await programSourceSnapshot()
    await expect(setActiveProgram(empty.program.id)).rejects.toThrow(/no workout days/i)
    expect(await programSourceSnapshot()).toEqual(beforeEmptyActivation)
    expect((await atomicDb.programs.get(library.program.id))?.status).toBe('active')
  })

  it('rejects status-invalid lifecycle transitions without changing the active selection', async () => {
    const active = await seedLifecycleProgram({ id: 'prog-status-active', status: 'active' })
    const library = await seedLifecycleProgram({ id: 'prog-status-library', status: 'library' })
    const completed = await seedLifecycleProgram({ id: 'prog-status-completed', status: 'completed' })
    const archived = await seedLifecycleProgram({ id: 'prog-status-archived', status: 'archived' })
    const before = await programSourceSnapshot()

    await expect(setActiveProgram(completed.program.id)).rejects.toThrow(/duplicate/i)
    await expect(setActiveProgram(archived.program.id)).rejects.toThrow(/restore/i)
    await expect(restartCompletedProgram(active.program.id)).rejects.toThrow(/only completed/i)
    await expect(restartCompletedProgram(library.program.id)).rejects.toThrow(/only completed/i)
    await expect(restartCompletedProgram(archived.program.id)).rejects.toThrow(/only completed/i)
    await expect(restoreProgram(active.program.id)).rejects.toThrow(/only archived/i)
    await expect(restoreProgram(completed.program.id)).rejects.toThrow(/only archived/i)

    expect(await programSourceSnapshot()).toEqual(before)
    expect((await atomicDb.programs.get(active.program.id))?.status).toBe('active')
    expect(await atomicDb.programs.where('status').equals('active').count()).toBe(1)
  })

  it('copies blank-named programs with fresh library provenance and allows blank renames', async () => {
    const source = await seedLifecycleProgram(
      { id: 'prog-copy-source', name: '   ', status: 'active' },
      { withHistory: true },
    )
    const loggedBefore = await loggedSourceSnapshot()

    const copiedId = await duplicateProgram(source.program.id)
    const copied = await atomicDb.programs.get(copiedId)
    const copiedDays = await atomicDb.workoutTemplates.where('programId').equals(copiedId).toArray()
    const copiedSlots = await atomicDb.templateExercises.where('templateId').equals(copiedDays[0].id).toArray()

    expect(copied).toMatchObject({
      name: 'Program Copy',
      status: 'library',
      source: 'manual',
      currentCycleIndex: 0,
      currentTemplateIndex: 0,
    })
    expect(copied?.id).not.toBe(source.program.id)
    expect(copiedDays).toHaveLength(1)
    expect(copiedDays[0].id).not.toBe(source.days[0].id)
    expect(copiedSlots).toHaveLength(1)
    expect(copiedSlots[0].id).not.toBe(source.slots[0].id)
    expect(copiedSlots[0].templateId).toBe(copiedDays[0].id)
    expect(await loggedSourceSnapshot()).toEqual(loggedBefore)
    expect((await atomicDb.programs.get(source.program.id))?.status).toBe('active')

    await renameProgram(source.program.id, '   ')
    await renameProgram(copiedId, 'Program')
    expect((await atomicDb.programs.get(source.program.id))?.name).toBe('Program')
    expect((await atomicDb.programs.get(copiedId))?.name).toBe('Program')
  })

  it('copies completed and archived programs into independent library plans', async () => {
    const active = await seedLifecycleProgram({ id: 'prog-copy-active', status: 'active', name: 'Shared name' })
    const completed = await seedLifecycleProgram({
      id: 'prog-copy-completed',
      status: 'completed',
      name: 'Shared name',
      currentCycleIndex: 3,
      currentTemplateIndex: 2,
    })
    const archived = await seedLifecycleProgram({ id: 'prog-copy-archived', status: 'archived', name: 'Shared name' })

    const completedCopyId = await duplicateProgram(completed.program.id)
    const archivedCopyId = await duplicateProgram(archived.program.id)

    for (const [source, copyId] of [
      [completed.program, completedCopyId],
      [archived.program, archivedCopyId],
    ] as const) {
      const copy = await atomicDb.programs.get(copyId)
      expect(copy).toMatchObject({
        name: 'Shared name Copy',
        status: 'library',
        source: 'manual',
        currentCycleIndex: 0,
        currentTemplateIndex: 0,
      })
      expect(copy?.id).not.toBe(source.id)
    }
    expect((await atomicDb.programs.get(active.program.id))?.status).toBe('active')
    expect((await atomicDb.programs.get(completed.program.id))?.status).toBe('completed')
    expect((await atomicDb.programs.get(archived.program.id))?.status).toBe('archived')
    expect(await atomicDb.programs.where('status').equals('active').count()).toBe(1)
  })

  it('rejects a fresh duplicate-program id collision without overwriting local plans', async () => {
    const source = await seedLifecycleProgram({ id: 'prog-copy-collision-source', status: 'library' })
    const existing = atomicProgramRecord({ id: 'prog-copy-collision', name: 'Keep me' })
    await atomicDb.programs.put(existing)
    const before = await programSourceSnapshot()
    let sequence = 0
    idControl.make = (prefix) => prefix === 'prog' ? existing.id : `${prefix}_fresh_${++sequence}`

    await expect(duplicateProgram(source.program.id)).rejects.toThrow(/already exists/i)

    expect(await programSourceSnapshot()).toEqual(before)
  })

  it('archives and restores a program without changing its days, workouts, or logged sets', async () => {
    const seeded = await seedLifecycleProgram(
      { id: 'prog-archive', status: 'active' },
      { withHistory: true },
    )
    const loggedBefore = await loggedSourceSnapshot()
    const templatesBefore = await atomicDb.workoutTemplates.toArray()
    const slotsBefore = await atomicDb.templateExercises.toArray()

    await archiveProgram(seeded.program.id)
    expect((await atomicDb.programs.get(seeded.program.id))?.status).toBe('archived')
    expect(await atomicDb.workoutTemplates.toArray()).toEqual(templatesBefore)
    expect(await atomicDb.templateExercises.toArray()).toEqual(slotsBefore)
    expect(await loggedSourceSnapshot()).toEqual(loggedBefore)

    await restoreProgram(seeded.program.id)
    expect((await atomicDb.programs.get(seeded.program.id))?.status).toBe('library')
    expect(await atomicDb.workoutTemplates.toArray()).toEqual(templatesBefore)
    expect(await atomicDb.templateExercises.toArray()).toEqual(slotsBefore)
    expect(await loggedSourceSnapshot()).toEqual(loggedBefore)
  })

  it('completes the final started day with program provenance and no planned-set rows', async () => {
    const seeded = await seedLifecycleProgram({
      id: 'prog-completion',
      status: 'active',
      cycleCount: 1,
      currentCycleIndex: 0,
      currentTemplateIndex: 0,
    })

    const workoutId = await createWorkoutFromProgramNextDay(seeded.program.id)
    const workout = await atomicDb.workouts.get(workoutId)
    const completed = await atomicDb.programs.get(seeded.program.id)

    expect(workout).toMatchObject({
      id: workoutId,
      source: 'program',
      programId: seeded.program.id,
      programTemplateId: seeded.days[0].id,
      programCycleIndex: 0,
      status: 'in_progress',
    })
    expect(completed).toMatchObject({
      status: 'completed',
      currentCycleIndex: 0,
      currentTemplateIndex: 0,
      revision: seeded.program.revision,
    })
    expect(await atomicDb.exerciseSets.count()).toBe(0)
  })

  it('seeds a cold-start weight only for unweighted loaded lifts the lifter has never logged', async () => {
    const seeded = await seedLifecycleProgram({ id: 'prog-cold-start', status: 'active' })
    const slot = seeded.slots[0]
    await atomicDb.templateExercises.put({ ...slot, targetWeightKg: null })
    await atomicDb.settings.put({ ...(await atomicDb.settings.get('singleton')), id: 'singleton', bodyweightKg: 80 } as never)

    const workoutId = await createWorkoutFromProgramNextDay(seeded.program.id)
    const [exercise] = await atomicDb.workoutExercises.where('workoutId').equals(workoutId).toArray()
    expect(exercise.exerciseId).toBe(ATOMIC_EXERCISE_ID)
    expect(exercise.targetWeightKg).toBeGreaterThan(0)
    // The saved program day itself is never rewritten.
    expect((await atomicDb.templateExercises.get(slot.id))?.targetWeightKg).toBeNull()
  })

  it('aims a linear rep scheme at the bottom of the range in the last cycle with a matched heavier load', async () => {
    const seeded = await seedLifecycleProgram({
      id: 'prog-linear-reps',
      status: 'active',
      cycleCount: 4,
      currentCycleIndex: 3,
      currentTemplateIndex: 0,
    })
    await setProgramRepScheme(seeded.program.id, 'linear')
    await atomicDb.templateExercises.put({ ...seeded.slots[0], minReps: 6, maxReps: 12, targetReps: 10, targetWeightKg: 60 })

    const workoutId = await createWorkoutFromProgramNextDay(seeded.program.id)
    const [exercise] = await atomicDb.workoutExercises.where('workoutId').equals(workoutId).toArray()
    expect(exercise.targetReps).toBe(6)
    expect(exercise.targetWeightKg).toBeGreaterThan(60)
    expect((exercise.progressionReasons as string[] | undefined)?.join(' ')).toMatch(/Linear rep scheme/)
    await expect(setProgramRepScheme(seeded.program.id, 'bogus' as never)).rejects.toThrow(/rep scheme/i)
  })

  it('ramps target RIR across cycles for slots without their own RIR, and eases on a deload cycle', async () => {
    const seeded = await seedLifecycleProgram({
      id: 'prog-rir-ramp', status: 'active', cycleCount: 3, currentCycleIndex: 2, currentTemplateIndex: 0,
    })
    await setProgramRirRamp(seeded.program.id, true)
    await atomicDb.templateExercises.put({ ...seeded.slots[0], targetRir: null })

    const lastCycleId = await createWorkoutFromProgramNextDay(seeded.program.id)
    const [lastCycle] = await atomicDb.workoutExercises.where('workoutId').equals(lastCycleId).toArray()
    expect(lastCycle.targetRir).toBe(1)
    // The saved program day keeps no RIR of its own.
    expect((await atomicDb.templateExercises.get(seeded.slots[0].id))?.targetRir).toBeNull()

    const deload = await seedLifecycleProgram({
      id: 'prog-rir-deload', status: 'active', cycleCount: 3, currentCycleIndex: 2, currentTemplateIndex: 0, deloadMode: 'last_cycle',
    })
    await setProgramRirRamp(deload.program.id, true)
    await atomicDb.templateExercises.put({ ...deload.slots[0], targetRir: null })
    const deloadId = await createWorkoutFromProgramNextDay(deload.program.id)
    const [deloadExercise] = await atomicDb.workoutExercises.where('workoutId').equals(deloadId).toArray()
    expect(deloadExercise.targetRir).toBe(4)
  })

  it('completes only after the final day of the final cycle and keeps each workout provenance', async () => {
    const seeded = await seedLifecycleProgram({
      id: 'prog-multi-cycle-completion',
      status: 'active',
      cycleCount: 2,
      currentCycleIndex: 0,
      currentTemplateIndex: 0,
    }, { dayCount: 2 })

    const first = await createWorkoutFromProgramNextDay(seeded.program.id)
    expect(await atomicDb.programs.get(seeded.program.id)).toMatchObject({
      status: 'active',
      currentCycleIndex: 0,
      currentTemplateIndex: 1,
    })
    const second = await createWorkoutFromProgramNextDay(seeded.program.id)
    expect(await atomicDb.programs.get(seeded.program.id)).toMatchObject({
      status: 'active',
      currentCycleIndex: 1,
      currentTemplateIndex: 0,
    })
    const third = await createWorkoutFromProgramNextDay(seeded.program.id)
    expect(await atomicDb.programs.get(seeded.program.id)).toMatchObject({
      status: 'active',
      currentCycleIndex: 1,
      currentTemplateIndex: 1,
    })
    const fourth = await createWorkoutFromProgramNextDay(seeded.program.id)
    expect(await atomicDb.programs.get(seeded.program.id)).toMatchObject({
      status: 'completed',
      currentCycleIndex: 1,
      currentTemplateIndex: 1,
    })

    expect(await atomicDb.workouts.bulkGet([first, second, third, fourth])).toMatchObject([
      { programId: seeded.program.id, programTemplateId: seeded.days[0].id, programCycleIndex: 0 },
      { programId: seeded.program.id, programTemplateId: seeded.days[1].id, programCycleIndex: 0 },
      { programId: seeded.program.id, programTemplateId: seeded.days[0].id, programCycleIndex: 1 },
      { programId: seeded.program.id, programTemplateId: seeded.days[1].id, programCycleIndex: 1 },
    ])
    expect(await atomicDb.exerciseSets.count()).toBe(0)
  })

  it('restarts a completed program in place, preserving revision and historical provenance', async () => {
    const completed = await seedLifecycleProgram(
      {
        id: 'prog-restart',
        status: 'completed',
        revision: 4,
        cycleCount: 1,
        currentCycleIndex: 0,
        currentTemplateIndex: 0,
      },
      { withHistory: true },
    )
    const otherActive = await seedLifecycleProgram({ id: 'prog-other-active', status: 'active' })
    const loggedBefore = await loggedSourceSnapshot()

    await restartCompletedProgram(completed.program.id)

    const restarted = await atomicDb.programs.get(completed.program.id)
    expect(restarted).toMatchObject({
      id: completed.program.id,
      status: 'active',
      revision: 4,
      currentCycleIndex: 0,
      currentTemplateIndex: 0,
    })
    expect((await atomicDb.programs.get(otherActive.program.id))?.status).toBe('library')
    expect(await atomicDb.workouts.get(completed.history?.workout.id ?? '')).toEqual(completed.history?.workout)
    expect(await atomicDb.workoutExercises.get(completed.history?.slot.id ?? '')).toEqual(completed.history?.slot)
    expect(await atomicDb.exerciseSets.get(completed.history?.set.id ?? '')).toEqual(completed.history?.set)
    expect(await loggedSourceSnapshot()).toEqual(loggedBefore)

    const newWorkoutId = await createWorkoutFromProgramNextDay(completed.program.id)
    expect(await atomicDb.workouts.get(newWorkoutId)).toMatchObject({
      source: 'program',
      programId: completed.program.id,
      programTemplateId: completed.days[0].id,
      programCycleIndex: 0,
    })
    expect(await atomicDb.exerciseSets.get(completed.history?.set.id ?? '')).toEqual(completed.history?.set)
  })

  it('rejects starting or restarting programs with no days without changing active selection', async () => {
    const active = await seedLifecycleProgram(
      { id: 'prog-empty-active', status: 'active' },
      { dayCount: 0 },
    )
    const completed = await seedLifecycleProgram(
      { id: 'prog-empty-completed', status: 'completed' },
      { dayCount: 0 },
    )
    const before = await programSourceSnapshot()

    await expect(createWorkoutFromProgramNextDay(active.program.id)).rejects.toThrow(/no workout days/i)
    await expect(restartCompletedProgram(completed.program.id)).rejects.toThrow(/no workout days/i)

    expect(await programSourceSnapshot()).toEqual(before)
    expect((await atomicDb.programs.get(active.program.id))?.status).toBe('active')
    expect((await atomicDb.programs.get(completed.program.id))?.status).toBe('completed')
    expect(await atomicDb.workouts.count()).toBe(0)
    expect(await atomicDb.exerciseSets.count()).toBe(0)
  })

  it('rejects missing, inactive, rest, and empty current program days without writing source or history', async () => {
    const inactive = await seedLifecycleProgram({
      id: 'prog-next-inactive',
      status: 'library',
    })
    const rest = await seedLifecycleProgram({
      id: 'prog-next-rest',
      status: 'active',
    })
    const empty = await seedLifecycleProgram({
      id: 'prog-next-empty',
      status: 'active',
    })
    await atomicDb.workoutTemplates.put({ ...rest.days[0], isRestDay: true })
    await atomicDb.templateExercises.delete(empty.slots[0].id)
    const sourceBefore = await programSourceSnapshot()
    const historyBefore = await loggedSourceSnapshot()

    await expect(createWorkoutFromProgramNextDay('prog-next-missing')).rejects.toThrow(
      /program not found/i,
    )
    await expect(createWorkoutFromProgramNextDay(inactive.program.id)).rejects.toThrow(
      /must be active/i,
    )
    await expect(createWorkoutFromProgramNextDay(rest.program.id)).rejects.toThrow(
      /current program day is a rest day/i,
    )
    await expect(createWorkoutFromProgramNextDay(empty.program.id)).rejects.toThrow(
      /program day has no exercises/i,
    )

    expect(await programSourceSnapshot()).toEqual(sourceBefore)
    expect(await loggedSourceSnapshot()).toEqual(historyBefore)
  })

  it('starts a legacy program slot with unknown content and a missing deload mode without changing its source prescription', async () => {
    const program = atomicProgramRecord({
      id: 'prog-next-legacy',
      status: 'active',
      cycleCount: 2,
      deloadMode: undefined as never,
    })
    const template = tpl({
      id: 'wt-next-legacy',
      name: 'Legacy day',
      source: 'manual',
      sourceWorkoutId: null,
      programId: program.id,
      programOrderIndex: 0,
      programRevision: program.revision,
    })
    const sourceSlot = te({
      id: 'te-next-legacy',
      templateId: template.id,
      exerciseId: '__removed-from-library__',
      targetSets: 3,
      targetReps: 8,
      targetWeightKg: 60,
    })
    const history = atomicWorkoutRecord({
      id: 'w-next-legacy-history',
      status: 'completed',
      completedAt: 1_700_000_100_000,
    })
    const historySlot = we({
      id: 'we-next-legacy-history',
      workoutId: history.id,
      exerciseId: ATOMIC_EXERCISE_ID,
    })
    const historySet = atomicSet(historySlot.id)
    await atomicDb.programs.put(program)
    await atomicDb.workoutTemplates.put(template)
    await atomicDb.templateExercises.put(sourceSlot)
    await atomicDb.workouts.put(history)
    await atomicDb.workoutExercises.put(historySlot)
    await atomicDb.exerciseSets.put(historySet)
    const historyBefore = await loggedSourceSnapshot()

    const workoutId = await createWorkoutFromProgramNextDay(program.id)

    expect(await atomicDb.workouts.get(workoutId)).toMatchObject({
      source: 'program',
      programId: program.id,
      programTemplateId: template.id,
      programCycleIndex: 0,
    })
    expect(await atomicDb.workoutExercises.where({ workoutId }).toArray()).toEqual([
      expect.objectContaining({
        exerciseId: sourceSlot.exerciseId,
        targetSets: sourceSlot.targetSets,
        targetReps: sourceSlot.targetReps,
        targetWeightKg: sourceSlot.targetWeightKg,
      }),
    ])
    expect(await atomicDb.templateExercises.get(sourceSlot.id)).toEqual(sourceSlot)
    expect(await atomicDb.programCycleOverrides.toArray()).toEqual([])
    expect(await atomicDb.workouts.get(history.id)).toEqual(history)
    expect(await atomicDb.workoutExercises.get(historySlot.id)).toEqual(historySlot)
    expect(await atomicDb.exerciseSets.get(historySet.id)).toEqual(historySet)
    expect(await atomicDb.exerciseSets.count()).toBe(historyBefore.exerciseSets.length)
    expect(await atomicDb.programs.get(program.id)).toMatchObject({
      status: 'active',
      currentCycleIndex: 1,
      currentTemplateIndex: 0,
    })
  })

  it('deletes an unstarted program, refuses historical deletion, and rejects missing ids', async () => {
    const unstarted = await seedLifecycleProgram({ id: 'prog-delete', status: 'library' })
    await deleteProgram(unstarted.program.id)
    expect(await atomicDb.programs.get(unstarted.program.id)).toBeUndefined()
    expect(await atomicDb.workoutTemplates.where('programId').equals(unstarted.program.id).count()).toBe(0)
    expect(await atomicDb.templateExercises.where('templateId').equals(unstarted.days[0].id).count()).toBe(0)

    const historical = await seedLifecycleProgram(
      { id: 'prog-delete-history', status: 'active' },
      { withHistory: true },
    )
    const sourceBefore = await programSourceSnapshot()
    const loggedBefore = await loggedSourceSnapshot()
    await expect(deleteProgram(historical.program.id)).rejects.toThrow(/archive it instead/i)
    expect(await programSourceSnapshot()).toEqual(sourceBefore)
    expect(await loggedSourceSnapshot()).toEqual(loggedBefore)
    expect((await atomicDb.programs.get(historical.program.id))?.status).toBe('active')

    await expect(deleteProgram('prog-missing')).rejects.toThrow(/program not found/i)
    expect(await programSourceSnapshot()).toEqual(sourceBefore)
  })

  it('rolls back activation and restart failures without changing the active selection', async () => {
    const active = await seedLifecycleProgram({ id: 'prog-failure-active', status: 'active' })
    const library = await seedLifecycleProgram({ id: 'prog-failure-library', status: 'library' })
    const beforeActivation = await programSourceSnapshot()
    atomicDb.failNext('programs', 'put')

    await expect(setActiveProgram(library.program.id)).rejects.toThrow(/injected programs\.put failure/i)
    expect(await programSourceSnapshot()).toEqual(beforeActivation)
    expect((await atomicDb.programs.get(active.program.id))?.status).toBe('active')

    atomicDb.reset()
    const completed = await seedLifecycleProgram(
      { id: 'prog-failure-completed', status: 'completed' },
      { withHistory: true },
    )
    const otherActive = await seedLifecycleProgram({ id: 'prog-failure-other', status: 'active' })
    const beforeRestart = await programSourceSnapshot()
    atomicDb.failNext('programs', 'put')

    await expect(restartCompletedProgram(completed.program.id)).rejects.toThrow(/injected programs\.put failure/i)
    expect(await programSourceSnapshot()).toEqual(beforeRestart)
    expect((await atomicDb.programs.get(completed.program.id))?.status).toBe('completed')
    expect((await atomicDb.programs.get(otherActive.program.id))?.status).toBe('active')
  })

  it('rolls back copy, start, rename, archive, restore, and delete failures', async () => {
    const source = await seedLifecycleProgram({ id: 'prog-failure-copy', status: 'library' })
    const beforeCopy = await programSourceSnapshot()
    atomicDb.failNext('templateExercises', 'bulkAdd')
    await expect(duplicateProgram(source.program.id)).rejects.toThrow(
      /injected templateExercises\.bulkAdd failure/i,
    )
    expect(await programSourceSnapshot()).toEqual(beforeCopy)

    atomicDb.reset()
    const active = await seedLifecycleProgram({ id: 'prog-failure-start', status: 'active' })
    const beforeStart = await loggedSourceSnapshot()
    const beforeStartProgram = await atomicDb.programs.get(active.program.id)
    atomicDb.failNext('workoutExercises', 'bulkAdd')
    await expect(createWorkoutFromProgramNextDay(active.program.id)).rejects.toThrow(
      /injected workoutExercises\.bulkAdd failure/i,
    )
    expect(await loggedSourceSnapshot()).toEqual(beforeStart)
    expect(await atomicDb.programs.get(active.program.id)).toEqual(beforeStartProgram)

    atomicDb.reset()
    const editable = await seedLifecycleProgram({ id: 'prog-failure-edits', status: 'library' })
    const beforeRename = await programSourceSnapshot()
    atomicDb.failNext('programs', 'put')
    await expect(renameProgram(editable.program.id, 'Renamed')).rejects.toThrow(
      /injected programs\.put failure/i,
    )
    expect(await programSourceSnapshot()).toEqual(beforeRename)

    atomicDb.failNext('programs', 'put')
    await expect(archiveProgram(editable.program.id)).rejects.toThrow(/injected programs\.put failure/i)
    expect(await programSourceSnapshot()).toEqual(beforeRename)

    await archiveProgram(editable.program.id)
    const archivedBeforeRestore = await programSourceSnapshot()
    atomicDb.failNext('programs', 'put')
    await expect(restoreProgram(editable.program.id)).rejects.toThrow(
      /injected programs\.put failure/i,
    )
    expect(await programSourceSnapshot()).toEqual(archivedBeforeRestore)

    atomicDb.failNext('programs', 'delete')
    await expect(deleteProgram(editable.program.id)).rejects.toThrow(
      /injected programs\.delete failure/i,
    )
    expect(await programSourceSnapshot()).toEqual(archivedBeforeRestore)
  })
})

describe('structured program-day mutation invariants', () => {
  beforeEach(() => {
    atomicDb.reset()
  })

  it('keeps day order, ownership, the current day, and logged history stable across future edits', async () => {
    const { program, dayA, dayB, dayC, slotA1, slotA2, slotB, overrideA } = await seedProgramDayEditorState()
    const historyBefore = await loggedSourceSnapshot()
    const replacementExerciseId = EXERCISES[4].id

    const expectHistoryUnchanged = async () => {
      expect(JSON.stringify(await loggedSourceSnapshot())).toBe(JSON.stringify(historyBefore))
    }
    const expectDayOrder = async (ids: string[]) => {
      const summaries = await listProgramDaySummaries(program.id)
      expect(summaries.map(({ template }) => template.id)).toEqual(ids)
      expect(summaries.map(({ template }) => template.programOrderIndex)).toEqual(
        ids.map((_, index) => index),
      )
      expect(summaries.every(({ template }) => (
        template.programId === program.id && template.programRevision === program.revision
      ))).toBe(true)
    }
    const expectCurrentDay = async (templateId: string) => {
      const current = await atomicDb.programs.get(program.id)
      const days = await listProgramDaySummaries(program.id)
      const currentIndex = Number(current?.currentTemplateIndex ?? -1)
      expect(days[currentIndex]?.template.id).toBe(templateId)
    }

    await expectDayOrder([dayA.id, dayB.id, dayC.id])
    await expectCurrentDay(dayB.id)

    const emptyDayId = await addProgramDay(program.id, '  Empty authoring day  ')
    const emptyDay = await atomicDb.workoutTemplates.get(emptyDayId)
    expect(emptyDay).toMatchObject({
      name: 'Empty authoring day',
      source: 'manual',
      sourceWorkoutId: null,
      programId: program.id,
      programRevision: program.revision,
      programOrderIndex: 3,
      isRestDay: false,
    })
    expect(await atomicDb.templateExercises.where('templateId').equals(emptyDayId).toArray()).toEqual([])
    await expectDayOrder([dayA.id, dayB.id, dayC.id, emptyDayId])
    await expectCurrentDay(dayB.id)
    await expectHistoryUnchanged()

    const addedSlotId = await addProgramTemplateExercise(program.id, emptyDayId, replacementExerciseId)
    const addedSlot = await atomicDb.templateExercises.get(addedSlotId)
    expect(addedSlot).toMatchObject({
      id: addedSlotId,
      templateId: emptyDayId,
      exerciseId: replacementExerciseId,
      orderIndex: 0,
      targetSets: 3,
      targetReps: 10,
      targetWeightKg: null,
    })
    await moveProgramTemplateExercise(program.id, addedSlotId, -1)
    expect(await atomicDb.templateExercises.where('templateId').equals(emptyDayId).toArray()).toMatchObject([
      { id: addedSlotId, orderIndex: 0 },
    ])
    await removeProgramTemplateExercise(program.id, addedSlotId)
    expect(await atomicDb.templateExercises.where('templateId').equals(emptyDayId).toArray()).toEqual([])
    await expectCurrentDay(dayB.id)
    await expectHistoryUnchanged()

    await removeProgramTemplateExercise(program.id, slotB.id)
    expect(await atomicDb.templateExercises.where('templateId').equals(dayB.id).toArray()).toEqual([])
    expect(
      (await atomicDb.programCycleOverrides.toArray()).some(
        (override) => override.templateExerciseId === slotB.id,
      ),
    ).toBe(false)
    await setProgramDayRestStatus(program.id, dayB.id, true)
    expect(await atomicDb.workoutTemplates.get(dayB.id)).toMatchObject({
      programId: program.id,
      programRevision: program.revision,
      programOrderIndex: 1,
      isRestDay: true,
    })
    await setProgramDayRestStatus(program.id, dayB.id, false)
    expect(await atomicDb.workoutTemplates.get(dayB.id)).toMatchObject({ isRestDay: false })
    expect(await atomicDb.templateExercises.where('templateId').equals(dayB.id).toArray()).toEqual([])
    await expectHistoryUnchanged()

    const restDayId = await addProgramRestDay(program.id, 'Recovery')
    expect(await atomicDb.workoutTemplates.get(restDayId)).toMatchObject({
      name: 'Recovery',
      source: 'manual',
      sourceWorkoutId: null,
      programId: program.id,
      programRevision: program.revision,
      programOrderIndex: 4,
      isRestDay: true,
    })
    expect(await atomicDb.templateExercises.where('templateId').equals(restDayId).toArray()).toEqual([])
    await expectDayOrder([dayA.id, dayB.id, dayC.id, emptyDayId, restDayId])
    await expectCurrentDay(dayB.id)
    await expectHistoryUnchanged()

    await moveProgramDay(program.id, dayA.id, -1)
    await moveProgramDay(program.id, restDayId, 1)
    await expectDayOrder([dayA.id, dayB.id, dayC.id, emptyDayId, restDayId])
    await expectCurrentDay(dayB.id)

    await moveProgramDay(program.id, dayA.id, 1)
    await expectDayOrder([dayB.id, dayA.id, dayC.id, emptyDayId, restDayId])
    await expectCurrentDay(dayB.id)
    await expectHistoryUnchanged()

    const copiedFirstDayId = await duplicateProgramDay(program.id, dayB.id)
    await expectDayOrder([dayB.id, copiedFirstDayId, dayA.id, dayC.id, emptyDayId, restDayId])
    await expectCurrentDay(dayB.id)
    expect(await atomicDb.workoutTemplates.get(copiedFirstDayId)).toMatchObject({
      source: 'manual',
      sourceWorkoutId: null,
      programId: program.id,
      programRevision: program.revision,
      programOrderIndex: 1,
      isRestDay: false,
    })
    expect(await atomicDb.templateExercises.where('templateId').equals(copiedFirstDayId).toArray()).toEqual([])

    const copiedDayId = await duplicateProgramDay(program.id, dayA.id)
    await expectDayOrder([dayB.id, copiedFirstDayId, dayA.id, copiedDayId, dayC.id, emptyDayId, restDayId])
    await expectCurrentDay(dayB.id)
    const copiedDay = await atomicDb.workoutTemplates.get(copiedDayId)
    expect(copiedDay).toMatchObject({
      name: 'Upper day Copy',
      source: 'manual',
      sourceWorkoutId: null,
      programId: program.id,
      programRevision: program.revision,
      programOrderIndex: 3,
      isRestDay: false,
    })
    const copiedSlots = await atomicDb.templateExercises.where('templateId').equals(copiedDayId).sortBy('orderIndex')
    expect(copiedSlots.map((slot) => slot.orderIndex)).toEqual([0, 1])
    expect(copiedSlots.every((slot) => slot.templateId === copiedDayId)).toBe(true)
    const copiedOverride = (await atomicDb.programCycleOverrides.toArray()).find(
      (override) => override.templateExerciseId === copiedSlots[0]?.id,
    )
    expect(copiedOverride).toMatchObject({
      programId: program.id,
      cycleIndex: program.currentCycleIndex,
    })
    expect(copiedOverride?.id).not.toBe(overrideA.id)

    const copiedRestDayId = await duplicateProgramDay(program.id, restDayId)
    await expectDayOrder([dayB.id, copiedFirstDayId, dayA.id, copiedDayId, dayC.id, emptyDayId, restDayId, copiedRestDayId])
    await expectCurrentDay(dayB.id)
    expect(await atomicDb.workoutTemplates.get(copiedRestDayId)).toMatchObject({
      programId: program.id,
      programRevision: program.revision,
      isRestDay: true,
      programOrderIndex: 7,
    })
    expect(await atomicDb.templateExercises.where('templateId').equals(copiedRestDayId).toArray()).toEqual([])
    await expectHistoryUnchanged()

    await renameProgramDay(program.id, copiedDayId, '  Renamed upper  ')
    expect(await atomicDb.workoutTemplates.get(copiedDayId)).toMatchObject({
      name: 'Renamed upper',
      programId: program.id,
      programRevision: program.revision,
    })
    await expectCurrentDay(dayB.id)
    await expectHistoryUnchanged()

    await replaceProgramTemplateExercise(program.id, slotA1.id, replacementExerciseId)
    const replaced = await atomicDb.templateExercises.get(slotA1.id)
    expect(replaced).toMatchObject({
      id: slotA1.id,
      templateId: dayA.id,
      exerciseId: replacementExerciseId,
      orderIndex: 0,
      targetSets: slotA1.targetSets,
      targetReps: slotA1.targetReps,
      targetWeightKg: null,
      warmupSets: null,
    })
    expect(
      (await atomicDb.programCycleOverrides.toArray()).some(
        (override) => override.templateExerciseId === slotA1.id,
      ),
    ).toBe(false)
    expect(
      (await atomicDb.programCycleOverrides.toArray()).some(
        (override) => override.templateExerciseId === copiedSlots[0]?.id,
      ),
    ).toBe(true)
    await expectCurrentDay(dayB.id)
    await expectHistoryUnchanged()

    await updateProgramTemplateExercisePrescription(
      program.id,
      slotA2.id,
      { targetSets: 5, targetWeightKg: 72.5 },
      'this_day',
    )
    expect(await atomicDb.templateExercises.get(slotA2.id)).toMatchObject({
      templateId: dayA.id,
      targetSets: 5,
      targetWeightKg: 72.5,
    })
    await expectCurrentDay(dayB.id)
    await expectHistoryUnchanged()
    await moveProgramTemplateExercise(program.id, slotA1.id, -1)
    await moveProgramTemplateExercise(program.id, slotA2.id, 1)
    expect(
      (await atomicDb.templateExercises.where('templateId').equals(dayA.id).sortBy('orderIndex')).map(
        (slot) => slot.id,
      ),
    ).toEqual([slotA1.id, slotA2.id])
    await moveProgramTemplateExercise(program.id, slotA1.id, 1)
    expect(
      (await atomicDb.templateExercises.where('templateId').equals(dayA.id).sortBy('orderIndex')).map(
        (slot) => slot.id,
      ),
    ).toEqual([slotA2.id, slotA1.id])
    await expectCurrentDay(dayB.id)
    await expectHistoryUnchanged()

    await deleteProgramDay(program.id, copiedDayId)
    await expectDayOrder([dayB.id, copiedFirstDayId, dayA.id, dayC.id, emptyDayId, restDayId, copiedRestDayId])
    await expectCurrentDay(dayB.id)
    expect(await atomicDb.templateExercises.where('templateId').equals(copiedDayId).toArray()).toEqual([])
    await expectHistoryUnchanged()
  })

  it('duplicates legacy and timed overlays with warm-up semantics while preserving a missing current pointer', async () => {
    await expect(duplicateProgramDay('prog-duplicate-missing', 'wt-missing')).rejects.toThrow(
      /program not found/i,
    )

    const program = atomicProgramRecord({
      id: 'prog-duplicate-overlays',
      currentCycleIndex: 1,
      currentTemplateIndex: 1,
      cycleCount: 3,
    })
    const day = tpl({
      id: 'wt-duplicate-overlays',
      name: 'Overlay day',
      source: 'manual',
      sourceWorkoutId: null,
      programId: program.id,
      programOrderIndex: 0,
      programRevision: program.revision,
    })
    // A legacy/malformed current day without an id has no current-template identity, so the
    // operation must preserve the numeric pointer while still duplicating the requested source.
    const currentDay = tpl({
      id: null as never,
      name: 'Legacy current day',
      source: 'manual',
      sourceWorkoutId: null,
      programId: program.id,
      programOrderIndex: 1,
      programRevision: program.revision,
    })
    const legacySource = te({
      id: 'te-duplicate-legacy',
      templateId: day.id,
      exerciseId: ATOMIC_EXERCISE_ID,
      orderIndex: 0,
      warmupSets: [{ reps: 5, weightKg: 40 }],
    })
    const timedSource = te({
      id: 'te-duplicate-timed',
      templateId: day.id,
      exerciseId: EXERCISES[1].id,
      orderIndex: 1,
      targetSets: 2,
      targetReps: null,
      targetWeightKg: null,
      targetDurationS: 30,
      roundDurationsS: [30, 30],
      roundRestSeconds: [10, 10],
      warmupSets: null,
    })
    const legacyOverlay = structuredClone(buildProgramCycleOverrideRecord(
      program.id,
      program.currentCycleIndex,
      legacySource.id,
      { ...legacySource, targetSets: 5 },
      { now: 10, makeId: () => 'pco-duplicate-legacy' },
    ))
    delete legacyOverlay.warmupSets
    const timedOverlay = buildProgramCycleOverrideRecord(
      program.id,
      program.currentCycleIndex,
      timedSource.id,
      { ...timedSource, targetDurationS: 45, warmupSets: [{ reps: 2, weightKg: 20 }] },
      { now: 11, makeId: () => 'pco-duplicate-timed' },
    )
    timedOverlay.warmupSets = [{ reps: 2, weightKg: 20 }]
    const history = atomicWorkoutRecord({
      id: 'w-duplicate-overlay-history',
      status: 'completed',
      source: 'program',
      programId: program.id,
      programTemplateId: day.id,
      programCycleIndex: program.currentCycleIndex,
      completedAt: 1_700_000_100_000,
    })
    const historySlot = we({
      id: 'we-duplicate-overlay-history',
      workoutId: history.id,
      exerciseId: legacySource.exerciseId,
    })
    const historySet = atomicSet(historySlot.id)

    await atomicDb.programs.put(program)
    await atomicDb.workoutTemplates.bulkPut([day, currentDay])
    await atomicDb.templateExercises.bulkPut([legacySource, timedSource])
    await atomicDb.programCycleOverrides.bulkPut([legacyOverlay, timedOverlay])
    await atomicDb.workouts.put(history)
    await atomicDb.workoutExercises.put(historySlot)
    await atomicDb.exerciseSets.put(historySet)
    const historyBefore = await loggedSourceSnapshot()

    const duplicatedDayId = await duplicateProgramDay(program.id, day.id)

    const duplicatedDay = await atomicDb.workoutTemplates.get(duplicatedDayId)
    const duplicatedSlots = await atomicDb.templateExercises
      .where('templateId')
      .equals(duplicatedDayId)
      .sortBy('orderIndex')
    const duplicatedOverrides = (await atomicDb.programCycleOverrides.toArray()).filter(
      (override) => duplicatedSlots.some((slot) => slot.id === override.templateExerciseId),
    )
    const duplicatedLegacySlot = duplicatedSlots[0]
    const duplicatedTimedSlot = duplicatedSlots[1]
    const copiedLegacy = duplicatedOverrides.find(
      (override) => override.templateExerciseId === duplicatedLegacySlot?.id,
    )
    const copiedTimed = duplicatedOverrides.find(
      (override) => override.templateExerciseId === duplicatedTimedSlot?.id,
    )

    expect(duplicatedDay).toMatchObject({
      id: duplicatedDayId,
      name: 'Overlay day Copy',
      programId: program.id,
      programOrderIndex: 1,
      isRestDay: false,
    })
    expect(duplicatedSlots.map((slot) => slot.orderIndex)).toEqual([0, 1])
    expect(duplicatedSlots.map((slot) => slot.templateId)).toEqual([duplicatedDayId, duplicatedDayId])
    expect(duplicatedOverrides).toHaveLength(2)
    expect(copiedLegacy).toMatchObject({
      cycleIndex: legacyOverlay.cycleIndex,
      exerciseId: legacyOverlay.exerciseId,
      targetSets: legacyOverlay.targetSets,
      templateExerciseId: duplicatedLegacySlot?.id,
    })
    expect(copiedLegacy?.id).not.toBe(legacyOverlay.id)
    expect('warmupSets' in (copiedLegacy ?? {})).toBe(false)
    expect(copiedTimed).toMatchObject({
      cycleIndex: timedOverlay.cycleIndex,
      exerciseId: timedOverlay.exerciseId,
      targetDurationS: timedOverlay.targetDurationS,
      templateExerciseId: duplicatedTimedSlot?.id,
      warmupSets: null,
    })
    expect(copiedTimed?.id).not.toBe(timedOverlay.id)

    const updatedSourceDay = await atomicDb.workoutTemplates.get(day.id)
    expect(updatedSourceDay).toMatchObject({ ...day, updatedAt: expect.any(Number) })
    expect(Number(updatedSourceDay?.updatedAt)).toBeGreaterThan(day.updatedAt)
    const updatedCurrentDay = await atomicDb.workoutTemplates.get(currentDay.id)
    expect(updatedCurrentDay).toMatchObject({
      ...currentDay,
      programOrderIndex: 2,
      updatedAt: expect.any(Number),
    })
    expect(Number(updatedCurrentDay?.updatedAt)).toBeGreaterThan(currentDay.updatedAt)
    expect(await atomicDb.templateExercises.bulkGet([legacySource.id, timedSource.id])).toEqual([
      legacySource,
      timedSource,
    ])
    expect(await atomicDb.programCycleOverrides.bulkGet([legacyOverlay.id, timedOverlay.id])).toEqual([
      legacyOverlay,
      timedOverlay,
    ])
    expect(await atomicDb.workouts.get(history.id)).toEqual(history)
    expect(await atomicDb.workoutExercises.get(historySlot.id)).toEqual(historySlot)
    expect(await atomicDb.exerciseSets.get(historySet.id)).toEqual(historySet)
    expect(await loggedSourceSnapshot()).toEqual(historyBefore)
    expect((await atomicDb.programs.get(program.id))?.currentTemplateIndex).toBe(1)
  })

  it('rejects or rolls back day edits without leaving partial source rows', async () => {
    const { program, dayA, slotA1, slotA2 } = await seedProgramDayEditorState()

    const beforeRejectedRest = await programSourceSnapshot()
    await expect(setProgramDayRestStatus(program.id, dayA.id, true)).rejects.toThrow(
      /remove the exercises before marking this day as a rest day/i,
    )
    expect(await programSourceSnapshot()).toEqual(beforeRejectedRest)

    const assertFailedEditRestoresSource = async (operation: () => Promise<unknown>) => {
      const before = await programSourceSnapshot()
      atomicDb.failNext('programs', 'put')
      await expect(operation()).rejects.toThrow(/injected programs\.put failure/i)
      expect(await programSourceSnapshot()).toEqual(before)
    }

    await assertFailedEditRestoresSource(() => addProgramDay(program.id, 'Failed empty day'))
    await assertFailedEditRestoresSource(() => duplicateProgramDay(program.id, dayA.id))
    await assertFailedEditRestoresSource(() => removeProgramTemplateExercise(program.id, slotA1.id))
    await assertFailedEditRestoresSource(() => renameProgramDay(program.id, dayA.id, 'Failed rename'))
    await assertFailedEditRestoresSource(() => replaceProgramTemplateExercise(
      program.id,
      slotA2.id,
      EXERCISES[4].id,
    ))

    const beforeWrongOwner = await programSourceSnapshot()
    await expect(replaceProgramTemplateExercise('wrong-program', slotA1.id, EXERCISES[4].id)).rejects.toThrow(
      /template exercise does not belong to this program|program not found/i,
    )
    expect(await programSourceSnapshot()).toEqual(beforeWrongOwner)

    atomicDb.reset()
    const onlyProgram = atomicProgramRecord({ id: 'prog-only-day' })
    const onlyDay = tpl({
      id: 'wt-only-day',
      programId: onlyProgram.id,
      programOrderIndex: 0,
      programRevision: onlyProgram.revision,
    })
    await atomicDb.programs.put(onlyProgram)
    await atomicDb.workoutTemplates.put(onlyDay)
    const beforeFinalDelete = await programSourceSnapshot()
    await expect(deleteProgramDay(onlyProgram.id, onlyDay.id)).rejects.toThrow(/at least one day/i)
    expect(await programSourceSnapshot()).toEqual(beforeFinalDelete)
  })
})

describe('buildProgramRecord', () => {
  it('sanitizes a program source row without creating logs', () => {
    const program = buildProgramRecord(
      {
        name: '  Upper Lower  ',
        notes: '  start light  ',
        status: 'active',
        source: 'generated',
        cycleCount: 99,
        currentCycleIndex: 50,
        currentTemplateIndex: -3,
        workoutsPerWeek: 20,
        scheduleDays: [3, 1, 1, 99],
        sessionDurationMin: 5,
        trainingSplit: 'upper_lower',
        goal: 'strength',
        gymProfileId: '  gp_1  ',
        deloadMode: 'last_cycle',
      },
      { now: 4000, makeId: idGen() },
    )

    expect(program).toEqual({
      id: 'prog_1',
      name: 'Upper Lower',
      notes: 'start light',
      status: 'active',
      source: 'generated',
      revision: 0,
      cycleCount: 52,
      currentCycleIndex: 50,
      currentTemplateIndex: 0,
      workoutsPerWeek: 14,
      scheduleDays: [1, 3],
      sessionDurationMin: 10,
      trainingSplit: 'upper_lower',
      goal: 'strength',
      focusMuscleTargets: [],
      deprioritizedMuscleGroupIds: [],
      focusExerciseIds: [],
      gymProfileId: 'gp_1',
      deloadMode: 'last_cycle',
      createdAt: 4000,
      updatedAt: 4000,
    })
  })

  it('normalizes a program emphasis snapshot independently from the global plan', () => {
    const program = buildProgramRecord(
      {
        name: 'Focused block',
        cycleCount: 3,
        workoutsPerWeek: 3,
        scheduleDays: [1, 3, 5],
        sessionDurationMin: 45,
        trainingSplit: 'full_body',
        goal: 'build_muscle',
        focusMuscleTargets: [
          { muscleGroupId: 9, points: 3 },
          { muscleGroupId: 1, points: 4 },
        ],
        deprioritizedMuscleGroupIds: [1, 4, 5, 6, 7, 8],
        focusExerciseIds: ['  bench  ', 'bench', '', 'squat', 'deadlift', 'press'],
      },
      { now: 4000, makeId: idGen() },
    )

    expect(program.focusMuscleTargets).toEqual([
      { muscleGroupId: 1, points: 2 },
      { muscleGroupId: 9, points: 3 },
    ])
    expect(program.deprioritizedMuscleGroupIds).toEqual([4, 5, 6, 7, 8])
    expect(program.focusExerciseIds).toEqual(['bench', 'squat', 'deadlift'])
  })
})

describe('normalizeProgramFocusExerciseIds', () => {
  it('trims, deduplicates, preserves order, and caps program focus lifts', () => {
    expect(normalizeProgramFocusExerciseIds([' bench ', 'bench', '', 'squat', 'deadlift', 'press'])).toEqual([
      'bench',
      'squat',
      'deadlift',
    ])
    expect(normalizeProgramFocusExerciseIds(null)).toEqual([])
  })
})

describe('buildProgramGenerationPlan', () => {
  it('applies wizard overrides to a copied plan and preserves the saved plan', () => {
    const source = {
      ...DEFAULT_PLAN,
      focusMuscleTargets: [{ muscleGroupId: 1, points: 1 }],
      deprioritizedMuscleGroupIds: [4],
      activeGymProfileId: 'old-gym',
    }
    const generated = buildProgramGenerationPlan(source, {
      workoutsPerWeek: 20,
      scheduleDays: [5, 1, 5, 99],
      sessionDurationMin: 5,
      trainingSplit: 'push_pull_legs',
      goal: 'strength',
      gymProfileId: null,
      focusMuscleTargets: [{ muscleGroupId: 9, points: 3 }],
      deprioritizedMuscleGroupIds: [1, 2, 2, 99],
      focusExerciseIds: ['  bench  ', 'bench', 'squat'],
    })

    expect(generated).toMatchObject({
      workoutsPerWeek: 14,
      scheduleDays: [1, 5],
      sessionDurationMin: 10,
      trainingSplit: 'push_pull_legs',
      goal: 'strength',
      activeGymProfileId: null,
      focusMuscleTargets: [{ muscleGroupId: 9, points: 3 }],
      deprioritizedMuscleGroupIds: [1, 2],
      focusExercisesEnabled: true,
      focusExerciseIds: ['bench', 'squat'],
    })
    expect(source).toMatchObject({
      workoutsPerWeek: DEFAULT_PLAN.workoutsPerWeek,
      scheduleDays: DEFAULT_PLAN.scheduleDays,
      sessionDurationMin: DEFAULT_PLAN.sessionDurationMin,
      trainingSplit: DEFAULT_PLAN.trainingSplit,
      goal: DEFAULT_PLAN.goal,
      activeGymProfileId: 'old-gym',
      focusMuscleTargets: [{ muscleGroupId: 1, points: 1 }],
      deprioritizedMuscleGroupIds: [4],
    })
  })
})

describe('applyProgramSettingsPatch', () => {
  it('normalizes editable cadence and goal fields without restarting the program', () => {
    const source = buildProgramRecord(
      {
        name: 'Completed block',
        status: 'completed',
        cycleCount: 4,
        currentCycleIndex: 3,
        workoutsPerWeek: 4,
        scheduleDays: [1, 3, 5, 6],
        sessionDurationMin: 45,
        trainingSplit: 'upper_lower',
        goal: 'strength',
      },
      { now: 4000, makeId: idGen() },
    )
    const original = { ...source, scheduleDays: [...source.scheduleDays] }

    const updated = applyProgramSettingsPatch(source, {
      cycleCount: 0,
      workoutsPerWeek: 20,
      scheduleDays: [6, 6, 99],
      sessionDurationMin: 181,
      trainingSplit: 'push_pull_legs',
      goal: 'endurance',
    })

    expect(updated).toEqual({
      ...source,
      cycleCount: 1,
      currentCycleIndex: 0,
      workoutsPerWeek: 14,
      scheduleDays: [6],
      sessionDurationMin: 180,
      trainingSplit: 'push_pull_legs',
      goal: 'endurance',
    })
    expect(source).toEqual(original)
    expect(updated.status).toBe('completed')
  })

  it('retains a valid source schedule when the patch cannot provide one', () => {
    const source = buildProgramRecord(
      {
        name: 'Program',
        cycleCount: 2,
        workoutsPerWeek: 3,
        scheduleDays: [2, 4],
        sessionDurationMin: 30,
        trainingSplit: 'full_body',
        goal: 'build_muscle',
      },
      { now: 4000, makeId: idGen() },
    )

    expect(applyProgramSettingsPatch(source, { scheduleDays: null }).scheduleDays).toEqual([2, 4])
    expect(() => applyProgramSettingsPatch(source, { trainingSplit: 'invalid' as never })).toThrow(
      /invalid program training split/i,
    )
    expect(() => applyProgramSettingsPatch(source, { goal: 'invalid' as never })).toThrow(
      /invalid program goal/i,
    )
  })

  it('normalizes editable program emphasis without mutating the stored source arrays', () => {
    const source = buildProgramRecord(
      {
        name: 'Emphasis block',
        cycleCount: 4,
        workoutsPerWeek: 3,
        scheduleDays: [1, 3, 5],
        sessionDurationMin: 45,
        trainingSplit: 'full_body',
        goal: 'build_muscle',
        focusMuscleTargets: [{ muscleGroupId: 1, points: 2 }],
        deprioritizedMuscleGroupIds: [4],
        focusExerciseIds: ['bench', 'squat'],
      },
      { now: 4000, makeId: idGen() },
    )
    const original = {
      ...source,
      focusMuscleTargets: source.focusMuscleTargets?.map((item) => ({ ...item })),
      deprioritizedMuscleGroupIds: [...(source.deprioritizedMuscleGroupIds ?? [])],
    }

    const updated = applyProgramSettingsPatch(source, {
      focusMuscleTargets: [
        { muscleGroupId: 9, points: 2 },
        { muscleGroupId: 1, points: 4 },
      ],
      deprioritizedMuscleGroupIds: [1, 2, 3, 4, 5, 6],
      focusExerciseIds: ['  deadlift  ', 'deadlift', 'squat', 'bench', 'press'],
    })

    expect(updated.focusMuscleTargets).toEqual([
      { muscleGroupId: 1, points: 3 },
      { muscleGroupId: 9, points: 2 },
    ])
    expect(updated.deprioritizedMuscleGroupIds).toEqual([2, 3, 4, 5, 6])
    expect(updated.focusExerciseIds).toEqual(['deadlift', 'squat', 'bench'])
    expect(source).toEqual(original)

    const cleared = applyProgramSettingsPatch(updated, {
      focusMuscleTargets: null,
      deprioritizedMuscleGroupIds: [],
      focusExerciseIds: null,
    })
    expect(cleared.focusMuscleTargets).toEqual([])
    expect(cleared.deprioritizedMuscleGroupIds).toEqual([])
    expect(cleared.focusExerciseIds).toEqual([])
  })
})

describe('assertProgramCanBeActivated', () => {
  it('allows library or active programs', () => {
    expect(() => assertProgramCanBeActivated({ status: 'library' })).not.toThrow()
    expect(() => assertProgramCanBeActivated({ status: 'active' })).not.toThrow()
  })

  it('blocks archived and completed programs', () => {
    expect(() => assertProgramCanBeActivated({ status: 'archived' })).toThrow(/restore/i)
    expect(() => assertProgramCanBeActivated({ status: 'completed' })).toThrow(/duplicate/i)
  })
})

describe('advanceProgramPointer', () => {
  const activeProgram = () =>
    buildProgramRecord(
      {
        name: 'Program',
        status: 'active',
        cycleCount: 2,
        workoutsPerWeek: 3,
        scheduleDays: [1, 3, 5],
        sessionDurationMin: 45,
        trainingSplit: 'upper_lower',
        goal: 'build_muscle',
      },
      { now: 4000, makeId: idGen() },
    )

  it('advances to the next program day inside the same cycle', () => {
    expect(advanceProgramPointer(activeProgram(), 3)).toEqual({
      currentCycleIndex: 0,
      currentTemplateIndex: 1,
      status: 'active',
    })
  })

  it('wraps to the next cycle after the last day', () => {
    const program = activeProgram()
    program.currentTemplateIndex = 2

    expect(advanceProgramPointer(program, 3)).toEqual({
      currentCycleIndex: 1,
      currentTemplateIndex: 0,
      status: 'active',
    })
  })

  it('marks the program completed after the final day of the final cycle', () => {
    const program = activeProgram()
    program.currentCycleIndex = 1
    program.currentTemplateIndex = 2

    expect(advanceProgramPointer(program, 3)).toEqual({
      currentCycleIndex: 1,
      currentTemplateIndex: 2,
      status: 'completed',
    })
  })

  it('rejects programs with no days', () => {
    expect(() => advanceProgramPointer(activeProgram(), 0)).toThrow(/no workout days/i)
  })
})

/*
 * The remaining untested exports found by the name scan in task 508.
 *
 * A revision number decides whether a program's generated workouts are still current, so a
 * normalizer that quietly accepts junk lets a stale session be handed to the lifter as though it
 * had just been planned. Legacy rows predate the field entirely, which is why "absent" has to mean
 * revision zero rather than `undefined` leaking to callers.
 */
describe('program revision helpers', () => {
  it('treats anything that is not a finite number as revision zero', () => {
    expect(normalizeProgramRevision(undefined)).toBe(0)
    expect(normalizeProgramRevision(null)).toBe(0)
    expect(normalizeProgramRevision(Number.NaN)).toBe(0)
    expect(normalizeProgramRevision(Number.POSITIVE_INFINITY)).toBe(0)
    // A stored row can carry a string if it was hand-edited or restored from a loose backup.
    expect(normalizeProgramRevision('3' as unknown as number)).toBe(0)
  })

  it('never returns a negative revision', () => {
    // Clamped, not rejected: a negative revision would compare as older than every real one.
    expect(normalizeProgramRevision(-1)).toBe(0)
    expect(normalizeProgramRevision(-99)).toBe(0)
    expect(normalizeProgramRevision(0)).toBe(0)
  })

  it('rounds a fractional revision, asserted from both sides of the boundary', () => {
    expect(normalizeProgramRevision(0.4)).toBe(0)
    expect(normalizeProgramRevision(0.5)).toBe(1)
    expect(normalizeProgramRevision(2.49)).toBe(2)
    expect(normalizeProgramRevision(2.5)).toBe(3)
  })

  it('passes a whole revision through unchanged', () => {
    expect(normalizeProgramRevision(7)).toBe(7)
  })

  it('reports a program that has never been revised as revision zero', () => {
    expect(programRevisionOf({ revision: undefined } as Pick<Program, 'revision'>)).toBe(0)
    expect(programRevisionOf({ revision: 4 } as Pick<Program, 'revision'>)).toBe(4)
  })
})
