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
const NOW = 1_700_000_000_000

const candidates: Exercise[] = [
  exercise(),
  exercise({ id: 'same-bar', name: 'Barbell Bench Press', equipment: 'barbell' }),
  exercise({
    id: 'dumbbell',
    name: 'Dumbbell',
    equipment: 'dumbbell',
    laterality: 'unilateral',
    isCustom: true,
    source: 'user',
  }),
  exercise({ id: 'missing-muscles', name: 'Missing Muscles', muscles: [] }),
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
    expect(result.find((candidate) => candidate.exercise.id === 'dumbbell')?.exercise).toMatchObject({
      isCustom: true,
      laterality: 'unilateral',
    })
    expect(result.find((candidate) => candidate.exercise.id === 'current')).toBeUndefined()
    expect(result.find((candidate) => candidate.exercise.id === 'missing-muscles')).toBeUndefined()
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

  it('treats missing equipment as unsafe under an explicit allow-list', () => {
    const missingEquipment = exercise({
      id: 'missing-equipment',
      name: 'Unknown Equipment Press',
      equipment: null,
    })
    candidates.push(missingEquipment)
    try {
      expect(
        listReplacementCandidates(exercise(), {
          plan: { ...BEGINNER_PLAN, equipment: ['barbell'] },
        }).map((candidate) => candidate.exercise.id),
      ).not.toContain(missingEquipment.id)
      expect(
        listReplacementCandidates(exercise(), { plan: BEGINNER_PLAN }).map(
          (candidate) => candidate.exercise.id,
        ),
      ).toContain(missingEquipment.id)
    } finally {
      candidates.pop()
    }
  })

  it('requires exact non-strength categories and returns no candidates without muscle metadata', () => {
    const cardioCurrent = exercise({ id: 'cardio-current', category: 'cardio' })

    expect(
      listReplacementCandidates(cardioCurrent, { plan: BEGINNER_PLAN }).map(
        (candidate) => candidate.exercise.id,
      ),
    ).toEqual(['cardio'])
    expect(listReplacementCandidates(exercise({ muscles: [] }), { plan: BEGINNER_PLAN })).toEqual([])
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

  it('explains a less recommendation without requiring current movement metadata', () => {
    const feedback: ExerciseFeedback = {
      id: 'feedback-dumbbell-less',
      exerciseId: 'dumbbell',
      rating: 3,
      recommendation: 'less',
      restSeconds: null,
      createdAt: 1,
      updatedAt: 1,
    }
    const result = listReplacementCandidates(
      exercise({ id: 'metadata-free-current', mechanic: null, equipment: null }),
      {
        plan: BEGINNER_PLAN,
        exerciseFeedbackById: new Map([[feedback.exerciseId, feedback]]),
      },
    )
    const dumbbell = result.find((candidate) => candidate.exercise.id === 'dumbbell')

    expect(dumbbell?.reasons).toEqual(expect.arrayContaining([
      'Shares primary Chest',
      'Shares Triceps',
      'Marked as recommended less',
    ]))
    expect(dumbbell?.reasons).not.toContain('Same compound movement')
  })

  it('explains familiar consistent choices and novel varied choices', () => {
    const recent = new Map([['same-bar', [NOW - 86_400_000]]])
    const consistent = listReplacementCandidates(exercise(), {
      plan: { ...BEGINNER_PLAN, exerciseVariability: 'consistent' },
      recentExerciseTimestampsById: recent,
      now: NOW,
    })
    const varied = listReplacementCandidates(exercise(), {
      plan: { ...BEGINNER_PLAN, exerciseVariability: 'varied' },
      recentExerciseTimestampsById: recent,
      now: NOW,
    })

    expect(consistent.find((candidate) => candidate.exercise.id === 'same-bar')?.reasons)
      .toContain('Keeps a familiar movement')
    expect(varied.find((candidate) => candidate.exercise.id === 'dumbbell')?.reasons)
      .toContain('Adds movement variety')
  })

  it('does not assume candidates are novel while recent history is unavailable', () => {
    const result = listReplacementCandidates(exercise(), {
      plan: { ...BEGINNER_PLAN, exerciseVariability: 'varied' },
    })
    const knownEmpty = listReplacementCandidates(exercise(), {
      plan: { ...BEGINNER_PLAN, exerciseVariability: 'varied' },
      recentExerciseTimestampsById: new Map(),
      now: NOW,
    })

    expect(result.map((candidate) => candidate.exercise.id)).toEqual(
      knownEmpty.map((candidate) => candidate.exercise.id),
    )
    expect(result.map((candidate) => candidate.score)).not.toEqual(
      knownEmpty.map((candidate) => candidate.score),
    )
    expect(result.flatMap((candidate) => candidate.reasons)).not.toContain('Adds movement variety')
    expect(knownEmpty.flatMap((candidate) => candidate.reasons)).toContain('Adds movement variety')
  })

  it('expires previously recent movements against the picker render time', () => {
    const recentHistory = new Map([['same-bar', [NOW - 13 * 86_400_000]]])
    const current = exercise()
    const plan = { ...BEGINNER_PLAN, exerciseVariability: 'varied' as const }

    const beforeExpiry = listReplacementCandidates(current, {
      plan,
      recentExerciseTimestampsById: recentHistory,
      now: NOW,
    })
    const afterExpiry = listReplacementCandidates(current, {
      plan,
      recentExerciseTimestampsById: recentHistory,
      now: NOW + 2 * 86_400_000,
    })

    expect(beforeExpiry.find((candidate) => candidate.exercise.id === 'same-bar')?.reasons)
      .not.toContain('Adds movement variety')
    expect(afterExpiry.find((candidate) => candidate.exercise.id === 'same-bar')?.reasons)
      .toContain('Adds movement variety')
    expect(afterExpiry.find((candidate) => candidate.exercise.id === 'same-bar')?.score)
      .toBeGreaterThan(beforeExpiry.find((candidate) => candidate.exercise.id === 'same-bar')!.score)
  })

  it('keeps future timestamps ineligible until their dates arrive, even after an earlier one expires', () => {
    const futureHistory = new Map([['same-bar', [NOW + 1, NOW + 20 * 86_400_000]]])
    const current = exercise()
    const plan = { ...BEGINNER_PLAN, exerciseVariability: 'varied' as const }
    const rankAt = (now: number) => listReplacementCandidates(current, {
      plan,
      recentExerciseTimestampsById: futureHistory,
      now,
    }).find((candidate) => candidate.exercise.id === 'same-bar')!

    expect(rankAt(NOW).reasons).toContain('Adds movement variety')
    expect(rankAt(NOW + 1).reasons).not.toContain('Adds movement variety')
    expect(rankAt(NOW + 15 * 86_400_000).reasons).toContain('Adds movement variety')
    expect(rankAt(NOW + 20 * 86_400_000).reasons).not.toContain('Adds movement variety')
  })

  it('keeps mechanic and equipment explanations tied to exact matches', () => {
    const isolated = exercise({
      id: 'isolated',
      name: 'Dumbbell Isolation',
      mechanic: 'isolation',
      equipment: 'dumbbell',
    })
    candidates.push(isolated)
    try {
      const candidate = listReplacementCandidates(exercise(), { plan: BEGINNER_PLAN })
        .find((item) => item.exercise.id === isolated.id)

      expect(candidate?.reasons).toEqual(expect.arrayContaining(['Shares primary Chest', 'Shares Triceps']))
      expect(candidate?.reasons).not.toContain('Same compound movement')
      expect(candidate?.reasons).not.toContain('Same barbell equipment')
    } finally {
      candidates.pop()
    }
  })

  it('applies variability preferences', () => {
    const varied = listReplacementCandidates(exercise(), {
      plan: { ...BEGINNER_PLAN, exerciseVariability: 'varied' },
      recentExerciseTimestampsById: new Map([['same-bar', [NOW]]]),
      now: NOW,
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
        stapleBonus: 0,
        stapleOrderStep: 0,
      },
    })
    expect(varied.map((candidate) => candidate.exercise.id)).toEqual(['dumbbell', 'same-bar'])
  })

  it('resolves actual score ties by exercise id before applying the candidate limit', () => {
    const tied = listReplacementCandidates(exercise(), {
      plan: BEGINNER_PLAN,
      config: {
        maxCandidates: 1,
        primaryMuscleBonus: 0,
        supportingMuscleBonus: 0,
        sameMechanicBonus: 0,
        sameEquipmentBonus: 0,
        consistentRecentBonus: 0,
        variedNoveltyBonus: 0,
        variedRecentPenalty: 0,
        balancedRecentBonus: 0,
        balancedNoveltyBonus: 0,
        stapleBonus: 0,
        stapleOrderStep: 0,
      },
    })

    expect(tied.map((candidate) => candidate.exercise.id)).toEqual(['dumbbell'])
  })
})
