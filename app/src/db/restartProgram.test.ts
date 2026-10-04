import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Program } from '../types'

const mocks = vi.hoisted(() => ({
  db: {
    transaction: vi.fn(),
    programs: {
      get: vi.fn(),
      put: vi.fn(),
      bulkPut: vi.fn(),
      where: vi.fn(),
    },
    workoutTemplates: {
      where: vi.fn(),
    },
  },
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
}))

vi.mock('./content', () => ({
  EXERCISES: [],
  findExerciseByName: vi.fn(),
  getExercise: vi.fn(),
}))

const { restartCompletedProgram } = await import('./operations')

const completedProgram: Program = {
  id: 'prog-completed',
  name: 'Strength block',
  notes: null,
  status: 'completed',
  source: 'manual',
  cycleCount: 4,
  currentCycleIndex: 3,
  currentTemplateIndex: 2,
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

const activeProgram: Program = {
  ...completedProgram,
  id: 'prog-active',
  name: 'Current block',
  status: 'active',
  currentCycleIndex: 1,
  currentTemplateIndex: 1,
}

describe('restartCompletedProgram', () => {
  beforeEach(() => {
    mocks.db.programs.get.mockReset().mockResolvedValue(completedProgram)
    mocks.db.programs.put.mockReset().mockResolvedValue(undefined)
    mocks.db.programs.bulkPut.mockReset().mockResolvedValue(undefined)
    mocks.db.programs.where.mockReset().mockReturnValue({
      equals: vi.fn().mockReturnValue({ toArray: vi.fn().mockResolvedValue([activeProgram]) }),
    })
    mocks.db.workoutTemplates.where.mockReset().mockReturnValue({
      equals: vi.fn().mockReturnValue({
        count: vi.fn().mockResolvedValue(3),
        toArray: vi.fn().mockResolvedValue([
          { id: 'wt-1', programId: completedProgram.id, programOrderIndex: 0 },
          { id: 'wt-2', programId: completedProgram.id, programOrderIndex: 1 },
          { id: 'wt-3', programId: completedProgram.id, programOrderIndex: 2 },
        ]),
      }),
    })
    mocks.db.transaction.mockReset().mockImplementation(async (...args: unknown[]) => {
      const callback = args.at(-1)
      if (typeof callback !== 'function') throw new Error('transaction callback missing')
      return callback()
    })
  })

  it('resets the pointer, activates the same program, and demotes another active program', async () => {
    await restartCompletedProgram(completedProgram.id)

    expect(mocks.db.programs.bulkPut).toHaveBeenCalledWith([
      { ...activeProgram, status: 'library', updatedAt: expect.any(Number) },
    ])
    expect(mocks.db.programs.put).toHaveBeenCalledWith({
      ...completedProgram,
      status: 'active',
      currentCycleIndex: 0,
      currentTemplateIndex: 0,
      updatedAt: expect.any(Number),
    })
    const demotedAt = mocks.db.programs.bulkPut.mock.calls[0][0][0].updatedAt
    const restartedAt = mocks.db.programs.put.mock.calls[0][0].updatedAt
    expect(restartedAt).toBe(demotedAt)
  })

  it('rejects non-completed programs before changing any source row', async () => {
    mocks.db.programs.get.mockResolvedValue({ ...completedProgram, status: 'library' })

    await expect(restartCompletedProgram(completedProgram.id)).rejects.toThrow(
      'Only completed programs can be restarted.',
    )
    expect(mocks.db.workoutTemplates.where).not.toHaveBeenCalled()
    expect(mocks.db.programs.bulkPut).not.toHaveBeenCalled()
    expect(mocks.db.programs.put).not.toHaveBeenCalled()
  })

  it('rejects a completed program with no remaining days', async () => {
    mocks.db.workoutTemplates.where.mockReturnValue({
      equals: vi.fn().mockReturnValue({
        count: vi.fn().mockResolvedValue(0),
        toArray: vi.fn().mockResolvedValue([]),
      }),
    })

    await expect(restartCompletedProgram(completedProgram.id)).rejects.toThrow(
      'Program has no workout days.',
    )
    expect(mocks.db.programs.bulkPut).not.toHaveBeenCalled()
    expect(mocks.db.programs.put).not.toHaveBeenCalled()
  })
})
