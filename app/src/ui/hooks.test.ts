// @vitest-environment node

import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { ExerciseSet } from '../types'

const mocks = vi.hoisted(() => ({
  useLiveQuery: vi.fn(),
  db: {
    exerciseSets: {
      toArray: vi.fn(),
      where: vi.fn(),
    },
    workouts: { toArray: vi.fn() },
    workoutExercises: { toArray: vi.fn() },
  },
}))

vi.mock('dexie-react-hooks', () => ({
  useLiveQuery: mocks.useLiveQuery,
}))

vi.mock('../db/db', () => ({
  db: mocks.db,
  DEFAULT_SETTINGS: {},
  DEFAULT_PLAN: {},
}))

const { loadAnalyticsSets } = await import('./hooks')

function set(id: string, workoutExerciseId: string, loggedAt: number): ExerciseSet {
  return {
    id,
    workoutExerciseId,
    setIndex: 0,
    reps: 5,
    weightKg: 60,
    durationS: null,
    distanceM: null,
    incline: null,
    resistance: null,
    isWarmup: false,
    note: null,
    multiplier: 1,
    rir: null,
    hitFailure: false,
    loggedAt,
  }
}

describe('loadAnalyticsSets', () => {
  beforeEach(() => {
    mocks.useLiveQuery.mockReset()
    mocks.db.exerciseSets.toArray.mockReset()
    mocks.db.exerciseSets.where.mockReset()
    mocks.db.workouts.toArray.mockReset()
    mocks.db.workoutExercises.toArray.mockReset()
  })

  it('includes a set logged exactly at an inclusive lower boundary', async () => {
    const boundary = 1_000
    const boundarySet = set('at-boundary', 'we-1', boundary)
    const laterSet = set('after-boundary', 'we-1', boundary + 1)
    const toArray = vi.fn().mockResolvedValue([boundarySet, laterSet])
    const aboveOrEqual = vi.fn().mockReturnValue({ toArray })
    mocks.db.exerciseSets.where.mockReturnValue({ aboveOrEqual })

    await expect(loadAnalyticsSets(undefined, boundary)).resolves.toEqual([boundarySet, laterSet])
    expect(mocks.db.exerciseSets.where).toHaveBeenCalledWith('loggedAt')
    expect(aboveOrEqual).toHaveBeenCalledWith(boundary)
  })

  it('keeps inclusive boundary rows when selecting an active-program scope', async () => {
    const boundary = 2_000
    const inProgram = set('in-program', 'we-program', boundary)
    const outsideProgram = set('outside-program', 'we-other', boundary)
    const aboveOrEqual = vi.fn().mockReturnValue({ toArray: vi.fn().mockResolvedValue([inProgram, outsideProgram]) })
    mocks.db.exerciseSets.where.mockReturnValue({ aboveOrEqual })
    mocks.db.workouts.toArray.mockResolvedValue([
      { id: 'workout-program', programId: 'program-1' },
      { id: 'workout-other', programId: 'program-2' },
    ])
    mocks.db.workoutExercises.toArray.mockResolvedValue([
      { id: 'we-program', workoutId: 'workout-program' },
      { id: 'we-other', workoutId: 'workout-other' },
    ])

    await expect(loadAnalyticsSets('program-1', boundary)).resolves.toEqual([inProgram])
    expect(aboveOrEqual).toHaveBeenCalledWith(boundary)
  })

  it('excludes future-dated rows from the as-of-now analytics scope', async () => {
    const now = 3_000
    const clock = vi.spyOn(Date, 'now').mockReturnValue(now)
    const currentSet = set('current', 'we-1', now)
    const futureSet = set('future', 'we-1', now + 1)
    mocks.db.exerciseSets.toArray.mockResolvedValue([currentSet, futureSet])

    try {
      await expect(loadAnalyticsSets(undefined)).resolves.toEqual([currentSet])

      mocks.db.workouts.toArray.mockResolvedValue([{ id: 'workout-1', programId: 'program-1' }])
      mocks.db.workoutExercises.toArray.mockResolvedValue([{ id: 'we-1', workoutId: 'workout-1' }])
      await expect(loadAnalyticsSets('program-1')).resolves.toEqual([currentSet])
    } finally {
      clock.mockRestore()
    }
  })
})
