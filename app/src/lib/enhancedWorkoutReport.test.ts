import { describe, expect, it, vi } from 'vitest'
import { buildEnhancedWorkoutReport, enhancedReportToText } from './enhancedWorkoutReport'
import { db } from '../db/db'
import { computeRecovery } from '../engines/recovery'
import { computeWeeklyTargets } from '../engines/targets'
import { findPRSetIds, setEst1RM } from '../engines/strength'
import type { ExerciseSet, Workout, WorkoutExercise } from '../types'

// Mock the database module
vi.mock('../db/db', () => ({
  db: {
    workouts: {
      get: vi.fn(),
    },
    workoutExercises: {
      where: vi.fn(() => ({
        equals: vi.fn(() => ({
          sortBy: vi.fn(),
        })),
      })),
      toArray: vi.fn(),
      /*
       * The report now loads only the slots referenced by the windowed history, so the mock has to
       * model `bulkGet` too. It is backed by the same `toArray` fixture the tests already seed, so
       * there is one source of truth and the mock cannot answer differently from the table.
       */
      bulkGet: vi.fn(async (ids: string[]) => {
        const rows = (await (db.workoutExercises.toArray as unknown as () => Promise<{ id: string }[]>)()) ?? []
        const byId = new Map(rows.map((row) => [row.id, row]))
        return ids.map((id) => byId.get(id))
      }),
    },
    exerciseSets: {
      where: vi.fn((index: string) => ({
        equals: vi.fn(() => ({
          sortBy: vi.fn(),
        })),
        // Windowed history read: `where('loggedAt').between(from, to, true, true)`.
        between: vi.fn((from: number, to: number) => ({
          toArray: async () => {
            const rows = (await (db.exerciseSets.toArray as unknown as () => Promise<{ loggedAt: number }[]>)()) ?? []
            if (index !== 'loggedAt') return rows
            return rows.filter((row) => row.loggedAt >= from && row.loggedAt <= to)
          },
        })),
      })),
      toArray: vi.fn(),
    },
    exerciseSetSegments: {
      where: vi.fn(() => ({
        anyOf: vi.fn(() => ({ toArray: vi.fn().mockResolvedValue([]) })),
      })),
    },
    settings: {
      get: vi.fn(),
    },
    planConfig: {
      get: vi.fn(),
    },
  },
}))

// Mock the content module
vi.mock('../db/content', () => ({
  getExercise: vi.fn((id: string) => id === 'missing-exercise'
    ? undefined
    : {
        id,
        name: `Mock ${id}`,
        muscles: [{ muscleGroupId: 1, role: 'primary', weight: 1 }],
      }),
}))

// Mock the engines
vi.mock('../engines/strength', () => ({
  findPRSetIds: vi.fn(() => new Set()),
  setEst1RM: vi.fn(() => 0),
  STRENGTH_CONFIG: {},
}))

vi.mock('../engines/targets', () => ({
  computeWeeklyTargets: vi.fn(() => ({
    muscles: [],
    overallPct: -1,
  })),
}))

vi.mock('../engines/recovery', () => ({
  computeRecovery: vi.fn(() => []),
  // Must carry capacityWindowDays: the report sizes its history window from it, and an empty
  // object made that window NaN, which silently returned no history at all.
  RECOVERY_CONFIG: { capacityWindowDays: 42 },
}))

vi.mock('../lib/volume', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../lib/volume')>()
  return { ...actual, totalVolumeKg: vi.fn(actual.totalVolumeKg) }
})

vi.mock('../engines/calories', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../engines/calories')>()
  return { ...actual, estimateCalories: vi.fn(actual.estimateCalories) }
})

function reportWorkoutExercise(
  id: string,
  exerciseId: string,
  orderIndex: number,
  workoutId = 'current-workout',
): WorkoutExercise {
  return {
    id,
    workoutId,
    exerciseId,
    orderIndex,
    isFocus: false,
    supersetGroup: null,
    targetSets: 3,
    targetReps: 8,
    targetWeightKg: 50,
    restSeconds: 60,
    progressionAction: null,
    progressionReasons: [],
  }
}

function reportSet(
  id: string,
  workoutExerciseId: string,
  setIndex: number,
  loggedAt: number,
  overrides: Partial<ExerciseSet> = {},
): ExerciseSet {
  return {
    id,
    workoutExerciseId,
    setIndex,
    reps: 8,
    weightKg: 50,
    durationS: null,
    distanceM: null,
    incline: null,
    resistance: null,
    isWarmup: false,
    note: null,
    multiplier: 1,
    partialReps: null,
    setType: 'normal',
    side: null,
    rir: null,
    hitFailure: false,
    loggedAt,
    ...overrides,
  }
}

function mockReportFixture(input: {
  workout?: Partial<Workout>
  workoutExercises?: WorkoutExercise[]
  sets?: ExerciseSet[]
} = {}) {
  const completedAt = input.workout?.completedAt ?? Date.parse('2026-08-17T12:00:00-07:00')
  const workout = {
    id: 'current-workout',
    name: 'Boundary report',
    status: 'completed',
    startedAt: completedAt - 45 * 60_000,
    completedAt,
    ...input.workout,
  } as Workout
  const workoutExercises = input.workoutExercises ?? []
  const sets = input.sets ?? []

  vi.mocked(db.workouts.get).mockResolvedValue(workout)
  vi.mocked(db.workoutExercises.where).mockImplementation(((index: string) => ({
    equals: vi.fn((value: string) => ({
      sortBy: vi.fn(() => Promise.resolve(
        index === 'workoutId'
          ? workoutExercises.filter((row) => row.workoutId === value)
          : workoutExercises.filter((row) => row.exerciseId === value),
      )),
      toArray: vi.fn(() => Promise.resolve(
        index === 'exerciseId'
          ? workoutExercises.filter((row) => row.exerciseId === value)
          : workoutExercises.filter((row) => row.workoutId === value),
      )),
    })),
    anyOf: vi.fn((values: string[]) => ({
      toArray: vi.fn(() => Promise.resolve(
        index === 'exerciseId'
          ? workoutExercises.filter((row) => values.includes(row.exerciseId))
          : workoutExercises.filter((row) => values.includes(row.workoutId)),
      )),
    })),
  })) as never)
  vi.mocked(db.exerciseSets.where).mockImplementation(((index: string) => ({
    equals: vi.fn((value: string) => ({
      sortBy: vi.fn(() => Promise.resolve(sets.filter((row) => row.workoutExerciseId === value))),
    })),
    anyOf: vi.fn((values: string[]) => ({
      toArray: vi.fn(() => Promise.resolve(
        sets.filter((row) => values.includes(row.workoutExerciseId)),
      )),
    })),
    between: vi.fn((from: number, to: number) => ({
      toArray: vi.fn(() => Promise.resolve(
        index === 'loggedAt'
          ? sets.filter((row) => row.loggedAt >= from && row.loggedAt <= to)
          : sets,
      )),
    })),
  })) as never)
  vi.mocked(db.workoutExercises.toArray).mockResolvedValue(workoutExercises)
  vi.mocked(db.exerciseSets.toArray).mockResolvedValue(sets)
  vi.mocked(db.settings.get).mockResolvedValue({ bodyweightKg: 70, units: 'kg' } as never)
  vi.mocked(db.planConfig.get).mockResolvedValue({
    experience: 'intermediate',
    goal: 'build_muscle',
  } as never)
  vi.mocked(computeWeeklyTargets).mockReturnValue({ muscles: [], overallPct: 0 })
  vi.mocked(computeRecovery).mockReturnValue([])
  vi.mocked(findPRSetIds).mockReturnValue(new Set())
  vi.mocked(setEst1RM).mockReturnValue(0)

  return { workout, workoutExercises, sets, completedAt }
}

describe('enhancedWorkoutReport', () => {
  it('should build an enhanced workout report', async () => {
    // Mock workout data
    const completedAt = Date.now()
    const mockWorkout = {
      id: 'test-workout',
      name: 'Push Day',
      completedAt,
      startedAt: completedAt - 45 * 60000,
    }

    const mockWorkoutExercises = [
      {
        id: 'we1',
        workoutId: 'test-workout',
        exerciseId: 'bench-press',
        orderIndex: 0,
      },
    ]

    const mockSets = [
      {
        id: 'set1',
        workoutExerciseId: 'we1',
        setIndex: 0,
        reps: 8,
        weightKg: 60,
        isWarmup: true,
        multiplier: 1,
        loggedAt: completedAt,
      },
      {
        id: 'set2',
        workoutExerciseId: 'we1',
        setIndex: 1,
        reps: 10,
        weightKg: 80,
        isWarmup: false,
        multiplier: 1,
        rir: 2,
        hitFailure: true,
        partialReps: 2,
        loggedAt: completedAt,
      },
    ]

    const mockSettings = {
      bodyweightKg: 70,
      units: 'kg' as const,
    }

    const mockPlan = {
      experience: 'intermediate' as const,
      goal: 'build_muscle' as const,
    }

    // Setup mocks
    vi.mocked(db.workouts.get).mockResolvedValue(mockWorkout)
    vi.mocked(db.workoutExercises.where).mockReturnValue({
      equals: vi.fn(() => ({
        sortBy: vi.fn(() => Promise.resolve(mockWorkoutExercises)),
      })),
      anyOf: vi.fn(() => ({
        toArray: () => Promise.resolve(mockWorkoutExercises),
      })),
    } as any)
    vi.mocked(db.exerciseSets.where).mockReturnValue({
      equals: vi.fn(() => ({
        sortBy: vi.fn(() => Promise.resolve(mockSets)),
      })),
      anyOf: vi.fn(() => ({
        toArray: () => Promise.resolve(mockSets),
      })),
      // The report reads its history through `where('loggedAt').between(...)`; without this the
      // override silently removes the method the source depends on.
      between: vi.fn((from: number, to: number) => ({
        toArray: () =>
          Promise.resolve(
            (mockSets as { loggedAt: number }[]).filter(
              (row) => row.loggedAt >= from && row.loggedAt <= to,
            ),
          ),
      })),
    } as any)
    vi.mocked(db.workoutExercises.toArray).mockResolvedValue(mockWorkoutExercises as any)
    vi.mocked(db.exerciseSets.toArray).mockResolvedValue(mockSets as any)
    vi.mocked(db.settings.get).mockResolvedValue(mockSettings)
    vi.mocked(db.planConfig.get).mockResolvedValue(mockPlan)

    // Call the function
    const report = await buildEnhancedWorkoutReport('test-workout')

    // Verify basic structure
    expect(report).toHaveProperty('workoutId', 'test-workout')
    expect(report).toHaveProperty('workoutName', 'Push Day')
    expect(report).toHaveProperty('volumeKg', 880)
    expect(report).toHaveProperty('calories', 276)
    expect(report).toHaveProperty('units', 'kg')
    
    // Verify enhanced sections exist
    expect(report).toHaveProperty('prs')
    expect(report).toHaveProperty('muscleTargetProgress')
    expect(report).toHaveProperty('recoveryImpact')
    expect(report).toHaveProperty('nextSessionHints')
    expect(report).toHaveProperty('exercises')
    expect(report.exercises[0].sets[1].partialReps).toBe(2)
  })

  it('uses complete logged history through the report time for derived sections', async () => {
    const completedAt = Date.now()
    const currentWorkoutExercises = [
      {
        id: 'current-we',
        workoutId: 'current-workout',
        exerciseId: 'bench-press',
        orderIndex: 0,
      },
    ]
    const priorWorkoutExercises = [
      {
        id: 'prior-we',
        workoutId: 'prior-workout',
        exerciseId: 'bench-press',
        orderIndex: 0,
      },
    ]
    const priorSet = {
      id: 'prior-set',
      workoutExerciseId: 'prior-we',
      setIndex: 0,
      reps: 8,
      weightKg: 70,
      isWarmup: false,
      multiplier: 1,
      loggedAt: completedAt - 2 * 86400000,
    }
    const currentSet = {
      id: 'current-set',
      workoutExerciseId: 'current-we',
      setIndex: 0,
      reps: 10,
      weightKg: 80,
      isWarmup: false,
      multiplier: 1,
      loggedAt: completedAt,
    }
    const laterSet = {
      id: 'later-set',
      workoutExerciseId: 'prior-we',
      setIndex: 1,
      reps: 10,
      weightKg: 90,
      isWarmup: false,
      multiplier: 1,
      loggedAt: completedAt + 86400000,
    }
    const laterCurrentSet = {
      ...currentSet,
      id: 'later-current-set',
      setIndex: 1,
      loggedAt: completedAt + 86400000,
    }

    vi.mocked(computeWeeklyTargets).mockClear()
    vi.mocked(computeRecovery).mockClear()
    vi.mocked(db.workouts.get).mockResolvedValue({
      id: 'current-workout',
      name: 'Current Push',
      completedAt,
      startedAt: completedAt - 45 * 60000,
    } as any)
    vi.mocked(db.workoutExercises.where).mockReturnValue({
      equals: vi.fn(() => ({
        sortBy: vi.fn(() => Promise.resolve(currentWorkoutExercises)),
      })),
      anyOf: vi.fn(() => ({
        toArray: () => Promise.resolve([
          ...currentWorkoutExercises,
          ...priorWorkoutExercises,
        ]),
      })),
    } as any)
    vi.mocked(db.exerciseSets.where).mockReturnValue({
      equals: vi.fn(() => ({
        sortBy: vi.fn(() => Promise.resolve([currentSet, laterCurrentSet])),
      })),
      anyOf: vi.fn(() => ({
        toArray: () => Promise.resolve([priorSet, currentSet, laterSet]),
      })),
      // The report reads history through `where('loggedAt').between(...)`. Backed by the same
      // `toArray` fixture this test seeds, so the mock cannot disagree with the table.
      between: vi.fn((from: number, to: number) => ({
        toArray: async () => {
          const rows = (await (db.exerciseSets.toArray as unknown as () => Promise<{ loggedAt: number }[]>)()) ?? []
          return rows.filter((row) => row.loggedAt >= from && row.loggedAt <= to)
        },
      })),
    } as any)
    vi.mocked(db.workoutExercises.toArray).mockResolvedValue([
      ...currentWorkoutExercises,
      ...priorWorkoutExercises,
    ] as any)
    vi.mocked(db.exerciseSets.toArray).mockResolvedValue([priorSet, currentSet, laterSet] as any)
    vi.mocked(db.settings.get).mockResolvedValue({ bodyweightKg: 70, units: 'kg' } as any)
    vi.mocked(db.planConfig.get).mockResolvedValue({
      experience: 'intermediate',
      goal: 'build_muscle',
    } as any)

    const report = await buildEnhancedWorkoutReport('current-workout')

    const targetCall = vi.mocked(computeWeeklyTargets).mock.calls[0]
    expect(targetCall[0]).toEqual(expect.arrayContaining([priorSet, currentSet]))
    expect(targetCall[0]).not.toEqual(expect.arrayContaining([laterSet]))
    expect(targetCall[1].get('prior-we')).toBe('bench-press')

    const recoveryCall = vi.mocked(computeRecovery).mock.calls[0]
    expect(recoveryCall[0]).toEqual(expect.arrayContaining([priorSet, currentSet]))
    expect(recoveryCall[0]).not.toEqual(expect.arrayContaining([laterSet]))
    expect(recoveryCall[1].get('prior-we')).toBe('bench-press')
    expect(report.exercises).toHaveLength(1)
    expect(report.exercises[0].sets).toHaveLength(1)
    expect(report.exercises[0].sets[0].reps).toBe(currentSet.reps)
  })

  it('uses the canonical bodyweight est-1RM for report PR values', async () => {
    const completedAt = Date.now()
    const pullupSet = {
      id: 'pullup-pr',
      workoutExerciseId: 'pullup-we',
      setIndex: 0,
      reps: 5,
      weightKg: null,
      isWarmup: false,
      multiplier: 1,
      loggedAt: completedAt,
    }

    vi.mocked(findPRSetIds).mockReturnValue(new Set(['pullup-pr']))
    vi.mocked(setEst1RM).mockReturnValue(93.33)
    vi.mocked(db.workouts.get).mockResolvedValue({
      id: 'pullup-workout',
      name: 'Pull Day',
      completedAt,
      startedAt: completedAt - 30 * 60000,
    } as any)
    vi.mocked(db.workoutExercises.where).mockReturnValue({
      equals: vi.fn(() => ({
        sortBy: vi.fn(() => Promise.resolve([{
          id: 'pullup-we',
          workoutId: 'pullup-workout',
          exerciseId: 'pullups',
          orderIndex: 0,
        }])),
      })),
      anyOf: vi.fn(() => ({
        toArray: () => Promise.resolve([{
          id: 'pullup-we',
          workoutId: 'pullup-workout',
          exerciseId: 'pullups',
          orderIndex: 0,
        }]),
      })),
    } as any)
    vi.mocked(db.exerciseSets.where).mockReturnValue({
      equals: vi.fn(() => ({
        sortBy: vi.fn(() => Promise.resolve([pullupSet])),
      })),
      anyOf: vi.fn(() => ({
        toArray: () => Promise.resolve([pullupSet]),
      })),
      // The report reads history through `where('loggedAt').between(...)`. Backed by the same
      // `toArray` fixture this test seeds, so the mock cannot disagree with the table.
      between: vi.fn((from: number, to: number) => ({
        toArray: async () => {
          const rows = (await (db.exerciseSets.toArray as unknown as () => Promise<{ loggedAt: number }[]>)()) ?? []
          return rows.filter((row) => row.loggedAt >= from && row.loggedAt <= to)
        },
      })),
    } as any)
    vi.mocked(db.workoutExercises.toArray).mockResolvedValue([{
      id: 'pullup-we',
      workoutId: 'pullup-workout',
      exerciseId: 'pullups',
      orderIndex: 0,
    }] as any)
    vi.mocked(db.exerciseSets.toArray).mockResolvedValue([pullupSet] as any)
    vi.mocked(db.settings.get).mockResolvedValue({ bodyweightKg: 80, units: 'kg' } as any)
    vi.mocked(db.planConfig.get).mockResolvedValue({
      experience: 'intermediate',
      goal: 'build_muscle',
    } as any)

    const report = await buildEnhancedWorkoutReport('pullup-workout')

    expect(setEst1RM).toHaveBeenCalledWith(pullupSet, 'pullups', 80, expect.any(Object))
    expect(report.prs).toEqual(expect.arrayContaining([
      expect.objectContaining({
        exerciseId: 'pullups',
        value: 93.33,
      }),
    ]))
  })

  it('should convert enhanced report to text', () => {
    const mockReport = {
      workoutId: 'test-workout',
      workoutName: 'Push Day',
      completedAt: Date.now(),
      durationMin: 45,
      volumeKg: 1800,
      calories: 240,
      units: 'kg' as const,
      prs: [],
      muscleTargetProgress: {
        weekStart: Date.now() - 86400000,
        weekEnd: Date.now() + 6 * 86400000,
        muscles: [],
        overallPct: 75,
        goalsHit: 8,
        totalMuscles: 14,
      },
      recoveryImpact: {
        muscles: [],
        overallRecovery: 85,
        mostFatiguedMuscles: ['Chest', 'Shoulders'],
        mostFreshMuscles: ['Calves', 'Forearms'],
      },
      nextSessionHints: [
        {
          type: 'muscle_focus' as const,
          priority: 'high' as const,
          message: 'Chest is behind weekly target (60%)',
          suggestion: 'Consider focusing on Chest in your next session',
        },
      ],
      exercises: [
        {
          name: 'Bench Press',
          sets: [
            { reps: 8, weightKg: 60, isWarmup: true, multiplier: 1 },
            { reps: 10, weightKg: 80, isWarmup: false, multiplier: 1, partialReps: 2, rir: 2, hitFailure: true },
          ],
        },
      ],
    }

    const text = enhancedReportToText(mockReport as any)
    
    // Verify text contains expected sections
    expect(text).toContain('Push Day')
    expect(text).toContain('1800 kg volume')
    expect(text).toContain('240 kcal')
    expect(text).toContain('Weekly Muscle Targets')
    expect(text).toContain('Recovery Impact')
    expect(text).toContain('Next Session Hints')
    expect(text).toContain('Exercise Details')
    expect(text).toContain('Bench Press')
    expect(text).toContain('10 reps +2 partial')
  })

  it('keeps enhanced text finite when a legacy derived report contains malformed metrics', () => {
    const text = enhancedReportToText({
      workoutId: 'malformed',
      workoutName: 'Malformed report',
      completedAt: Number.NaN,
      completedExerciseCount: Number.POSITIVE_INFINITY,
      durationMin: Number.POSITIVE_INFINITY,
      volumeKg: Number.NaN,
      calories: Number.POSITIVE_INFINITY,
      units: 'kg',
      prs: [{
        exerciseId: 'bench',
        exerciseName: 'Bench',
        prType: 'est1RM',
        value: Number.NaN,
        setDetails: { reps: Number.NaN, weightKg: Number.POSITIVE_INFINITY, multiplier: Number.NaN },
      }],
      muscleTargetProgress: {
        weekStart: 0,
        weekEnd: 0,
        muscles: [],
        overallPct: Number.NaN,
        goalsHit: Number.POSITIVE_INFINITY,
        totalMuscles: Number.NaN,
      },
      recoveryImpact: {
        muscles: [],
        overallRecovery: Number.NaN,
        mostFatiguedMuscles: [],
        mostFreshMuscles: [],
      },
      nextSessionHints: [],
      exercises: [{
        name: 'Intervals',
        sets: [{
          reps: Number.NaN,
          weightKg: Number.POSITIVE_INFINITY,
          isWarmup: false,
          multiplier: Number.NaN,
          partialReps: -2,
          setType: 'timed',
          rir: Number.NaN,
        }],
      }],
    })

    expect(text).toContain('1 exercises - 0 kg volume')
    expect(text).toContain('1. - · Timed')
    expect(text).not.toMatch(/NaN|Infinity|\+-2 partial/)
  })

  /*
   * The report used to read every set ever logged on each workout-detail view - 132-238 ms at
   * three-year scale (625 workouts / 15,000 sets). It now reads a window anchored to the REPORT
   * time, which is what keeps an old report from seeing later workouts while still seeing the
   * sessions that preceded it.
   *
   * A window is sufficient because both consumers are bounded: the target section looks at the week
   * containing the report, and the recovery section at the capacity window ending there. PR
   * detection uses the workout's own sets and is unaffected.
   */
  it('reads a history window anchored to the report time, not the whole log', async () => {
    const completedAt = Date.now()
    // Args are still captured by vi.fn for the assertions below; the body does not need them.
    const between = vi.fn(() => ({ toArray: () => Promise.resolve([]) }))

    vi.mocked(db.workouts.get).mockResolvedValue({
      id: 'w', name: 'S', status: 'completed', startedAt: completedAt - 3600000, completedAt,
    } as never)
    vi.mocked(db.workoutExercises.where).mockReturnValue({
      equals: vi.fn(() => ({ sortBy: vi.fn(() => Promise.resolve([])) })),
    } as never)
    vi.mocked(db.exerciseSets.where).mockReturnValue({
      equals: vi.fn(() => ({ sortBy: vi.fn(() => Promise.resolve([])) })),
      between,
    } as never)
    vi.mocked(db.workoutExercises.toArray).mockResolvedValue([] as never)
    vi.mocked(db.exerciseSets.toArray).mockResolvedValue([] as never)
    vi.mocked(db.settings.get).mockResolvedValue({ bodyweightKg: 70, units: 'kg' } as never)
    vi.mocked(db.planConfig.get).mockResolvedValue({ experience: 'intermediate', goal: 'build_muscle' } as never)

    await buildEnhancedWorkoutReport('w')

    expect(between).toHaveBeenCalledTimes(1)
    const call = between.mock.calls[0]
    if (!call) throw new Error('expected the history window query to have been issued')
    const [from, to] = call as unknown as [number, number]
    // Upper bound is the report time: a later workout must never reach an older report.
    expect(to).toBeLessThanOrEqual(completedAt)
    // Lower bound covers the capacity window the recovery section needs.
    expect(to - from).toBeGreaterThanOrEqual(42 * 86_400_000)
  })

  it('uses prior same-exercise history as the PR baseline while excluding future rows', async () => {
    const completedAt = Date.parse('2026-08-17T12:00:00-07:00')
    const current = reportWorkoutExercise('current-we', 'bench', 0)
    const prior = reportWorkoutExercise('prior-we', 'bench', 0, 'prior-workout')
    const currentSet = reportSet('current-set', current.id, 0, completedAt, { weightKg: 90 })
    const priorSet = reportSet('prior-set', prior.id, 0, completedAt - 7 * 86_400_000, { weightKg: 100 })
    const futureSet = reportSet('future-set', prior.id, 1, completedAt + 1, { weightKg: 200 })
    mockReportFixture({
      workout: { completedAt },
      workoutExercises: [current, prior],
      sets: [priorSet, currentSet, futureSet],
    })
    vi.mocked(findPRSetIds).mockImplementation((sets) => {
      expect(sets.map((set) => set.id)).toEqual(['prior-set', 'current-set'])
      return new Set(['prior-set'])
    })

    const report = await buildEnhancedWorkoutReport('current-workout')

    expect(report.prs).toEqual([])
  })

  it('keeps warm-ups and timed rows in detail but out of PR and target inputs', async () => {
    const completedAt = Date.parse('2026-08-17T12:00:00-07:00')
    const slot = reportWorkoutExercise('slot', 'mixed', 0)
    const warmup = reportSet('warmup', slot.id, 0, completedAt, { isWarmup: true, setType: 'warmup' })
    const timed = reportSet('timed', slot.id, 1, completedAt, {
      reps: 99,
      weightKg: 999,
      durationS: 60,
      setType: 'timed',
    })
    const working = reportSet('working', slot.id, 2, completedAt)
    mockReportFixture({ workout: { completedAt }, workoutExercises: [slot], sets: [warmup, timed, working] })
    vi.mocked(findPRSetIds).mockImplementation((sets) => {
      expect(sets.map((set) => set.id)).toEqual(['working'])
      return new Set()
    })
    vi.mocked(computeWeeklyTargets).mockImplementation((sets) => {
      expect(sets.map((set) => set.id)).toEqual(['working'])
      return { muscles: [], overallPct: 0 }
    })

    const report = await buildEnhancedWorkoutReport('current-workout')

    expect(report.exercises[0].sets).toHaveLength(3)
    expect(report.prs).toEqual([])
  })

  it('counts only slots with non-warm-up logged work while preserving partial detail', async () => {
    const completedAt = Date.parse('2026-08-17T12:00:00-07:00')
    const warmupOnly = reportWorkoutExercise('warmup-slot', 'warmup-only', 0)
    const activity = reportWorkoutExercise('activity-slot', 'activity', 1)
    const empty = reportWorkoutExercise('empty-slot', 'empty', 2)
    const strength = reportWorkoutExercise('strength-slot', 'strength', 3)
    mockReportFixture({
      workout: { completedAt },
      workoutExercises: [warmupOnly, activity, empty, strength],
      sets: [
        reportSet('warmup-only-set', warmupOnly.id, 0, completedAt, {
          isWarmup: true,
          setType: 'warmup',
        }),
        reportSet('activity-set', activity.id, 0, completedAt, {
          reps: null,
          weightKg: null,
          durationS: 90,
          setType: 'timed',
        }),
        reportSet('strength-set', strength.id, 0, completedAt),
      ],
    })

    const report = await buildEnhancedWorkoutReport('current-workout')

    expect(report.completedExerciseCount).toBe(2)
    expect(report.exercises).toHaveLength(4)
    expect(enhancedReportToText(report)).toContain('2 exercises - 400 kg volume')
  })

  it('returns finite empty-state totals when no exercise metadata or recovery rows exist', async () => {
    mockReportFixture()

    const report = await buildEnhancedWorkoutReport('current-workout')

    expect(report).toMatchObject({
      volumeKg: 0,
      calories: 0,
      prs: [],
      exercises: [],
      recoveryImpact: {
        muscles: [],
        overallRecovery: 100,
        mostFatiguedMuscles: [],
        mostFreshMuscles: [],
      },
    })
    expect(Number.isFinite(report.recoveryImpact.overallRecovery)).toBe(true)
  })

  it('selects the most-behind muscle deterministically for the next-session hint', async () => {
    mockReportFixture()
    vi.mocked(computeWeeklyTargets).mockReturnValue({
      overallPct: 50,
      muscles: [
        { muscleGroupId: 1, target: 10, completed: 9 },
        { muscleGroupId: 2, target: 10, completed: 1 },
      ],
    })

    const report = await buildEnhancedWorkoutReport('current-workout')

    expect(report.nextSessionHints[0]).toMatchObject({
      type: 'muscle_focus',
      message: 'Shoulders is behind weekly target (10%)',
    })
  })

  it('orders duplicate and malformed source indexes with stable id tie-breaks', async () => {
    const completedAt = Date.parse('2026-08-17T12:00:00-07:00')
    const firstB = reportWorkoutExercise('b-slot', 'b', 0)
    const firstA = reportWorkoutExercise('a-slot', 'a', 0)
    const second = reportWorkoutExercise('second-slot', 'second', 1)
    const fractional = reportWorkoutExercise('fractional-slot', 'fractional', 1.5)
    const malformed = reportWorkoutExercise('malformed-slot', 'malformed', Number.NaN)
    const negative = reportWorkoutExercise('negative-slot', 'negative', -1)
    const sets = [
      reportSet('set-z', firstA.id, 1, completedAt, { reps: 10 }),
      reportSet('set-b', firstA.id, 0, completedAt, { reps: 9 }),
      reportSet('set-a', firstA.id, 0, completedAt, { reps: 8 }),
      reportSet('set-negative', firstA.id, -1, completedAt, { reps: 12 }),
      reportSet('set-fractional', firstA.id, 1.5, completedAt, { reps: 11 }),
    ]
    mockReportFixture({
      workout: { completedAt },
      workoutExercises: [negative, malformed, fractional, second, firstB, firstA],
      sets,
    })

    const report = await buildEnhancedWorkoutReport('current-workout')

    expect(report.exercises.map((exercise) => exercise.name)).toEqual([
      'Mock a',
      'Mock b',
      'Mock second',
      'Mock fractional',
      'Mock malformed',
      'Mock negative',
    ])
    expect(report.exercises[0].sets.map((set) => set.reps)).toEqual([8, 9, 10, 11, 12])
  })

  it('renders missing exercise metadata as an inert detail row', async () => {
    const completedAt = Date.parse('2026-08-17T12:00:00-07:00')
    const missing = reportWorkoutExercise('missing-slot', 'missing-exercise', 0)
    const set = reportSet('missing-set', missing.id, 0, completedAt)
    mockReportFixture({ workout: { completedAt }, workoutExercises: [missing], sets: [set] })
    vi.mocked(findPRSetIds).mockImplementation(() => new Set(['missing-set']))
    vi.mocked(setEst1RM).mockReturnValue(100)

    const report = await buildEnhancedWorkoutReport('current-workout')

    expect(report.exercises).toEqual([{ name: 'Unknown Exercise', sets: [expect.any(Object)] }])
    expect(report.prs).toEqual([])
  })

  it('rejects missing workouts and honors explicit report settings', async () => {
    vi.mocked(db.workouts.get).mockResolvedValue(undefined as never)

    await expect(buildEnhancedWorkoutReport('missing-workout'))
      .rejects.toThrow('Workout missing-workout not found')

    const completedAt = Date.parse('2026-08-17T12:00:00-07:00')
    mockReportFixture({ workout: { completedAt, startedAt: completedAt } })
    vi.mocked(db.settings.get).mockResolvedValue({ bodyweightKg: Number.NaN, units: 'lb' } as never)
    vi.mocked(db.planConfig.get).mockResolvedValue({ experience: 'advanced', goal: 'endurance' } as never)

    const report = await buildEnhancedWorkoutReport('current-workout', {
      bodyweightKg: 82,
      experience: 'beginner',
      goal: 'strength',
    })

    expect(report.durationMin).toBeUndefined()
    expect(report.units).toBe('lb')
    const targetCall = vi.mocked(computeWeeklyTargets).mock.calls.slice(-1)[0]
    expect(targetCall?.[2]).toEqual(expect.objectContaining({ goal: 'strength' }))
    const recoveryCall = vi.mocked(computeRecovery).mock.calls.slice(-1)[0]
    expect(recoveryCall?.[2]).toEqual(expect.objectContaining({
      bodyweightKg: 82,
      experience: 'beginner',
    }))
  })

  it('formats target and recovery thresholds into combined next-session guidance', async () => {
    const completedAt = Date.parse('2026-08-17T12:00:00-07:00')
    const slot = reportWorkoutExercise('pr-slot', 'bench', 0)
    const set = reportSet('pr-set', slot.id, 0, completedAt)
    mockReportFixture({ workout: { completedAt }, workoutExercises: [slot], sets: [set] })
    vi.mocked(findPRSetIds).mockReturnValue(new Set(['pr-set']))
    vi.mocked(setEst1RM).mockReturnValue(101)
    vi.mocked(computeWeeklyTargets).mockReturnValue({
      overallPct: 125,
      muscles: [
        { muscleGroupId: 1, target: 10, completed: 0 },
        { muscleGroupId: 2, target: 10, completed: 10 },
        { muscleGroupId: 3, target: 10, completed: 12 },
      ],
    })
    vi.mocked(computeRecovery).mockReturnValue([
      { muscleGroupId: 3, recoveredPct: 20, fatigue: 7, lastTrainedAt: -1 },
      { muscleGroupId: 1, recoveredPct: 50, fatigue: Number.NaN, lastTrainedAt: completedAt - 1 },
      { muscleGroupId: 2, recoveredPct: 75, fatigue: 4, lastTrainedAt: null },
      { muscleGroupId: 4, recoveredPct: 90, fatigue: 0, lastTrainedAt: null },
      { muscleGroupId: 5, recoveredPct: 101, fatigue: 1, lastTrainedAt: completedAt },
    ] as never)

    const report = await buildEnhancedWorkoutReport('current-workout')

    expect(report.muscleTargetProgress).toMatchObject({ overallPct: 100, goalsHit: 2, totalMuscles: 3 })
    expect(report.muscleTargetProgress.muscles).toEqual(expect.arrayContaining([
      expect.objectContaining({ muscleGroupId: 1, progressPct: 0, status: 'behind' }),
      expect.objectContaining({ muscleGroupId: 2, progressPct: 100, status: 'met' }),
      expect.objectContaining({ muscleGroupId: 3, progressPct: 100, status: 'exceeded' }),
    ]))
    expect(report.recoveryImpact).toMatchObject({ overallRecovery: 67 })
    expect(report.recoveryImpact.muscles).toEqual(expect.arrayContaining([
      expect.objectContaining({ muscleGroupId: 3, recoveredPct: 20, status: 'fatigued', lastTrainedAt: null }),
      expect.objectContaining({ muscleGroupId: 2, recoveredPct: 75, status: 'recovering' }),
      expect.objectContaining({ muscleGroupId: 4, recoveredPct: 90, status: 'fresh' }),
      expect.objectContaining({ muscleGroupId: 5, recoveredPct: 100, status: 'fresh' }),
    ]))
    expect(report.nextSessionHints).toEqual(expect.arrayContaining([
      expect.objectContaining({ type: 'muscle_focus', priority: 'high' }),
      expect.objectContaining({ type: 'recovery_advisory', priority: 'high', message: expect.stringContaining('20%') }),
      expect.objectContaining({ type: 'progression', message: 'New PR set on Mock bench' }),
      expect.objectContaining({ type: 'recovery_advisory', priority: 'medium', message: 'Overall recovery is 67%' }),
    ]))
  })

  it('omits a PR when its estimated one-rep max is not finite', async () => {
    const completedAt = Date.parse('2026-08-17T12:00:00-07:00')
    const slot = reportWorkoutExercise('invalid-pr-slot', 'bench', 0)
    const set = reportSet('invalid-pr-set', slot.id, 0, completedAt)
    mockReportFixture({ workout: { completedAt }, workoutExercises: [slot], sets: [set] })
    vi.mocked(findPRSetIds).mockReturnValue(new Set(['invalid-pr-set']))
    vi.mocked(setEst1RM).mockReturnValue(Number.NaN)

    const report = await buildEnhancedWorkoutReport('current-workout')

    expect(report.prs).toEqual([])
    expect(report.nextSessionHints).not.toEqual(expect.arrayContaining([
      expect.objectContaining({ type: 'progression' }),
    ]))
  })

  it('serializes optional PR, target, recovery, and priority branches', () => {
    const text = enhancedReportToText({
      workoutId: 'text-branches',
      workoutName: 'Text Branches',
      completedAt: null,
      completedExerciseCount: 3,
      volumeKg: 1800,
      calories: 0,
      units: 'lb',
      prs: [{
        exerciseId: 'bench',
        exerciseName: 'Bench',
        prType: 'est1RM',
        value: 100,
        setDetails: { reps: 5, weightKg: 25, multiplier: 1 },
      }],
      muscleTargetProgress: {
        weekStart: 0,
        weekEnd: 0,
        muscles: [
          { muscleGroupId: 1, muscleName: 'Shoulders', target: 10, completed: 0, progressPct: 0, status: 'behind' },
        ],
        overallPct: 125,
        goalsHit: 2.6,
        totalMuscles: 3.4,
      },
      recoveryImpact: {
        muscles: [],
        overallRecovery: -1,
        mostFatiguedMuscles: ['Chest'],
        mostFreshMuscles: ['Calves'],
      },
      nextSessionHints: [
        { type: 'technique', priority: 'high', message: 'High hint', suggestion: 'Use control' },
        { type: 'progression', priority: 'medium', message: 'Medium hint' },
        { type: 'recovery_advisory', priority: 'low', message: 'Low hint' },
      ],
      exercises: [{
        name: 'Bench',
        sets: [
          { reps: 8, weightKg: 50, isWarmup: true, multiplier: 2, partialReps: 3, rir: 0, hitFailure: true },
          { reps: null, weightKg: 0, isWarmup: false, multiplier: 1, setType: 'timed', rir: null, hitFailure: false },
        ],
      }],
    } as unknown as Parameters<typeof enhancedReportToText>[0])

    expect(text).toContain('Not completed')
    expect(text).toContain('1 exercises - 3968 lb volume')
    expect(text).toContain('Bench: 5 reps x 55.1 lb (est 1RM: 220.5 lb)')
    expect(text).toContain('Behind: Shoulders')
    expect(text).toContain('Most fatigued: Chest')
    expect(text).toContain('Most fresh: Calves')
    expect(text).toContain('🔴 High hint')
    expect(text).toContain('🟡 Medium hint')
    expect(text).toContain('🟢 Low hint')
    expect(text).toContain('W1. 8 reps +3 partial x 110.2 lb (x2) · Warm-up - RIR 0, failure')
    expect(text).toContain('2. - · Timed')
  })
})

/*
 * A convention, pinned rather than changed - and one worth a test precisely because it is enforced
 * three layers down from here.
 *
 * Warm-up sets appear in the report's detail rows, but contribute NOTHING to the headline volume.
 * That is not decided in this file, nor in `effectiveLoad`, which does compute a base load for any
 * set with a weight: it is `effectiveRepCredit` that returns 0 for a warm-up, so the load collapses
 * to zero before it is ever summed.
 *
 * Because that helper is shared, the same rule governs the history list, the cycle comparison and
 * every other volume consumer - the report inherits it rather than implementing it. A change to
 * that one helper would move this number and the history list's together, which is right; a change
 * HERE would put two screens into disagreement about the same workout, which is what this catches.
 */
describe('enhanced workout report volume convention', () => {
  it('leaves warm-up load out of the workout volume while still showing the set', async () => {
    const completedAt = Date.parse('2026-08-17T12:00:00-07:00')
    const slot = reportWorkoutExercise('slot', 'mixed', 0)
    // Both sets are 8 reps at 50 kg. Counting both would give 800.
    const warmup = reportSet('warmup', slot.id, 0, completedAt, { isWarmup: true, setType: 'warmup' })
    const working = reportSet('working', slot.id, 1, completedAt)
    mockReportFixture({ workout: { completedAt }, workoutExercises: [slot], sets: [warmup, working] })

    const report = await buildEnhancedWorkoutReport('current-workout')

    expect(report.volumeKg).toBe(400)
    // Excluded from the total, still present in the detail - the lifter can see what they warmed up
    // with without it inflating the session's volume.
    expect(report.exercises[0].sets).toHaveLength(2)
  })
})

/*
 * Closes the last of task 501's kg-only files. `enhancedReportToText` is what the lifter copies out
 * or shares, so a relabelled weight leaves the app entirely and cannot be corrected afterwards.
 */
describe('enhancedReportToText in pounds', () => {
  it('converts the volume it emits rather than relabelling it', () => {
    const report = {
      workoutId: 'w1',
      workoutName: 'Push Day',
      completedAt: Date.now(),
      durationMin: 45,
      volumeKg: 1800,
      calories: 240,
      units: 'lb' as const,
      prs: [],
      muscleTargetProgress: { weekStart: 0, weekEnd: 0, muscles: [], overallPct: 0, goalsHit: 0, totalMuscles: 0 },
      recoveryImpact: { muscles: [], overallRecovery: 0, mostFatiguedMuscles: [], mostFreshMuscles: [] },
      nextSessionHints: [],
      exercises: [],
    }

    const text = enhancedReportToText(report as unknown as Parameters<typeof enhancedReportToText>[0])

    // 1800 kg is 3968 lb.
    expect(text).toContain('3968 lb volume')
    expect(text).not.toContain('1800 lb volume')
  })
})
