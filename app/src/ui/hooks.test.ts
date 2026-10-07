// @vitest-environment node

import { beforeEach, describe, expect, it, vi } from 'vitest'
import { RECOVERY_CONFIG } from '../engines/recovery'
import { GENERATOR_CONFIG } from '../engines/generator'
import { STRENGTH_CONFIG } from '../engines/strength'
import { weekBounds } from '../engines/targets'
import type { ExerciseSet } from '../types'

const mocks = vi.hoisted(() => ({
  useLiveQuery: vi.fn(),
  db: {
    exerciseSets: {
      toArray: vi.fn(),
      where: vi.fn(),
    },
    exerciseSetSegments: { where: vi.fn() },
    workouts: { toArray: vi.fn(), where: vi.fn(), bulkGet: vi.fn() },
    workoutExercises: { toArray: vi.fn(), where: vi.fn(), bulkGet: vi.fn() },
  },
}))

vi.mock('dexie-react-hooks', () => ({
  useLiveQuery: mocks.useLiveQuery,
}))

// These unit tests capture pure query callbacks; mounted clock/content behavior has IndexedDB coverage.
vi.mock('./useAnalyticsQuery', () => ({ useAnalyticsQuery: mocks.useLiveQuery }))

vi.mock('../db/db', () => ({
  db: mocks.db,
  /*
   * Non-empty on purpose. With `{}` as the defaults, `{...DEFAULT, ...row}` and `{...row,
   * ...DEFAULT}` are indistinguishable, so a test asserting the stored row wins cannot fail if the
   * precedence is inverted - verified by mutation.
   */
  DEFAULT_SETTINGS: { id: 'singleton', units: 'kg', bodyweightKg: 70 },
  DEFAULT_PLAN: { id: 'singleton', goal: 'build_muscle' },
}))

const {
  loadAnalyticsSets,
  useAchievements,
  usePlanConfig,
  usePreviousExercisePerformance,
  useRecentExerciseTimestamps,
  useRecovery,
  useRecoverySnapshot,
  useSettings,
  useStrength,
  useStrengthSeries,
  useStrengthTrend,
  useExercise1RMSeries,
  useMuscleScoreSeries,
  useTopExercises,
  useVolumeMix,
  useWeeklyTargetHistory,
  useWeeklyTargets,
} = await import('./hooks')

const BENCH_PRESS_ID = 'Barbell_Bench_Press_-_Medium_Grip'
const NOW = 1_700_000_000_000
const DAY_MS = 86_400_000

type AsyncQuery = () => Promise<unknown>

function resetDataMocks(): void {
  mocks.useLiveQuery.mockReset()
  mocks.db.exerciseSets.toArray.mockReset().mockResolvedValue([])
  mocks.db.exerciseSets.where.mockReset().mockReturnValue({
    aboveOrEqual: vi.fn().mockReturnValue({ toArray: vi.fn().mockResolvedValue([]) }),
    anyOf: vi.fn().mockReturnValue({ toArray: vi.fn().mockResolvedValue([]) }),
  })
  mocks.db.exerciseSetSegments.where.mockReset().mockReturnValue({
    anyOf: vi.fn().mockReturnValue({ toArray: vi.fn().mockResolvedValue([]) }),
  })
  mocks.db.workouts.toArray.mockReset().mockResolvedValue([])
  mocks.db.workouts.bulkGet.mockReset().mockResolvedValue([])
  mocks.db.workouts.where.mockReset().mockReturnValue({
    equals: vi.fn().mockReturnValue({ toArray: vi.fn().mockResolvedValue([]) }),
  })
  mocks.db.workoutExercises.toArray.mockReset().mockResolvedValue([])
  mocks.db.workoutExercises.where.mockReset().mockReturnValue({
    equals: vi.fn().mockReturnValue({ toArray: vi.fn().mockResolvedValue([]) }),
  })
  mocks.db.workoutExercises.bulkGet.mockReset().mockResolvedValue([])
}

function captureQuery(
  invokeHook: () => unknown,
  prerequisiteValues: unknown[],
): { unresolved: unknown; query: AsyncQuery } {
  let query: AsyncQuery | undefined
  for (const value of prerequisiteValues) mocks.useLiveQuery.mockReturnValueOnce(value)
  mocks.useLiveQuery.mockImplementationOnce((candidate: AsyncQuery) => {
    query = candidate
    return undefined
  })

  const unresolved = invokeHook()
  expect(query).toBeTypeOf('function')
  return { unresolved, query: query! }
}

async function atAsOf<T>(query: () => Promise<T>): Promise<T> {
  const clock = vi.spyOn(Date, 'now').mockReturnValue(NOW)
  try {
    return await query()
  } finally {
    clock.mockRestore()
  }
}

function rangeRows(rows: ExerciseSet[]): { aboveOrEqual: ReturnType<typeof vi.fn> } {
  const aboveOrEqual = vi.fn().mockReturnValue({ toArray: vi.fn().mockResolvedValue(rows) })
  mocks.db.exerciseSets.where.mockReturnValue({
    aboveOrEqual,
    anyOf: vi.fn().mockReturnValue({ toArray: vi.fn().mockResolvedValue(rows) }),
  })
  return { aboveOrEqual }
}

function installAnalyticsRows(asOf = NOW): ExerciseSet {
  const current = set('current', 'we-current', asOf)
  mocks.db.exerciseSets.toArray.mockResolvedValue([current])
  rangeRows([current])
  mocks.db.workoutExercises.bulkGet.mockResolvedValue([
    { id: 'we-current', exerciseId: BENCH_PRESS_ID },
  ])
  return current
}

function installAchievementRows(asOf = NOW): void {
  mocks.db.workouts.where.mockReturnValue({
    equals: vi.fn().mockReturnValue({
      toArray: vi.fn().mockResolvedValue([
        {
          id: 'workout-current',
          name: 'Current workout',
          status: 'completed',
          source: 'manual',
          startedAt: asOf - 10_000,
          completedAt: asOf,
          programId: null,
          programTemplateId: null,
          programCycleIndex: null,
        },
      ]),
    }),
  })
}

function previousExerciseInput(): {
  id: string
  workoutId: string
  exerciseId: string
} {
  return { id: 'we-current', workoutId: 'workout-current', exerciseId: BENCH_PRESS_ID }
}

function installPreviousPerformanceRows(asOf = NOW): void {
  const current = previousExerciseInput()
  const previous = { id: 'we-previous', workoutId: 'workout-previous', exerciseId: BENCH_PRESS_ID }
  mocks.db.workoutExercises.where.mockReturnValue({
    equals: vi.fn().mockReturnValue({ toArray: vi.fn().mockResolvedValue([current, previous]) }),
  })
  mocks.db.workouts.bulkGet.mockResolvedValue([
    {
      id: 'workout-previous',
      name: 'Previous workout',
      status: 'completed',
      source: 'manual',
      startedAt: asOf - 20_000,
      completedAt: asOf - 10_000,
      programId: null,
      programTemplateId: null,
      programCycleIndex: null,
    },
  ])
  mocks.db.exerciseSets.where.mockReturnValue({
    aboveOrEqual: vi.fn().mockReturnValue({ toArray: vi.fn().mockResolvedValue([]) }),
    anyOf: vi.fn().mockReturnValue({
      toArray: vi.fn().mockResolvedValue([set('previous-set', 'we-previous', asOf - 10_000)]),
    }),
  })
}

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

// Named wrappers keep the hook calls in custom-hook-shaped functions; oxlint can then apply the
// Rules of Hooks without mistaking the data table below for a component or hook implementation.
function usePreviousStateCase() {
  return usePreviousExercisePerformance(previousExerciseInput())
}

function useRecoverySnapshotStateCase() {
  return useRecoverySnapshot()
}

function useStrengthStateCase() {
  return useStrength()
}

function useWeeklyTargetsStateCase() {
  return useWeeklyTargets()
}

function useVolumeMixStateCase() {
  return useVolumeMix()
}

function useTopExercisesStateCase() {
  return useTopExercises()
}

function useWeeklyTargetHistoryStateCase() {
  return useWeeklyTargetHistory(2)
}

function useStrengthSeriesStateCase() {
  return useStrengthSeries(2)
}

function useStrengthTrendStateCase() {
  return useStrengthTrend(2)
}

function useMuscleScoreSeriesStateCase() {
  return useMuscleScoreSeries(1, 2)
}

function useExercise1RMSeriesStateCase() {
  return useExercise1RMSeries(BENCH_PRESS_ID, 2)
}

function useAchievementsStateCase() {
  return useAchievements()
}

function useSettingsDependencyCase() {
  return useSettings()
}

function usePlanConfigDependencyCase() {
  return usePlanConfig()
}

function useRecoveryDependencyCase() {
  return useRecovery()
}

function useStrengthProgramDependencyCase() {
  return useStrength('program-1')
}

function useWeeklyTargetsProgramDependencyCase() {
  return useWeeklyTargets('program-1')
}

function useVolumeMixProgramDependencyCase() {
  return useVolumeMix('program-1')
}

function useTopExercisesProgramDependencyCase() {
  return useTopExercises('program-1')
}

function useWeeklyTargetHistoryProgramDependencyCase() {
  return useWeeklyTargetHistory(8, 'program-1')
}

function useStrengthSeriesProgramDependencyCase() {
  return useStrengthSeries(8, 'program-1')
}

function useStrengthTrendProgramDependencyCase() {
  return useStrengthTrend(8, 'program-1')
}

function useMuscleScoreSeriesDependencyCase() {
  return useMuscleScoreSeries(3, 8)
}

function useExercise1RMSeriesDependencyCase() {
  return useExercise1RMSeries(BENCH_PRESS_ID, 8)
}

function useExercise1RMSeriesRefreshDependencyCase() {
  return useExercise1RMSeries(BENCH_PRESS_ID, 8, 3)
}

interface HookStateCase {
  label: string
  invoke: () => unknown
  prerequisites: unknown[]
  project?: (result: unknown) => unknown
  installRows: () => void
  assertEmpty: (result: unknown) => void
  assertRows: (result: unknown) => void
}

interface AnalyticsWindowCase {
  label: string
  invoke: () => unknown
  prerequisites: unknown[]
  minLoggedAt: number
}

const hookStateCases: HookStateCase[] = [
  {
    label: 'previous performance',
    invoke: usePreviousStateCase,
    prerequisites: [],
    installRows: () => installPreviousPerformanceRows(),
    assertEmpty: (result) => expect(result).toBeNull(),
    assertRows: (result) => {
      expect(result).not.toBeNull()
      expect((result as { sets: ExerciseSet[] }).sets).toHaveLength(1)
    },
  },
  {
    label: 'recovery snapshot',
    invoke: useRecoverySnapshotStateCase,
    prerequisites: [{ bodyweightKg: 80 }, { experience: 'intermediate' }],
    installRows: () => { installAnalyticsRows() },
    assertEmpty: (result) => {
      const snapshot = result as { recovery: { recoveredPct: number }[] }
      expect(snapshot.recovery).toHaveLength(14)
      expect(snapshot.recovery.every((row) => row.recoveredPct === 100)).toBe(true)
    },
    assertRows: (result) => {
      const snapshot = result as { recovery: { recoveredPct: number }[] }
      expect(snapshot.recovery.some((row) => row.recoveredPct < 100)).toBe(true)
    },
  },
  {
    label: 'recovery projection',
    invoke: useRecoveryDependencyCase,
    prerequisites: [{ bodyweightKg: 80 }, { experience: 'intermediate' }],
    project: (result) => (result as { recovery: unknown[] }).recovery,
    installRows: () => { installAnalyticsRows() },
    assertEmpty: (result) => {
      const recovery = result as { recoveredPct: number }[]
      expect(recovery).toHaveLength(14)
      expect(recovery.every((row) => row.recoveredPct === 100)).toBe(true)
    },
    assertRows: (result) => {
      const recovery = result as { recoveredPct: number }[]
      expect(recovery.some((row) => row.recoveredPct < 100)).toBe(true)
    },
  },
  {
    label: 'strength scores',
    invoke: useStrengthStateCase,
    prerequisites: [{ bodyweightKg: 80 }],
    installRows: () => { installAnalyticsRows() },
    assertEmpty: (result) => {
      const scores = result as { overall: number; perExercise: Map<string, number> }
      expect(scores.overall).toBe(0)
      expect(scores.perExercise.size).toBe(0)
    },
    assertRows: (result) => {
      const scores = result as { overall: number; perExercise: Map<string, number> }
      expect(scores.overall).toBeGreaterThan(0)
      expect(scores.perExercise.has(BENCH_PRESS_ID)).toBe(true)
    },
  },
  {
    label: 'weekly target progress',
    invoke: useWeeklyTargetsStateCase,
    prerequisites: [{ goal: 'general' }],
    installRows: () => { installAnalyticsRows() },
    assertEmpty: (result) => {
      const targets = result as { muscles: { completed: number }[]; overallPct: number }
      expect(targets.muscles).toHaveLength(14)
      expect(targets.muscles.every((muscle) => muscle.completed === 0)).toBe(true)
      expect(targets.overallPct).toBe(0)
    },
    assertRows: (result) => {
      const targets = result as { muscles: { completed: number }[] }
      expect(targets.muscles.some((muscle) => muscle.completed > 0)).toBe(true)
    },
  },
  {
    label: 'volume mix',
    invoke: useVolumeMixStateCase,
    prerequisites: [{ bodyweightKg: 80 }],
    installRows: () => { installAnalyticsRows() },
    assertEmpty: (result) => {
      const summary = result as { workingSets: number; totalKg: number }
      expect(summary).toMatchObject({ workingSets: 0, totalKg: 0 })
    },
    assertRows: (result) => {
      const summary = result as { workingSets: number; totalKg: number }
      expect(summary.workingSets).toBe(1)
      expect(summary.totalKg).toBeGreaterThan(0)
    },
  },
  {
    label: 'top exercises',
    invoke: useTopExercisesStateCase,
    prerequisites: [{ bodyweightKg: 80 }],
    installRows: () => { installAnalyticsRows() },
    assertEmpty: (result) => expect(result).toEqual([]),
    assertRows: (result) => {
      expect(result).toHaveLength(1)
      expect((result as { exerciseId: string }[])[0].exerciseId).toBe(BENCH_PRESS_ID)
    },
  },
  {
    label: 'weekly target history',
    invoke: useWeeklyTargetHistoryStateCase,
    prerequisites: [{ goal: 'general' }],
    installRows: () => { installAnalyticsRows() },
    assertEmpty: (result) => {
      const history = result as { completed: number }[]
      expect(history).toHaveLength(2)
      expect(history.every((week) => week.completed === 0)).toBe(true)
    },
    assertRows: (result) => {
      const history = result as { completed: number }[]
      expect(history.some((week) => week.completed > 0)).toBe(true)
    },
  },
  {
    label: 'strength series',
    invoke: useStrengthSeriesStateCase,
    prerequisites: [{ bodyweightKg: 80 }],
    installRows: () => { installAnalyticsRows() },
    assertEmpty: (result) => expect(result).toEqual([]),
    assertRows: (result) => expect(result).toHaveLength(1),
  },
  {
    label: 'strength trend',
    invoke: useStrengthTrendStateCase,
    prerequisites: [{ bodyweightKg: 80 }],
    installRows: () => { installAnalyticsRows() },
    assertEmpty: (result) => {
      expect(result).toMatchObject({ series: [] })
      expect((result as { strength: { overall: number } }).strength.overall).toBe(0)
    },
    assertRows: (result) => {
      expect((result as { series: unknown[] }).series).toHaveLength(1)
    },
  },
  {
    label: 'muscle score series',
    invoke: useMuscleScoreSeriesStateCase,
    prerequisites: [{ bodyweightKg: 80 }],
    installRows: () => { installAnalyticsRows() },
    assertEmpty: (result) => expect(result).toEqual([]),
    assertRows: (result) => expect(result).toHaveLength(1),
  },
  {
    label: 'exercise 1RM series',
    invoke: useExercise1RMSeriesStateCase,
    prerequisites: [{ bodyweightKg: 80 }],
    installRows: () => { installAnalyticsRows() },
    assertEmpty: (result) => expect(result).toEqual([]),
    assertRows: (result) => expect(result).toHaveLength(1),
  },
  {
    label: 'achievements',
    invoke: useAchievementsStateCase,
    prerequisites: [{ workoutsPerWeek: 3 }],
    installRows: () => { installAchievementRows() },
    assertEmpty: (result) => {
      const achievements = result as { totalWorkouts: number; badges: { earned: boolean }[] }
      expect(achievements.totalWorkouts).toBe(0)
      expect(achievements.badges.every((badge) => !badge.earned)).toBe(true)
    },
    assertRows: (result) => {
      const achievements = result as { totalWorkouts: number }
      expect(achievements.totalWorkouts).toBe(1)
    },
  },
]

const analyticsWindowCases: AnalyticsWindowCase[] = [
  {
    label: 'recovery',
    invoke: useRecoverySnapshotStateCase,
    prerequisites: [{ bodyweightKg: 80 }, { experience: 'intermediate' }],
    minLoggedAt: NOW - RECOVERY_CONFIG.capacityWindowDays * DAY_MS,
  },
  {
    label: 'current strength',
    invoke: useStrengthStateCase,
    prerequisites: [{ bodyweightKg: 80 }],
    minLoggedAt: NOW - STRENGTH_CONFIG.recencyWindowDays * DAY_MS,
  },
  {
    label: 'weekly target progress',
    invoke: useWeeklyTargetsStateCase,
    prerequisites: [{ goal: 'general' }],
    minLoggedAt: weekBounds(NOW).start,
  },
  {
    label: 'volume mix',
    invoke: useVolumeMixStateCase,
    prerequisites: [{ bodyweightKg: 80 }],
    minLoggedAt: weekBounds(NOW).start,
  },
  {
    label: 'top exercises',
    invoke: useTopExercisesStateCase,
    prerequisites: [{ bodyweightKg: 80 }],
    minLoggedAt: weekBounds(NOW).start,
  },
  {
    label: 'weekly target history',
    invoke: useWeeklyTargetHistoryStateCase,
    prerequisites: [{ goal: 'general' }],
    minLoggedAt: weekBounds(NOW).start - DAY_MS * 7,
  },
  {
    label: 'strength series',
    invoke: useStrengthSeriesStateCase,
    prerequisites: [{ bodyweightKg: 80 }],
    minLoggedAt: NOW - (2 * 7 + STRENGTH_CONFIG.recencyWindowDays) * DAY_MS,
  },
  {
    label: 'strength trend',
    invoke: useStrengthTrendStateCase,
    prerequisites: [{ bodyweightKg: 80 }],
    minLoggedAt: NOW - (2 * 7 + STRENGTH_CONFIG.recencyWindowDays) * DAY_MS,
  },
  {
    label: 'muscle score series',
    invoke: useMuscleScoreSeriesStateCase,
    prerequisites: [{ bodyweightKg: 80 }],
    minLoggedAt: NOW - (2 * 7 + STRENGTH_CONFIG.recencyWindowDays) * DAY_MS,
  },
  {
    label: 'exercise 1RM series',
    invoke: useExercise1RMSeriesStateCase,
    prerequisites: [{ bodyweightKg: 80 }],
    minLoggedAt: NOW - (2 * 7 + STRENGTH_CONFIG.recencyWindowDays) * DAY_MS,
  },
]

describe('shared hook result states', () => {
  beforeEach(() => {
    resetDataMocks()
  })

  it.each(hookStateCases)('keeps unresolved distinct from a resolved empty result for $label', async (hookCase) => {
    const { unresolved, query } = captureQuery(hookCase.invoke, hookCase.prerequisites)
    expect(unresolved).toBeUndefined()

    const resolvedEmpty = hookCase.project
      ? hookCase.project(await atAsOf(query))
      : await atAsOf(query)
    hookCase.assertEmpty(resolvedEmpty)
  })

  it.each(hookStateCases)('exposes logged or completed rows after the query resolves for $label', async (hookCase) => {
    const { unresolved, query } = captureQuery(hookCase.invoke, hookCase.prerequisites)
    expect(unresolved).toBeUndefined()
    hookCase.installRows()

    const resolvedRows = await atAsOf(query)
    hookCase.assertRows(hookCase.project ? hookCase.project(resolvedRows) : resolvedRows)
  })
})

describe('loadAnalyticsSets', () => {
  beforeEach(() => {
    resetDataMocks()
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

describe('analytics time windows', () => {
  beforeEach(() => {
    resetDataMocks()
  })

  it.each(analyticsWindowCases)('loads the inclusive history window required by $label', async (hookCase) => {
    const { query } = captureQuery(hookCase.invoke, hookCase.prerequisites)
    const range = rangeRows([])

    await atAsOf(query)

    expect(mocks.db.exerciseSets.where).toHaveBeenCalledWith('loggedAt')
    expect(range.aboveOrEqual).toHaveBeenCalledWith(hookCase.minLoggedAt)
  })

  it.each(analyticsWindowCases)('does not expose a future logged row through $label', async (hookCase) => {
    const current = set('current', 'we-current', NOW)
    const future = set('future', 'we-future', NOW + 1)
    const { query } = captureQuery(hookCase.invoke, hookCase.prerequisites)
    rangeRows([current, future])
    mocks.db.workoutExercises.bulkGet.mockResolvedValue([
      { id: 'we-current', exerciseId: BENCH_PRESS_ID },
      { id: 'we-future', exerciseId: BENCH_PRESS_ID },
    ])

    await atAsOf(query)

    expect(mocks.db.workoutExercises.bulkGet).toHaveBeenCalledWith(['we-current'])
  })

  it('keeps a future set out of the selected previous performance', async () => {
    resetDataMocks()
    const current = previousExerciseInput()
    const previous = { id: 'we-previous', workoutId: 'workout-previous', exerciseId: BENCH_PRESS_ID }
    const { query } = captureQuery(() => usePreviousExercisePerformance(current), [])
    mocks.db.workoutExercises.where.mockReturnValue({
      equals: vi.fn().mockReturnValue({ toArray: vi.fn().mockResolvedValue([current, previous]) }),
    })
    mocks.db.workouts.bulkGet.mockResolvedValue([{
      id: 'workout-previous',
      name: 'Previous workout',
      status: 'completed',
      source: 'manual',
      startedAt: NOW - 20_000,
      completedAt: NOW - 10_000,
      programId: null,
      programTemplateId: null,
      programCycleIndex: null,
    }])
    mocks.db.exerciseSets.where.mockReturnValue({
      aboveOrEqual: vi.fn().mockReturnValue({ toArray: vi.fn().mockResolvedValue([]) }),
      anyOf: vi.fn().mockReturnValue({
        toArray: vi.fn().mockResolvedValue([
          set('previous-current', 'we-previous', NOW - 10_000),
          set('previous-future', 'we-previous', NOW + 1),
        ]),
      }),
    })

    const selected = await atAsOf(query) as { sets: ExerciseSet[] }
    expect(selected.sets.map((row) => row.id)).toEqual(['previous-current'])
  })

  it('counts only completed workouts through the captured evaluation time', async () => {
    resetDataMocks()
    const completed = {
      id: 'workout-current',
      name: 'Current workout',
      status: 'completed',
      source: 'manual',
      startedAt: NOW - 10_000,
      completedAt: NOW,
      programId: null,
      programTemplateId: null,
      programCycleIndex: null,
    }
    const future = { ...completed, id: 'workout-future', completedAt: NOW + 1 }
    const { query } = captureQuery(() => useAchievements(), [{ workoutsPerWeek: 3 }])
    mocks.db.workouts.where.mockReturnValue({
      equals: vi.fn().mockReturnValue({ toArray: vi.fn().mockResolvedValue([completed, future]) }),
    })

    const achievements = await atAsOf(query) as { totalWorkouts: number }
    expect(achievements.totalWorkouts).toBe(1)
  })
})

describe('dashboard derived hooks', () => {
  beforeEach(() => {
    resetDataMocks()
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
      {
        id: 'current-slot',
        workoutId: 'workout-current',
        exerciseId: 'Barbell_Bench_Press_-_Medium_Grip',
      },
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

  it('uses workout ids so separate same-day sessions personalize recovery separately', async () => {
    const sets = [
      set('morning-set', 'morning-slot', NOW),
      set('evening-set', 'evening-slot', NOW),
    ]
    mocks.db.exerciseSets.where.mockReturnValue({
      aboveOrEqual: vi.fn().mockReturnValue({ toArray: vi.fn().mockResolvedValue(sets) }),
    })
    mocks.db.workoutExercises.bulkGet.mockResolvedValue([
      {
        id: 'morning-slot',
        workoutId: 'morning-workout',
        exerciseId: BENCH_PRESS_ID,
      },
      {
        id: 'evening-slot',
        workoutId: 'evening-workout',
        exerciseId: BENCH_PRESS_ID,
      },
    ])
    const { query } = captureQuery(useRecoverySnapshotStateCase, [
      { bodyweightKg: 80 },
      { experience: 'intermediate' },
    ])

    const snapshot = await atAsOf(query) as {
      recovery: Array<{ muscleGroupId: number; recoveredPct: number }>
    }
    const chest = snapshot.recovery.find((state) => state.muscleGroupId === 1)!

    // Each five-rep set is one 300-unit session: k=1.5 gives 450 capacity against 600 fatigue.
    // If the sessions were merged by local date, history would fall back to the 2,000-unit default.
    expect(chest.recoveredPct).toBe(0)
  })
})

/*
 * Nearly every widget in the app reads its data through these hooks, so a mistake here is not local.
 *
 * Two hazards were checked and are NOT present, so nothing defensive was added for them: no hook
 * returns an empty array to mean "not loaded yet" (they all return `useLiveQuery` directly, which
 * is `undefined` while resolving), and `useRecoverySnapshot` captures `Date.now()` once and reports
 * it as `asOf` rather than reading the clock repeatedly.
 *
 * What is pinned below is the settings/plan merge - which every weight, unit and goal in the app
 * depends on - and the dependency arrays that decide when a query re-runs.
 */
describe('settings and plan config merge', () => {
  beforeEach(() => {
    mocks.useLiveQuery.mockReset()
  })

  it('falls back to defaults while the row is still unresolved', () => {
    mocks.useLiveQuery.mockReturnValue(undefined)

    // Not a loading state consumers must handle - by design these two hooks always return a usable
    // object, so a widget never renders a weight against an undefined unit.
    expect(useSettings()).toMatchObject({ units: 'kg', bodyweightKg: 70 })
    expect(usePlanConfig()).toMatchObject({ goal: 'build_muscle' })
  })

  it('lets a stored row override the defaults it actually sets', () => {
    mocks.useLiveQuery.mockReturnValue({ units: 'lb', bodyweightKg: 82 })

    // The stored row wins over the default, not the other way round: the defaults here are kg/70.
    expect(useSettings()).toMatchObject({ units: 'lb', bodyweightKg: 82 })
  })

  it('always reports the singleton id, whatever the stored row claims', () => {
    mocks.useLiveQuery.mockReturnValue({ id: 'not-singleton', units: 'lb' })

    /*
     * The id is forced rather than merged. A stored row carrying some other id would otherwise be
     * handed to consumers that write back by id, sending the update to a row that is not the one
     * the app reads.
     */
    expect(useSettings().id).toBe('singleton')
    expect(usePlanConfig().id).toBe('singleton')
  })
})

describe('query dependencies', () => {
  beforeEach(() => {
    mocks.useLiveQuery.mockReset().mockReturnValue(undefined)
  })

  function depsOfLastQuery(): unknown[] {
    const calls = mocks.useLiveQuery.mock.calls
    return calls[calls.length - 1][1] as unknown[]
  }

  it('re-runs the volume mix when bodyweight or the program scope changes', () => {
    mocks.useLiveQuery.mockReturnValue({ units: 'kg', bodyweightKg: 80 })
    useVolumeMix('program-1')

    /*
     * Bodyweight is an INPUT to the computation - it is what a bodyweight-loaded set is scored
     * against - so leaving it out of the deps would keep serving a mix computed for the lifter's
     * old weight until something else happened to invalidate the query.
     */
    expect(depsOfLastQuery()).toEqual([80, 'program-1'])
  })

  it('re-runs the top exercises on the same inputs', () => {
    mocks.useLiveQuery.mockReturnValue({ units: 'kg', bodyweightKg: 80 })
    useTopExercises('program-2')

    expect(depsOfLastQuery()).toEqual([80, 'program-2'])
  })

  it('re-runs weekly targets when the goal or the program scope changes', () => {
    mocks.useLiveQuery.mockReturnValue({ goal: 'strength' })
    useWeeklyTargets('program-3')

    // Targets are goal-derived and do not use bodyweight, so the goal is the dependency that
    // matters here.
    expect(depsOfLastQuery()).toEqual(['strength', 'program-3'])
  })
})

interface DependencyCase {
  label: string
  invoke: () => unknown
  prerequisites: unknown[]
  dependencies: unknown[]
}

const dependencyCases: DependencyCase[] = [
  { label: 'settings rows', invoke: useSettingsDependencyCase, prerequisites: [], dependencies: [] },
  { label: 'plan rows', invoke: usePlanConfigDependencyCase, prerequisites: [], dependencies: [] },
  {
    label: 'previous performance',
    invoke: usePreviousStateCase,
    prerequisites: [],
    dependencies: [BENCH_PRESS_ID, 'we-current', 'workout-current'],
  },
  {
    label: 'recovery snapshot',
    invoke: useRecoverySnapshotStateCase,
    prerequisites: [{ bodyweightKg: 80 }, { experience: 'intermediate' }],
    dependencies: [80, 'intermediate'],
  },
  {
    label: 'recovery projection',
    invoke: useRecoveryDependencyCase,
    prerequisites: [{ bodyweightKg: 80 }, { experience: 'intermediate' }],
    dependencies: [80, 'intermediate'],
  },
  {
    label: 'current strength',
    invoke: useStrengthProgramDependencyCase,
    prerequisites: [{ bodyweightKg: 80 }],
    dependencies: [80, 'program-1'],
  },
  {
    label: 'weekly target progress',
    invoke: useWeeklyTargetsProgramDependencyCase,
    prerequisites: [{ goal: 'general' }],
    dependencies: ['general', 'program-1'],
  },
  {
    label: 'volume mix',
    invoke: useVolumeMixProgramDependencyCase,
    prerequisites: [{ bodyweightKg: 80 }],
    dependencies: [80, 'program-1'],
  },
  {
    label: 'top exercises',
    invoke: useTopExercisesProgramDependencyCase,
    prerequisites: [{ bodyweightKg: 80 }],
    dependencies: [80, 'program-1'],
  },
  {
    label: 'weekly target history',
    invoke: useWeeklyTargetHistoryProgramDependencyCase,
    prerequisites: [{ goal: 'general' }],
    dependencies: ['general', 8, 'program-1'],
  },
  {
    label: 'strength series',
    invoke: useStrengthSeriesProgramDependencyCase,
    prerequisites: [{ bodyweightKg: 80 }],
    dependencies: [80, 8, 'program-1'],
  },
  {
    label: 'strength trend',
    invoke: useStrengthTrendProgramDependencyCase,
    prerequisites: [{ bodyweightKg: 80 }],
    dependencies: [80, 8, 'program-1'],
  },
  {
    label: 'muscle score series',
    invoke: useMuscleScoreSeriesDependencyCase,
    prerequisites: [{ bodyweightKg: 80 }],
    dependencies: [80, 3, 8],
  },
  {
    label: 'exercise 1RM series',
    invoke: useExercise1RMSeriesDependencyCase,
    prerequisites: [{ bodyweightKg: 80 }],
    dependencies: [80, BENCH_PRESS_ID, 8],
  },
  {
    label: 'exercise 1RM series refresh',
    invoke: useExercise1RMSeriesRefreshDependencyCase,
    prerequisites: [{ bodyweightKg: 80 }],
    dependencies: [80, BENCH_PRESS_ID, 8, 3],
  },
  {
    label: 'achievements',
    invoke: useAchievementsStateCase,
    prerequisites: [{ workoutsPerWeek: 3 }],
    dependencies: [3],
  },
]

describe('live query dependency identity', () => {
  beforeEach(() => {
    resetDataMocks()
  })

  it.each(dependencyCases)('includes every input whose change must rerun $label', (hookCase) => {
    for (const value of hookCase.prerequisites) mocks.useLiveQuery.mockReturnValueOnce(value)
    mocks.useLiveQuery.mockReturnValue(undefined)

    hookCase.invoke()

    const calls = mocks.useLiveQuery.mock.calls
    expect(calls[calls.length - 1][1]).toEqual(hookCase.dependencies)
  })
})

describe('recent exercise timestamp query', () => {
  beforeEach(() => {
    resetDataMocks()
  })

  it('uses the configured window, counts bodyweight work, and retains future timestamps', async () => {
    const rows = [
      set('weighted', 'we-weighted', NOW),
      { ...set('bodyweight', 'we-bodyweight', NOW - DAY_MS), weightKg: null },
      { ...set('warmup', 'we-warmup', NOW), isWarmup: true },
      set('future', 'we-future', NOW + 1),
    ]
    const { aboveOrEqual } = rangeRows(rows)
    mocks.db.workoutExercises.bulkGet.mockResolvedValue([
      { id: 'we-weighted', exerciseId: BENCH_PRESS_ID },
      { id: 'we-bodyweight', exerciseId: 'Pushups' },
      { id: 'we-future', exerciseId: 'future' },
    ])
    const { query } = captureQuery(() => useRecentExerciseTimestamps(), [])

    const timestampsByExerciseId = await atAsOf(query) as Map<string, number[]>

    expect(aboveOrEqual).toHaveBeenCalledWith(
      NOW - GENERATOR_CONFIG.recentExerciseWindowDays * DAY_MS,
    )
    expect(mocks.db.workoutExercises.bulkGet).toHaveBeenCalledWith([
      'we-weighted',
      'we-bodyweight',
      'we-future',
    ])
    expect(timestampsByExerciseId).toEqual(new Map([
      [BENCH_PRESS_ID, [NOW]],
      ['Pushups', [NOW - DAY_MS]],
      ['future', [NOW + 1]],
    ]))
  })
})
