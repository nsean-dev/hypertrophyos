import { describe, it, expect } from 'vitest'
import {
  generateWorkout,
  splitDaysForTrainingSplit,
  weeklyMuscleFrequencyForSplit,
  setBudget,
  pickDay,
  allocateSets,
  scoreExerciseFeedback,
  rankExercise,
  exerciseMovementSignature,
  fitnessDisciplineBonus,
  findRelatedLiftEst1RM,
  applyCircuitGroups,
  applyWarmupPrescriptions,
  applyGeneratorSessionOverrides,
  generatorSessionOverrideReasons,
  loadingConstraintsForExercise,
  restSecondsForExercise,
  exerciseTimestampsByIdFromHistory,
  recentExerciseIdsFromHistory,
  GENERATOR_CONFIG,
  startingWeightKg,
  equipmentPreferenceBonus,
  type GeneratorInput,
  type GeneratedExercise,
} from './generator'
import { EXERCISES, getExercise } from '../db/content'
import { exerciseMatchesAnyLimitation } from '../lib/limitations'
import { isStapleExercise } from '../lib/stapleExercises'
import { MUSCLE_GROUPS } from '../lib/muscleMap'
import { STRENGTH_CONFIG, workingWeightFromEst1RM } from './strength'
import type { ExerciseFeedback, MuscleRecoveryState, PlanConfig } from '../types'

const PLAN: PlanConfig = {
  id: 'singleton',
  workoutsPerWeek: 4,
  scheduleDays: [1, 3, 5, 6],
  sessionDurationMin: 45,
  experience: 'intermediate',
  trainingSplit: 'push_pull_legs',
  goal: 'build_muscle',
  fitnessDiscipline: 'general_fitness',
  exerciseVariability: 'balanced',
  focusExercisesEnabled: true,
  warmupSetsEnabled: true,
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
  availablePlatesKg: [25, 20, 15, 10, 5, 2.5, 1.25],
}

const freshRecovery = (): MuscleRecoveryState[] =>
  Array.from({ length: 14 }, (_, i) => ({
    muscleGroupId: i + 1,
    fatigue: 0,
    recoveredPct: 100,
    lastTrainedAt: null,
  }))

const input = (over: Partial<GeneratorInput> = {}): GeneratorInput => ({
  plan: PLAN,
  recovery: freshRecovery(),
  bodyweightKg: 80,
  lastWeightByExercise: new Map(),
  recentExerciseIds: new Set<string>(),
  ...over,
})

describe('recent exercise history', () => {
  const now = 1_000_000_000
  const dayMs = 86_400_000

  it('counts logged bodyweight/timed work, deduplicates ids, and excludes warmups and future rows', () => {
    const history = [
      { workoutExerciseId: 'loaded-slot', isWarmup: false, loggedAt: now, weightKg: 20 },
      { workoutExerciseId: 'bodyweight-slot', isWarmup: false, loggedAt: now, weightKg: null },
      { workoutExerciseId: 'timed-slot', isWarmup: false, loggedAt: now - dayMs, weightKg: null },
      { workoutExerciseId: 'warmup-slot', isWarmup: true, loggedAt: now, weightKg: 10 },
      { workoutExerciseId: 'future-slot', isWarmup: false, loggedAt: now + 1, weightKg: 10 },
      { workoutExerciseId: 'unmapped-slot', isWarmup: false, loggedAt: now, weightKg: 10 },
    ]
    const exerciseIdsBySlot = new Map([
      ['loaded-slot', 'bench'],
      ['bodyweight-slot', 'pull-up'],
      ['timed-slot', 'plank'],
      ['warmup-slot', 'warmup-only'],
      ['future-slot', 'future-only'],
    ])

    expect(recentExerciseIdsFromHistory(history, exerciseIdsBySlot, now)).toEqual(
      new Set(['bench', 'pull-up', 'plank']),
    )
    expect(exerciseTimestampsByIdFromHistory(history, exerciseIdsBySlot, now)).toEqual(
      new Map([
        ['bench', [now]],
        ['pull-up', [now]],
        ['plank', [now - dayMs]],
        ['future-only', [now + 1]],
      ]),
    )
  })

  it('uses an inclusive, centrally configured rolling window', () => {
    const history = [
      { workoutExerciseId: 'boundary', isWarmup: false, loggedAt: now - 14 * dayMs },
      { workoutExerciseId: 'outside', isWarmup: false, loggedAt: now - 14 * dayMs - 1 },
    ]
    const exerciseIdsBySlot = new Map([
      ['boundary', 'boundary-exercise'],
      ['outside', 'outside-exercise'],
    ])

    expect(GENERATOR_CONFIG.recentExerciseWindowDays).toBe(14)
    expect(recentExerciseIdsFromHistory(history, exerciseIdsBySlot, now)).toEqual(
      new Set(['boundary-exercise']),
    )
    expect(
      recentExerciseIdsFromHistory(history, exerciseIdsBySlot, now, { recentExerciseWindowDays: 2 }),
    ).toEqual(new Set())
  })
})

function primarySetTotal(gen: ReturnType<typeof generateWorkout>, muscleGroupId: number): number {
  return gen.exercises.reduce((sum, item) => {
    const exercise = getExercise(item.exerciseId)
    const isPrimary = exercise?.muscles.some(
      (muscle) => muscle.muscleGroupId === muscleGroupId && muscle.role === 'primary',
    )
    return sum + (isPrimary ? item.targetSets : 0)
  }, 0)
}

function strengthTargetSetTotal(gen: ReturnType<typeof generateWorkout>): number {
  const strengthCategories = new Set(['strength', 'powerlifting', 'olympic weightlifting', 'strongman'])
  return gen.exercises.reduce((sum, item) => {
    return sum + (strengthCategories.has(getExercise(item.exerciseId)?.category ?? '') ? item.targetSets : 0)
  }, 0)
}

function totalTargetSetCount(gen: ReturnType<typeof generateWorkout>): number {
  return gen.exercises.reduce((sum, item) => sum + item.targetSets, 0)
}

function compoundSecondarySetTotal(
  gen: ReturnType<typeof generateWorkout>,
  muscleGroupId: number,
): number {
  return gen.exercises.reduce((sum, item) => {
    const exercise = getExercise(item.exerciseId)
    const secondary = exercise?.mechanic === 'compound'
      ? exercise.muscles.find(
        (muscle) => muscle.muscleGroupId === muscleGroupId && muscle.role === 'secondary',
      )
      : undefined
    return sum + (secondary ? item.targetSets * secondary.weight : 0)
  }, 0)
}

function generatedExercise(exerciseId: string, overrides: Partial<GeneratedExercise> = {}): GeneratedExercise {
  return {
    exerciseId,
    isFocus: false,
    targetSets: 3,
    targetReps: 8,
    targetWeightKg: 50,
    restSeconds: 90,
    supersetGroup: null,
    selectionReasons: [],
    ...overrides,
  }
}

const STRENGTH_CATEGORIES = new Set(['strength', 'powerlifting', 'olympic weightlifting', 'strongman'])

function excludeOtherStrengthCandidates(
  muscleGroupId: number,
  targetExerciseId: string,
  equipment: string,
): Map<string, ExerciseFeedback> {
  return new Map(
    EXERCISES
      .filter((exercise) =>
        exercise.id !== targetExerciseId &&
        exercise.equipment === equipment &&
        STRENGTH_CATEGORIES.has(exercise.category) &&
        exercise.muscles.some(
          (muscle) => muscle.muscleGroupId === muscleGroupId && muscle.role === 'primary',
        ),
      )
      .map((exercise) => [exercise.id, {
        id: `feedback:${exercise.id}`,
        exerciseId: exercise.id,
        rating: null,
        recommendation: 'exclude',
        restSeconds: null,
        createdAt: 1,
        updatedAt: 1,
      }]),
  )
}

describe('generator', () => {
  it('applies transient duration and equipment overrides without mutating the saved plan', () => {
    const resolved = applyGeneratorSessionOverrides(PLAN, {
      sessionDurationMin: 30,
      sessionEquipment: ['dumbbell', 'barbell', 'dumbbell'],
      sessionBodyweightOnly: false,
    })

    expect(resolved).toMatchObject({
      sessionDurationMin: 30,
      equipment: ['barbell', 'dumbbell'],
      bodyweightOnly: false,
    })
    expect(PLAN.sessionDurationMin).toBe(45)
    expect(PLAN.equipment).toEqual([])
    expect(generatorSessionOverrideReasons({
      sessionDurationMin: 30,
      sessionEquipment: ['dumbbell', 'barbell', 'dumbbell'],
      sessionBodyweightOnly: false,
    })).toEqual([
      'Session duration was set to 30 minutes for this workout.',
      'Session equipment was limited to barbell, dumbbell for this workout.',
    ])
  })

  it('clears equipment for a transient bodyweight-only session', () => {
    const resolved = applyGeneratorSessionOverrides(
      { ...PLAN, equipment: ['barbell', 'dumbbell'] },
      { sessionBodyweightOnly: true },
    )

    expect(resolved.bodyweightOnly).toBe(true)
    expect(resolved.equipment).toEqual([])
    expect(generatorSessionOverrideReasons({ sessionBodyweightOnly: true })).toEqual([
      'Session equipment was limited to bodyweight-only movements for this workout.',
    ])
  })

  it('derives generated rest from experience and movement type', () => {
    expect(restSecondsForExercise({ mechanic: 'compound' }, 'intermediate')).toBe(120)
    expect(restSecondsForExercise({ mechanic: 'isolation' }, 'intermediate')).toBe(75)
    expect(restSecondsForExercise({ mechanic: null }, 'intermediate')).toBe(90)
    expect(restSecondsForExercise({ mechanic: 'compound' }, 'advanced')).toBe(150)
    expect(restSecondsForExercise({ mechanic: 'compound' }, 'advanced', undefined, 47.4)).toBe(47)
    expect(restSecondsForExercise({ mechanic: 'compound' }, 'advanced', undefined, -1)).toBe(150)

    const generated = generateWorkout(input({ day: 'push' }))
    expect(generated.exercises.length).toBeGreaterThan(0)
    for (const slot of generated.exercises) {
      expect(slot.restSeconds).toBe(
        restSecondsForExercise(getExercise(slot.exerciseId), PLAN.experience),
      )
    }
  })

  it.each([
    ['beginner', 75],
    ['intermediate', 90],
    ['advanced', 120],
  ] as const)('uses the supported %s rest base and level ceiling', (experience, baseRest) => {
    const generated = generateWorkout(
      input({
        day: 'push',
        plan: { ...PLAN, experience },
      }),
    )
    const levelRank = { beginner: 0, intermediate: 1, advanced: 2, expert: 2 } as const
    expect(generated.exercises.length).toBeGreaterThan(0)
    for (const slot of generated.exercises) {
      const exercise = getExercise(slot.exerciseId)
      expect(exercise).toBeDefined()
      expect(levelRank[exercise!.level]).toBeLessThanOrEqual(levelRank[experience] + 1)
      expect(slot.restSeconds).toBe(restSecondsForExercise(exercise, experience))
    }
    expect(baseRest).toBe(GENERATOR_CONFIG.restSecondsByExperience[experience])
  })

  // Budgets shrink (3 -> 2, 66 -> 48) now that warm-up time is charged up front; see the
  // setBudget test above. The boundaries themselves are unchanged.
  it.each([
    [10, 2],
    [180, 48],
  ] as const)('keeps the %i-minute duration boundary inside its working-set budget', (duration, expectedBudget) => {
    const plan = { ...PLAN, sessionDurationMin: duration }
    const generated = generateWorkout(input({ day: 'push', plan }))

    expect(setBudget(plan, GENERATOR_CONFIG)).toBe(expectedBudget)
    expect(strengthTargetSetTotal(generated)).toBeGreaterThan(0)
    expect(strengthTargetSetTotal(generated)).toBeLessThanOrEqual(expectedBudget)
    expect(totalTargetSetCount(generated)).toBeLessThanOrEqual(expectedBudget)
  })

  it('omits strength work when activity reservations leave less than the per-muscle floor', () => {
    const plan = { ...PLAN, sessionDurationMin: 10, cardioEnabled: true }
    const strengthBudget = setBudget(plan, GENERATOR_CONFIG) - GENERATOR_CONFIG.activityBudgetUnits
    const allocation = allocateSets([4], freshRecovery(), strengthBudget, GENERATOR_CONFIG)
    const generated = generateWorkout(input({ muscleGroupIds: [4], plan }))

    expect(strengthBudget).toBeLessThan(GENERATOR_CONFIG.minSetsPerMuscle)
    expect(allocation.sets.size).toBe(0)
    expect(strengthTargetSetTotal(generated)).toBe(0)
    expect(generated.exercises.some((item) => getExercise(item.exerciseId)?.category === 'cardio')).toBe(true)
  })

  it.each([
    ['strength', 4, 6],
    ['build_muscle', 8, 15],
    ['endurance', 15, 20],
    ['general', 8, 15],
  ] as const)('prescribes the %s goal range with compound/isolation bias', (goal, lower, upper) => {
    const generated = generateWorkout(input({ day: 'push', plan: { ...PLAN, goal } }))

    expect(generated.exercises.length).toBeGreaterThan(0)
    for (const slot of generated.exercises) {
      const exercise = getExercise(slot.exerciseId)
      expect(slot.targetSets).toBeGreaterThanOrEqual(1)
      expect(slot.targetSets).toBeLessThanOrEqual(GENERATOR_CONFIG.maxSetsPerExercise)
      expect(Number.isInteger(slot.targetSets)).toBe(true)
      expect(slot.targetReps).toBeGreaterThanOrEqual(lower)
      expect(slot.targetReps).toBeLessThanOrEqual(upper)
      expect(Number.isInteger(slot.targetReps)).toBe(true)
      expect(slot.targetWeightKg == null || Number.isFinite(slot.targetWeightKg)).toBe(true)
      if (exercise?.mechanic === 'compound') expect(slot.targetReps).toBe(lower)
      else expect(slot.targetReps).toBe(upper)
    }
  })

  it.each([
    ['consistent', 'Exercise rotation preference: Repeat familiar lifts when eligible so progress is easier to compare.'],
    ['balanced', 'Exercise rotation preference: Balance familiar lifts with eligible new options.'],
    ['varied', 'Exercise rotation preference: Favor eligible lifts not used recently when possible.'],
  ] as const)('explains the %s exercise-rotation preference', (variability, reason) => {
    const gen = generateWorkout(input({ day: 'push', plan: { ...PLAN, exerciseVariability: variability } }))

    expect(gen.generationReasons).toContain(reason)
  })

  it('explains a single-primary selection and keeps the result deterministic', () => {
    const options = {
      muscleGroupIds: [1],
      plan: { ...PLAN, focusExercisesEnabled: false },
    }
    const first = generateWorkout(input(options))
    const second = generateWorkout(input(options))
    const chestExercise = first.exercises[0]

    expect(first).toEqual(second)
    expect(chestExercise.selectionReasons).toContain('Primary mover for Chest.')
  })

  it('lists every primary muscle for a multi-primary movement', () => {
    const targetId = 'Biceps_Curl_To_Shoulder_Press'
    const feedback = excludeOtherStrengthCandidates(2, targetId, 'dumbbell')
    const generated = generateWorkout(input({
      muscleGroupIds: [2],
      plan: { ...PLAN, equipment: ['dumbbell'], focusExercisesEnabled: false },
      exerciseFeedbackById: feedback,
    }))
    const target = generated.exercises.find((exercise) => exercise.exerciseId === targetId)

    expect(target).toBeDefined()
    expect(target?.selectionReasons).toEqual([
      'Primary movement for Biceps and Shoulders.',
      'Compound movement supports time-efficient coverage.',
      'Also credits Triceps, Forearms as secondary work.',
    ])
  })

  it('explains continuity for a recently used lift under consistent variability', () => {
    const targetId = 'Leg_Extensions'
    const generated = generateWorkout(input({
      muscleGroupIds: [9],
      plan: {
        ...PLAN,
        equipment: ['machine'],
        focusExercisesEnabled: false,
        exerciseVariability: 'consistent',
      },
      recentExerciseIds: new Set([targetId]),
      exerciseFeedbackById: excludeOtherStrengthCandidates(9, targetId, 'machine'),
    }))
    const target = generated.exercises.find((exercise) => exercise.exerciseId === targetId)

    expect(target).toBeDefined()
    expect(target?.selectionReasons).toEqual([
      'Primary mover for Quadriceps.',
      'Isolation movement fills targeted muscle volume.',
      'Kept a recently used lift for continuity.',
      'A widely used staple lift for this muscle.',
    ])
  })

  it('explains recommend-more feedback and distinguishes ratings above three', () => {
    const targetId = 'Leg_Extensions'
    const plan = {
      ...PLAN,
      equipment: ['machine'],
      focusExercisesEnabled: false,
    }
    const supportedFeedback = excludeOtherStrengthCandidates(9, targetId, 'machine')
    supportedFeedback.set(targetId, {
      id: `feedback:${targetId}`,
      exerciseId: targetId,
      rating: 5,
      recommendation: 'more',
      restSeconds: null,
      createdAt: 1,
      updatedAt: 1,
    })
    const supportedInput = {
      muscleGroupIds: [9],
      plan,
      exerciseFeedbackById: supportedFeedback,
    }
    const supported = generateWorkout(input(supportedInput))
    const repeated = generateWorkout(input(supportedInput))
    const supportedSlot = supported.exercises.find((exercise) => exercise.exerciseId === targetId)

    expect(supported).toEqual(repeated)
    expect(supportedSlot?.selectionReasons).toEqual([
      'Primary mover for Quadriceps.',
      'Isolation movement fills targeted muscle volume.',
      'Your recommend-more preference supported this choice.',
      'Your 5/5 exercise rating supported this choice.',
    ])

    const neutralRatingFeedback = excludeOtherStrengthCandidates(9, targetId, 'machine')
    neutralRatingFeedback.set(targetId, {
      id: `feedback:${targetId}`,
      exerciseId: targetId,
      rating: 3,
      recommendation: null,
      restSeconds: null,
      createdAt: 1,
      updatedAt: 1,
    })
    const neutralRating = generateWorkout(input({
      ...supportedInput,
      exerciseFeedbackById: neutralRatingFeedback,
    }))
    const neutralSlot = neutralRating.exercises.find((exercise) => exercise.exerciseId === targetId)

    expect(neutralSlot?.selectionReasons).toEqual([
      'Primary mover for Quadriceps.',
      'Isolation movement fills targeted muscle volume.',
      'A widely used staple lift for this muscle.',
    ])
    expect(neutralSlot?.selectionReasons).not.toContain('Your 3/5 exercise rating supported this choice.')
  })

  it.each([
    ['full_body', 4, ['full', 'full', 'full', 'full']],
    ['upper_lower', 5, ['upper', 'lower', 'upper', 'lower', 'upper']],
    ['push_pull_legs', 7, ['push', 'pull', 'legs', 'push', 'pull', 'legs', 'push']],
  ] as const)('expands %s into %i ordered weekly sessions', (split, count, expected) => {
    expect(splitDaysForTrainingSplit(split, count)).toEqual(expected)
  })

  it('keeps a non-positive weekly count usable for a generated block', () => {
    expect(splitDaysForTrainingSplit('full_body', 0)).toEqual(['full'])
  })

  it('reports direct muscle frequency from the actual split day candidates', () => {
    const ppl = weeklyMuscleFrequencyForSplit('push_pull_legs', 5)
    expect(ppl.get(1)).toBe(2) // push
    expect(ppl.get(4)).toBe(2) // pull
    expect(ppl.get(9)).toBe(1) // legs

    const upperLower = weeklyMuscleFrequencyForSplit('upper_lower', 4)
    expect(upperLower.get(1)).toBe(2) // upper
    expect(upperLower.get(9)).toBe(2) // lower
    expect(upperLower.get(5)).toBe(0) // lower back is not a direct candidate in either day

    const full = weeklyMuscleFrequencyForSplit('full_body', 3)
    expect(full.get(1)).toBe(3)
    expect(full.get(12)).toBe(0) // calves are not a direct Full Body candidate today
  })

  /*
   * Session length raised to 180 minutes so this still tests what it was written to test.
   * The generator now reports the BINDING constraint only: at the default 45 minutes, total
   * training time is what stops the user, so the per-muscle cap warning is deliberately suppressed
   * as duplicate noise. Giving the plan ample time isolates the cap as the real obstacle.
   */
  it('warns when the split frequency and session cap cannot reach weekly targets', () => {
    const gen = generateWorkout(
      input({
        day: 'push',
        plan: { ...PLAN, workoutsPerWeek: 3, sessionDurationMin: 180 },
      }),
    )

    expect(gen.generationReasons.some((reason) => reason.startsWith('Weekly target warning:'))).toBe(true)
  })

  it('uses the configured weighted-set estimate in the weekly volume warning', () => {
    const defaultWarning = generateWorkout(input({ day: 'push' })).generationReasons.find((reason) =>
      reason.startsWith('Weekly volume warning:'),
    )
    const zeroCreditWarning = generateWorkout(input({
      day: 'push',
      config: { ...GENERATOR_CONFIG, weeklyTargetCreditPerWorkingSet: 0 },
    })).generationReasons.find((reason) => reason.startsWith('Weekly volume warning:'))

    expect(defaultWarning).toMatch(/covers at most ~\d+/)
    expect(zeroCreditWarning).toContain('covers at most ~0 of')
  })

  it('applies transparent movement preferences for each fitness discipline', () => {
    const isolation = EXERCISES.find((exercise) => exercise.name === 'Dumbbell Bicep Curl')
    const powerlifting = EXERCISES.find((exercise) => exercise.name === 'Barbell Bench Press - Medium Grip')
    const olympic = EXERCISES.find((exercise) => exercise.name === 'Clean and Jerk')
    if (!isolation || !powerlifting || !olympic) throw new Error('discipline fixture exercise is missing')

    expect(fitnessDisciplineBonus(isolation, 'bodybuilding', GENERATOR_CONFIG)).toBeGreaterThan(
      fitnessDisciplineBonus(isolation, 'general_fitness', GENERATOR_CONFIG),
    )
    expect(fitnessDisciplineBonus(powerlifting, 'powerlifting', GENERATOR_CONFIG)).toBeGreaterThan(
      fitnessDisciplineBonus(powerlifting, 'general_fitness', GENERATOR_CONFIG),
    )
    expect(fitnessDisciplineBonus(olympic, 'olympic_weightlifting', GENERATOR_CONFIG)).toBeGreaterThan(
      fitnessDisciplineBonus(olympic, 'general_fitness', GENERATOR_CONFIG),
    )
  })

  it('explains discipline-supported selections in generated workout reasons', () => {
    const gen = generateWorkout(
      input({
        day: 'push',
        plan: { ...PLAN, fitnessDiscipline: 'powerlifting' },
      }),
    )

    expect(gen.exercises.some((exercise) =>
      exercise.selectionReasons.some((reason) => reason.includes('Powerlifting discipline')),
    )).toBe(true)
  })

  it('filters limited movement families before ranking and explains the guard', () => {
    const gen = generateWorkout(
      input({
        day: 'push',
        plan: { ...PLAN, limitationTags: ['avoid_horizontal_press'] },
      }),
    )

    expect(gen.exercises.every((item) => {
      const exercise = getExercise(item.exerciseId)
      return exercise != null && !exerciseMatchesAnyLimitation(exercise, ['avoid_horizontal_press'])
    })).toBe(true)
    expect(gen.generationReasons).toContain('Movement limits applied: Horizontal pressing.')
  })

  it.each([
    ['avoid_overhead', 'push'],
    ['avoid_horizontal_press', 'push'],
    ['avoid_knee_dominant', 'legs'],
    ['avoid_hip_hinge', 'legs'],
    ['avoid_spinal_flexion_rotation', 'legs'],
    ['avoid_impact', 'legs'],
  ] as const)('applies the %s limitation before selecting a %s workout', (tag, day) => {
    const generated = generateWorkout(
      input({ day, plan: { ...PLAN, limitationTags: [tag] } }),
    )

    expect(generated.exercises.length).toBeGreaterThan(0)
    expect(generated.exercises.every((slot) => {
      const exercise = getExercise(slot.exerciseId)
      return exercise != null && !exerciseMatchesAnyLimitation(exercise, [tag])
    })).toBe(true)
  })

  it('rejects strength rows with unknown or missing equipment when an allow-list is active', () => {
    const generated = generateWorkout(
      input({ day: 'push', plan: { ...PLAN, equipment: ['equipment-that-does-not-exist'] } }),
    )

    expect(generated.exercises).toHaveLength(0)
  })

  /*
   * 16 -> 12 because the budget now prices warm-up time, which it previously ignored entirely.
   * A working set no longer costs just (set + rest); it also carries its share of the warm-up
   * rungs its exercise drags along: (2 rungs / 3 working sets) x (25s + 45s) = 46.67s.
   * The old figure described a session that did not fit: measured across the whole
   * experience x duration x day matrix, the previous formula put 71 of 72 configurations over the
   * requested length, the worst at 154%. This is a corrected expectation, not a loosened one.
   */
  it('setBudget: 45min intermediate -> 12 working sets, warm-ups included', () => {
    expect(setBudget(PLAN, GENERATOR_CONFIG)).toBe(12) // floor(45*60*0.8 / (40+90+46.67))
  })

  it('hands the warm-up time back when warm-up sets are disabled', () => {
    const noWarmups = { ...PLAN, warmupSetsEnabled: false }
    expect(setBudget(noWarmups, GENERATOR_CONFIG)).toBe(16) // floor(45*60*0.8 / (40+90))
    expect(setBudget(noWarmups, GENERATOR_CONFIG)).toBeGreaterThan(setBudget(PLAN, GENERATOR_CONFIG))
  })

  it('pickDay chooses the freshest split day', () => {
    const rec = freshRecovery()
    for (const id of [9, 10, 11, 12, 13, 14]) rec.find((s) => s.muscleGroupId === id)!.recoveredPct = 20
    expect(['push', 'pull']).toContain(pickDay(PLAN, rec))
  })

  it('builds a push day with a single focus compound first', () => {
    const gen = generateWorkout(input({ day: 'push' }))
    expect(gen.day).toBe('push')
    expect(gen.exercises.length).toBeGreaterThan(0)
    expect(gen.exercises.filter((e) => e.isFocus)).toHaveLength(1)
    expect(gen.exercises[0].isFocus).toBe(true)
    expect(getExercise(gen.exercises[0].exerciseId)?.mechanic).toBe('compound')
    expect(gen.generationReasons.some((reason) => /Built for Push Day/.test(reason))).toBe(true)
    expect(gen.exercises.every((exercise) => exercise.selectionReasons.length > 0)).toBe(true)
  })

  it('does not repeat exercise ids and is stable at the deterministic tie-break boundary', () => {
    const options = {
      day: 'pull' as const,
      plan: {
        ...PLAN,
        focusExercisesEnabled: false,
        exerciseVariability: 'varied' as const,
        equipment: ['barbell', 'dumbbell', 'cable', 'machine'],
      },
      recentExerciseIds: new Set(['Barbell_Bent-Over_Row', 'Pullups']) as Set<string>,
    }
    const first = generateWorkout(input(options))
    const second = generateWorkout(input({ ...options, recentExerciseIds: new Set(options.recentExerciseIds) }))
    const exerciseIds = first.exercises.map((exercise) => exercise.exerciseId)

    expect(first).toEqual(second)
    expect(new Set(exerciseIds).size).toBe(exerciseIds.length)
  })

  it('uses the configured compound, equipment, and variability ranking weights', () => {
    const exercise = EXERCISES.find((candidate) => candidate.name === 'Barbell Bench Press - Medium Grip')
    if (!exercise) throw new Error('ranking fixture exercise is missing')
    const rank = (
      variability: PlanConfig['exerciseVariability'],
      recent: Set<string>,
      config: typeof GENERATOR_CONFIG,
      candidate = exercise,
    ) => rankExercise(
      candidate,
      recent,
      variability,
      undefined,
      'general_fitness',
      config,
    )

    const noVariabilityBonuses = {
      ...GENERATOR_CONFIG,
      selectionScoring: {
        ...GENERATOR_CONFIG.selectionScoring,
        recentlyUsedBonus: 0,
        variedNoveltyBonus: 0,
        balancedBonus: 0,
      },
    }
    expect(
      rank('consistent', new Set([exercise.id]), GENERATOR_CONFIG) -
        rank('consistent', new Set([exercise.id]), noVariabilityBonuses),
    ).toBe(25)
    expect(
      rank('varied', new Set(), GENERATOR_CONFIG) -
        rank('varied', new Set(), noVariabilityBonuses),
    ).toBe(25)
    expect(
      rank('balanced', new Set(), GENERATOR_CONFIG) -
        rank('balanced', new Set(), noVariabilityBonuses),
    ).toBe(12)

    const noCompoundOrEquipmentBonus = {
      ...GENERATOR_CONFIG,
      selectionScoring: {
        ...GENERATOR_CONFIG.selectionScoring,
        compoundBonus: 0,
        equipmentTierByType: { barbell: 0 },
      },
    }
    expect(
      rank('balanced', new Set(), GENERATOR_CONFIG) -
        rank('balanced', new Set(), noCompoundOrEquipmentBonus),
    ).toBe(100)
    const noUnknownEquipmentBonus = {
      ...GENERATOR_CONFIG,
      selectionScoring: { ...GENERATOR_CONFIG.selectionScoring, unknownEquipmentBonus: 0 },
    }
    expect(
      rank('balanced', new Set(), GENERATOR_CONFIG, { ...exercise, equipment: 'unlisted' }) -
        rank('balanced', new Set(), noUnknownEquipmentBonus, { ...exercise, equipment: 'unlisted' }),
    ).toBe(12)
  })

  it('ranks primary chest presses above annotation-broad pullovers in the real candidate pool', () => {
    const plan = {
      ...PLAN,
      equipment: ['barbell', 'dumbbell', 'cable', 'machine'],
    }
    const chestCandidates = EXERCISES.filter((exercise) =>
      ['strength', 'powerlifting', 'olympic weightlifting', 'strongman'].includes(exercise.category) &&
      exercise.equipment != null &&
      plan.equipment.includes(exercise.equipment) &&
      exercise.muscles.some((muscle) => muscle.muscleGroupId === 1 && muscle.role === 'primary'),
    )
    expect(chestCandidates).toHaveLength(42)

    const rank = (exercise: typeof EXERCISES[number]) => rankExercise(
      exercise,
      new Set(),
      'balanced',
      undefined,
      plan.fitnessDiscipline,
      GENERATOR_CONFIG,
      undefined,
      1,
    )
    const presses = chestCandidates.filter((exercise) =>
      exercise.mechanic === 'compound' && /(?:bench|chest) press/i.test(exercise.name),
    )
    const pullovers = chestCandidates.filter((exercise) => /pullover/i.test(exercise.name))
    expect(presses.length).toBeGreaterThan(0)
    expect(pullovers.length).toBeGreaterThan(0)

    expect(Math.max(...presses.map(rank))).toBeGreaterThan(Math.max(...pullovers.map(rank)))

    const ordered = [...chestCandidates].sort((a, b) => {
      const difference = rank(b) - rank(a)
      return difference !== 0 ? difference : a.id.localeCompare(b.id)
    })
    expect(ordered[0].name).toMatch(/(?:bench|chest) press/i)

    const generated = generateWorkout(input({ day: 'push', plan }))
    expect(generated.exercises[0].isFocus).toBe(true)
    expect(getExercise(generated.exercises[0].exerciseId)?.name).toMatch(/(?:bench|chest) press/i)
  })

  it('converts one non-focus strength slot into a deterministic timed interval', () => {
    const gen = generateWorkout(
      input({
        day: 'legs',
        plan: { ...PLAN, timedIntervalsEnabled: true, equipment: ['body only'] },
        config: { ...GENERATOR_CONFIG, timedIntervalDurationSeconds: 45 },
      }),
    )

    const timed = gen.exercises.filter((exercise) => exercise.targetDurationS != null)
    expect(timed).toHaveLength(1)
    expect(timed[0]).toMatchObject({
      targetSets: 1,
      targetReps: null,
      targetWeightKg: null,
      targetDurationS: 45,
      isFocus: false,
      supersetGroup: null,
    })
    expect(timed[0].selectionReasons.join(' ')).toMatch(/timed interval/i)
    expect(gen.exercises.filter((exercise) => exercise.isFocus)).toHaveLength(1)
    expect(gen.exercises.find((exercise) => exercise.isFocus)?.targetDurationS).toBeNull()
  })

  it('keeps generated timed intervals outside circuit groups', () => {
    const gen = generateWorkout(
      input({
        day: 'legs',
        plan: {
          ...PLAN,
          timedIntervalsEnabled: true,
          circuitsSupersetsEnabled: true,
          equipment: ['body only'],
        },
      }),
    )

    const timed = gen.exercises.find((exercise) => exercise.targetDurationS != null)
    expect(timed?.supersetGroup).toBeNull()
    expect(gen.exercises.filter((exercise) => exercise.targetDurationS != null)).toHaveLength(1)
  })

  it('attaches rounded ramp prescriptions to eligible compounds', () => {
    const compound = EXERCISES.find(
      (exercise) => exercise.category === 'strength' && exercise.mechanic === 'compound' && exercise.equipment === 'dumbbell',
    )
    if (!compound) throw new Error('compound warm-up fixture is missing')

    const result = applyWarmupPrescriptions(
      [generatedExercise(compound.id, { targetWeightKg: 100 })],
      { ...PLAN, warmupSetsEnabled: true },
      {
        ...GENERATOR_CONFIG,
        warmupRamps: [
          { loadFraction: 0.5, reps: 5 },
          { loadFraction: 0.75, reps: 3 },
        ],
      },
    )

    expect(result[0].warmupSets).toEqual([
      { reps: 5, weightKg: 50 },
      { reps: 3, weightKg: 75 },
    ])

    const lowLoad = applyWarmupPrescriptions(
      [generatedExercise(compound.id, { targetWeightKg: 5 })],
      { ...PLAN, warmupSetsEnabled: true },
      GENERATOR_CONFIG,
    )
    expect(lowLoad[0].warmupSets).toEqual([{ reps: 5, weightKg: 2.5 }])
  })

  it('keeps barbell warm-up ramps at or above the bar across light working weights', () => {
    const barbellCompound = EXERCISES.find(
      (exercise) => exercise.category === 'strength' && exercise.mechanic === 'compound' && exercise.equipment === 'barbell',
    )
    expect(barbellCompound).toBeDefined()

    const workingWeightsKg = [20, 22.5, 25, 30, 40, 60, 100]
    for (const targetWeightKg of workingWeightsKg) {
      const warmupSets = applyWarmupPrescriptions(
        [generatedExercise(barbellCompound!.id, { targetWeightKg })],
        { ...PLAN, warmupSetsEnabled: true, barWeightKg: 20 },
        GENERATOR_CONFIG,
      )[0].warmupSets ?? []
      const weightsKg = warmupSets.map((set) => set.weightKg ?? 0)

      expect(weightsKg.every((weightKg) => weightKg >= PLAN.barWeightKg)).toBe(true)
      expect(weightsKg.every((weightKg) => weightKg <= targetWeightKg)).toBe(true)
      expect(weightsKg).toEqual([...weightsKg].sort((a, b) => a - b))
      expect(new Set(weightsKg).size).toBe(weightsKg.length)
      if (targetWeightKg === PLAN.barWeightKg) expect(weightsKg.length).toBeLessThanOrEqual(1)
      if (targetWeightKg === 100) expect(weightsKg.length).toBeGreaterThan(0)
    }
  })

  it('does not apply the bar floor to non-barbell warm-up ramps', () => {
    const dumbbellCompound = EXERCISES.find(
      (exercise) => exercise.category === 'strength' && exercise.mechanic === 'compound' && exercise.equipment === 'dumbbell',
    )
    expect(dumbbellCompound).toBeDefined()

    const result = applyWarmupPrescriptions(
      [generatedExercise(dumbbellCompound!.id, { targetWeightKg: 20 })],
      { ...PLAN, warmupSetsEnabled: true, barWeightKg: 20 },
      GENERATOR_CONFIG,
    )

    expect(result[0].warmupSets).toEqual([
      { reps: 5, weightKg: 10 },
      { reps: 3, weightKg: 15 },
    ])
  })

  it('keeps generated warm-up slots outside circuits and does not prescribe when disabled', () => {
    const gen = generateWorkout(
      input({
        day: 'push',
        plan: { ...PLAN, circuitsSupersetsEnabled: true, warmupSetsEnabled: true },
      }),
    )
    const warmupRows = gen.exercises.filter((exercise) => (exercise.warmupSets?.length ?? 0) > 0)
    expect(warmupRows.length).toBeGreaterThan(0)
    expect(warmupRows.every((exercise) => exercise.supersetGroup == null)).toBe(true)

    const disabled = generateWorkout(
      input({ day: 'push', plan: { ...PLAN, warmupSetsEnabled: false } }),
    )
    expect(disabled.exercises.every((exercise) => exercise.warmupSets == null)).toBe(true)
  })

  it('fills the actual push-day set budget and gives triceps direct work', () => {
    const plan = {
      ...PLAN,
      equipment: ['barbell', 'dumbbell', 'cable', 'machine'],
    }
    const gen = generateWorkout(input({ day: 'push', plan }))
    const actualStrengthSets = strengthTargetSetTotal(gen)
    const budget = setBudget(plan, GENERATOR_CONFIG)

    expect(actualStrengthSets).toBeGreaterThanOrEqual(12)
    expect(actualStrengthSets).toBeLessThanOrEqual(budget)
    expect(primarySetTotal(gen, 3)).toBeGreaterThan(0)
  })

  it('fills a real push-day budget with substantive exercise blocks', () => {
    const plan = {
      ...PLAN,
      equipment: ['barbell', 'dumbbell', 'cable', 'machine'],
    }
    const gen = generateWorkout(input({ day: 'push', plan }))
    const budget = setBudget(plan, GENERATOR_CONFIG)
    const singletonCount = gen.exercises.filter((exercise) => exercise.targetSets === 1).length

    expect(strengthTargetSetTotal(gen)).toBe(budget)
    expect(singletonCount).toBe(0)
    expect(primarySetTotal(gen, 1)).toBeGreaterThan(0)
    expect(primarySetTotal(gen, 2)).toBeGreaterThan(0)
    expect(primarySetTotal(gen, 3)).toBeGreaterThan(0)
  })

  it('does not open a strength exercise below its configured minimum block', () => {
    const plan = { ...PLAN, sessionDurationMin: 35 }
    const gen = generateWorkout(
      input({ day: 'push', plan, targetDeficit: new Map([[1, 10]]) }),
    )
    const strengthExercises = gen.exercises.filter((exercise) =>
      STRENGTH_CATEGORIES.has(getExercise(exercise.exerciseId)?.category ?? ''),
    )

    expect(setBudget(plan, GENERATOR_CONFIG)).toBe(9)
    expect(strengthTargetSetTotal(gen)).toBe(9)
    expect(strengthExercises.every((exercise) =>
      exercise.targetSets >= GENERATOR_CONFIG.minSetsPerNewExercise,
    )).toBe(true)
  })

  it('leaves a residual budget unit unused when no selected strength slot can accept it', () => {
    const plan = { ...PLAN, sessionDurationMin: 20 }
    const gen = generateWorkout(input({ muscleGroupIds: [1], plan }))
    const strengthExercises = gen.exercises.filter((exercise) =>
      STRENGTH_CATEGORIES.has(getExercise(exercise.exerciseId)?.category ?? ''),
    )

    expect(setBudget(plan, GENERATOR_CONFIG)).toBe(5)
    expect(strengthTargetSetTotal(gen)).toBe(4)
    expect(strengthExercises.every((exercise) =>
      exercise.targetSets >= GENERATOR_CONFIG.minSetsPerNewExercise,
    )).toBe(true)
  })

  it('deduplicates near-identical barbell pressing variants in a balanced push session', () => {
    const plan = {
      ...PLAN,
      equipment: ['barbell', 'dumbbell', 'cable', 'machine'],
    }
    const gen = generateWorkout(input({ day: 'push', plan }))
    const signatureCounts = new Map<string, number>()
    for (const { exerciseId } of gen.exercises) {
      const exercise = getExercise(exerciseId)
      if (!exercise) continue
      const signature = exerciseMovementSignature(exercise)
      signatureCounts.set(signature, (signatureCounts.get(signature) ?? 0) + 1)
    }
    const barbellPressVariants = gen.exercises.filter(({ exerciseId }) => {
      const exercise = getExercise(exerciseId)
      return exercise?.force === 'push' &&
        exercise.equipment === 'barbell' &&
        /(?:bench|floor|guillotine)/i.test(exercise.name) &&
        /(?:press|skull crusher)/i.test(exercise.name)
    })

    expect(Math.max(...signatureCounts.values())).toBeLessThanOrEqual(
      GENERATOR_CONFIG.maxExercisesPerMovementSignature,
    )
    expect(barbellPressVariants.length).toBeLessThanOrEqual(2)
  })

  it('uses compound credit without exceeding direct secondary allocation', () => {
    const plan = {
      ...PLAN,
      equipment: ['barbell', 'dumbbell', 'cable', 'machine'],
    }
    const budget = setBudget(plan, GENERATOR_CONFIG)
    const allocation = allocateSets([1, 2, 3], freshRecovery(), budget, GENERATOR_CONFIG)
    const gen = generateWorkout(input({ day: 'push', plan }))
    const directTricepsSets = primarySetTotal(gen, 3)

    expect(compoundSecondarySetTotal(gen, 3)).toBeGreaterThan(0)
    expect(directTricepsSets).toBeGreaterThan(0)
    // A primary-focused rank can choose a narrower shoulder compound than the old
    // annotation-breadth rank, so secondary credit may not reduce the direct share.
    expect(directTricepsSets).toBeLessThanOrEqual(allocation.sets.get(3)!)
  })

  it('favors primary split muscles over incidental muscles during allocation', () => {
    const allocation = allocateSets(
      [4, 7, 6, 8, 5],
      freshRecovery(),
      16,
      GENERATOR_CONFIG,
      undefined,
      GENERATOR_CONFIG.splitPriorityByDay.pull,
    )

    expect(allocation.sets.get(4)).toBeGreaterThan(allocation.sets.get(8)!)
    expect(allocation.sets.get(7)).toBeGreaterThan(allocation.sets.get(5)!)
  })

  it('keeps Pick Muscles allocation neutral instead of applying split priorities', () => {
    const neutral = allocateSets([4, 8], freshRecovery(), 8, GENERATOR_CONFIG)
    const custom = generateWorkout(input({ muscleGroupIds: [4, 8] }))

    expect(neutral.sets.get(4)).toBe(neutral.sets.get(8))
    expect(primarySetTotal(custom, 4)).toBe(primarySetTotal(custom, 8))
  })

  it('builds a named custom session from the selected canonical muscles', () => {
    const gen = generateWorkout(input({ muscleGroupIds: [10, 9, 10, 999] }))

    expect(gen.day).toBe('full')
    expect(gen.name).toBe('Quadriceps + Hamstrings Workout')
    expect(gen.generationReasons.some((reason) => /selected muscles: Quadriceps \+ Hamstrings/.test(reason))).toBe(true)
    expect(primarySetTotal(gen, 9)).toBeGreaterThan(0)
    expect(primarySetTotal(gen, 10)).toBeGreaterThan(0)
    expect(gen.exercises.some((item) =>
      getExercise(item.exerciseId)?.muscles.some(
        (muscle) => muscle.muscleGroupId === 1 && muscle.role === 'primary',
      ),
    )).toBe(false)
  })

  it('keeps recovery guards active for Pick Muscles sessions', () => {
    const recovery = freshRecovery()
    recovery.find((state) => state.muscleGroupId === 9)!.recoveredPct = 20

    const gen = generateWorkout(input({ muscleGroupIds: [9, 1], recovery }))

    expect(gen.name).toBe('Chest + Quadriceps Workout')
    expect(gen.notes.join(' ')).toMatch(/Quadriceps/)
    expect(primarySetTotal(gen, 9)).toBe(0)
    expect(primarySetTotal(gen, 1)).toBeGreaterThan(0)
  })

  it('prioritizes an eligible selected focus lift and marks it first', () => {
    const selectedId = 'Barbell_Bench_Press_-_Medium_Grip'
    const gen = generateWorkout(
      input({ day: 'push', plan: { ...PLAN, focusExerciseIds: [selectedId] } }),
    )

    expect(gen.exercises[0]).toMatchObject({ exerciseId: selectedId, isFocus: true })
    expect(gen.exercises.filter((exercise) => exercise.isFocus)).toHaveLength(1)
    expect(gen.exercises[0].selectionReasons.join(' ')).toMatch(/prioritized from your plan/i)
  })

  it('falls back to the normal focus compound when a selected lift is unavailable', () => {
    const gen = generateWorkout(
      input({ day: 'push', plan: { ...PLAN, focusExerciseIds: ['missing-focus-lift'] } }),
    )

    expect(gen.exercises.filter((exercise) => exercise.isFocus)).toHaveLength(1)
    expect(gen.exercises[0].exerciseId).not.toBe('missing-focus-lift')
  })

  it.each([
    ['Barbell_Squat', 'Barbell_Bench_Press_-_Medium_Grip'],
    ['Barbell_Bench_Press_-_Medium_Grip', 'Barbell_Squat'],
    ['missing-focus-lift', 'Barbell_Squat', 'Barbell_Bench_Press_-_Medium_Grip'],
  ])('uses the first eligible lift in the configured focus order %j', (...focusExerciseIds) => {
    const expected = focusExerciseIds.find(id => id !== 'missing-focus-lift')!
    const gen = generateWorkout(input({ day: 'full', plan: {
      ...PLAN, equipment: ['barbell', 'body only'], sessionDurationMin: 90,
      warmupSetsEnabled: false, circuitsSupersetsEnabled: false, focusExerciseIds,
    } }))

    expect(gen.exercises.map(exercise => exercise.exerciseId))
      .toEqual(expect.arrayContaining(['Barbell_Squat', 'Barbell_Bench_Press_-_Medium_Grip']))
    expect(gen.exercises[0]).toMatchObject({ exerciseId: expected, isFocus: true })
    expect(gen.exercises.filter(exercise => exercise.isFocus)).toHaveLength(1)
  })

  it('keeps prescriptions within sane bounds', () => {
    const gen = generateWorkout(input({ day: 'legs' }))
    for (const e of gen.exercises) {
      expect(e.targetSets).toBeGreaterThanOrEqual(1)
      expect(e.targetSets).toBeLessThanOrEqual(GENERATOR_CONFIG.maxSetsPerExercise)
      expect(e.targetReps).toBeGreaterThan(0)
      expect(e.restSeconds).toBeGreaterThan(0)
    }
  })

  it('drops a severely fatigued muscle and notes it', () => {
    const rec = freshRecovery()
    rec.find((s) => s.muscleGroupId === 1)!.recoveredPct = 20 // Chest fatigued
    const gen = generateWorkout(input({ day: 'push', recovery: rec }))
    expect(gen.notes.join(' ')).toMatch(/Chest/)
    const hasChestPrimary = gen.exercises.some((e) =>
      getExercise(e.exerciseId)?.muscles.some((m) => m.muscleGroupId === 1 && m.role === 'primary'),
    )
    expect(hasChestPrimary).toBe(false)
  })

  it('keeps all-fresh muscles eligible, drops all-fatigued muscles, and honors the threshold boundary', () => {
    const allMuscleIds = Array.from({ length: 14 }, (_, index) => index + 1)
    const fresh = generateWorkout(input({ muscleGroupIds: allMuscleIds }))
    const fatigued = freshRecovery().map((state) => ({ ...state, recoveredPct: 20 }))
    const noMuscles = generateWorkout(input({ muscleGroupIds: allMuscleIds, recovery: fatigued }))

    expect(fresh.exercises.length).toBeGreaterThan(0)
    expect(noMuscles.exercises).toHaveLength(0)
    expect(noMuscles.notes).toHaveLength(14)
    expect(noMuscles.generationReasons).toContain('No strength muscle met the current recovery and session-budget guards.')

    const atThreshold = freshRecovery()
    atThreshold.find((state) => state.muscleGroupId === 1)!.recoveredPct = GENERATOR_CONFIG.recoveryDropThreshold
    const eligible = generateWorkout(input({ muscleGroupIds: [1], recovery: atThreshold }))
    const belowThreshold = atThreshold.map((state) => ({
      ...state,
      recoveredPct: state.muscleGroupId === 1 ? GENERATOR_CONFIG.recoveryDropThreshold - 1 : state.recoveredPct,
    }))
    const dropped = generateWorkout(input({ muscleGroupIds: [1], recovery: belowThreshold }))

    expect(primarySetTotal(eligible, 1)).toBeGreaterThan(0)
    expect(primarySetTotal(dropped, 1)).toBe(0)
  })

  it('uses plan focus points and deprioritized muscles when allocating sets', () => {
    const gen = generateWorkout(
      input({
        day: 'push',
        plan: {
          ...PLAN,
          focusMuscleTargets: [{ muscleGroupId: 2, points: 5 }],
          deprioritizedMuscleGroupIds: [1],
        },
      }),
    )

    expect(primarySetTotal(gen, 2)).toBeGreaterThan(primarySetTotal(gen, 1))
  })

  it('keeps focus emphasis within the five-point plan contract before generation', () => {
    const plan = {
      ...PLAN,
      focusMuscleTargets: [{ muscleGroupId: 2, points: 5 }],
      deprioritizedMuscleGroupIds: [1],
    }
    const generated = generateWorkout(input({ day: 'push', plan }))

    expect(plan.focusMuscleTargets.reduce((sum, target) => sum + target.points, 0)).toBeLessThanOrEqual(5)
    expect(generated.generationReasons).toContain('Extra emphasis was given to Shoulders from your weekly targets.')
    expect(primarySetTotal(generated, 2)).toBeGreaterThan(primarySetTotal(generated, 1))
  })

  it('honors excluded exercise feedback when an eligible alternative exists', () => {
    const baseline = generateWorkout(input({ day: 'push' }))
    const excludedId = baseline.exercises[0].exerciseId
    const feedback: ExerciseFeedback = {
      id: `feedback:${excludedId}`,
      exerciseId: excludedId,
      rating: null,
      recommendation: 'exclude',
      restSeconds: null,
      createdAt: 1,
      updatedAt: 1,
    }

    const next = generateWorkout(
      input({ day: 'push', exerciseFeedbackById: new Map([[excludedId, feedback]]) }),
    )

    expect(next.exercises.some((exercise) => exercise.exerciseId === excludedId)).toBe(false)
  })

  it('gives recommend-more feedback a configurable positive selection score', () => {
    const feedback: ExerciseFeedback = {
      id: 'feedback:bench-press',
      exerciseId: 'bench-press',
      rating: 5,
      recommendation: 'more',
      restSeconds: null,
      createdAt: 1,
      updatedAt: 1,
    }
    const neutral = scoreExerciseFeedback(undefined, GENERATOR_CONFIG)
    const more = scoreExerciseFeedback(feedback, GENERATOR_CONFIG)
    expect(more).toBeGreaterThan(neutral)
    expect(more).toBe(GENERATOR_CONFIG.feedbackMoreBonus + GENERATOR_CONFIG.feedbackRatingWeight * 2)
  })

  it('penalizes recommend-less and low ratings, while excluded pools still produce a fallback', () => {
    const less: ExerciseFeedback = {
      id: 'feedback:less',
      exerciseId: 'less',
      rating: 3,
      recommendation: 'less',
      restSeconds: null,
      createdAt: 1,
      updatedAt: 1,
    }
    const lowRating: ExerciseFeedback = { ...less, id: 'feedback:low', exerciseId: 'low', rating: 1, recommendation: null }
    expect(scoreExerciseFeedback(less, GENERATOR_CONFIG)).toBe(-GENERATOR_CONFIG.feedbackLessPenalty)
    expect(scoreExerciseFeedback(lowRating, GENERATOR_CONFIG)).toBe(-GENERATOR_CONFIG.feedbackRatingWeight * 2)

    const chestCandidates = EXERCISES.filter((exercise) =>
      ['strength', 'powerlifting', 'olympic weightlifting', 'strongman'].includes(exercise.category) &&
      exercise.muscles.some((muscle) => muscle.muscleGroupId === 1 && muscle.role === 'primary'),
    )
    const excluded = new Map<string, ExerciseFeedback>(chestCandidates.map((exercise) => [exercise.id, {
      id: `feedback:${exercise.id}`,
      exerciseId: exercise.id,
      rating: null,
      recommendation: 'exclude',
      restSeconds: null,
      createdAt: 1,
      updatedAt: 1,
    }]))
    const generated = generateWorkout(input({
      day: 'push',
      plan: { ...PLAN, focusExercisesEnabled: false },
      exerciseFeedbackById: excluded,
    }))
    const chestSlots = generated.exercises.filter((slot) =>
      getExercise(slot.exerciseId)?.muscles.some((muscle) => muscle.muscleGroupId === 1 && muscle.role === 'primary'),
    )

    expect(chestSlots.length).toBeGreaterThan(0)
    expect(chestSlots.every((slot) => excluded.get(slot.exerciseId)?.recommendation === 'exclude')).toBe(true)
  })

  it('applies an exercise-specific rest preference to generated slots', () => {
    const baseline = generateWorkout(input({ day: 'push' }))
    const preferredId = baseline.exercises[0].exerciseId
    const feedback: ExerciseFeedback = {
      id: `feedback:${preferredId}`,
      exerciseId: preferredId,
      rating: null,
      recommendation: null,
      restSeconds: 45,
      createdAt: 1,
      updatedAt: 1,
    }

    const next = generateWorkout(
      input({ day: 'push', exerciseFeedbackById: new Map([[preferredId, feedback]]) }),
    )
    const preferred = next.exercises.find((exercise) => exercise.exerciseId === preferredId)

    expect(preferred).toBeDefined()
    expect(preferred?.restSeconds).toBe(45)
    expect(next.generationReasons.some((reason) => reason.includes('Exercise-specific rest preferences'))).toBe(true)
  })

  it('finds a compatible performed lift by primary muscle and movement pattern', () => {
    const target = getExercise('Incline_Dumbbell_Press')!
    const related = findRelatedLiftEst1RM(
      target,
      new Map([
        ['Barbell_Bench_Press_-_Medium_Grip', 100],
        ['Barbell_Deadlift', 300],
      ]),
    )

    expect(related?.exercise.id).toBe('Barbell_Bench_Press_-_Medium_Grip')
    expect(related?.est1RMKg).toBe(100)
  })

  it('seeds a no-history load conservatively from a related est-1RM', () => {
    const plan = { ...PLAN, equipment: ['barbell'] }
    const baseline = generateWorkout(input({ day: 'push', plan }))
    const target = baseline.exercises[0]
    const targetExercise = getExercise(target.exerciseId)!
    const relatedHistory = new Map(
      EXERCISES
        .filter(
          (exercise) =>
            exercise.id !== target.exerciseId &&
            exercise.category === 'strength' &&
            exercise.muscles.some(
              (muscle) =>
                muscle.role === 'primary' &&
                targetExercise.muscles.some(
                  (targetMuscle) =>
                    targetMuscle.role === 'primary' && targetMuscle.muscleGroupId === muscle.muscleGroupId,
                ),
            ),
        )
        .map((exercise) => [exercise.id, 120] as const),
    )
    const related = findRelatedLiftEst1RM(targetExercise, relatedHistory)!
    const seededLoads: number[] = []
    for (const estimator of ['epley', 'brzycki'] as const) {
      const strengthConfig = { ...STRENGTH_CONFIG, estimator }
      const seeded = generateWorkout(input({
        day: 'push',
        plan,
        est1RMByExercise: relatedHistory,
        strengthConfig,
      }))
      const seededTarget = seeded.exercises.find((exercise) => exercise.exerciseId === target.exerciseId)!
      const reps = seededTarget.targetReps!
      const estimatedLoad = workingWeightFromEst1RM(
        related.est1RMKg * GENERATOR_CONFIG.relatedLiftConservativeFactor,
        reps,
        strengthConfig,
      )
      const expected = Math.max(
        plan.loadingIncrementKg,
        Math.round(estimatedLoad / plan.loadingIncrementKg) * plan.loadingIncrementKg,
      )

      seededLoads.push(seededTarget.targetWeightKg!)
      expect(seededTarget.targetWeightKg).toBe(expected)
      expect(seededTarget.progressionReasons?.[0]).toContain(`No direct history; seeded from ${related.exercise.name}`)
    }

    expect(seededLoads[0]).not.toBe(seededLoads[1])
    expect(baseline.exercises[0].targetWeightKg).not.toBe(seededLoads[0])
  })

  it('applies progressive overload from the last working weight', () => {
    const first = generateWorkout(input({ day: 'push' })).exercises[0]
    const withHistory = generateWorkout(
      input({ day: 'push', lastWeightByExercise: new Map([[first.exerciseId, 100]]) }),
    )
    const same = withHistory.exercises.find((e) => e.exerciseId === first.exerciseId)!
    expect(same.targetWeightKg).toBe(102.5) // round(100 * 1.025, 2.5)
    expect(same.progressionReasons).toEqual([
      'No detailed set-target history; applied a conservative 2.5% step from the last working weight and rounded it to available loading.',
    ])
  })

  it('keeps initial and last-weight fallback targets on the configured exact kg inventory', () => {
    const plan = {
      ...PLAN,
      focusExercisesEnabled: false,
      equipment: ['dumbbell'],
      dumbbellWeightsKg: [10, 20, 30, 40],
    }
    const baseline = generateWorkout(input({ day: 'push', plan }))
    const exactLoads = new Set(plan.dumbbellWeightsKg)

    expect(baseline.exercises.length).toBeGreaterThan(0)
    for (const slot of baseline.exercises) {
      expect(slot.targetWeightKg).not.toBeNull()
      expect(exactLoads.has(slot.targetWeightKg!)).toBe(true)
    }

    const first = baseline.exercises[0]
    const progressed = generateWorkout(input({
      day: 'push',
      plan,
      lastWeightByExercise: new Map([[first.exerciseId, 30]]),
    }))
    const progressedSlot = progressed.exercises.find((slot) => slot.exerciseId === first.exerciseId)!
    expect(progressedSlot.targetWeightKg).toBe(40)
    expect(progressedSlot.progressionReasons?.[0]).toContain('rounded it to available loading')

    const atLimitPlan = { ...plan, dumbbellWeightsKg: [30] }
    const atLimit = generateWorkout(input({
      day: 'push',
      plan: atLimitPlan,
      lastWeightByExercise: new Map([[first.exerciseId, 30]]),
    }))
    const atLimitSlot = atLimit.exercises.find((slot) => slot.exerciseId === first.exerciseId)!
    expect(atLimitSlot.targetWeightKg).toBe(30)
    expect(atLimitSlot.progressionReasons?.[0]).toContain('did not produce a higher load')
  })

  it('uses detailed progression history before the last-weight fallback', () => {
    const first = generateWorkout(input({ day: 'push' })).exercises[0]
    const withHistory = generateWorkout(
      input({
        day: 'push',
        lastWeightByExercise: new Map([[first.exerciseId, 100]]),
        progressionByExercise: new Map([
          [
            first.exerciseId,
            {
              prescription: {
                sets: first.targetSets,
                reps: 8,
                weightKg: 100,
                repRange: GENERATOR_CONFIG.repRanges.build_muscle,
              },
              performance: [
                { reps: 8, weightKg: 100 },
                { reps: 9, weightKg: 100 },
                { reps: 8, weightKg: 100 },
                { reps: 8, weightKg: 100 },
              ],
            },
          ],
        ]),
      }),
    )
    const same = withHistory.exercises.find((e) => e.exerciseId === first.exerciseId)!
    expect(same.targetReps).toBe(9)
    expect(same.targetWeightKg).toBe(100)
    expect(same.progressionAction).toBe('add_reps')
  })

  it('carries progression blocks forward as explainable generated-exercise metadata', () => {
    const first = generateWorkout(input({ day: 'push' })).exercises[0]
    const withHistory = generateWorkout(
      input({
        day: 'push',
        progressionByExercise: new Map([
          [
            first.exerciseId,
            {
              prescription: {
                sets: first.targetSets,
                reps: 12,
                weightKg: 100,
                repRange: GENERATOR_CONFIG.repRanges.build_muscle,
              },
              performance: [
                { reps: 12, weightKg: 100 },
                { reps: 12, weightKg: 100 },
                { reps: 12, weightKg: 100 },
                { reps: 12, weightKg: 100 },
              ],
              loading: { availableWeightsKg: [80, 90, 100] },
            },
          ],
        ]),
      }),
    )
    const same = withHistory.exercises.find((e) => e.exerciseId === first.exerciseId)!
    // The hypertrophy band is 8-15 (see GENERATOR_CONFIG.repRanges). At 12 reps on the heaviest
    // available load there is still rep headroom, so the lifter keeps progressing by adding a rep
    // instead of dead-ending. Under the old 8-12 band this same input reported 'blocked'.
    expect(same.targetReps).toBe(13)
    expect(same.targetWeightKg).toBe(100)
    expect(same.progressionAction).toBe('add_reps')
  })

  it('uses plan loading inventory for detailed progression when history has none', () => {
    const first = generateWorkout(input({ day: 'push' })).exercises[0]
    const withPlanInventory = generateWorkout(
      input({
        day: 'push',
        plan: { ...PLAN, availableWeightsKg: [80, 90, 100] },
        progressionByExercise: new Map([
          [
            first.exerciseId,
            {
              prescription: {
                sets: first.targetSets,
                reps: 12,
                weightKg: 100,
                repRange: GENERATOR_CONFIG.repRanges.build_muscle,
              },
              performance: [
                { reps: 12, weightKg: 100 },
                { reps: 12, weightKg: 100 },
                { reps: 12, weightKg: 100 },
                { reps: 12, weightKg: 100 },
              ],
            },
          ],
        ]),
      }),
    )
    const same = withPlanInventory.exercises.find((e) => e.exerciseId === first.exerciseId)!
    // 8-15 band: rep headroom remains at the top available load, so this progresses by reps
    // rather than reporting a dead end (was 'blocked' under the old 8-12 band).
    expect(same.progressionAction).toBe('add_reps')
    expect(same.targetWeightKg).toBe(100)
  })

  it('rounds barbell last-weight fallback to the configured plate inventory', () => {
    const plan = { ...PLAN, equipment: ['barbell'], availablePlatesKg: [5] }
    const first = generateWorkout(input({ day: 'push', plan })).exercises[0]
    expect(getExercise(first.exerciseId)?.equipment).toBe('barbell')

    const withHistory = generateWorkout(
      input({
        day: 'push',
        plan,
        lastWeightByExercise: new Map([[first.exerciseId, 105]]),
      }),
    )

    const same = withHistory.exercises.find((e) => e.exerciseId === first.exerciseId)!
    expect(same.targetWeightKg).toBe(110)
  })

  it('rounds barbell progression recommendations to the configured plate inventory', () => {
    const plan = { ...PLAN, equipment: ['barbell'], availablePlatesKg: [5] }
    const first = generateWorkout(input({ day: 'push', plan })).exercises[0]
    const withHistory = generateWorkout(
      input({
        day: 'push',
        plan,
        progressionByExercise: new Map([
          [
            first.exerciseId,
            {
              prescription: {
                sets: first.targetSets,
                reps: 12,
                weightKg: 100,
                repRange: GENERATOR_CONFIG.repRanges.build_muscle,
              },
              performance: [
                { reps: 12, weightKg: 100 },
                { reps: 12, weightKg: 100 },
                { reps: 12, weightKg: 100 },
                { reps: 12, weightKg: 100 },
              ],
            },
          ],
        ]),
      }),
    )

    const same = withHistory.exercises.find((e) => e.exerciseId === first.exerciseId)!
    // 12 reps sits mid-band under 8-15, so reps_first adds a rep before touching the load. The
    // plate-rounding path this test guards is exercised by the sibling test that starts at the
    // top of the band.
    expect(same.targetWeightKg).toBe(100)
    expect(same.targetReps).toBe(13)
  })

  it('uses equipment-specific exact loads before the generic inventory', () => {
    const plan = {
      ...PLAN,
      equipment: ['dumbbell'],
      availableWeightsKg: [80, 90, 100],
      dumbbellWeightsKg: [30, 35, 40],
    }
    const first = generateWorkout(input({ day: 'push', plan })).exercises[0]
    expect(getExercise(first.exerciseId)?.equipment).toBe('dumbbell')

    const withHistory = generateWorkout(
      input({
        day: 'push',
        plan,
        progressionByExercise: new Map([
          [
            first.exerciseId,
            {
              prescription: {
                sets: first.targetSets,
                reps: 12,
                weightKg: 35,
                repRange: GENERATOR_CONFIG.repRanges.build_muscle,
              },
              performance: [
                { reps: 12, weightKg: 35 },
                { reps: 12, weightKg: 35 },
                { reps: 12, weightKg: 35 },
                { reps: 12, weightKg: 35 },
              ],
            },
          ],
        ]),
      }),
    )

    const same = withHistory.exercises.find((e) => e.exerciseId === first.exerciseId)!
    // Same reason as above: 12 reps is mid-band under 8-15, so the rep advances first.
    expect(same.targetWeightKg).toBe(35)
    expect(same.targetReps).toBe(13)
  })

  it('uses band resistance checkpoints before the generic inventory', () => {
    const bandExercise = EXERCISES.find((exercise) => exercise.equipment === 'bands')
    expect(bandExercise).toBeDefined()

    const loading = loadingConstraintsForExercise(
      {
        ...PLAN,
        equipment: ['bands'],
        availableWeightsKg: [20, 40],
        bandResistanceKg: [5, 10, 15],
      },
      bandExercise!,
    )

    expect(loading).toEqual({
      incrementKg: 2.5,
      availableWeightsKg: [5, 10, 15],
    })
  })

  it('uses a mapped machine station before the generic machine inventory', () => {
    const machineExercise = EXERCISES.find((exercise) => exercise.equipment === 'machine')
    expect(machineExercise).toBeDefined()

    const loading = loadingConstraintsForExercise(
      {
        ...PLAN,
        equipment: ['machine'],
        machineWeightsKg: [20, 40],
        machineStationProfiles: [{
          id: 'station-row',
          name: 'Row station',
          exerciseIds: [machineExercise!.id],
          availableWeightsKg: [7.5, 12.5, 17.5],
          loadingIncrementKg: 1.25,
        }],
      },
      machineExercise!,
    )

    expect(loading).toEqual({
      incrementKg: 1.25,
      availableWeightsKg: [7.5, 12.5, 17.5],
    })
  })

  it('falls back through the exact-load hierarchy when an equipment inventory is empty', () => {
    const kettlebellExercise = EXERCISES.find((exercise) => exercise.equipment === 'kettlebells')
    const cableExercise = EXERCISES.find((exercise) => exercise.equipment === 'cable')
    const machineExercise = EXERCISES.find((exercise) => exercise.equipment === 'machine')
    const genericExercise = EXERCISES.find((exercise) => exercise.equipment === 'body only')
    expect(kettlebellExercise).toBeDefined()
    expect(cableExercise).toBeDefined()
    expect(machineExercise).toBeDefined()
    expect(genericExercise).toBeDefined()

    const plan = {
      ...PLAN,
      availableWeightsKg: [100],
      kettlebellWeightsKg: [12.5],
      cableWeightsKg: [22.5],
      machineWeightsKg: [30],
      machineStationProfiles: [{
        id: 'empty-station',
        name: 'Empty station',
        exerciseIds: [machineExercise!.id],
        availableWeightsKg: [],
        loadingIncrementKg: 1.25,
      }],
    }

    expect(loadingConstraintsForExercise(plan, kettlebellExercise!)).toMatchObject({
      availableWeightsKg: [12.5],
    })
    expect(loadingConstraintsForExercise(plan, cableExercise!)).toMatchObject({
      availableWeightsKg: [22.5],
    })
    expect(loadingConstraintsForExercise(plan, machineExercise!)).toMatchObject({
      availableWeightsKg: [30],
    })
    expect(loadingConstraintsForExercise(plan, genericExercise!)).toMatchObject({
      availableWeightsKg: [100],
    })
  })

  it('passes the configured bar floor only to barbell-loaded exercises', () => {
    const barbellExercise = EXERCISES.find((exercise) => exercise.equipment === 'barbell')
    const ezBarExercise = EXERCISES.find((exercise) => exercise.equipment === 'e-z curl bar')
    const dumbbellExercise = EXERCISES.find((exercise) => exercise.equipment === 'dumbbell')
    expect(barbellExercise).toBeDefined()
    expect(ezBarExercise).toBeDefined()
    expect(dumbbellExercise).toBeDefined()

    expect(loadingConstraintsForExercise({ ...PLAN, barWeightKg: 17.5 }, barbellExercise!)).toMatchObject({
      barWeightKg: 17.5,
    })
    expect(loadingConstraintsForExercise({ ...PLAN, barWeightKg: 17.5 }, ezBarExercise!)).toMatchObject({
      barWeightKg: 17.5,
    })
    expect(loadingConstraintsForExercise({ ...PLAN, barWeightKg: 17.5 }, dumbbellExercise!)).not.toHaveProperty(
      'barWeightKg',
    )
  })

  it('respects the bodyweight-only filter', () => {
    const gen = generateWorkout(input({ day: 'push', plan: { ...PLAN, bodyweightOnly: true } }))
    for (const e of gen.exercises) {
      expect(getExercise(e.exerciseId)?.equipment).toBe('body only')
    }
  })

  it('adds one eligible cardio and stretching slot when their plan toggles are enabled', () => {
    const gen = generateWorkout(
      input({
        day: 'full',
        plan: {
          ...PLAN,
          trainingSplit: 'full_body',
          cardioEnabled: true,
          stretchingEnabled: true,
        },
      }),
    )
    const activities = gen.exercises.filter((item) => {
      const category = getExercise(item.exerciseId)?.category
      return category === 'cardio' || category === 'stretching'
    })

    expect(activities).toHaveLength(2)
    expect(activities.map((item) => getExercise(item.exerciseId)?.category)).toEqual(['cardio', 'stretching'])
    for (const activity of activities) {
      expect(activity.targetSets).toBe(1)
      expect(activity.targetReps).toBeNull()
      expect(activity.targetWeightKg).toBeNull()
      expect(activity.isFocus).toBe(false)
      expect(activity.supersetGroup).toBeNull()
      expect(activity.selectionReasons.length).toBeGreaterThan(0)
    }
    expect(gen.generationReasons.some((reason) => /Cardio was added/.test(reason))).toBe(true)
    expect(gen.exercises.findIndex((item) => getExercise(item.exerciseId)?.category === 'cardio')).toBeGreaterThan(
      gen.exercises.findIndex((item) => getExercise(item.exerciseId)?.category === 'strength'),
    )
  })

  it('reserves a strength budget unit for each selected activity slot', () => {
    const shortPlan = { ...PLAN, sessionDurationMin: 15, trainingSplit: 'push_pull_legs' as const }
    const strengthOnly = generateWorkout(input({ day: 'push', plan: shortPlan }))
    const withCardio = generateWorkout(
      input({ day: 'push', plan: { ...shortPlan, cardioEnabled: true } }),
    )

    expect(strengthTargetSetTotal(strengthOnly) - strengthTargetSetTotal(withCardio)).toBeGreaterThanOrEqual(
      GENERATOR_CONFIG.activityBudgetUnits,
    )
  })

  it('respects activity equipment constraints and records a clear fallback note', () => {
    const machineCardio = generateWorkout(
      input({
        day: 'full',
        plan: {
          ...PLAN,
          trainingSplit: 'full_body',
          equipment: ['machine'],
          cardioEnabled: true,
        },
      }),
    )
    const selectedCardio = machineCardio.exercises.find(
      (item) => getExercise(item.exerciseId)?.category === 'cardio',
    )
    expect(selectedCardio).toBeDefined()
    expect(getExercise(selectedCardio!.exerciseId)?.equipment).toBe('machine')

    const restrictedCardio = generateWorkout(
      input({
        day: 'full',
        plan: {
          ...PLAN,
          trainingSplit: 'full_body',
          equipment: ['barbell'],
          cardioEnabled: true,
        },
      }),
    )
    expect(restrictedCardio.exercises.some((item) => getExercise(item.exerciseId)?.category === 'cardio')).toBe(false)
    expect(restrictedCardio.notes.join(' ')).toMatch(/Cardio skipped.*no eligible exercise/i)
  })

  it('assigns non-competing exercises to supersets when enabled', () => {
    const gen = generateWorkout(
      input({
        day: 'full',
        plan: {
          ...PLAN,
          trainingSplit: 'full_body',
          circuitsSupersetsEnabled: true,
          cardioEnabled: true,
          stretchingEnabled: true,
        },
      }),
    )
    const grouped = gen.exercises.filter((e) => e.supersetGroup != null)
    expect(grouped.length).toBeGreaterThanOrEqual(2)
    expect(new Set(grouped.map((e) => e.supersetGroup)).size).toBeGreaterThanOrEqual(1)
    expect(grouped.every((e) => e.restSeconds < GENERATOR_CONFIG.restSecondsByExperience.intermediate)).toBe(true)
    const generatedGroupSizes = [...new Set(grouped.map((exercise) => exercise.supersetGroup))]
      .map((group) => grouped.filter((exercise) => exercise.supersetGroup === group).length)
    expect(generatedGroupSizes.every((size) => size <= GENERATOR_CONFIG.maxCircuitMembers)).toBe(true)
    expect(gen.exercises.find((e) => e.isFocus)?.supersetGroup).toBeNull()
    const cardio = gen.exercises.find((item) => getExercise(item.exerciseId)?.category === 'cardio')
    expect(cardio).toBeDefined()
    expect(cardio?.supersetGroup).toBeNull()
    const stretching = gen.exercises.find((item) => getExercise(item.exerciseId)?.category === 'stretching')
    expect(stretching).toBeDefined()
    expect(stretching?.supersetGroup).toBeNull()

    for (const group of new Set(grouped.map((e) => e.supersetGroup))) {
      const indexes = gen.exercises.flatMap((exercise, index) =>
        exercise.supersetGroup === group ? [index] : [],
      )
      expect(indexes[indexes.length - 1] - indexes[0] + 1).toBe(indexes.length)
    }
  })

  it('forms a deterministic three-member circuit without exceeding the configured bound', () => {
    const source = [
      generatedExercise('Barbell_Bench_Press_-_Medium_Grip'),
      generatedExercise('Dumbbell_Bench_Press'),
      generatedExercise('Lying_Leg_Curls'),
      generatedExercise('Barbell_Full_Squat'),
      generatedExercise('Crunches'),
      generatedExercise('Dumbbell_Bicep_Curl'),
    ]
    const grouped = applyCircuitGroups(source, GENERATOR_CONFIG.restSecondsByExperience.intermediate, GENERATOR_CONFIG)
    const firstGroup = grouped.filter((exercise) => exercise.supersetGroup === 1)
    const reducedRest = Math.max(
      GENERATOR_CONFIG.minSupersetRestSeconds,
      Math.round(
        GENERATOR_CONFIG.restSecondsByExperience.intermediate * GENERATOR_CONFIG.supersetRestMultiplier,
      ),
    )
    const groupIds = [...new Set(
      grouped.flatMap((exercise) => exercise.supersetGroup == null ? [] : [exercise.supersetGroup]),
    )]

    expect(firstGroup.map((exercise) => exercise.exerciseId)).toEqual([
      'Barbell_Bench_Press_-_Medium_Grip',
      'Lying_Leg_Curls',
      'Crunches',
    ])
    expect(firstGroup.every((exercise) => exercise.restSeconds === reducedRest)).toBe(true)
    expect(firstGroup).toHaveLength(GENERATOR_CONFIG.maxCircuitMembers)
    expect(firstGroup.some((exercise) => exercise.exerciseId === 'Dumbbell_Bench_Press')).toBe(false)
    expect(groupIds.map((group) => grouped.filter((exercise) => exercise.supersetGroup === group).length))
      .toEqual(expect.arrayContaining([3]))
    expect(groupIds.every((group) => grouped.filter((exercise) => exercise.supersetGroup === group).length <= GENERATOR_CONFIG.maxCircuitMembers))
      .toBe(true)
    const pairOnly = applyCircuitGroups(
      source,
      GENERATOR_CONFIG.restSecondsByExperience.intermediate,
      { ...GENERATOR_CONFIG, maxCircuitMembers: 2 },
    )
    const pairGroupSizes = [...new Set(
      pairOnly.flatMap((exercise) => exercise.supersetGroup == null ? [] : [exercise.supersetGroup]),
    )].map((group) => pairOnly.filter((exercise) => exercise.supersetGroup === group).length)
    expect(pairGroupSizes.every((size) => size <= 2)).toBe(true)
    expect(pairGroupSizes).not.toContain(3)
    expect(source.every((exercise) => exercise.supersetGroup == null)).toBe(true)
    const indexes = grouped.flatMap((exercise, index) =>
      exercise.supersetGroup === 1 ? [index] : [],
    )
    expect(indexes[indexes.length - 1] - indexes[0] + 1).toBe(indexes.length)
  })
})

describe('no-history starting loads', () => {
  // With no history and no related lift, the first load is bodyweight x experience factor x
  // (isolation factor) x the lowest primary-muscle scale, rounded through the exercise's loading.
  function coldStartCeilingKg(exerciseId: string): number {
    const ex = getExercise(exerciseId)!
    const primaries = ex.muscles.filter((m) => m.role === 'primary').map((m) => m.muscleGroupId)
    const scales = primaries.map((id) => GENERATOR_CONFIG.bodyweightLoadScaleByPrimaryMuscle[id] ?? 1)
    const scale = scales.length > 0 ? Math.min(...scales) : 1
    const mech = ex.mechanic === 'compound' ? 1 : GENERATOR_CONFIG.isolationBodyweightFactor
    return 80 * GENERATOR_CONFIG.bodyweightStrengthFactor[PLAN.experience] * mech * scale
  }

  it('scales first-session loads by the muscle trained, so shoulder and arm work starts lighter than chest', () => {
    const byMuscle = (muscleGroupIds: number[]) =>
      generateWorkout(input({ muscleGroupIds })).exercises.filter((e) => e.targetWeightKg != null)

    const chest = byMuscle([1])
    const shoulders = byMuscle([2])
    const biceps = byMuscle([7])
    expect(chest.length).toBeGreaterThan(0)
    expect(shoulders.length).toBeGreaterThan(0)
    expect(biceps.length).toBeGreaterThan(0)

    for (const e of [...chest, ...shoulders, ...biceps]) {
      // Rounding to available loading may go up by at most one loading step, and a barbell lift
      // can never load lighter than the empty bar.
      const barFloor = getExercise(e.exerciseId)?.equipment === 'barbell' ? PLAN.barWeightKg : 0
      expect(e.targetWeightKg!).toBeLessThanOrEqual(
        Math.max(coldStartCeilingKg(e.exerciseId) + PLAN.loadingIncrementKg, barFloor) + 1e-9,
      )
    }
    const heaviest = (list: typeof chest) => Math.max(...list.map((e) => e.targetWeightKg!))
    expect(heaviest(shoulders)).toBeLessThan(heaviest(chest))
    expect(heaviest(biceps)).toBeLessThan(heaviest(chest))
  })

  it('keeps every primary-muscle scale at or below 1.2x a chest press and above zero', () => {
    for (const scale of Object.values(GENERATOR_CONFIG.bodyweightLoadScaleByPrimaryMuscle)) {
      expect(scale).toBeGreaterThan(0)
      expect(scale).toBeLessThanOrEqual(1.2)
    }
    expect(Object.keys(GENERATOR_CONFIG.bodyweightLoadScaleByPrimaryMuscle)).toHaveLength(14)
  })
})

describe('staple lift preference', () => {
  const firstPickFor = (muscleGroupId: number, over: Partial<GeneratorInput> = {}) =>
    generateWorkout(input({
      muscleGroupIds: [muscleGroupId],
      plan: { ...PLAN, focusExercisesEnabled: false },
      ...over,
    })).exercises[0]?.exerciseId

  it('opens every muscle group with a staple lift for an unrestricted lifter', () => {
    const nonStaple = MUSCLE_GROUPS
      .map((group) => ({ muscle: group.name, pick: firstPickFor(group.id) }))
      .filter(({ pick }) => pick == null || !isStapleExercise(pick))
    expect(nonStaple).toEqual([])
  })

  it('prefers the more canonical staple when staples tie (squat before lunge)', () => {
    expect(['Barbell_Squat', 'Front_Barbell_Squat']).toContain(firstPickFor(9))
    expect(firstPickFor(7)).toBe('Barbell_Curl')
  })

  it('lets the lifter override staple status with feedback', () => {
    const feedback = (exerciseId: string, recommendation: 'more' | 'less'): ExerciseFeedback => ({
      id: `feedback:${exerciseId}`,
      exerciseId,
      rating: null,
      recommendation,
      restSeconds: null,
      createdAt: 1,
      updatedAt: 1,
    })
    // "Recommend less" on the staple curl hands the slot to another lift.
    const lessCurl = firstPickFor(7, { exerciseFeedbackById: new Map([['Barbell_Curl', feedback('Barbell_Curl', 'less')]]) })
    expect(lessCurl).not.toBe('Barbell_Curl')
    // "Recommend more" on a niche curl beats every untouched staple.
    const moreDrag = firstPickFor(7, { exerciseFeedbackById: new Map([['Drag_Curl', feedback('Drag_Curl', 'more')]]) })
    expect(moreDrag).toBe('Drag_Curl')
  })
})

describe('startingWeightKg', () => {
  it('seeds one dumbbell at 40% of the whole-body load and leaves bodyweight lifts empty', () => {
    const cfg = { ...GENERATOR_CONFIG, weightIncrementKg: 0.5 }
    const plan = { ...PLAN, experience: 'intermediate' as const, equipment: [], dumbbellWeightsKg: [], loadingIncrementKg: 0.5 }
    const barbell = getExercise('Barbell_Bench_Press_-_Medium_Grip')!
    const dumbbell = getExercise('Dumbbell_Bench_Press')!
    const barbellKg = startingWeightKg(barbell, plan, 80, cfg)!
    const dumbbellKg = startingWeightKg(dumbbell, plan, 80, cfg)!
    expect(dumbbellKg).toBeLessThan(barbellKg)
    expect(dumbbellKg).toBeCloseTo(80 * 0.6 * 0.4, 0)
    expect(startingWeightKg(getExercise('Pushups')!, plan, 80, cfg)).toBeNull()
  })
})

describe('cold-start deadlift ratio', () => {
  it('starts the deadlift above the squat, and the squat above the bench press', () => {
    const cfg = { ...GENERATOR_CONFIG, weightIncrementKg: 0.5 }
    const plan = { ...PLAN, experience: 'intermediate' as const, loadingIncrementKg: 0.5, barWeightKg: 20 }
    const load = (id: string) => startingWeightKg(getExercise(id)!, plan, 80, cfg)!
    const bench = load('Barbell_Bench_Press_-_Medium_Grip')
    const squat = load('Barbell_Squat')
    const deadlift = load('Barbell_Deadlift')
    expect(squat).toBeGreaterThan(bench)
    expect(deadlift).toBeGreaterThan(squat)
    expect(deadlift / bench).toBeCloseTo(1.5, 1)
    // The override is exercise-specific: a good morning (also lower-back primary) stays moderate.
    expect(load('Good_Morning')).toBeLessThan(squat)
    for (const id of Object.keys(GENERATOR_CONFIG.startingLoadScaleByExerciseId)) {
      expect(getExercise(id), id).toBeDefined()
    }
  })
})

describe('roundToAvailableLoad', () => {
  it('snaps to the lifter dumbbells when a list is set', async () => {
    const { roundToAvailableLoad } = await import('./generator')
    const plan = { ...PLAN, dumbbellWeightsKg: [10, 12.5, 15] }
    expect(roundToAvailableLoad(13.4, plan, getExercise('Dumbbell_Bench_Press')!)).toBe(12.5)
  })
})

describe('hinge/squat and five-day splits', () => {
  it('rotates the new splits in order and counts direct muscle frequency', () => {
    expect(splitDaysForTrainingSplit('push_pull_hinge_squat', 4)).toEqual(['push', 'pull', 'hinge', 'squat'])
    expect(splitDaysForTrainingSplit('push_pull_legs_upper_lower', 5)).toEqual(['push', 'pull', 'legs', 'upper', 'lower'])
    const frequency = weeklyMuscleFrequencyForSplit('push_pull_hinge_squat', 4)
    expect(frequency.get(11)).toBe(2) // glutes on hinge and squat days
    expect(frequency.get(10)).toBe(1) // hamstrings on the hinge day
    expect(frequency.get(9)).toBe(1) // quadriceps on the squat day
    expect(weeklyMuscleFrequencyForSplit('push_pull_legs_upper_lower', 5).get(1)).toBe(2) // chest: push + upper
  })

  it('builds a hinge day from hinge muscles only', () => {
    const generated = generateWorkout(input({ day: 'hinge' }))
    expect(generated.exercises.length).toBeGreaterThan(0)
    const hinge = new Set([10, 11, 5, 14])
    for (const slot of generated.exercises) {
      const primaries = getExercise(slot.exerciseId)!.muscles.filter((m) => m.role === 'primary').map((m) => m.muscleGroupId)
      expect(primaries.some((id) => hinge.has(id))).toBe(true)
    }
  })
})

describe('equipment preference', () => {
  const families = (plan: typeof PLAN) => {
    const generated = generateWorkout(input({ day: 'push', plan }))
    const equipment = generated.exercises.map((slot) => getExercise(slot.exerciseId)?.equipment ?? '')
    return {
      machine: equipment.filter((e) => e === 'machine' || e === 'cable').length,
      free: equipment.filter((e) => ['barbell', 'dumbbell', 'e-z curl bar', 'kettlebells'].includes(e)).length,
      total: equipment.length,
    }
  }

  it('scores the preferred family up, the other down, and neutral gear unchanged', () => {
    const bonus = GENERATOR_CONFIG.selectionScoring.equipmentPreferenceBonus
    expect(equipmentPreferenceBonus({ equipment: 'machine' }, 'machines')).toBe(bonus)
    expect(equipmentPreferenceBonus({ equipment: 'barbell' }, 'machines')).toBe(-bonus)
    expect(equipmentPreferenceBonus({ equipment: 'body only' }, 'machines')).toBe(0)
    expect(equipmentPreferenceBonus({ equipment: 'dumbbell' }, 'free_weights')).toBe(bonus)
    expect(equipmentPreferenceBonus({ equipment: 'cable' }, 'free_weights')).toBe(-bonus)
    expect(equipmentPreferenceBonus({ equipment: 'machine' }, undefined)).toBe(0)
  })

  it('leans a generated push day toward the preferred family', () => {
    const neutral = families(PLAN)
    const machines = families({ ...PLAN, equipmentPreference: 'machines' })
    const free = families({ ...PLAN, equipmentPreference: 'free_weights' })
    expect(machines.machine).toBeGreaterThan(neutral.machine)
    expect(machines.machine).toBeGreaterThan(machines.free)
    expect(free.machine).toBe(0)
    expect(free.free).toBeGreaterThanOrEqual(neutral.free)
  })

  it('never selects equipment the plan does not allow', () => {
    const generated = generateWorkout(input({ day: 'push', plan: { ...PLAN, equipment: ['dumbbell'], equipmentPreference: 'machines' } }))
    expect(generated.exercises.length).toBeGreaterThan(0)
    for (const slot of generated.exercises) {
      expect(['dumbbell', 'body only']).toContain(getExercise(slot.exerciseId)?.equipment)
    }
  })
})

describe('bodyweight-classed starting load', () => {
  it('gives no external load to an exercise with no equipment listed, like body-only lifts', () => {
    const noEquipment = { ...getExercise('Barbell_Squat')!, equipment: null }
    expect(startingWeightKg(noEquipment, PLAN, 80)).toBeNull()
    expect(startingWeightKg({ ...noEquipment, equipment: 'body only' }, PLAN, 80)).toBeNull()
    expect(startingWeightKg(getExercise('Barbell_Squat')!, PLAN, 80)).toBeGreaterThan(0)
  })
})
