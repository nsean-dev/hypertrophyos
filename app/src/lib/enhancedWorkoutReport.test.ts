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
    },
    exerciseSets: {
      where: vi.fn(() => ({
        equals: vi.fn(() => ({
          sortBy: vi.fn(),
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
  RECOVERY_CONFIG: {},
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
})
