import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Exercise, Program, TemplateExercise, WorkoutExercise, WorkoutTemplate } from '../types'

const mocks = vi.hoisted(() => ({
  db: {
    transaction: vi.fn(),
    workoutExercises: {
      get: vi.fn(),
      put: vi.fn(),
    },
    workoutTemplates: {
      get: vi.fn(),
      put: vi.fn(),
      bulkPut: vi.fn(),
      where: vi.fn(),
    },
    programs: {
      get: vi.fn(),
      put: vi.fn(),
    },
    templateExercises: {
      get: vi.fn(),
      toArray: vi.fn(),
      put: vi.fn(),
      bulkPut: vi.fn(),
      delete: vi.fn(),
      where: vi.fn(),
    },
    programCycleOverrides: {
      where: vi.fn(),
      delete: vi.fn(),
      bulkDelete: vi.fn(),
      add: vi.fn(),
      put: vi.fn(),
      bulkPut: vi.fn(),
    },
    exerciseSets: {
      where: vi.fn(),
    },
  },
  getExercise: vi.fn(),
}))

vi.mock('./db', () => ({
  db: mocks.db,
  newId: vi.fn(() => 'id'),
  getSettings: vi.fn(),
  getPlanConfig: vi.fn(),
  updateSettings: vi.fn(),
  updatePlanConfig: vi.fn(),
  MAX_FOCUS_EXERCISES: 3,
  DEFAULT_SETTINGS: {},
  DEFAULT_PLAN: {},
}))

vi.mock('./content', () => ({
  findExerciseByName: vi.fn(),
  getExercise: mocks.getExercise,
  EXERCISES: [],
}))

const {
  buildReplacedTemplateExercise,
  buildReplacedWorkoutExercise,
  moveProgramTemplateExercise,
  replaceProgramCycleExercise,
  removeProgramTemplateExercise,
  replaceProgramTemplateExercise,
  replaceTemplateExercise,
  replaceWorkoutExercise,
  updateProgramSettings,
  updateProgramTemplateExercisePrescription,
} = await import('./operations')

const currentExercise: Exercise = {
  id: 'current',
  name: 'Current',
  force: 'push',
  level: 'intermediate',
  mechanic: 'compound',
  equipment: 'barbell',
  category: 'strength',
  instructions: [],
  images: [],
  muscles: [],
  isCustom: false,
  source: 'test',
}

const replacementExercise: Exercise = { ...currentExercise, id: 'replacement', name: 'Replacement' }

const template: WorkoutTemplate = {
  id: 'wt-1',
  name: 'Upper day',
  notes: null,
  source: 'from_workout',
  sourceWorkoutId: 'w-old',
  programId: null,
  programOrderIndex: null,
  createdAt: 1,
  updatedAt: 2,
}

const templateSlot: TemplateExercise = {
  id: 'te-1',
  templateId: template.id,
  exerciseId: currentExercise.id,
  orderIndex: 1,
  isFocus: true,
  supersetGroup: 2,
  targetSets: 4,
  targetReps: 8,
  targetWeightKg: 80,
  targetRir: null,
  targetDurationS: 30,
  warmupSets: [{ reps: 5, weightKg: 40 }],
  restSeconds: 120,
}

const slot: WorkoutExercise = {
  id: 'we-1',
  workoutId: 'workout-1',
  exerciseId: currentExercise.id,
  orderIndex: 2,
  isFocus: true,
  supersetGroup: 1,
  targetSets: 4,
  targetReps: 8,
  targetWeightKg: 80,
  targetDurationS: 30,
  warmupSets: [{ reps: 5, weightKg: 40 }],
  restSeconds: 120,
  progressionAction: 'increase_weight',
  progressionReasons: ['Add load next time.'],
  selectionReasons: ['Primary mover for Chest.'],
}

const program: Program = {
  id: 'prog-1',
  name: 'Strength block',
  notes: null,
  status: 'library',
  source: 'manual',
  cycleCount: 4,
  currentCycleIndex: 0,
  currentTemplateIndex: 0,
  workoutsPerWeek: 4,
  scheduleDays: [1, 3, 5, 6],
  sessionDurationMin: 45,
  trainingSplit: 'upper_lower',
  goal: 'strength',
  gymProfileId: null,
  deloadMode: 'none',
  createdAt: 1,
  updatedAt: 2,
}

describe('replaceWorkoutExercise', () => {
  beforeEach(() => {
    mocks.getExercise.mockReset().mockReturnValue(replacementExercise)
    mocks.db.workoutExercises.get.mockReset().mockResolvedValue(slot)
    mocks.db.workoutExercises.put.mockReset().mockResolvedValue(undefined)
    mocks.db.workoutTemplates.get.mockReset().mockResolvedValue(template)
    mocks.db.workoutTemplates.put.mockReset().mockResolvedValue(undefined)
    mocks.db.workoutTemplates.bulkPut.mockReset().mockResolvedValue(undefined)
    mocks.db.workoutTemplates.where.mockReset().mockReturnValue({
      equals: vi.fn().mockReturnValue({ toArray: vi.fn().mockResolvedValue([]) }),
    })
    mocks.db.programs.get.mockReset().mockResolvedValue(program)
    mocks.db.programs.put.mockReset().mockResolvedValue(undefined)
    mocks.db.templateExercises.get.mockReset().mockResolvedValue(templateSlot)
    mocks.db.templateExercises.put.mockReset().mockResolvedValue(undefined)
    mocks.db.templateExercises.bulkPut.mockReset().mockResolvedValue(undefined)
    mocks.db.templateExercises.delete.mockReset().mockResolvedValue(undefined)
    mocks.db.templateExercises.toArray.mockReset().mockResolvedValue([])
    mocks.db.templateExercises.where.mockReset()
    mocks.db.programCycleOverrides.where.mockReset().mockReturnValue({
      equals: vi.fn().mockReturnValue({
        filter: vi.fn().mockReturnValue({ toArray: vi.fn().mockResolvedValue([]) }),
        toArray: vi.fn().mockResolvedValue([]),
      }),
      filter: vi.fn().mockReturnValue({ toArray: vi.fn().mockResolvedValue([]) }),
    })
    mocks.db.programCycleOverrides.delete.mockReset().mockResolvedValue(undefined)
    mocks.db.programCycleOverrides.bulkDelete.mockReset().mockResolvedValue(undefined)
    mocks.db.programCycleOverrides.add.mockReset().mockResolvedValue(undefined)
    mocks.db.programCycleOverrides.put.mockReset().mockResolvedValue(undefined)
    mocks.db.programCycleOverrides.bulkPut.mockReset().mockResolvedValue(undefined)
    mocks.db.exerciseSets.where.mockReset().mockReturnValue({
      count: vi.fn().mockResolvedValue(0),
    })
    mocks.db.transaction.mockReset().mockImplementation(async (...args: unknown[]) => {
      const callback = args.at(-1)
      if (typeof callback !== 'function') throw new Error('transaction callback missing')
      return callback()
    })
  })

  it('preserves the slot while clearing old exercise-specific prescription advice', async () => {
    await replaceWorkoutExercise(slot.id, replacementExercise.id)

    expect(mocks.db.workoutExercises.put).toHaveBeenCalledWith({
      ...slot,
      exerciseId: replacementExercise.id,
      targetWeightKg: null,
      targetDurationS: null,
      roundDurationsS: null,
      roundRestSeconds: null,
      warmupSets: null,
      tempoNotes: null,
      progressionAction: null,
      progressionReasons: [],
      selectionReasons: [],
    })
  })

  it('rejects replacement after a set is logged without writing the slot', async () => {
    mocks.db.exerciseSets.where.mockReturnValue({ count: vi.fn().mockResolvedValue(1) })

    await expect(replaceWorkoutExercise(slot.id, replacementExercise.id)).rejects.toThrow(
      'Cannot replace an exercise after a set has been logged.',
    )
    expect(mocks.db.workoutExercises.put).not.toHaveBeenCalled()
  })

  it('rejects unknown and same-exercise replacements', async () => {
    mocks.getExercise.mockReturnValue(undefined)
    await expect(replaceWorkoutExercise(slot.id, 'missing')).rejects.toThrow(
      'Replacement exercise was not found.',
    )
    expect(mocks.db.transaction).not.toHaveBeenCalled()

    mocks.getExercise.mockReturnValue(currentExercise)
    await expect(replaceWorkoutExercise(slot.id, currentExercise.id)).rejects.toThrow(
      'Replacement exercise must differ from the current exercise.',
    )
    expect(mocks.db.workoutExercises.put).not.toHaveBeenCalled()
  })

  it('updates program settings atomically while preserving status and leaving templates untouched', async () => {
    const completedProgram = { ...program, status: 'completed' as const, currentCycleIndex: 3 }
    mocks.db.programs.get.mockResolvedValue(completedProgram)

    await updateProgramSettings('prog-1', {
      cycleCount: 1,
      workoutsPerWeek: 0,
      scheduleDays: [6, 6, 99],
      sessionDurationMin: 999,
      trainingSplit: 'push_pull_legs',
      goal: 'endurance',
      focusExerciseIds: ['  bench  ', 'bench', 'squat'],
    })

    expect(mocks.db.programs.put).toHaveBeenCalledWith({
      ...completedProgram,
      cycleCount: 1,
      currentCycleIndex: 0,
      workoutsPerWeek: 1,
      scheduleDays: [6],
      sessionDurationMin: 180,
      trainingSplit: 'push_pull_legs',
      goal: 'endurance',
      focusMuscleTargets: [],
      deprioritizedMuscleGroupIds: [],
      focusExerciseIds: ['bench', 'squat'],
      updatedAt: expect.any(Number),
    })
    expect(mocks.db.workoutTemplates.put).not.toHaveBeenCalled()
    expect(mocks.db.templateExercises.put).not.toHaveBeenCalled()
    expect(mocks.db.templateExercises.bulkPut).not.toHaveBeenCalled()
  })

  it('builds a replacement as a pure, non-mutating operation', () => {
    const next = buildReplacedWorkoutExercise(slot, replacementExercise.id)

    expect(next).toEqual({
      ...slot,
      exerciseId: replacementExercise.id,
      targetWeightKg: null,
      targetDurationS: null,
      roundDurationsS: null,
      roundRestSeconds: null,
      warmupSets: null,
      tempoNotes: null,
      progressionAction: null,
      progressionReasons: [],
      selectionReasons: [],
    })
    expect(slot.exerciseId).toBe(currentExercise.id)
  })

  it('replaces a saved template slot without transferring movement-specific advice', async () => {
    await replaceTemplateExercise(templateSlot.id, replacementExercise.id)

    expect(mocks.db.templateExercises.put).toHaveBeenCalledWith({
      ...templateSlot,
      exerciseId: replacementExercise.id,
      targetWeightKg: null,
      targetDurationS: null,
      roundDurationsS: null,
      roundRestSeconds: null,
      warmupSets: null,
      tempoNotes: null,
    })
    expect(mocks.db.workoutTemplates.put).toHaveBeenCalledWith({
      ...template,
      updatedAt: expect.any(Number),
    })
  })

  it('rejects unknown and program-owned saved-template replacements', async () => {
    mocks.getExercise.mockReturnValue(undefined)
    await expect(replaceTemplateExercise(templateSlot.id, 'missing')).rejects.toThrow(
      'Replacement exercise was not found.',
    )
    expect(mocks.db.transaction).not.toHaveBeenCalled()

    mocks.getExercise.mockReturnValue(replacementExercise)
    mocks.db.workoutTemplates.get.mockResolvedValue({ ...template, programId: 'prog-1' })
    await expect(replaceTemplateExercise(templateSlot.id, replacementExercise.id)).rejects.toThrow(
      /program editor/i,
    )
    expect(mocks.db.templateExercises.put).not.toHaveBeenCalled()
  })

  it('updates a program-day prescription and its owning timestamps atomically', async () => {
    const programTemplate = { ...template, programId: program.id, programOrderIndex: 0 }
    mocks.db.workoutTemplates.get.mockResolvedValue(programTemplate)

    await updateProgramTemplateExercisePrescription(program.id, templateSlot.id, {
      targetSets: 5,
      targetReps: 6,
      targetWeightKg: 82.5,
      restSeconds: 150,
    })

    expect(mocks.db.templateExercises.put).toHaveBeenCalledWith({
      ...templateSlot,
      targetSets: 5,
      targetReps: null,
      targetWeightKg: null,
      setType: null,
      minReps: null,
      maxReps: null,
      progressionMode: null,
      tempoNotes: null,
      targetRir: null,
      roundDurationsS: null,
      roundRestSeconds: null,
      warmupSets: null,
      restSeconds: 150,
    })
    expect(mocks.db.workoutTemplates.put).toHaveBeenCalledWith({
      ...programTemplate,
      updatedAt: expect.any(Number),
    })
    expect(mocks.db.programs.put).toHaveBeenCalledWith({
      ...program,
      updatedAt: expect.any(Number),
    })
    const templateTimestamp = mocks.db.workoutTemplates.put.mock.calls[0][0].updatedAt
    const programTimestamp = mocks.db.programs.put.mock.calls[0][0].updatedAt
    expect(programTimestamp).toBe(templateTimestamp)
  })

  it('applies an all-program prescription to matching slots and touched day timestamps', async () => {
    const programTemplate = { ...template, programId: program.id, programOrderIndex: 0 }
    const secondProgramTemplate = {
      ...template,
      id: 'wt-2',
      programId: program.id,
      programOrderIndex: 1,
    }
    const matchingSlot = { ...templateSlot, id: 'te-2', templateId: secondProgramTemplate.id }
    const unrelatedSlot = {
      ...templateSlot,
      id: 'te-3',
      templateId: secondProgramTemplate.id,
      exerciseId: replacementExercise.id,
    }
    mocks.db.workoutTemplates.get.mockResolvedValue(programTemplate)
    mocks.db.workoutTemplates.where.mockReturnValue({
      equals: vi.fn().mockReturnValue({
        toArray: vi.fn().mockResolvedValue([programTemplate, secondProgramTemplate]),
      }),
    })
    mocks.db.templateExercises.where.mockReturnValue({
      anyOf: vi.fn().mockReturnValue({
        toArray: vi.fn().mockResolvedValue([templateSlot, matchingSlot, unrelatedSlot]),
      }),
    })

    await updateProgramTemplateExercisePrescription(
      program.id,
      templateSlot.id,
      { targetSets: 5 },
      'all_program',
    )

    const [updatedSlots] = mocks.db.templateExercises.bulkPut.mock.calls[0]
    expect(updatedSlots).toHaveLength(2)
    expect(updatedSlots).toEqual(expect.arrayContaining([
      expect.objectContaining({ id: templateSlot.id, exerciseId: currentExercise.id, targetSets: 5 }),
      expect.objectContaining({ id: matchingSlot.id, exerciseId: currentExercise.id, targetSets: 5 }),
    ]))
    const [updatedTemplates] = mocks.db.workoutTemplates.bulkPut.mock.calls[0]
    expect(updatedTemplates).toEqual([
      { ...programTemplate, updatedAt: expect.any(Number) },
      { ...secondProgramTemplate, updatedAt: expect.any(Number) },
    ])
    expect(mocks.db.programs.put).toHaveBeenCalledWith({
      ...program,
      updatedAt: updatedTemplates[0].updatedAt,
    })
    expect(mocks.db.templateExercises.put).not.toHaveBeenCalled()
  })

  it('stores a current-cycle overlay without mutating the base template', async () => {
    const programTemplate = { ...template, programId: program.id, programOrderIndex: 0 }
    const currentSlot = { ...templateSlot, targetDurationS: null }
    mocks.db.workoutTemplates.get.mockResolvedValue(programTemplate)
    mocks.db.templateExercises.get.mockResolvedValue(currentSlot)

    await updateProgramTemplateExercisePrescription(
      program.id,
      currentSlot.id,
      { targetSets: 5, targetReps: 6, targetWeightKg: 82.5, restSeconds: 150 },
      'current_cycle',
    )

    expect(mocks.db.programCycleOverrides.put).not.toHaveBeenCalled()
    expect(mocks.db.programCycleOverrides.add).toHaveBeenCalledWith(expect.objectContaining({
      id: 'id',
      programId: program.id,
      cycleIndex: 0,
      templateExerciseId: currentSlot.id,
      targetSets: 5,
      targetReps: 6,
      targetWeightKg: 82.5,
      restSeconds: 150,
    }))
    expect(mocks.db.templateExercises.put).not.toHaveBeenCalled()
    expect(mocks.db.programs.put).toHaveBeenCalledWith({
      ...program,
      updatedAt: expect.any(Number),
    })
  })

  it('preserves a cycle-only replacement when editing its overlay prescription', async () => {
    const programTemplate = { ...template, programId: program.id, programOrderIndex: 0 }
    const currentSlot = { ...templateSlot, targetDurationS: null }
    const existingOverlay = {
      id: 'pco-1',
      programId: program.id,
      cycleIndex: 0,
      templateExerciseId: currentSlot.id,
      exerciseId: replacementExercise.id,
      targetSets: currentSlot.targetSets,
      targetReps: currentSlot.targetReps,
      targetWeightKg: null,
      setType: null,
      minReps: null,
      maxReps: null,
      progressionMode: null,
      tempoNotes: null,
      targetRir: null,
      targetDurationS: null,
      roundDurationsS: null,
      roundRestSeconds: null,
      restSeconds: currentSlot.restSeconds,
      createdAt: 3,
      updatedAt: 4,
    }
    mocks.db.workoutTemplates.get.mockResolvedValue(programTemplate)
    mocks.db.templateExercises.get.mockResolvedValue(currentSlot)
    mocks.db.programCycleOverrides.where.mockReturnValue({
      equals: vi.fn().mockReturnValue({
        filter: vi.fn().mockReturnValue({ toArray: vi.fn().mockResolvedValue([existingOverlay]) }),
      }),
    })

    await updateProgramTemplateExercisePrescription(
      program.id,
      currentSlot.id,
      { targetSets: 5 },
      'current_cycle',
    )

    expect(mocks.db.programCycleOverrides.put).toHaveBeenCalledWith(expect.objectContaining({
      id: existingOverlay.id,
      exerciseId: replacementExercise.id,
      targetSets: 5,
    }))
    expect(mocks.db.programCycleOverrides.add).not.toHaveBeenCalled()
    expect(mocks.db.programCycleOverrides.delete).not.toHaveBeenCalled()
    expect(mocks.db.templateExercises.put).not.toHaveBeenCalled()
  })

  it('replaces a program-day exercise and updates both source timestamps atomically', async () => {
    const programTemplate = { ...template, programId: program.id, programOrderIndex: 0 }
    mocks.db.workoutTemplates.get.mockResolvedValue(programTemplate)

    await replaceProgramTemplateExercise(program.id, templateSlot.id, replacementExercise.id)

    expect(mocks.db.templateExercises.put).toHaveBeenCalledWith({
      ...templateSlot,
      exerciseId: replacementExercise.id,
      targetWeightKg: null,
      targetDurationS: null,
      roundDurationsS: null,
      roundRestSeconds: null,
      warmupSets: null,
      tempoNotes: null,
    })
    expect(mocks.db.workoutTemplates.put).toHaveBeenCalledWith({
      ...programTemplate,
      updatedAt: expect.any(Number),
    })
    expect(mocks.db.programs.put).toHaveBeenCalledWith({
      ...program,
      updatedAt: expect.any(Number),
    })
    const templateTimestamp = mocks.db.workoutTemplates.put.mock.calls[0][0].updatedAt
    const programTimestamp = mocks.db.programs.put.mock.calls[0][0].updatedAt
    expect(programTimestamp).toBe(templateTimestamp)
  })

  it('replaces a program-day exercise only in the current cycle overlay', async () => {
    const programTemplate = { ...template, programId: program.id, programOrderIndex: 0 }
    const currentSlot = { ...templateSlot, targetDurationS: null }
    mocks.db.workoutTemplates.get.mockResolvedValue(programTemplate)
    mocks.db.templateExercises.get.mockResolvedValue(currentSlot)

    await replaceProgramCycleExercise(program.id, currentSlot.id, replacementExercise.id)

    expect(mocks.db.templateExercises.put).not.toHaveBeenCalled()
    expect(mocks.db.programCycleOverrides.put).not.toHaveBeenCalled()
    expect(mocks.db.programCycleOverrides.add).toHaveBeenCalledWith(expect.objectContaining({
      id: 'id',
      programId: program.id,
      cycleIndex: 0,
      templateExerciseId: currentSlot.id,
      exerciseId: replacementExercise.id,
      targetSets: currentSlot.targetSets,
      targetReps: currentSlot.targetReps,
      targetWeightKg: null,
      targetDurationS: null,
      restSeconds: currentSlot.restSeconds,
    }))
    expect(mocks.db.programs.put).toHaveBeenCalledWith({
      ...program,
      updatedAt: expect.any(Number),
    })
  })

  it('rejects a slot that is not owned by the supplied program without writing', async () => {
    await expect(
      updateProgramTemplateExercisePrescription(program.id, templateSlot.id, { targetSets: 5 }),
    ).rejects.toThrow('Template exercise does not belong to this program.')
    expect(mocks.db.templateExercises.put).not.toHaveBeenCalled()
    expect(mocks.db.programs.put).not.toHaveBeenCalled()
  })

  it('rejects an unknown program replacement before opening a transaction', async () => {
    mocks.getExercise.mockReturnValue(undefined)

    await expect(
      replaceProgramTemplateExercise(program.id, templateSlot.id, 'missing'),
    ).rejects.toThrow('Replacement exercise was not found.')
    expect(mocks.db.transaction).not.toHaveBeenCalled()
  })

  it('moves a program slot while preserving identity and updating both source timestamps', async () => {
    const programTemplate = { ...template, programId: program.id, source: 'manual' as const, sourceWorkoutId: null }
    const secondSlot = { ...templateSlot, id: 'te-2', orderIndex: 0, exerciseId: replacementExercise.id }
    mocks.db.workoutTemplates.get.mockResolvedValue(programTemplate)
    mocks.db.templateExercises.where.mockReturnValue({
      equals: vi.fn().mockReturnValue({
        sortBy: vi.fn().mockResolvedValue([secondSlot, templateSlot]),
      }),
    })

    await moveProgramTemplateExercise(program.id, templateSlot.id, -1)

    expect(mocks.db.templateExercises.bulkPut).toHaveBeenCalledWith([
      { ...templateSlot, orderIndex: 0 },
      { ...secondSlot, orderIndex: 1 },
    ])
    expect(mocks.db.workoutTemplates.put).toHaveBeenCalledWith({
      ...programTemplate,
      updatedAt: expect.any(Number),
    })
    expect(mocks.db.programs.put).toHaveBeenCalledWith({
      ...program,
      updatedAt: expect.any(Number),
    })
  })

  it('removes a program slot, cleans its overlays, and permits an empty authoring day', async () => {
    const programTemplate = { ...template, programId: program.id, source: 'manual' as const, sourceWorkoutId: null }
    const overlay = { id: 'pco-1', programId: program.id, templateExerciseId: templateSlot.id }
    mocks.db.workoutTemplates.get.mockResolvedValue(programTemplate)
    mocks.db.templateExercises.where.mockReturnValue({
      equals: vi.fn().mockReturnValue({
        sortBy: vi.fn().mockResolvedValue([templateSlot]),
      }),
    })
    mocks.db.programCycleOverrides.where.mockReturnValue({
      equals: vi.fn().mockReturnValue({
        filter: vi.fn().mockReturnValue({ toArray: vi.fn().mockResolvedValue([overlay]) }),
      }),
    })

    await removeProgramTemplateExercise(program.id, templateSlot.id)

    expect(mocks.db.templateExercises.delete).toHaveBeenCalledWith(templateSlot.id)
    expect(mocks.db.templateExercises.bulkPut).not.toHaveBeenCalled()
    expect(mocks.db.programCycleOverrides.bulkDelete).toHaveBeenCalledWith([overlay.id])
    expect(mocks.db.workoutTemplates.put).toHaveBeenCalledWith({
      ...programTemplate,
      updatedAt: expect.any(Number),
    })
    expect(mocks.db.programs.put).toHaveBeenCalledWith({
      ...program,
      updatedAt: expect.any(Number),
    })
  })

  it('builds a saved-template replacement as a pure, non-mutating operation', () => {
    const next = buildReplacedTemplateExercise(templateSlot, replacementExercise.id)

    expect(next).toEqual({
      ...templateSlot,
      exerciseId: replacementExercise.id,
      targetWeightKg: null,
      targetDurationS: null,
      roundDurationsS: null,
      roundRestSeconds: null,
      warmupSets: null,
      tempoNotes: null,
    })
    expect(templateSlot.exerciseId).toBe(currentExercise.id)
  })
})
