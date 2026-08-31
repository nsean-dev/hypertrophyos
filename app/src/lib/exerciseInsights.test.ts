import { describe, expect, it } from 'vitest'
import { removeCustomExercise, upsertCustomExercise } from '../db/content'
import { summarizeTopExercises } from './exerciseInsights'
import type { Exercise, ExerciseSet } from '../types'

const AS_OF = 1_000

function set(partial: Partial<ExerciseSet>): ExerciseSet {
  return {
    id: 'set',
    workoutExerciseId: 'we',
    setIndex: 0,
    reps: 10,
    weightKg: 50,
    durationS: null,
    distanceM: null,
    incline: null,
    resistance: null,
    isWarmup: false,
    note: null,
    multiplier: 1,
    rir: null,
    hitFailure: false,
    loggedAt: AS_OF,
    ...partial,
  }
}

function options(overrides: Partial<{ bodyweightKg: number; asOf: number; limit: number }> = {}) {
  return { bodyweightKg: 80, asOf: AS_OF, ...overrides }
}

describe('exercise insights', () => {
  it('returns an empty list for empty history', () => {
    expect(summarizeTopExercises([], new Map(), new Map(), options())).toEqual([])
  })

  it('ranks working exercises by volume including bodyweight proxy load', () => {
    const result = summarizeTopExercises(
      [
        set({ id: 'bench-1', workoutExerciseId: 'bench', reps: 8, weightKg: 80 }),
        set({ id: 'bench-2', workoutExerciseId: 'bench', reps: 8, weightKg: 80 }),
        set({ id: 'pushup-1', workoutExerciseId: 'pushups', reps: 20, weightKg: null }),
        set({ id: 'warmup', workoutExerciseId: 'bench', isWarmup: true }),
        set({ id: 'timed', workoutExerciseId: 'pushups', reps: null, weightKg: null, durationS: 60 }),
        set({ id: 'typed-timed', workoutExerciseId: 'bench', reps: 20, setType: 'timed' }),
      ],
      new Map([
        ['bench', 'Barbell_Bench_Press_-_Medium_Grip'],
        ['pushups', 'Pushups'],
      ]),
      new Map([
        ['Barbell_Bench_Press_-_Medium_Grip', 'Bench press'],
        ['Pushups', 'Push-ups'],
      ]),
      options(),
    )

    expect(result).toEqual([
      {
        exerciseId: 'Barbell_Bench_Press_-_Medium_Grip',
        exerciseName: 'Bench press',
        workingSets: 2,
        reps: 16,
        volumeKg: 1280,
      },
      {
        exerciseId: 'Pushups',
        exerciseName: 'Push-ups',
        workingSets: 1,
        reps: 20,
        volumeKg: 1040,
      },
    ])
  })

  it('uses an inclusive as-of boundary and ignores future rows', () => {
    const result = summarizeTopExercises(
      [
        set({ id: 'boundary', workoutExerciseId: 'bench', reps: 5, weightKg: 20 }),
        set({ id: 'future', workoutExerciseId: 'bench', reps: 100, weightKg: 100, loggedAt: AS_OF + 1 }),
      ],
      new Map([['bench', 'Barbell_Bench_Press_-_Medium_Grip']]),
      new Map([['Barbell_Bench_Press_-_Medium_Grip', 'Bench press']]),
      options(),
    )

    expect(result).toEqual([{
      exerciseId: 'Barbell_Bench_Press_-_Medium_Grip',
      exerciseName: 'Bench press',
      workingSets: 1,
      reps: 5,
      volumeKg: 100,
    }])
  })

  it('uses deterministic tie breaks and ignores unresolved, zero, or invalid rows', () => {
    const result = summarizeTopExercises(
      [
        set({ id: 'z', workoutExerciseId: 'z', reps: 10, weightKg: 50 }),
        set({ id: 'a', workoutExerciseId: 'a', reps: 10, weightKg: 50 }),
        set({ id: 'zero-reps', workoutExerciseId: 'a', reps: 0 }),
        set({ id: 'fractional-reps', workoutExerciseId: 'a', reps: 2.5 }),
        set({ id: 'zero-volume', workoutExerciseId: 'a', reps: 10, weightKg: 0 }),
        set({ id: 'nan-reps', workoutExerciseId: 'a', reps: Number.NaN }),
        set({ id: 'infinite-weight', workoutExerciseId: 'a', weightKg: Number.POSITIVE_INFINITY }),
        set({ id: 'infinite-multiplier', workoutExerciseId: 'a', multiplier: Number.POSITIVE_INFINITY }),
        set({ id: 'unknown-link', workoutExerciseId: 'unknown-link', reps: 10, weightKg: 100 }),
        set({ id: 'unknown-metadata', workoutExerciseId: 'unknown-metadata', reps: 10, weightKg: 100 }),
        set({ id: 'missing-name', workoutExerciseId: 'missing-name', reps: 10, weightKg: 100 }),
      ].reverse(),
      new Map([
        ['z', 'Barbell_Bench_Press_-_Medium_Grip'],
        ['a', 'Dumbbell_Bench_Press'],
        ['unknown-metadata', 'missing-exercise'],
        ['missing-name', 'Pushups'],
      ]),
      new Map([
        ['Barbell_Bench_Press_-_Medium_Grip', 'Zed lift'],
        ['Dumbbell_Bench_Press', 'A lift'],
        ['missing-exercise', 'Missing metadata'],
      ]),
      options({ limit: 1 }),
    )

    expect(result).toEqual([
      {
        exerciseId: 'Dumbbell_Bench_Press',
        exerciseName: 'A lift',
        workingSets: 1,
        reps: 10,
        volumeKg: 500,
      },
    ])
    expect(Object.values(result[0]).filter((value) => typeof value === 'number').every(Number.isFinite))
      .toBe(true)
  })

  it('counts unilateral custom-exercise sides independently', () => {
    const custom: Exercise = {
      id: 'custom_insight_unilateral',
      name: 'Custom unilateral row',
      force: 'pull',
      level: 'intermediate',
      mechanic: 'isolation',
      equipment: 'body only',
      category: 'strength',
      instructions: [],
      images: [],
      muscles: [{ muscleGroupId: 2, role: 'primary', weight: 1 }],
      bodyweightLoadFraction: 0.5,
      laterality: 'unilateral',
      isCustom: true,
      source: 'user',
    }
    upsertCustomExercise(custom)

    try {
      expect(summarizeTopExercises(
        [
          set({ id: 'left', workoutExerciseId: 'custom-slot', reps: 5, weightKg: null, side: 'left' }),
          set({ id: 'right', workoutExerciseId: 'custom-slot', reps: 5, weightKg: null, side: 'right' }),
        ],
        new Map([['custom-slot', custom.id]]),
        new Map([[custom.id, custom.name]]),
        options({ bodyweightKg: 100 }),
      )).toEqual([{
        exerciseId: custom.id,
        exerciseName: custom.name,
        workingSets: 2,
        reps: 10,
        volumeKg: 500,
      }])
    } finally {
      removeCustomExercise(custom.id)
    }
  })

  it('normalizes invalid limits without producing misleading records', () => {
    const sets = [set({ id: 'bench', workoutExerciseId: 'bench' })]
    const exerciseMap = new Map([['bench', 'Barbell_Bench_Press_-_Medium_Grip']])
    const nameMap = new Map([['Barbell_Bench_Press_-_Medium_Grip', 'Bench press']])

    expect(summarizeTopExercises(sets, exerciseMap, nameMap, options({ limit: -1 }))).toEqual([])
    expect(summarizeTopExercises(
      sets,
      exerciseMap,
      nameMap,
      options({ limit: Number.NaN }),
    )).toHaveLength(1)
  })
})
