import { describe, expect, it } from 'vitest'
import { removeCustomExercise, upsertCustomExercise } from '../db/content'
import { kgToDisplay } from './units'
import { summarizeExerciseHistory } from './exerciseHistory'
import type { Exercise, ExerciseSet } from '../types'

const AS_OF = 1_000

function set(overrides: Partial<ExerciseSet> = {}): ExerciseSet {
  return {
    id: 'set',
    workoutExerciseId: 'we',
    setIndex: 0,
    reps: 8,
    weightKg: 80,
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
    ...overrides,
  }
}

function options(bodyweightKg = 80, asOf = AS_OF) {
  return { bodyweightKg, asOf }
}

const EMPTY_METRICS = {
  totalVolumeKg: 0,
  bestSetVolumeKg: 0,
  heaviestWeightKg: 0,
  totalReps: 0,
  bestSetReps: 0,
  totalSets: 0,
}

describe('summarizeExerciseHistory', () => {
  it('returns stable zero metrics for empty history', () => {
    expect(summarizeExerciseHistory([], 'Barbell_Bench_Press_-_Medium_Grip', options()))
      .toEqual(EMPTY_METRICS)
  })

  it('summarizes loaded working sets and excludes warm-ups, timed rows, and invalid reps', () => {
    const summary = summarizeExerciseHistory(
      [
        set({ id: 'bench', reps: 8, weightKg: 80 }),
        set({ id: 'dumbbells', reps: 10, weightKg: 20, multiplier: 2 }),
        set({ id: 'warmup', reps: 12, weightKg: 40, isWarmup: true }),
        set({ id: 'typed-warmup', reps: 12, weightKg: 40, setType: 'warmup' }),
        set({ id: 'timed', reps: null, weightKg: null, durationS: 60 }),
        set({ id: 'typed-timed', reps: 20, weightKg: 10, setType: 'timed' }),
        set({ id: 'zero', reps: 0 }),
        set({ id: 'fractional', reps: 2.5 }),
        set({ id: 'nan', reps: Number.NaN }),
      ],
      'Barbell_Bench_Press_-_Medium_Grip',
      options(),
    )

    expect(summary).toEqual({
      totalVolumeKg: 1040,
      bestSetVolumeKg: 640,
      heaviestWeightKg: 80,
      totalReps: 18,
      bestSetReps: 10,
      totalSets: 2,
    })
  })

  it('includes rows exactly at the as-of boundary and excludes future rows', () => {
    expect(summarizeExerciseHistory([
      set({ id: 'past', reps: 4, weightKg: 25, loggedAt: AS_OF - 1 }),
      set({ id: 'boundary', reps: 5, weightKg: 20, loggedAt: AS_OF }),
      set({ id: 'future', reps: 100, weightKg: 100, loggedAt: AS_OF + 1 }),
    ], 'Barbell_Bench_Press_-_Medium_Grip', options())).toEqual({
      totalVolumeKg: 200,
      bestSetVolumeKg: 100,
      heaviestWeightKg: 25,
      totalReps: 9,
      bestSetReps: 5,
      totalSets: 2,
    })
  })

  it('keeps corrupt numeric rows inert instead of returning NaN or Infinity', () => {
    const summary = summarizeExerciseHistory([
      set({ id: 'infinite-weight', weightKg: Number.POSITIVE_INFINITY }),
      set({ id: 'infinite-multiplier', multiplier: Number.POSITIVE_INFINITY }),
      set({ id: 'invalid-time', loggedAt: Number.NaN }),
    ], 'Barbell_Bench_Press_-_Medium_Grip', options(Number.NaN))

    expect(summary).toEqual(EMPTY_METRICS)
    expect(Object.values(summary).every(Number.isFinite)).toBe(true)
  })

  it('returns inert metrics when the selected exercise metadata is missing', () => {
    expect(summarizeExerciseHistory([set()], 'missing-exercise', options()))
      .toEqual(EMPTY_METRICS)
  })

  it('counts each unilateral custom-exercise side as its own atomic row', () => {
    const custom: Exercise = {
      id: 'custom_history_unilateral',
      name: 'Custom unilateral press',
      force: 'push',
      level: 'beginner',
      mechanic: 'compound',
      equipment: 'body only',
      category: 'strength',
      instructions: [],
      images: [],
      muscles: [{ muscleGroupId: 1, role: 'primary', weight: 1 }],
      bodyweightLoadFraction: 0.5,
      laterality: 'unilateral',
      isCustom: true,
      source: 'user',
    }
    upsertCustomExercise(custom)

    try {
      expect(summarizeExerciseHistory([
        set({ id: 'left', reps: 5, weightKg: null, side: 'left' }),
        set({ id: 'right', reps: 5, weightKg: null, side: 'right' }),
      ], custom.id, options(100))).toEqual({
        totalVolumeKg: 500,
        bestSetVolumeKg: 250,
        heaviestWeightKg: 0,
        totalReps: 10,
        bestSetReps: 5,
        totalSets: 2,
      })
    } finally {
      removeCustomExercise(custom.id)
    }
  })

  it('keeps derived metrics in kg until the display boundary converts them', () => {
    const summary = summarizeExerciseHistory(
      [set({ reps: 10, weightKg: 10 })],
      'Barbell_Bench_Press_-_Medium_Grip',
      options(),
    )

    expect(summary.totalVolumeKg).toBe(100)
    expect(kgToDisplay(summary.totalVolumeKg, 'lb')).toBeCloseTo(220.462, 3)
  })

  it('includes the shared bodyweight proxy in volume while keeping external weight at zero', () => {
    expect(summarizeExerciseHistory(
      [set({ reps: 10, weightKg: null })],
      'Pushups',
      options(80),
    )).toEqual({
      totalVolumeKg: 520,
      bestSetVolumeKg: 520,
      heaviestWeightKg: 0,
      totalReps: 10,
      bestSetReps: 10,
      totalSets: 1,
    })
  })
})
