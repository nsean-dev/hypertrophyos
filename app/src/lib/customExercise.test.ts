import { describe, expect, it } from 'vitest'
import { buildCustomExerciseRecord, normalizeCustomExerciseAliases } from './customExercise'

describe('buildCustomExerciseRecord', () => {
  it('normalizes alternate names without duplicating the canonical name', () => {
    expect(normalizeCustomExerciseAliases([
      '  DB   Press  ',
      'db press',
      ' DB    PRESS ',
      ' custom   LIFT ',
      ' ',
    ], ' Custom   Lift ')).toEqual(['DB Press'])

    const exercise = buildCustomExerciseRecord(
      {
        name: 'Custom Lift',
        aliases: ['  DB   Press  ', 'db press', ' CUSTOM   lift ', ' DB PRESS '],
        level: 'beginner',
        mechanic: null,
        primaryMuscleGroupId: 1,
      },
      'custom_lift',
    )
    expect(exercise.aliases).toEqual(['DB Press'])
  })

  it('bounds secondaries to the canonical taxonomy and deduplicates weighted links', () => {
    const exercise = buildCustomExerciseRecord(
      {
        name: 'Full Taxonomy Lift',
        level: 'beginner',
        mechanic: null,
        primaryMuscleGroupId: 1,
        secondaryMuscleGroupIds: [
          2, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14,
          14, 1, 0, 15,
        ],
      },
      'custom_full_taxonomy_lift',
    )

    expect(exercise.muscles).toEqual([
      { muscleGroupId: 1, role: 'primary', weight: 1 },
      ...[2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14]
        .map((muscleGroupId) => ({ muscleGroupId, role: 'secondary', weight: 0.5 })),
    ])
    expect(exercise.muscles).toHaveLength(14)
    expect(new Set(exercise.muscles.map(({ muscleGroupId }) => muscleGroupId)).size).toBe(14)
  })

  it('normalizes a custom strength row with canonical weighted muscles', () => {
    const exercise = buildCustomExerciseRecord(
      {
        name: '  Landmine Press  ',
        note: '  Keep the handle close to the body.  ',
        trackingMetric: 'weight',
        laterality: 'unilateral',
        force: ' push ',
        level: 'intermediate',
        mechanic: 'compound',
        equipment: ' landmine ',
        instructions: ['  Brace your trunk. ', '', 'Press upward.'],
        primaryMuscleGroupId: 2,
        secondaryMuscleGroupIds: [1, 3, 2, 999],
      },
      'custom_landmine_press',
    )

    expect(exercise).toMatchObject({
      id: 'custom_landmine_press',
      name: 'Landmine Press',
      note: 'Keep the handle close to the body.',
      trackingMetric: 'weight',
      laterality: 'unilateral',
      force: 'push',
      equipment: 'landmine',
      category: 'strength',
      isCustom: true,
      source: 'user',
      images: [],
      instructions: ['Brace your trunk.', 'Press upward.'],
    })
    expect(exercise.muscles).toEqual([
      { muscleGroupId: 2, role: 'primary', weight: 1 },
      { muscleGroupId: 1, role: 'secondary', weight: 0.5 },
      { muscleGroupId: 3, role: 'secondary', weight: 0.5 },
    ])
  })

  it('supports custom cardio and stretching categories while preserving the strength default', () => {
    const cardio = buildCustomExerciseRecord(
      {
        name: 'Incline Walk',
        category: 'cardio',
        level: 'beginner',
        mechanic: null,
        primaryMuscleGroupId: 13,
      },
      'custom_incline_walk',
    )
    const stretching = buildCustomExerciseRecord(
      {
        name: 'Hip Flow',
        category: 'stretching',
        level: 'beginner',
        mechanic: null,
        primaryMuscleGroupId: 13,
      },
      'custom_hip_flow',
    )
    const legacy = buildCustomExerciseRecord(
      {
        name: 'Legacy Lift',
        level: 'beginner',
        mechanic: null,
        primaryMuscleGroupId: 1,
      },
      'custom_legacy_lift',
    )

    expect(cardio.category).toBe('cardio')
    expect(stretching.category).toBe('stretching')
    expect(legacy.category).toBe('strength')
    expect(legacy.id).toBe('custom_legacy_lift')
    expect(legacy).not.toHaveProperty('note')
    expect(legacy).not.toHaveProperty('aliases')
    expect(legacy).not.toHaveProperty('bodyweightLoadFraction')
    expect(legacy.trackingMetric).toBeUndefined()
    expect(legacy.laterality).toBeUndefined()
    expect(() => buildCustomExerciseRecord(
      {
        name: 'Timed Lift',
        category: 'cardio',
        trackingMetric: 'reps',
        level: 'beginner',
        mechanic: null,
        primaryMuscleGroupId: 13,
      },
      'custom_timed_lift',
    )).toThrow(/only available for custom strength/i)
    expect(() => buildCustomExerciseRecord(
      {
        name: 'Timed Lift',
        category: 'cardio',
        laterality: 'unilateral',
        level: 'beginner',
        mechanic: null,
        primaryMuscleGroupId: 13,
      },
      'custom_timed_lift_laterality',
    )).toThrow(/laterality.*only available for custom strength/i)
  })

  it('preserves an optional bodyweight contribution override and rejects unsafe fractions', () => {
    const exercise = buildCustomExerciseRecord(
      {
        name: 'Custom Push-Up',
        level: 'beginner',
        mechanic: 'compound',
        equipment: 'body only',
        bodyweightLoadFraction: 0.8,
        primaryMuscleGroupId: 1,
      },
      'custom_push_up',
    )

    expect(exercise.bodyweightLoadFraction).toBe(0.8)

    for (const [index, bodyweightLoadFraction] of [
      -0.01,
      1.26,
      Number.NaN,
      Number.POSITIVE_INFINITY,
      Number.NEGATIVE_INFINITY,
    ].entries()) {
      expect(() => buildCustomExerciseRecord(
        {
          name: `Unsafe Push-Up ${index}`,
          level: 'beginner',
          mechanic: 'compound',
          bodyweightLoadFraction,
          primaryMuscleGroupId: 1,
        },
        `custom_unsafe_push_up_${index}`,
      )).toThrow(/between 0 and 1\.25/i)
    }
  })

  it('requires a name, canonical primary muscle, and custom id prefix', () => {
    expect(() => buildCustomExerciseRecord({
      name: ' ',
      level: 'beginner',
      mechanic: null,
      primaryMuscleGroupId: 1,
    }, 'custom_blank')).toThrow(/name is required/i)
    expect(() => buildCustomExerciseRecord({
      name: 'Lift',
      level: 'beginner',
      mechanic: null,
      primaryMuscleGroupId: 99,
    }, 'custom_lift')).toThrow(/primary muscle/i)
    expect(() => buildCustomExerciseRecord({
      name: 'Lift',
      level: 'beginner',
      mechanic: null,
      primaryMuscleGroupId: 1.5,
    }, 'custom_lift')).toThrow(/primary muscle/i)
    expect(() => buildCustomExerciseRecord({
      name: 'Lift',
      level: 'beginner',
      mechanic: null,
      primaryMuscleGroupId: 1,
    }, 'lift')).toThrow(/custom_/i)
  })
})
