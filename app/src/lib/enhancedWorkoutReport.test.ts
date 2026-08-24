import { describe, expect, it, vi } from 'vitest'
import { buildEnhancedWorkoutReport, enhancedReportToText } from './enhancedWorkoutReport'
import { db } from '../db/db'
import { computeRecovery } from '../engines/recovery'
import { computeWeeklyTargets } from '../engines/targets'
import { findPRSetIds, setEst1RM } from '../engines/strength'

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
  getExercise: vi.fn((id: string) => ({
    id,
    name: `Mock ${id}`,
    muscles: [{ muscleGroupId: 1, role: 'primary', weight: 1 }],
  })),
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

vi.mock('../lib/volume', () => ({
  totalVolumeKg: vi.fn(() => 1800),
}))

vi.mock('../engines/calories', () => ({
  estimateCalories: vi.fn(() => 240),
}))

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
    } as any)
    vi.mocked(db.exerciseSets.where).mockReturnValue({
      equals: vi.fn(() => ({
        sortBy: vi.fn(() => Promise.resolve(mockSets)),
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
    expect(report).toHaveProperty('volumeKg', 1800)
    expect(report).toHaveProperty('calories', 240)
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
    } as any)
    vi.mocked(db.exerciseSets.where).mockReturnValue({
      equals: vi.fn(() => ({
        sortBy: vi.fn(() => Promise.resolve([currentSet, laterCurrentSet])),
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
    } as any)
    vi.mocked(db.exerciseSets.where).mockReturnValue({
      equals: vi.fn(() => ({
        sortBy: vi.fn(() => Promise.resolve([pullupSet])),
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
})
