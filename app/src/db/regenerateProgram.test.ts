// @vitest-environment node

import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { GeneratedWorkout, GeneratorInput } from '../engines/generator'
import type { GymProfile, Program, Workout, WorkoutTemplate } from '../types'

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
    programs: { get: vi.fn(), add: vi.fn(), put: vi.fn() },
    workouts: { toArray: vi.fn(), put: vi.fn(), bulkPut: vi.fn(), delete: vi.fn(), bulkDelete: vi.fn() },
    workoutTemplates: { where: vi.fn(), bulkPut: vi.fn(), bulkAdd: vi.fn(), bulkDelete: vi.fn() },
    templateExercises: { where: vi.fn(), toArray: vi.fn(), bulkPut: vi.fn(), bulkAdd: vi.fn() },
    programCycleOverrides: { where: vi.fn(), put: vi.fn(), bulkPut: vi.fn(), delete: vi.fn(), bulkDelete: vi.fn() },
    exerciseSets: { where: vi.fn(), put: vi.fn(), bulkPut: vi.fn(), delete: vi.fn(), bulkDelete: vi.fn() },
    exerciseSetSegments: { where: vi.fn() },
    workoutExercises: { bulkGet: vi.fn(), put: vi.fn(), bulkPut: vi.fn(), delete: vi.fn(), bulkDelete: vi.fn() },
    exerciseFeedback: { toArray: vi.fn() },
    gymProfiles: { get: vi.fn() },
    gymEquipment: { where: vi.fn() },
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
  GENERATOR_CONFIG: {
    recentExerciseWindowDays: 14,
    repRanges: { build_muscle: [8, 12], strength: [3, 6], endurance: [12, 20], general: [8, 12] },
  },
  applyGeneratorSessionOverrides: vi.fn(),
  generateWorkout: (...args: unknown[]) => mocks.generateWorkout(...args),
  generatorSessionOverrideReasons: vi.fn(),
  loadingConstraintsForExercise: vi.fn(),
  recentExerciseIdsFromHistory: (
    sets: Array<{ workoutExerciseId: string; isWarmup: boolean; loggedAt: number }>,
    exerciseIdByWorkoutExercise: ReadonlyMap<string, string>,
    now: number,
    config: { recentExerciseWindowDays: number } = { recentExerciseWindowDays: 14 },
  ) => {
    const cutoff = now - config.recentExerciseWindowDays * 86_400_000
    const exerciseIds = new Set<string>()
    for (const set of sets) {
      if (set.isWarmup || set.loggedAt < cutoff || set.loggedAt > now) continue
      const exerciseId = exerciseIdByWorkoutExercise.get(set.workoutExerciseId)
      if (exerciseId) exerciseIds.add(exerciseId)
    }
    return exerciseIds
  },
  splitDaysForTrainingSplit: (...args: unknown[]) => mocks.splitDaysForTrainingSplit(...args),
}))

const { createGeneratedProgram, regenerateGeneratedProgram } = await import('./operations')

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

const storedGymProfile: GymProfile = {
  id: 'stored-gym',
  name: 'Stored gym',
  bodyweightOnly: false,
  loadingIncrementKg: 1.25,
  availableWeightsKg: [40, 50],
  dumbbellWeightsKg: [10, 12.5],
  kettlebellWeightsKg: [16],
  cableWeightsKg: [5, 10],
  machineWeightsKg: [20, 30],
  bandResistanceKg: [8],
  machineStationProfiles: [{
    id: 'station-leg-press',
    name: 'Leg press',
    exerciseIds: ['leg-press'],
    availableWeightsKg: [40, 60],
    loadingIncrementKg: 5,
  }],
  barWeightKg: 15,
  availablePlatesKg: [10, 5, 2.5],
  createdAt: 5,
  updatedAt: 6,
}

const storedGymEquipment = [
  { id: 'ge-machine', gymProfileId: storedGymProfile.id, equipment: 'machine' },
  { id: 'ge-dumbbell', gymProfileId: storedGymProfile.id, equipment: 'dumbbell' },
]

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

describe('generated program creation and regeneration', () => {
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
    mocks.db.programs.add.mockReset().mockResolvedValue(undefined)
    mocks.db.programs.put.mockReset().mockResolvedValue(undefined)
    mocks.db.workouts.toArray.mockReset().mockResolvedValue([])
    for (const mutation of [
      mocks.db.workouts.put,
      mocks.db.workouts.bulkPut,
      mocks.db.workouts.delete,
      mocks.db.workouts.bulkDelete,
      mocks.db.workoutExercises.put,
      mocks.db.workoutExercises.bulkPut,
      mocks.db.workoutExercises.delete,
      mocks.db.workoutExercises.bulkDelete,
      mocks.db.exerciseSets.put,
      mocks.db.exerciseSets.bulkPut,
      mocks.db.exerciseSets.delete,
      mocks.db.exerciseSets.bulkDelete,
      mocks.db.programCycleOverrides.put,
      mocks.db.programCycleOverrides.bulkPut,
      mocks.db.programCycleOverrides.delete,
      mocks.db.programCycleOverrides.bulkDelete,
    ]) mutation.mockReset()
    mocks.db.exerciseFeedback.toArray.mockReset().mockResolvedValue([])
    mocks.db.gymProfiles.get.mockReset().mockResolvedValue(storedGymProfile)
    mocks.db.gymEquipment.where.mockReset().mockReturnValue({
      equals: vi.fn().mockReturnValue({
        sortBy: vi.fn().mockResolvedValue(storedGymEquipment),
      }),
    })
    mocks.db.exerciseSets.where.mockReset().mockReturnValue({
      aboveOrEqual: vi.fn().mockReturnValue({ toArray: vi.fn().mockResolvedValue([]) }),
    })
    mocks.db.exerciseSetSegments.where.mockReset().mockReturnValue({
      anyOf: vi.fn().mockReturnValue({ toArray: vi.fn().mockResolvedValue([]) }),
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
    mocks.db.workoutTemplates.bulkAdd.mockReset().mockResolvedValue(undefined)
    mocks.db.workoutTemplates.bulkDelete.mockReset().mockResolvedValue(undefined)
    mocks.db.templateExercises.bulkPut.mockReset().mockResolvedValue(undefined)
    mocks.db.templateExercises.bulkAdd.mockReset().mockResolvedValue(undefined)
    mocks.db.transaction.mockReset().mockImplementation(async (...args: unknown[]) => {
      const callback = args.at(-1)
      if (typeof callback !== 'function') throw new Error('transaction callback missing')
      return callback()
    })
  })

  it('hydrates an explicitly selected gym profile when creating a generated program', async () => {
    const programId = await createGeneratedProgram({
      name: 'Profile-backed block',
      cycleCount: 4,
      gymProfileId: storedGymProfile.id,
    })

    expect(programId).toBe('prog-fresh')
    const generatorInput = mocks.generateWorkout.mock.calls[0]?.[0] as GeneratorInput
    expect(generatorInput.plan).toMatchObject({
      activeGymProfileId: storedGymProfile.id,
      equipment: ['dumbbell', 'machine'],
      loadingIncrementKg: storedGymProfile.loadingIncrementKg,
      availableWeightsKg: storedGymProfile.availableWeightsKg,
    })
    expect(mocks.db.programs.add).toHaveBeenCalledWith(expect.objectContaining({
      id: 'prog-fresh',
      source: 'generated',
      gymProfileId: storedGymProfile.id,
    }))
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
    expect(mocks.db.templateExercises.bulkAdd).toHaveBeenCalledWith([
      expect.objectContaining({ id: 'te-fresh', templateId: 'wt-fresh', exerciseId: 'bench' }),
    ])
    expect(mocks.db.workoutTemplates.bulkAdd).toHaveBeenCalledWith([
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

  it('uses stored cadence and goal intent over the current plan while keeping live context', async () => {
    const livePlan = {
      ...mocks.plan,
      workoutsPerWeek: 6,
      scheduleDays: [0, 2, 4, 6],
      sessionDurationMin: 20,
      trainingSplit: 'push_pull_legs' as const,
      goal: 'strength' as const,
      activeGymProfileId: 'live-gym',
      focusExerciseIds: ['live-focus'],
      focusMuscleTargets: [{ muscleGroupId: 9, points: 1 }],
      deprioritizedMuscleGroupIds: [10],
    }
    const storedProgram: Program = {
      ...program,
      workoutsPerWeek: 2,
      scheduleDays: [1, 3],
      sessionDurationMin: 75,
      trainingSplit: 'upper_lower',
      goal: 'endurance',
      gymProfileId: 'stored-gym',
      focusMuscleTargets: [{ muscleGroupId: 1, points: 2 }],
      deprioritizedMuscleGroupIds: [4],
      focusExerciseIds: ['bench'],
    }
    const livePlanBefore = structuredClone(livePlan)
    mocks.getPlanConfig.mockResolvedValue(livePlan)
    mocks.db.programs.get.mockResolvedValue(storedProgram)
    mocks.splitDaysForTrainingSplit.mockReturnValue(['upper', 'lower'])
    let nextId = 0
    mocks.newId.mockImplementation((prefix: string) => `${prefix}-generated-${++nextId}`)

    await regenerateGeneratedProgram(storedProgram.id)

    expect(mocks.splitDaysForTrainingSplit).toHaveBeenCalledWith('upper_lower', 2)
    expect(mocks.generateWorkout).toHaveBeenCalledTimes(2)
    for (const [input] of mocks.generateWorkout.mock.calls) {
      expect((input as GeneratorInput).plan).toMatchObject({
        workoutsPerWeek: 2,
        scheduleDays: [1, 3],
        sessionDurationMin: 75,
        trainingSplit: 'upper_lower',
        goal: 'endurance',
        activeGymProfileId: 'stored-gym',
        focusExerciseIds: ['bench'],
        focusMuscleTargets: [{ muscleGroupId: 1, points: 2 }],
        deprioritizedMuscleGroupIds: [4],
      })
    }
    expect(livePlan).toEqual(livePlanBefore)
    expect(mocks.db.programs.put).toHaveBeenCalledWith(expect.objectContaining({
      id: storedProgram.id,
      workoutsPerWeek: 2,
      scheduleDays: [1, 3],
      sessionDurationMin: 75,
      trainingSplit: 'upper_lower',
      goal: 'endurance',
      gymProfileId: 'stored-gym',
    }))
  })

  it('derives weekly targets and progression from the stored goal before generation', async () => {
    const now = 1_700_000_000_000
    const dateNow = vi.spyOn(Date, 'now').mockReturnValue(now)
    const currentSet = {
      id: 'stored-goal-set',
      workoutExerciseId: 'we-stored-goal',
      setIndex: 0,
      reps: 14,
      weightKg: 40,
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
    const livePlan = { ...mocks.plan, goal: 'strength' as const }
    const enduranceProgram = { ...program, goal: 'endurance' as const, gymProfileId: null }
    const deficit = new Map([[1, 1.5]])
    mocks.getPlanConfig.mockResolvedValue(livePlan)
    mocks.db.programs.get.mockResolvedValue(enduranceProgram)
    mocks.db.exerciseSets.where.mockReturnValue({
      aboveOrEqual: vi.fn().mockReturnValue({ toArray: vi.fn().mockResolvedValue([currentSet]) }),
    })
    mocks.db.workoutExercises.bulkGet.mockResolvedValue([{
      id: 'we-stored-goal',
      exerciseId: 'bench',
      targetSets: 3,
      targetReps: null,
      targetWeightKg: 40,
    }])
    mocks.targetDeficitMultipliers.mockReturnValue(deficit)

    try {
      await regenerateGeneratedProgram(enduranceProgram.id)
    } finally {
      dateNow.mockRestore()
    }

    expect(mocks.computeWeeklyTargets).toHaveBeenCalledWith(
      [currentSet],
      expect.any(Map),
      expect.objectContaining({ goal: 'endurance' }),
    )
    const generatorInput = mocks.generateWorkout.mock.calls[0]?.[0] as GeneratorInput
    expect(generatorInput.plan.goal).toBe('endurance')
    expect(generatorInput.targetDeficit).toBe(deficit)
    expect(generatorInput.progressionByExercise?.get('bench')).toMatchObject({
      prescription: { reps: 12, repRange: [12, 20] },
      mode: 'reps_first',
    })
  })

  it('rehydrates stored gym equipment and loading inventory without changing My Plan', async () => {
    const livePlan = {
      ...mocks.plan,
      activeGymProfileId: 'live-gym',
      equipment: ['barbell'],
      loadingIncrementKg: 5,
      availableWeightsKg: [100],
      dumbbellWeightsKg: [30],
      kettlebellWeightsKg: [32],
      cableWeightsKg: [25],
      machineWeightsKg: [80],
      bandResistanceKg: [20],
      barWeightKg: 20,
      availablePlatesKg: [25, 20],
    }
    const storedProgram = { ...program, gymProfileId: storedGymProfile.id }
    const livePlanBefore = structuredClone(livePlan)
    const storedProfileBefore = structuredClone(storedGymProfile)
    const sortBy = vi.fn().mockResolvedValue(storedGymEquipment)
    const equals = vi.fn().mockReturnValue({ sortBy })
    mocks.getPlanConfig.mockResolvedValue(livePlan)
    mocks.db.programs.get.mockResolvedValue(storedProgram)
    mocks.db.gymEquipment.where.mockReturnValue({ equals })

    await regenerateGeneratedProgram(storedProgram.id)

    const generatorInput = mocks.generateWorkout.mock.calls[0]?.[0] as GeneratorInput
    expect(generatorInput.plan).toMatchObject({
      activeGymProfileId: storedGymProfile.id,
      bodyweightOnly: false,
      equipment: ['dumbbell', 'machine'],
      loadingIncrementKg: 1.25,
      availableWeightsKg: [40, 50],
      dumbbellWeightsKg: [10, 12.5],
      kettlebellWeightsKg: [16],
      cableWeightsKg: [5, 10],
      machineWeightsKg: [20, 30],
      bandResistanceKg: [8],
      machineStationProfiles: storedGymProfile.machineStationProfiles,
      barWeightKg: 15,
      availablePlatesKg: [10, 5, 2.5],
    })
    expect(mocks.db.gymProfiles.get).toHaveBeenCalledWith(storedGymProfile.id)
    expect(mocks.db.gymEquipment.where).toHaveBeenCalledWith('gymProfileId')
    expect(equals).toHaveBeenCalledWith(storedGymProfile.id)
    expect(sortBy).toHaveBeenCalledWith('equipment')
    expect(livePlan).toEqual(livePlanBefore)
    expect(storedGymProfile).toEqual(storedProfileBefore)
  })

  it('keeps live inline equipment when the stored program has no named gym profile', async () => {
    const livePlan = {
      ...mocks.plan,
      activeGymProfileId: 'live-gym',
      equipment: ['barbell', 'dumbbell'],
      loadingIncrementKg: 2.5,
      availableWeightsKg: [25, 50],
      dumbbellWeightsKg: [12.5, 20],
      availablePlatesKg: [20, 10, 5],
    }
    const inlineProgram = { ...program, gymProfileId: null }
    mocks.getPlanConfig.mockResolvedValue(livePlan)
    mocks.db.programs.get.mockResolvedValue(inlineProgram)

    await regenerateGeneratedProgram(inlineProgram.id)

    const generatorInput = mocks.generateWorkout.mock.calls[0]?.[0] as GeneratorInput
    expect(generatorInput.plan).toMatchObject({
      activeGymProfileId: null,
      equipment: ['barbell', 'dumbbell'],
      loadingIncrementKg: 2.5,
      availableWeightsKg: [25, 50],
      dumbbellWeightsKg: [12.5, 20],
      availablePlatesKg: [20, 10, 5],
    })
    expect(mocks.db.gymProfiles.get).not.toHaveBeenCalled()
    expect(mocks.db.gymEquipment.where).not.toHaveBeenCalled()
  })

  it('rejects a missing stored gym profile before generation or replacement', async () => {
    const missingGymProgram = { ...program, gymProfileId: 'missing-gym' }
    mocks.db.programs.get.mockResolvedValue(missingGymProgram)
    mocks.db.gymProfiles.get.mockResolvedValue(undefined)

    await expect(regenerateGeneratedProgram(missingGymProgram.id)).rejects.toThrow(
      /gym profile missing-gym was not found/i,
    )

    expect(mocks.db.gymEquipment.where).not.toHaveBeenCalled()
    expect(mocks.computeWeeklyTargets).not.toHaveBeenCalled()
    expect(mocks.generateWorkout).not.toHaveBeenCalled()
    // Capture the stored program, the coherent generator source inputs, and then the named gym
    // profile/equipment children before rejecting the missing profile.
    expect(mocks.db.transaction.mock.calls.map(([mode]) => mode)).toEqual(['r', 'r', 'r'])
    expect(mocks.db.programs.put).not.toHaveBeenCalled()
  })

  it('treats missing optional stored intent as empty instead of inheriting the live plan', async () => {
    const livePlan = {
      ...mocks.plan,
      focusExercisesEnabled: true,
      focusExerciseIds: ['live-focus'],
      focusMuscleTargets: [{ muscleGroupId: 9, points: 3 }],
      deprioritizedMuscleGroupIds: [10],
    }
    const legacyProgram: Program = {
      ...program,
      status: 'active',
      focusMuscleTargets: undefined,
      deprioritizedMuscleGroupIds: undefined,
      focusExerciseIds: undefined,
    }
    const before = structuredClone(legacyProgram)
    mocks.getPlanConfig.mockResolvedValue(livePlan)
    mocks.db.programs.get.mockResolvedValue(legacyProgram)

    await regenerateGeneratedProgram(legacyProgram.id)

    const [generatorCall] = mocks.generateWorkout.mock.calls
    if (!generatorCall) throw new Error('Generator was not called.')
    const generationPlan = (generatorCall[0] as GeneratorInput).plan
    expect(generationPlan.focusExercisesEnabled).toBe(false)
    expect(generationPlan.focusExerciseIds).toEqual([])
    expect(generationPlan.focusMuscleTargets).toEqual([])
    expect(generationPlan.deprioritizedMuscleGroupIds).toEqual([])
    expect(mocks.db.programs.put).toHaveBeenCalledWith(expect.objectContaining({
      focusExerciseIds: [],
      focusMuscleTargets: [],
      deprioritizedMuscleGroupIds: [],
    }))
    expect(legacyProgram).toEqual(before)
    expect(livePlan.focusExerciseIds).toEqual(['live-focus'])
    expect(livePlan.focusMuscleTargets).toEqual([{ muscleGroupId: 9, points: 3 }])
  })

  it.each([
    ['trainingSplit', 'not-a-split', /invalid program training split/i],
    ['goal', 'not-a-goal', /invalid program goal/i],
  ] as const)('rejects an invalid stored %s before committing a replacement', async (field, value, message) => {
    const invalidProgram = { ...program, status: 'active', [field]: value } as unknown as Program
    const before = structuredClone(invalidProgram)
    mocks.db.programs.get.mockResolvedValue(invalidProgram)

    await expect(regenerateGeneratedProgram(invalidProgram.id)).rejects.toThrow(message)

    expect(mocks.db.transaction.mock.calls.map(([mode]) => mode)).toEqual(['r', 'r'])
    expect(mocks.db.programs.put).not.toHaveBeenCalled()
    expect(mocks.generateWorkout).not.toHaveBeenCalled()
    expect(invalidProgram).toEqual(before)
  })

  it('rejects an empty generated result while leaving the active program untouched', async () => {
    const activeProgram = { ...program, status: 'active' as const }
    const before = structuredClone(activeProgram)
    mocks.db.programs.get.mockResolvedValue(activeProgram)
    mocks.splitDaysForTrainingSplit.mockReturnValue([])

    await expect(regenerateGeneratedProgram(activeProgram.id)).rejects.toThrow(/at least one program day/i)

    expect(mocks.db.transaction.mock.calls.map(([mode]) => mode)).toEqual(['r', 'r'])
    expect(mocks.db.programs.put).not.toHaveBeenCalled()
    expect(activeProgram).toEqual(before)
  })

  it('creates a new revision after a program workout without mutating source rows', async () => {
    mocks.db.workouts.toArray.mockResolvedValue([programWorkout])

    await regenerateGeneratedProgram(program.id)

    expect(mocks.db.workoutTemplates.bulkDelete).not.toHaveBeenCalled()
    expect(mocks.db.templateExercises.where).not.toHaveBeenCalledWith({ templateId: oldTemplate.id })
    expect(mocks.db.workoutTemplates.bulkAdd).toHaveBeenCalledWith([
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

    expect(mocks.db.workoutTemplates.bulkAdd).toHaveBeenCalledWith([
      expect.objectContaining({ programRevision: 1 }),
    ])
    expect(mocks.db.programs.put).toHaveBeenCalledWith(expect.objectContaining({ revision: 1 }))
  })

  it('retains prior source and workout provenance across repeated regeneration', async () => {
    const activeProgram: Program = { ...program, status: 'active', revision: 0 }
    const historicalWorkout = structuredClone(programWorkout)
    const historicalTemplate = structuredClone(oldTemplate)
    const historicalTemplateExercise = { id: 'te-old', templateId: historicalTemplate.id }
    let storedProgram = structuredClone(activeProgram)
    let templateRows = [historicalTemplate]
    let templateExerciseRows = [historicalTemplateExercise]
    let nextId = 0

    mocks.newId.mockImplementation((prefix: string) => `${prefix}-${++nextId}`)
    mocks.db.programs.get.mockImplementation(async () => structuredClone(storedProgram))
    mocks.db.programs.put.mockImplementation(async (next: Program) => {
      storedProgram = structuredClone(next)
    })
    mocks.db.workouts.toArray.mockResolvedValue([historicalWorkout])
    mocks.db.workoutTemplates.where.mockImplementation((key: unknown) => {
      if (key !== 'programId') return { delete: vi.fn().mockResolvedValue(1) }
      return {
        equals: vi.fn().mockImplementation((programId: string) => ({
          toArray: vi.fn().mockResolvedValue(
            templateRows
              .filter((template) => template.programId === programId)
              .map((template) => structuredClone(template)),
          ),
        })),
      }
    })
    mocks.db.templateExercises.toArray.mockImplementation(async () =>
      templateExerciseRows.map((exercise) => structuredClone(exercise)),
    )
    mocks.db.workoutTemplates.bulkPut.mockImplementation(async (rows: WorkoutTemplate[]) => {
      templateRows = [
        ...templateRows.filter((existing) => !rows.some((row) => row.id === existing.id)),
        ...rows.map((row) => structuredClone(row)),
      ]
    })
    mocks.db.templateExercises.bulkPut.mockImplementation(async (rows: Array<{ id: string; templateId: string }>) => {
      templateExerciseRows = [
        ...templateExerciseRows.filter((existing) => !rows.some((row) => row.id === existing.id)),
        ...rows.map((row) => structuredClone(row)),
      ]
    })
    mocks.db.workoutTemplates.bulkAdd.mockImplementation(async (rows: WorkoutTemplate[]) => {
      templateRows = [...templateRows, ...rows.map((row) => structuredClone(row))]
    })
    mocks.db.templateExercises.bulkAdd.mockImplementation(async (rows: Array<{ id: string; templateId: string }>) => {
      templateExerciseRows = [...templateExerciseRows, ...rows.map((row) => structuredClone(row))]
    })

    await regenerateGeneratedProgram(activeProgram.id)
    await regenerateGeneratedProgram(activeProgram.id)

    expect(storedProgram.revision).toBe(2)
    expect(mocks.db.programs.put.mock.calls.map(([row]) => (row as Program).revision)).toEqual([1, 2])
    expect(templateRows.find((template) => template.id === historicalTemplate.id)).toEqual(historicalTemplate)
    expect(templateRows.map((template) => template.id)).toEqual(['wt-old', 'wt-1', 'wt-3'])
    expect(templateRows.map((template) => template.programRevision ?? 0)).toEqual([0, 1, 2])
    expect(templateExerciseRows.find((exercise) => exercise.id === historicalTemplateExercise.id)).toEqual(
      historicalTemplateExercise,
    )
    expect(historicalWorkout).toEqual(programWorkout)
    expect(
      templateRows
        .filter((template) => (template.programRevision ?? 0) === storedProgram.revision)
        .map((template) => template.id),
    ).toEqual(['wt-3'])
    expect(mocks.db.workoutTemplates.bulkDelete).not.toHaveBeenCalled()
    expect(mocks.db.templateExercises.where).not.toHaveBeenCalledWith({ templateId: historicalTemplate.id })
    for (const mutation of [
      mocks.db.workouts.put,
      mocks.db.workouts.bulkPut,
      mocks.db.workouts.delete,
      mocks.db.workouts.bulkDelete,
      mocks.db.workoutExercises.put,
      mocks.db.workoutExercises.bulkPut,
      mocks.db.workoutExercises.delete,
      mocks.db.workoutExercises.bulkDelete,
      mocks.db.exerciseSets.put,
      mocks.db.exerciseSets.bulkPut,
      mocks.db.exerciseSets.delete,
      mocks.db.exerciseSets.bulkDelete,
      mocks.db.programCycleOverrides.put,
      mocks.db.programCycleOverrides.bulkPut,
      mocks.db.programCycleOverrides.delete,
      mocks.db.programCycleOverrides.bulkDelete,
    ]) {
      expect(mutation).not.toHaveBeenCalled()
    }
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
