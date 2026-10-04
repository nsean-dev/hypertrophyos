import { describe, expect, it } from 'vitest'
import {
  buildCustomExerciseRecord,
  isCustomExerciseCategory,
  MAX_CUSTOM_SECONDARY_MUSCLES,
  normalizeCustomExerciseAliases,
} from './customExercise'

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
    const secondaryMuscleGroupIds = [
      14, 12, 10, 8, 6, 4, 2, 13, 11, 9, 7, 5, 3,
      14, 1, 0, 15,
    ]
    const exercise = buildCustomExerciseRecord(
      {
        name: 'Full Taxonomy Lift',
        level: 'beginner',
        mechanic: null,
        primaryMuscleGroupId: 1,
        secondaryMuscleGroupIds,
      },
      'custom_full_taxonomy_lift',
    )

    expect(exercise.muscles).toEqual([
      { muscleGroupId: 1, role: 'primary', weight: 1 },
      ...[2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14]
        .map((muscleGroupId) => ({ muscleGroupId, role: 'secondary', weight: 0.5 })),
    ])
    expect(exercise.muscles).toHaveLength(1 + MAX_CUSTOM_SECONDARY_MUSCLES)
    expect(new Set(exercise.muscles.map(({ muscleGroupId }) => muscleGroupId)).size).toBe(14)
    expect(secondaryMuscleGroupIds).toEqual([
      14, 12, 10, 8, 6, 4, 2, 13, 11, 9, 7, 5, 3,
      14, 1, 0, 15,
    ])
  })

  it('trims optional text, turns blank nullable text into null, and omits empty optional fields', () => {
    const aliases = ['  ', '\t\n']
    const instructions = ['  Brace first.  ', ' \t ', 'Press upward.\n', '']
    const exercise = buildCustomExerciseRecord(
      {
        name: '  Clean Text Lift  ',
        note: ' \t ',
        aliases,
        force: ' \n ',
        equipment: '\t  ',
        level: 'beginner',
        mechanic: null,
        instructions,
        primaryMuscleGroupId: 1,
      },
      ' custom_clean_text_lift ',
    )

    expect(exercise).toMatchObject({
      id: 'custom_clean_text_lift',
      name: 'Clean Text Lift',
      force: null,
      equipment: null,
      instructions: ['Brace first.', 'Press upward.'],
    })
    expect(exercise).not.toHaveProperty('note')
    expect(exercise).not.toHaveProperty('aliases')
    expect(aliases).toEqual(['  ', '\t\n'])
    expect(instructions).toEqual(['  Brace first.  ', ' \t ', 'Press upward.\n', ''])
  })

  it('rejects invalid runtime enum values before returning a record', () => {
    const baseInput = {
      name: 'Validated Lift',
      level: 'beginner',
      mechanic: null,
      primaryMuscleGroupId: 1,
    }
    const invalidCases = [
      ['level', 'novice', /exercise level/i],
      ['mechanic', 'dynamic', /exercise mechanic/i],
      ['category', 'plyometrics', /exercise category/i],
      ['trackingMetric', 'duration', /tracking metric/i],
      ['laterality', 'left', /exercise laterality/i],
    ] as const

    for (const [field, value, message] of invalidCases) {
      expect(() => buildCustomExerciseRecord(
        { ...baseInput, [field]: value } as Parameters<typeof buildCustomExerciseRecord>[0],
        `custom_invalid_${field}`,
      ), field).toThrow(message)
    }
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

  it('rejects strength-only metadata on activity categories and omits absent optional fields', () => {
    for (const category of ['cardio', 'stretching'] as const) {
      const activity = buildCustomExerciseRecord(
        {
          name: `${category} activity`,
          category,
          bodyweightLoadFraction: 0.8,
          trackingMetric: null,
          laterality: null,
          level: 'beginner',
          mechanic: null,
          primaryMuscleGroupId: 13,
        },
        `custom_${category}_activity`,
      )

      expect(activity).not.toHaveProperty('bodyweightLoadFraction')
      expect(activity).not.toHaveProperty('trackingMetric')
      expect(activity).not.toHaveProperty('laterality')
      expect(() => buildCustomExerciseRecord(
        {
          name: `${category} with reps`,
          category,
          trackingMetric: 'reps',
          level: 'beginner',
          mechanic: null,
          primaryMuscleGroupId: 13,
        },
        `custom_${category}_reps`,
      )).toThrow(/tracking metric.*only available for custom strength/i)
      expect(() => buildCustomExerciseRecord(
        {
          name: `${category} unilateral`,
          category,
          laterality: 'unilateral',
          level: 'beginner',
          mechanic: null,
          primaryMuscleGroupId: 13,
        },
        `custom_${category}_unilateral`,
      )).toThrow(/laterality.*only available for custom strength/i)
    }
  })

  it('preserves an optional bodyweight contribution override and rejects unsafe fractions', () => {
    for (const [index, bodyweightLoadFraction] of [0, 1.25].entries()) {
      const exercise = buildCustomExerciseRecord(
        {
          name: `Boundary Push-Up ${index}`,
          level: 'beginner',
          mechanic: 'compound',
          equipment: 'body only',
          bodyweightLoadFraction,
          primaryMuscleGroupId: 1,
        },
        `custom_boundary_push_up_${index}`,
      )

      expect(exercise.bodyweightLoadFraction).toBe(bodyweightLoadFraction)
    }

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

    const nullOverride = buildCustomExerciseRecord({
      name: 'Fallback Push-Up',
      level: 'beginner',
      mechanic: 'compound',
      bodyweightLoadFraction: null,
      primaryMuscleGroupId: 1,
    }, 'custom_fallback_push_up')
    expect(nullOverride).toHaveProperty('bodyweightLoadFraction', null)

    const omittedOverride = buildCustomExerciseRecord({
      name: 'Legacy Push-Up',
      level: 'beginner',
      mechanic: 'compound',
      primaryMuscleGroupId: 1,
    }, 'custom_legacy_push_up')
    expect(omittedOverride).not.toHaveProperty('bodyweightLoadFraction')
  })

  it('returns independent normalized arrays without mutating caller values', () => {
    const aliases = ['  Dumbbell  Press  ', 'Cable Press']
    const instructions = ['  Set the bench.  ']
    const secondaryMuscleGroupIds = [3, 2]
    const input = {
      name: 'Independent Lift',
      aliases,
      instructions,
      level: 'beginner' as const,
      mechanic: null,
      primaryMuscleGroupId: 1,
      secondaryMuscleGroupIds,
    }

    const first = buildCustomExerciseRecord(input, 'custom_independent_first')
    const second = buildCustomExerciseRecord(input, 'custom_independent_second')

    first.aliases?.push('First Only')
    first.instructions.push('First-only instruction.')
    first.muscles[0].weight = 0.25

    expect(second.aliases).toEqual(['Dumbbell Press', 'Cable Press'])
    expect(second.instructions).toEqual(['Set the bench.'])
    expect(second.muscles[0]).toEqual({ muscleGroupId: 1, role: 'primary', weight: 1 })
    expect(aliases).toEqual(['  Dumbbell  Press  ', 'Cable Press'])
    expect(instructions).toEqual(['  Set the bench.  '])
    expect(secondaryMuscleGroupIds).toEqual([3, 2])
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

describe('isCustomExerciseCategory', () => {
  it('accepts the strength category', () => {
    expect(isCustomExerciseCategory('strength')).toBe(true)
  })

  it('accepts the cardio category', () => {
    expect(isCustomExerciseCategory('cardio')).toBe(true)
  })

  it('accepts the stretching category', () => {
    expect(isCustomExerciseCategory('stretching')).toBe(true)
  })

  it.each([
    ['missing', undefined],
    ['null', null],
    ['empty string', ''],
    ['whitespace string', '  '],
    ['unsupported string', 'plyometrics'],
    ['wrong-case string', 'Strength'],
    ['number', 1],
    ['boolean', false],
    ['array', []],
    ['object', {}],
  ] as const)('rejects a stored or imported %s category value', (_label, value) => {
    expect(isCustomExerciseCategory(value)).toBe(false)
  })
})
