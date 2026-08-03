import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Exercise, WorkoutExercise } from '../types'

const mocks = vi.hoisted(() => ({
  db: {
    transaction: vi.fn(),
    workoutExercises: {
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

const { buildReplacedWorkoutExercise, replaceWorkoutExercise } = await import('./operations')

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
})
