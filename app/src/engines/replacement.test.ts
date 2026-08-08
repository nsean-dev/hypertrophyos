import { describe, expect, it, vi } from 'vitest'
import type { Exercise, ExerciseFeedback, PlanConfig } from '../types'

const chest = { muscleGroupId: 1, role: 'primary' as const, weight: 1 }
const triceps = { muscleGroupId: 3, role: 'secondary' as const, weight: 0.5 }

function exercise(overrides: Partial<Exercise> = {}): Exercise {
  return {
    id: 'current',
    name: 'Current Press',
    force: 'push',
    level: 'intermediate',
    mechanic: 'compound',
    equipment: 'barbell',
    category: 'strength',
    instructions: [],
    images: [],
    muscles: [chest, triceps],
    isCustom: false,
    source: 'test',
    ...overrides,
  }
}

const PLAN: PlanConfig = {
  id: 'singleton',
  workoutsPerWeek: 3,
  scheduleDays: [1, 3, 5],
  sessionDurationMin: 45,
  experience: 'intermediate',
  trainingSplit: 'full_body',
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
  availablePlatesKg: [],
}

const BEGINNER_PLAN = { ...PLAN, experience: 'beginner' as const }

const candidates: Exercise[] = [
  exercise({ id: 'same-bar', name: 'Barbell Bench Press', equipment: 'barbell' }),
  exercise({
    id: 'dumbbell',
    name: 'Dumbbell',
    equipment: 'dumbbell',
    isCustom: true,
    source: 'user',
  }),
  exercise({ id: 'pull', name: 'Pull', muscles: [{ muscleGroupId: 4, role: 'primary', weight: 1 }] }),
  exercise({ id: 'advanced', name: 'Advanced', level: 'expert' }),
  exercise({ id: 'cardio', name: 'Cardio', category: 'cardio' }),
]

vi.mock('../db/content', () => ({ EXERCISES: candidates }))

const { listReplacementCandidates } = await import('./replacement')

describe('replacement engine', () => {
  it('includes hydrated custom content while filtering comparable candidates', () => {
    const result = listReplacementCandidates(exercise(), { plan: BEGINNER_PLAN })

    expect(result.map((candidate) => candidate.exercise.id)).toEqual(['same-bar', 'dumbbell'])
    expect(result.find((candidate) => candidate.exercise.id === 'dumbbell')?.exercise.isCustom).toBe(true)
    expect(result[0].reasons).toEqual(
      expect.arrayContaining(['Shares primary Chest', 'Shares Triceps', 'Same compound movement']),
    )
  })

  it('respects equipment and bodyweight-only constraints', () => {
    const equipmentPlan = { ...BEGINNER_PLAN, equipment: ['dumbbell'] }
    expect(
      listReplacementCandidates(exercise(), { plan: equipmentPlan }).map(
        (candidate) => candidate.exercise.id,
      ),
    ).toEqual(['dumbbell'])

    const bodyweightPlan = { ...BEGINNER_PLAN, bodyweightOnly: true }
    expect(listReplacementCandidates(exercise(), { plan: bodyweightPlan })).toEqual([])
  })

  it('filters movement-family limitations before ranking replacements', () => {
    const limited = listReplacementCandidates(exercise(), {
      plan: { ...BEGINNER_PLAN, limitationTags: ['avoid_horizontal_press'] },
    })

    expect(limited.map((candidate) => candidate.exercise.id)).toEqual(['dumbbell'])
  })

  it('honors feedback and falls back to excluded candidates only when necessary', () => {
    const feedback: ExerciseFeedback = {
      id: 'feedback-dumbbell',
      exerciseId: 'dumbbell',
      rating: 5,
      recommendation: 'more',
      restSeconds: null,
      createdAt: 1,
      updatedAt: 1,
    }
    const preferred = listReplacementCandidates(exercise(), {
      plan: BEGINNER_PLAN,
      exerciseFeedbackById: new Map([[feedback.exerciseId, feedback]]),
    })
    expect(preferred[0].exercise.id).toBe('dumbbell')

    const excluded = listReplacementCandidates(exercise(), {
      plan: BEGINNER_PLAN,
      exerciseFeedbackById: new Map([
        ['same-bar', { ...feedback, exerciseId: 'same-bar', recommendation: 'exclude' }],
        ['dumbbell', { ...feedback, exerciseId: 'dumbbell', recommendation: 'exclude' }],
      ]),
    })
    expect(excluded.map((candidate) => candidate.exercise.id)).toEqual(['same-bar', 'dumbbell'])
    expect(excluded[0].reasons).toContain('Excluded preference fallback')
  })

  it('applies variability and resolves score ties by exercise id', () => {
    const varied = listReplacementCandidates(exercise(), {
      plan: { ...BEGINNER_PLAN, exerciseVariability: 'varied' },
      recentExerciseIds: new Set(['same-bar']),
      config: {
        maxCandidates: 6,
        primaryMuscleBonus: 0,
        supportingMuscleBonus: 0,
        sameMechanicBonus: 0,
        sameEquipmentBonus: 0,
        consistentRecentBonus: 0,
        variedNoveltyBonus: 1,
        variedRecentPenalty: 1,
        balancedRecentBonus: 0,
        balancedNoveltyBonus: 0,
      },
    })
    expect(varied.map((candidate) => candidate.exercise.id)).toEqual(['dumbbell', 'same-bar'])
  })
})
