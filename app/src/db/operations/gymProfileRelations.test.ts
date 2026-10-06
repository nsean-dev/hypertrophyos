// @vitest-environment node
import 'fake-indexeddb/auto'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { db } from '../db'
import {
  addExerciseToWorkout,
  addProgramDay,
  addProgramTemplateExercise,
  createGeneratedProgram,
  createProgramFromScratch,
  createProgramFromTemplates,
  createStarterProgram,
  createWorkout,
  deleteGymProfile,
  duplicateProgram,
  exportHypertrophyOSBackup,
  parseHypertrophyOSBackupJson,
  savePlanAsGymProfile,
  saveWorkoutAsTemplate,
} from '../operations'

const input = {
  name: 'Gym-linked program', cycleCount: 4, workoutsPerWeek: 3,
  scheduleDays: [1, 3, 5], sessionDurationMin: 45,
  trainingSplit: 'full_body' as const, goal: 'build_muscle' as const,
}

describe('program gym-profile ownership', () => {
  beforeEach(async () => {
    await db.delete()
    await db.open()
  })
  afterEach(async () => {
    vi.restoreAllMocks()
    await db.delete()
  })

  it('detaches all linked programs while preserving another active gym and the program source', async () => {
    const gymProfileId = await savePlanAsGymProfile('Program gym')
    const programId = await createProgramFromScratch({ ...input, gymProfileId })
    const dayId = await addProgramDay(programId, 'Preserved day')
    await addProgramTemplateExercise(programId, dayId, 'Barbell_Bench_Press_-_Medium_Grip')
    const secondProgramId = await createProgramFromScratch({ ...input, name: 'Second program', gymProfileId })
    const otherGymId = await savePlanAsGymProfile('Other gym')
    const otherProgramId = await createProgramFromScratch({ ...input, name: 'Other gym program', gymProfileId: otherGymId })
    const before = (await db.programs.get(programId))!
    const otherBefore = await db.programs.get(otherProgramId)
    const daysBefore = await db.workoutTemplates.toArray()
    const prescriptionsBefore = await db.templateExercises.toArray()

    await deleteGymProfile(gymProfileId)

    const after = (await db.programs.get(programId))!
    expect(after).toEqual({ ...before, gymProfileId: null, updatedAt: after.updatedAt })
    expect((await db.programs.get(secondProgramId))!.gymProfileId).toBeNull()
    expect(await db.programs.get(otherProgramId)).toEqual(otherBefore)
    expect(await db.workoutTemplates.toArray()).toEqual(daysBefore)
    expect(await db.templateExercises.toArray()).toEqual(prescriptionsBefore)
    expect((await db.planConfig.get('singleton'))!.activeGymProfileId).toBe(otherGymId)
    expect(await db.gymProfiles.get(gymProfileId)).toBeUndefined()
    expect(await db.gymEquipment.where({ gymProfileId }).count()).toBe(0)
    parseHypertrophyOSBackupJson(await exportHypertrophyOSBackup())
  })

  it('rolls back profile deletion when detaching a program fails', async () => {
    const gymProfileId = await savePlanAsGymProfile('Retained gym')
    await createProgramFromScratch({ ...input, gymProfileId })
    const before = JSON.parse(await exportHypertrophyOSBackup()).data
    vi.spyOn(db.programs, 'bulkPut').mockRejectedValueOnce(new Error('Program write failed'))

    await expect(deleteGymProfile(gymProfileId)).rejects.toThrow('Program write failed')

    expect(JSON.parse(await exportHypertrophyOSBackup()).data).toEqual(before)
  })

  it('rejects a stale gym selection before creating a program', async () => {
    const gymProfileId = await savePlanAsGymProfile('Deleted while authoring')
    await deleteGymProfile(gymProfileId)

    await expect(createProgramFromScratch({ ...input, gymProfileId })).rejects.toThrow(/gym profile.*not found/i)

    expect(await db.programs.count()).toBe(0)
    parseHypertrophyOSBackupJson(await exportHypertrophyOSBackup())
  })

  it('keeps backups valid when duplication races with gym deletion', async () => {
    const gymProfileId = await savePlanAsGymProfile('Duplication gym')
    const programId = await createProgramFromScratch({ ...input, gymProfileId })

    const outcomes = await Promise.allSettled([duplicateProgram(programId), deleteGymProfile(gymProfileId)])

    expect(outcomes[1].status).toBe('fulfilled')
    if (outcomes[0].status === 'rejected') {
      expect(outcomes[0].reason.message).toMatch(/gym profile.*not found/i)
    }
    expect((await db.programs.toArray()).every(program => program.gymProfileId == null)).toBe(true)
    parseHypertrophyOSBackupJson(await exportHypertrophyOSBackup())
  })

  it('rejects a stale gym for saved-workout creation without copying any days', async () => {
    const workoutId = await createWorkout('Template source')
    await addExerciseToWorkout(workoutId, 'Barbell_Bench_Press_-_Medium_Grip')
    const templateId = await saveWorkoutAsTemplate(workoutId)
    const gymProfileId = await savePlanAsGymProfile('Template gym')
    await deleteGymProfile(gymProfileId)
    const before = JSON.parse(await exportHypertrophyOSBackup()).data

    await expect(createProgramFromTemplates({ ...input, gymProfileId, templateIds: [templateId] }))
      .rejects.toThrow(/gym profile.*not found/i)

    expect(JSON.parse(await exportHypertrophyOSBackup()).data).toEqual(before)
  })

  it.each(['starter', 'generated'] as const)(
    'keeps backups valid when %s creation races with gym deletion',
    async (kind) => {
      const gymProfileId = await savePlanAsGymProfile('Creation gym')
      const creation = kind === 'starter'
        ? createStarterProgram('starter-full-body')
        : createGeneratedProgram({ ...input, gymProfileId })

      const outcomes = await Promise.allSettled([creation, deleteGymProfile(gymProfileId)])

      expect(outcomes[1].status).toBe('fulfilled')
      if (outcomes[0].status === 'rejected') {
        expect(outcomes[0].reason.message).toMatch(/gym profile.*not found/i)
        expect(await db.programs.count()).toBe(0)
        expect(await db.workoutTemplates.count()).toBe(0)
        expect(await db.templateExercises.count()).toBe(0)
      }
      expect((await db.programs.toArray()).every(program => program.gymProfileId == null)).toBe(true)
      parseHypertrophyOSBackupJson(await exportHypertrophyOSBackup())
    },
  )
})
