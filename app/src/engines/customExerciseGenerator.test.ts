import { afterEach, describe, expect, it } from 'vitest'
import { buildCustomExerciseRecord } from '../lib/customExercise'
import { hydrateCustomExercises } from '../db/content'
import { generateWorkout } from './generator'
import type { MuscleRecoveryState, PlanConfig } from '../types'

const plan: PlanConfig = {
  id: 'singleton',
  workoutsPerWeek: 3,
  scheduleDays: [1, 3, 5],
  sessionDurationMin: 45,
  experience: 'intermediate',
  trainingSplit: 'push_pull_legs',
  goal: 'build_muscle',
  fitnessDiscipline: 'general_fitness',
  exerciseVariability: 'balanced',
  focusExercisesEnabled: false,
  focusExerciseIds: [],
  warmupSetsEnabled: false,
  circuitsSupersetsEnabled: false,
  timedIntervalsEnabled: false,
  cardioEnabled: false,
  stretchingEnabled: false,
  activeGymProfileId: null,
  equipment: ['landmine'],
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
  availablePlatesKg: [20, 10, 5],
}

const recovery: MuscleRecoveryState[] = Array.from({ length: 14 }, (_, index) => ({
  muscleGroupId: index + 1,
  fatigue: 0,
  recoveredPct: 100,
  lastTrainedAt: null,
}))

afterEach(() => hydrateCustomExercises([]))

describe('custom exercise generator integration', () => {
  it('can select a hydrated custom strength exercise under plan constraints', () => {
    const custom = buildCustomExerciseRecord(
      {
        name: 'Landmine Press',
        level: 'intermediate',
        mechanic: 'compound',
        equipment: 'landmine',
        primaryMuscleGroupId: 1,
      },
      'custom_landmine_press',
    )
    hydrateCustomExercises([custom])

    const generated = generateWorkout({
      plan,
      recovery,
      bodyweightKg: 80,
      lastWeightByExercise: new Map(),
      recentExerciseIds: new Set(),
      day: 'push',
    })

    expect(generated.exercises).toHaveLength(1)
    expect(generated.exercises[0].exerciseId).toBe(custom.id)
  })

  it('does not auto-select custom cardio or stretching records', () => {
    const customCardio = buildCustomExerciseRecord(
      {
        name: 'Custom Sled Walk',
        category: 'cardio',
        level: 'beginner',
        mechanic: null,
        equipment: 'custom-rig',
        primaryMuscleGroupId: 13,
      },
      'custom_sled_walk',
    )
    const customStretching = buildCustomExerciseRecord(
      {
        name: 'Custom Hip Flow',
        category: 'stretching',
        level: 'beginner',
        mechanic: null,
        equipment: 'custom-rig',
        primaryMuscleGroupId: 13,
      },
      'custom_hip_flow',
    )
    hydrateCustomExercises([customCardio, customStretching])

    const generated = generateWorkout({
      plan: {
        ...plan,
        trainingSplit: 'full_body',
        equipment: ['custom-rig'],
        cardioEnabled: true,
        stretchingEnabled: true,
      },
      recovery,
      bodyweightKg: 80,
      lastWeightByExercise: new Map(),
      recentExerciseIds: new Set(),
      day: 'full',
    })

    expect(generated.exercises.some((item) => item.exerciseId === customCardio.id)).toBe(false)
    expect(generated.exercises.some((item) => item.exerciseId === customStretching.id)).toBe(false)
    expect(generated.notes.join(' ')).toMatch(/Cardio skipped.*no eligible exercise/i)
    expect(generated.notes.join(' ')).toMatch(/Stretching skipped.*no eligible exercise/i)
  })

  it('does not select a custom strength row outside the active equipment allow-list', () => {
    const custom = buildCustomExerciseRecord(
      {
        name: 'Unsupported Rig Press',
        level: 'beginner',
        mechanic: 'compound',
        equipment: 'custom-rig',
        primaryMuscleGroupId: 1,
      },
      'custom_unsupported_rig_press',
    )
    hydrateCustomExercises([custom])

    const generated = generateWorkout({
      plan: { ...plan, equipment: ['landmine'] },
      recovery,
      bodyweightKg: 80,
      lastWeightByExercise: new Map(),
      recentExerciseIds: new Set(),
      day: 'push',
    })

    expect(generated.exercises).toHaveLength(0)
  })
})
