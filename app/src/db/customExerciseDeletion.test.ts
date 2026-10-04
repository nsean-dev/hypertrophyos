import { beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
  db: {
    transaction: vi.fn(),
    customExercises: {
      get: vi.fn(),
      delete: vi.fn(),
    },
    exerciseFeedback: {
      delete: vi.fn(),
    },
    workoutExercises: {
      where: vi.fn(),
    },
    templateExercises: {
      toArray: vi.fn(),
    },
    programCycleOverrides: {
      toArray: vi.fn(),
    },
    planConfig: {
      get: vi.fn(),
    },
    gymProfiles: {
      toArray: vi.fn(),
    },
    programs: {
      toArray: vi.fn(),
    },
  },
  removeCustomExerciseContent: vi.fn(),
}))

vi.mock('./db', () => ({
  db: mocks.db,
  DEFAULT_PLAN: {},
  DEFAULT_SETTINGS: {},
  getPlanConfig: vi.fn(),
  getSettings: vi.fn(),
  newId: vi.fn(() => 'id'),
  updatePlanConfig: vi.fn(),
  updateSettings: vi.fn(),
  MAX_FOCUS_EXERCISES: 3,
}))

vi.mock('./content', () => ({
  EXERCISES: [],
  findBundledExerciseByName: vi.fn(),
  findExerciseByName: vi.fn(),
  getExercise: vi.fn(),
  hydrateCustomExercises: vi.fn(),
  normalizeExerciseName: vi.fn(),
  removeCustomExercise: (...args: unknown[]) => mocks.removeCustomExerciseContent(...args),
  upsertCustomExercise: vi.fn(),
}))

const { deleteCustomExercise } = await import('./operations')

const CUSTOM_ID = 'custom_press'

describe('deleteCustomExercise', () => {
  beforeEach(() => {
    mocks.db.customExercises.get.mockReset().mockResolvedValue({ id: CUSTOM_ID })
    mocks.db.customExercises.delete.mockReset().mockResolvedValue(undefined)
    mocks.db.exerciseFeedback.delete.mockReset().mockResolvedValue(undefined)
    mocks.db.workoutExercises.where.mockReset().mockReturnValue({
      equals: vi.fn().mockReturnValue({ count: vi.fn().mockResolvedValue(0) }),
    })
    mocks.db.templateExercises.toArray.mockReset().mockResolvedValue([])
    mocks.db.programCycleOverrides.toArray.mockReset().mockResolvedValue([])
    mocks.db.planConfig.get.mockReset().mockResolvedValue(null)
    mocks.db.gymProfiles.toArray.mockReset().mockResolvedValue([])
    mocks.db.programs.toArray.mockReset().mockResolvedValue([])
    mocks.db.transaction.mockReset().mockImplementation(async (...args: unknown[]) => {
      const callback = args.at(-1)
      if (typeof callback !== 'function') throw new Error('transaction callback missing')
      return callback()
    })
    mocks.removeCustomExerciseContent.mockReset()
  })

  it('rejects a cycle replacement reference before deleting the content row', async () => {
    mocks.db.programCycleOverrides.toArray.mockResolvedValue([{ exerciseId: CUSTOM_ID }])

    await expect(deleteCustomExercise(CUSTOM_ID)).rejects.toThrow(/still referenced/i)

    expect(mocks.db.customExercises.delete).not.toHaveBeenCalled()
    expect(mocks.removeCustomExerciseContent).not.toHaveBeenCalled()
  })

  it('deletes an unreferenced row and removes it from the hydrated content view', async () => {
    await expect(deleteCustomExercise(CUSTOM_ID)).resolves.toBeUndefined()

    expect(mocks.db.customExercises.delete).toHaveBeenCalledWith(CUSTOM_ID)
    expect(mocks.db.exerciseFeedback.delete).toHaveBeenCalledWith(`feedback:${CUSTOM_ID}`)
    expect(mocks.removeCustomExerciseContent).toHaveBeenCalledWith(CUSTOM_ID)
  })

  it('rejects an unknown custom row without opening a delete path', async () => {
    mocks.db.customExercises.get.mockResolvedValue(undefined)

    await expect(deleteCustomExercise(CUSTOM_ID)).rejects.toThrow(/not found/i)

    expect(mocks.db.customExercises.delete).not.toHaveBeenCalled()
    expect(mocks.removeCustomExerciseContent).not.toHaveBeenCalled()
  })
})
