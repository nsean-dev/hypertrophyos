import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { WorkoutExercise } from '../types'

const mocks = vi.hoisted(() => ({
  db: {
    transaction: vi.fn(),
    workoutExercises: {
      bulkPut: vi.fn(),
      where: vi.fn(),
    },
  },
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
  getExercise: vi.fn(),
  EXERCISES: [],
}))

const { groupWorkoutExercises, ungroupWorkoutExercises } = await import('./operations')

function slot(
  id: string,
  orderIndex: number,
  supersetGroup: number | null = null,
): WorkoutExercise {
  return {
    id,
    workoutId: 'workout-1',
    exerciseId: id,
    orderIndex,
    isFocus: false,
    supersetGroup,
    targetSets: 3,
    targetReps: 8,
    targetWeightKg: 60,
    restSeconds: 90,
    progressionAction: null,
    progressionReasons: [],
  }
}

let rows: WorkoutExercise[] = []

describe('manual superset operations', () => {
  beforeEach(() => {
    rows = [slot('first', 0), slot('second', 1), slot('third', 2, 3)]
    mocks.db.workoutExercises.bulkPut.mockReset().mockResolvedValue(undefined)
    mocks.db.workoutExercises.where.mockReset().mockReturnValue({
      sortBy: vi.fn().mockResolvedValue(rows),
    })
    mocks.db.transaction.mockReset().mockImplementation(async (...args: unknown[]) => {
      const callback = args.at(-1)
      if (typeof callback !== 'function') throw new Error('transaction callback missing')
      return callback()
    })
  })

  it('assigns a fresh group, compacts selected slots, and writes only workout exercises', async () => {
    await expect(groupWorkoutExercises('workout-1', ['second', 'first'])).resolves.toBe(4)

    expect(mocks.db.workoutExercises.bulkPut).toHaveBeenCalledWith([
      { ...rows[0], supersetGroup: 4, orderIndex: 0 },
      { ...rows[1], supersetGroup: 4, orderIndex: 1 },
      { ...rows[2], orderIndex: 2 },
    ])
  })

  it('rejects a selected slot from another workout before writing', async () => {
    await expect(groupWorkoutExercises('workout-1', ['first', 'missing'])).rejects.toThrow(
      'Every selected exercise must belong to the workout.',
    )
    expect(mocks.db.workoutExercises.bulkPut).not.toHaveBeenCalled()
  })

  it('rejects regrouping an existing superset member before writing', async () => {
    await expect(groupWorkoutExercises('workout-1', ['first', 'third'])).rejects.toThrow(
      'Selected exercises must be ungrouped.',
    )
    expect(mocks.db.workoutExercises.bulkPut).not.toHaveBeenCalled()
  })

  it('ungroups a group without touching its other metadata or logged-set table', async () => {
    await expect(ungroupWorkoutExercises('workout-1', 3)).resolves.toBeUndefined()

    expect(mocks.db.workoutExercises.bulkPut).toHaveBeenCalledWith([
      { ...rows[0], orderIndex: 0 },
      { ...rows[1], orderIndex: 1 },
      { ...rows[2], orderIndex: 2, supersetGroup: null },
    ])
  })
})
