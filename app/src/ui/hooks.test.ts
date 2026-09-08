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
    exerciseSetSegments: { where: vi.fn() },
    workouts: { toArray: vi.fn(), where: vi.fn() },
    workoutExercises: { toArray: vi.fn(), bulkGet: vi.fn() },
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

const {
  loadAnalyticsSets,
  useAchievements,
  useRecoverySnapshot,
  useStrength,
  useStrengthSeries,
  useStrengthTrend,
  useTopExercises,
  useVolumeMix,
  useWeeklyTargetHistory,
  useWeeklyTargets,
} = await import('./hooks')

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
    mocks.db.workoutExercises.bulkGet.mockReset().mockResolvedValue([])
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

  it('honors an explicit as-of boundary without recapturing the clock', async () => {
    const asOf = 4_000
    const clock = vi.spyOn(Date, 'now').mockReturnValue(asOf + 10_000)
    const currentSet = set('current', 'we-1', asOf)
    const futureSet = set('future', 'we-1', asOf + 1)
    mocks.db.exerciseSets.toArray.mockResolvedValue([currentSet, futureSet])

    try {
      await expect(loadAnalyticsSets(undefined, undefined, asOf)).resolves.toEqual([currentSet])
      expect(clock).not.toHaveBeenCalled()
    } finally {
      clock.mockRestore()
    }
  })

})

describe('dashboard derived hooks', () => {
  beforeEach(() => {
    mocks.useLiveQuery.mockReset()
    mocks.db.exerciseSets.toArray.mockReset().mockResolvedValue([])
    mocks.db.exerciseSets.where.mockReset().mockReturnValue({
      aboveOrEqual: vi.fn().mockReturnValue({ toArray: vi.fn().mockResolvedValue([]) }),
    })
    mocks.db.exerciseSetSegments.where.mockReset().mockReturnValue({
      anyOf: vi.fn().mockReturnValue({ toArray: vi.fn().mockResolvedValue([]) }),
    })
    mocks.db.workouts.toArray.mockReset().mockResolvedValue([])
    mocks.db.workouts.where.mockReset().mockReturnValue({
      equals: vi.fn().mockReturnValue({ toArray: vi.fn().mockResolvedValue([]) }),
    })
    mocks.db.workoutExercises.toArray.mockReset().mockResolvedValue([])
    mocks.db.workoutExercises.bulkGet.mockReset().mockResolvedValue([])
  })

  async function expectOneCapturedClock(
    invokeHook: () => unknown,
    prerequisiteValues: unknown[],
  ): Promise<unknown> {
    let query: (() => Promise<unknown>) | undefined
    for (const value of prerequisiteValues) mocks.useLiveQuery.mockReturnValueOnce(value)
    mocks.useLiveQuery.mockImplementationOnce((candidate: () => Promise<unknown>) => {
      query = candidate
      return undefined
    })

    invokeHook()
    expect(query).toBeTypeOf('function')
    const clock = vi.spyOn(Date, 'now').mockReturnValue(1_700_000_000_000)
    try {
      const result = await query?.()
      expect(clock).toHaveBeenCalledTimes(1)
      return result
    } finally {
      clock.mockRestore()
    }
  }

  it.each([
    ['strength', () => useStrength(), [{ bodyweightKg: 80 }]],
    ['strength series', () => useStrengthSeries(8), [{ bodyweightKg: 80 }]],
    ['weekly targets', () => useWeeklyTargets(), [{ goal: 'general' }]],
    ['weekly target history', () => useWeeklyTargetHistory(6), [{ goal: 'general' }]],
    ['volume mix', () => useVolumeMix(), [{ bodyweightKg: 80 }]],
    ['top exercises', () => useTopExercises(), [{ bodyweightKg: 80 }]],
    ['achievements', () => useAchievements(), [{ workoutsPerWeek: 3 }]],
  ] as const)('captures one clock for the %s pipeline', async (_label, invokeHook, prerequisites) => {
    await expectOneCapturedClock(invokeHook, [...prerequisites])
  })

  it('builds current strength and its series from one snapshot boundary', async () => {
    const snapshot = await expectOneCapturedClock(
      () => useStrengthTrend(8),
      [{ bodyweightKg: 80 }],
    )

    expect(snapshot).toEqual({
      strength: { overall: 0, perMuscle: expect.any(Array), perExercise: expect.any(Map) },
      series: [],
    })
  })

  it('filters invalid and future recovery rows before resolving exercise links', async () => {
    const now = 1_700_000_000_000
    const current = set('current', 'current-slot', now)
    const future = set('future', 'future-slot', now + 1)
    const invalid = set('invalid', 'invalid-slot', Number.NaN)
    const toArray = vi.fn().mockResolvedValue([current, future, invalid])
    mocks.db.exerciseSets.where.mockReturnValue({
      aboveOrEqual: vi.fn().mockReturnValue({ toArray }),
    })
    mocks.db.workoutExercises.bulkGet.mockResolvedValue([
      { id: 'current-slot', exerciseId: 'Barbell_Bench_Press_-_Medium_Grip' },
    ])
    mocks.useLiveQuery
      .mockReturnValueOnce({ bodyweightKg: 80 })
      .mockReturnValueOnce({ experience: 'intermediate' })
    let query: (() => Promise<unknown>) | undefined
    mocks.useLiveQuery.mockImplementationOnce((candidate: () => Promise<unknown>) => {
      query = candidate
      return undefined
    })

    useRecoverySnapshot()
    const clock = vi.spyOn(Date, 'now').mockReturnValue(now)
    try {
      const snapshot = await query?.() as { asOf: number; recovery: unknown[] }
      expect(snapshot.asOf).toBe(now)
      expect(snapshot.recovery).toHaveLength(14)
      expect(mocks.db.workoutExercises.bulkGet).toHaveBeenCalledWith(['current-slot'])
    } finally {
      clock.mockRestore()
    }
  })
})
