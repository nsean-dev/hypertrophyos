import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Exercise, TemplateExercise, WorkoutExercise, WorkoutTemplate } from '../types'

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
    },
    templateExercises: {
      get: vi.fn(),
      put: vi.fn(),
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
  replaceTemplateExercise,
  replaceWorkoutExercise,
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

describe('replaceWorkoutExercise', () => {
  beforeEach(() => {
    mocks.getExercise.mockReset().mockReturnValue(replacementExercise)
    mocks.db.workoutExercises.get.mockReset().mockResolvedValue(slot)
    mocks.db.workoutExercises.put.mockReset().mockResolvedValue(undefined)
    mocks.db.workoutTemplates.get.mockReset().mockResolvedValue(template)
    mocks.db.workoutTemplates.put.mockReset().mockResolvedValue(undefined)
    mocks.db.templateExercises.get.mockReset().mockResolvedValue(templateSlot)
    mocks.db.templateExercises.put.mockReset().mockResolvedValue(undefined)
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
      warmupSets: null,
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

  it('builds a replacement as a pure, non-mutating operation', () => {
    const next = buildReplacedWorkoutExercise(slot, replacementExercise.id)

    expect(next).toEqual({
      ...slot,
      exerciseId: replacementExercise.id,
      targetWeightKg: null,
      targetDurationS: null,
      warmupSets: null,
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
      warmupSets: null,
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

  it('builds a saved-template replacement as a pure, non-mutating operation', () => {
    const next = buildReplacedTemplateExercise(templateSlot, replacementExercise.id)

    expect(next).toEqual({
      ...templateSlot,
      exerciseId: replacementExercise.id,
      targetWeightKg: null,
      targetDurationS: null,
      warmupSets: null,
    })
    expect(templateSlot.exerciseId).toBe(currentExercise.id)
  })
})
