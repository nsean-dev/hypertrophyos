// @vitest-environment node

import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { GeneratedWorkout, GeneratorInput } from '../engines/generator'
import type { Program, Workout, WorkoutTemplate } from '../types'

const mocks = vi.hoisted(() => ({
  plan: {
    id: 'singleton',
    workoutsPerWeek: 4,
    scheduleDays: [1, 3, 5, 6],
    sessionDurationMin: 45,
    experience: 'intermediate',
    trainingSplit: 'full_body',
    goal: 'build_muscle',
    fitnessDiscipline: 'general_fitness',
    exerciseVariability: 'balanced',
    focusExercisesEnabled: true,
    focusExerciseIds: [],
    warmupSetsEnabled: false,
    circuitsSupersetsEnabled: false,
    timedIntervalsEnabled: false,
    cardioEnabled: false,
    stretchingEnabled: false,
    activeGymProfileId: null,
    equipment: [],
    bodyweightOnly: false,
    focusMuscleTargets: [],
    deprioritizedMuscleGroupIds: [],
    limitationTags: [],
    limitationNotes: null,
    loadingIncrementKg: 2.5,
    availableWeightsKg: [],
    dumbbellWeightsKg: [],
    kettlebellWeightsKg: [],
    cableWeightsKg: [],
    machineWeightsKg: [],
    bandResistanceKg: [],
    barWeightKg: 20,
    availablePlatesKg: [],
  },
  settings: { bodyweightKg: 80 },
  db: {
    programs: { get: vi.fn(), put: vi.fn() },
    workouts: { toArray: vi.fn() },
    workoutTemplates: { where: vi.fn(), bulkPut: vi.fn(), bulkDelete: vi.fn() },
    templateExercises: { where: vi.fn(), toArray: vi.fn(), bulkPut: vi.fn() },
    programCycleOverrides: { where: vi.fn() },
    exerciseSets: { where: vi.fn() },
    workoutExercises: { bulkGet: vi.fn() },
    exerciseFeedback: { toArray: vi.fn() },
    transaction: vi.fn(),
  },
  getPlanConfig: vi.fn(),
  getSettings: vi.fn(),
  newId: vi.fn(),
  computeRecovery: vi.fn(),
  computeStrength: vi.fn(),
  computeWeeklyTargets: vi.fn(),
  weekBounds: vi.fn(),
  targetDeficitMultipliers: vi.fn(),
  generateWorkout: vi.fn(),
  splitDaysForTrainingSplit: vi.fn(),
}))

vi.mock('./db', () => ({
  db: mocks.db,
  DEFAULT_PLAN: mocks.plan,
  DEFAULT_SETTINGS: { defaultRestSeconds: 90 },
  MAX_FOCUS_EXERCISES: 3,
  getPlanConfig: (...args: unknown[]) => mocks.getPlanConfig(...args),
  getSettings: (...args: unknown[]) => mocks.getSettings(...args),
  newId: (...args: unknown[]) => mocks.newId(...args),
  updateSettings: vi.fn(),
  updatePlanConfig: vi.fn(),
}))

vi.mock('./content', () => ({
  findExerciseByName: vi.fn(),
  getExercise: vi.fn(),
  hydrateCustomExercises: vi.fn(),
  removeCustomExercise: vi.fn(),
  upsertCustomExercise: vi.fn(),
}))

vi.mock('../engines/recovery', () => ({
  RECOVERY_CONFIG: { capacityWindowDays: 1 },
  computeRecovery: (...args: unknown[]) => mocks.computeRecovery(...args),
}))

vi.mock('../engines/strength', () => ({
  STRENGTH_CONFIG: { recencyWindowDays: 1 },
  computeStrength: (...args: unknown[]) => mocks.computeStrength(...args),
}))

vi.mock('../engines/targets', () => ({
  computeWeeklyTargets: (...args: unknown[]) => mocks.computeWeeklyTargets(...args),
  weekBounds: (...args: unknown[]) => mocks.weekBounds(...args),
  targetDeficitMultipliers: (...args: unknown[]) => mocks.targetDeficitMultipliers(...args),
}))

vi.mock('../engines/generator', () => ({
  GENERATOR_CONFIG: { repRanges: { build_muscle: [8, 12], strength: [3, 6], endurance: [12, 20], general: [8, 12] } },
  applyGeneratorSessionOverrides: vi.fn(),
  generateWorkout: (...args: unknown[]) => mocks.generateWorkout(...args),
  generatorSessionOverrideReasons: vi.fn(),
  loadingConstraintsForExercise: vi.fn(),
  splitDaysForTrainingSplit: (...args: unknown[]) => mocks.splitDaysForTrainingSplit(...args),
}))

const { regenerateGeneratedProgram } = await import('./operations')

const program: Program = {
  id: 'prog-generated',
  name: 'Generated block',
  notes: 'Stored intent',
  status: 'library',
  source: 'generated',
  cycleCount: 4,
  currentCycleIndex: 2,
  currentTemplateIndex: 1,
  workoutsPerWeek: 1,
  scheduleDays: [1],
  sessionDurationMin: 45,
  trainingSplit: 'full_body',
  goal: 'build_muscle',
  focusMuscleTargets: [{ muscleGroupId: 1, points: 2 }],
  deprioritizedMuscleGroupIds: [4],
  focusExerciseIds: ['bench'],
  gymProfileId: null,
  deloadMode: 'last_cycle',
  createdAt: 10,
  updatedAt: 20,
}

const oldTemplate: WorkoutTemplate = {
  id: 'wt-old',
  name: 'Old day',
  notes: null,
  source: 'generated',
  sourceWorkoutId: null,
  programId: program.id,
  programOrderIndex: 0,
  createdAt: 10,
  updatedAt: 20,
}

const generated: GeneratedWorkout = {
  name: 'Fresh day',
  day: 'full',
  exercises: [
    {
      exerciseId: 'bench',
      isFocus: true,
      supersetGroup: null,
      targetSets: 3,
      targetReps: 8,
      targetWeightKg: 60,
      targetDurationS: null,
      warmupSets: null,
      restSeconds: 90,
      selectionReasons: [],
    },
  ],
  notes: [],
  generationReasons: [],
}

const programWorkout: Workout = {
  id: 'w-program',
  name: 'Started day',
  status: 'in_progress',
  source: 'program',
  startedAt: 30,
  completedAt: null,
  programId: program.id,
  programTemplateId: oldTemplate.id,
  programCycleIndex: 0,
}

describe('regenerateGeneratedProgram', () => {
  beforeEach(() => {
    mocks.getPlanConfig.mockReset().mockResolvedValue(mocks.plan)
    mocks.getSettings.mockReset().mockResolvedValue(mocks.settings)
    mocks.newId.mockReset().mockImplementation((prefix: string) => `${prefix}-fresh`)
    mocks.computeRecovery.mockReset().mockReturnValue({})
    mocks.computeStrength.mockReset().mockReturnValue({ perExercise: new Map() })
    mocks.computeWeeklyTargets.mockReset().mockReturnValue({ muscles: [] })
    mocks.weekBounds.mockReset().mockReturnValue({ start: 0, end: 1 })
    mocks.targetDeficitMultipliers.mockReset().mockReturnValue(new Map())
    mocks.generateWorkout.mockReset().mockReturnValue(generated)
    mocks.splitDaysForTrainingSplit.mockReset().mockReturnValue(['full'])
    mocks.db.programs.get.mockReset().mockResolvedValue(program)
    mocks.db.programs.put.mockReset().mockResolvedValue(undefined)
    mocks.db.workouts.toArray.mockReset().mockResolvedValue([])
    mocks.db.exerciseFeedback.toArray.mockReset().mockResolvedValue([])
    mocks.db.exerciseSets.where.mockReset().mockReturnValue({
      aboveOrEqual: vi.fn().mockReturnValue({ toArray: vi.fn().mockResolvedValue([]) }),
    })
    mocks.db.workoutExercises.bulkGet.mockReset().mockResolvedValue([])
    mocks.db.programCycleOverrides.where.mockReset().mockReturnValue({
      equals: vi.fn().mockReturnValue({ toArray: vi.fn().mockResolvedValue([]) }),
    })
    mocks.db.workoutTemplates.where.mockReset().mockImplementation((key: unknown) => {
      if (key === 'programId') {
        return {
          equals: vi.fn().mockReturnValue({
            toArray: vi.fn().mockResolvedValue([oldTemplate]),
            delete: vi.fn().mockResolvedValue(1),
          }),
        }
      }
      return { delete: vi.fn().mockResolvedValue(1) }
    })
    mocks.db.templateExercises.where.mockReset().mockReturnValue({
      delete: vi.fn().mockResolvedValue(1),
    })
    mocks.db.templateExercises.toArray.mockReset().mockResolvedValue([
      { id: 'te-old', templateId: oldTemplate.id },
    ])
    mocks.db.workoutTemplates.bulkPut.mockReset().mockResolvedValue(undefined)
    mocks.db.workoutTemplates.bulkDelete.mockReset().mockResolvedValue(undefined)
    mocks.db.templateExercises.bulkPut.mockReset().mockResolvedValue(undefined)
    mocks.db.transaction.mockReset().mockImplementation(async (...args: unknown[]) => {
      const callback = args.at(-1)
      if (typeof callback !== 'function') throw new Error('transaction callback missing')
      return callback()
    })
  })

  it('replaces only the unstarted source block and preserves the program id', async () => {
    await regenerateGeneratedProgram(program.id)

    expect(mocks.splitDaysForTrainingSplit).toHaveBeenCalledWith('full_body', 1)
    expect(mocks.generateWorkout).toHaveBeenCalledWith(expect.objectContaining({
      plan: expect.objectContaining({
        focusExerciseIds: ['bench'],
        focusMuscleTargets: [{ muscleGroupId: 1, points: 2 }],
        deprioritizedMuscleGroupIds: [4],
      }),
      day: 'full',
    }))
    expect(mocks.db.templateExercises.bulkPut).toHaveBeenCalledWith([
      expect.objectContaining({ id: 'te-fresh', templateId: 'wt-fresh', exerciseId: 'bench' }),
    ])
    expect(mocks.db.workoutTemplates.bulkPut).toHaveBeenCalledWith([
      expect.objectContaining({ id: 'wt-fresh', programId: program.id, name: 'Fresh day' }),
    ])
    expect(mocks.db.programs.put).toHaveBeenCalledWith({
      ...program,
      revision: 0,
      currentCycleIndex: 0,
      currentTemplateIndex: 0,
      updatedAt: expect.any(Number),
    })
    expect(mocks.db.templateExercises.where).toHaveBeenCalledWith({ templateId: oldTemplate.id })
    expect(mocks.db.workouts.toArray).toHaveBeenCalled()
  })

  it('creates a new revision after a program workout without mutating source rows', async () => {
    mocks.db.workouts.toArray.mockResolvedValue([programWorkout])

    await regenerateGeneratedProgram(program.id)

    expect(mocks.db.workoutTemplates.bulkDelete).not.toHaveBeenCalled()
    expect(mocks.db.templateExercises.where).not.toHaveBeenCalledWith({ templateId: oldTemplate.id })
    expect(mocks.db.workoutTemplates.bulkPut).toHaveBeenCalledWith([
      expect.objectContaining({
        id: 'wt-fresh',
        programId: program.id,
        programRevision: 1,
      }),
    ])
    expect(mocks.db.programs.put).toHaveBeenCalledWith(expect.objectContaining({
      id: program.id,
      revision: 1,
      currentCycleIndex: 0,
      currentTemplateIndex: 0,
    }))
  })

  it('creates a new revision when current-cycle edits exist', async () => {
    mocks.db.programCycleOverrides.where.mockReturnValue({
      equals: vi.fn().mockReturnValue({
        toArray: vi.fn().mockResolvedValue([
          { id: 'override-1', templateExerciseId: 'te-old', cycleIndex: 0 },
        ]),
      }),
    })

    await regenerateGeneratedProgram(program.id)

    expect(mocks.db.workoutTemplates.bulkPut).toHaveBeenCalledWith([
      expect.objectContaining({ programRevision: 1 }),
    ])
    expect(mocks.db.programs.put).toHaveBeenCalledWith(expect.objectContaining({ revision: 1 }))
  })

  it('ignores future-dated history when rebuilding generator input', async () => {
    const now = 1_700_000_000_000
    const dateNow = vi.spyOn(Date, 'now').mockReturnValue(now)
    const currentSet = {
      id: 'current-set',
      workoutExerciseId: 'we-history',
      setIndex: 0,
      reps: 8,
      weightKg: 50,
      durationS: null,
      distanceM: null,
      incline: null,
      resistance: null,
      isWarmup: false,
      note: null,
      multiplier: 1,
      rir: 2,
      hitFailure: false,
      loggedAt: now - 3_600_000,
    }
    const futureSet = { ...currentSet, id: 'future-set', weightKg: 99, loggedAt: now + 3_600_000 }
    mocks.db.exerciseSets.where.mockReturnValue({
      aboveOrEqual: vi.fn().mockReturnValue({
        toArray: vi.fn().mockResolvedValue([currentSet, futureSet]),
      }),
    })
    mocks.db.workoutExercises.bulkGet.mockResolvedValue([{
      id: 'we-history',
      exerciseId: 'bench',
      targetSets: 3,
      targetReps: 8,
      targetWeightKg: 50,
    }])

    try {
      await regenerateGeneratedProgram(program.id)
    } finally {
      dateNow.mockRestore()
    }

    expect(mocks.computeRecovery.mock.calls[0]?.[0]).toEqual([currentSet])
    expect(mocks.computeStrength.mock.calls[0]?.[0]).toEqual([currentSet])
    expect(mocks.computeWeeklyTargets.mock.calls[0]?.[0]).toEqual([currentSet])
    const generatorInput = mocks.generateWorkout.mock.calls[0]?.[0] as GeneratorInput
    expect(generatorInput.lastWeightByExercise.get('bench')).toBe(50)
    expect(generatorInput.recentExerciseIds.has('bench')).toBe(true)
    expect(generatorInput.progressionByExercise?.get('bench')?.performance).toEqual([currentSet])
  })
})
