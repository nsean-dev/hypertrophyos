import { afterEach, describe, it, expect } from 'vitest'
import { upsertCustomExercise, removeCustomExercise } from '../db/content'
import { buildCustomExerciseRecord } from './customExercise'
import {
  effectiveLoad,
  summarizeVolumeMix,
  totalVolumeKg,
  volumeMixForSet,
  workingSetCount,
} from './volume'
import type { ExerciseSet } from '../types'

function set(partial: Partial<ExerciseSet>): ExerciseSet {
  return {
    id: 'x',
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
    loggedAt: 0,
    ...partial,
  }
}

describe('volume', () => {
  afterEach(() => removeCustomExercise('custom_volume_push_up'))

  it('computes effective load as full reps x weight x multiplier when no partials are present', () => {
    expect(effectiveLoad(set({ reps: 8, weightKg: 80, multiplier: 1 }))).toBe(640)
    // dumbbells: multiplier 2
    expect(effectiveLoad(set({ reps: 10, weightKg: 20, multiplier: 2 }))).toBe(400)
  })

  it('credits partial reps at half weight for load-based volume', () => {
    expect(effectiveLoad(set({ reps: 10, partialReps: 2, weightKg: 50 }))).toBe(550)
  })

  it('excludes warm-up sets from load', () => {
    expect(effectiveLoad(set({ isWarmup: true }))).toBe(0)
  })

  it('treats sets without reps/weight as zero load', () => {
    expect(effectiveLoad(set({ reps: null }))).toBe(0)
    expect(effectiveLoad(set({ weightKg: null }))).toBe(0)
  })

  it('sums working-set volume and counts working sets', () => {
    const sets = [
      set({ reps: 8, weightKg: 80 }), // 640
      set({ reps: 8, weightKg: 80, isWarmup: true }), // excluded
      set({ reps: 5, weightKg: 100 }), // 500
    ]
    expect(totalVolumeKg(sets)).toBe(1140)
    expect(workingSetCount(sets)).toBe(2)
  })

  it('separates external load from the bodyweight proxy', () => {
    expect(volumeMixForSet(set({ reps: 10, weightKg: null }), 'Pushups', 80)).toEqual({
      externalLoadKg: 0,
      bodyweightProxyKg: 520,
      totalKg: 520,
    })
    expect(volumeMixForSet(set({ reps: 10, weightKg: 10, multiplier: 2 }), 'Pushups', 80)).toEqual({
      externalLoadKg: 200,
      bodyweightProxyKg: 520,
      totalKg: 720,
    })
    expect(volumeMixForSet(set({ reps: 8, weightKg: 80 }), 'Barbell_Bench_Press_-_Medium_Grip', 80)).toEqual({
      externalLoadKg: 640,
      bodyweightProxyKg: 0,
      totalKg: 640,
    })
    expect(volumeMixForSet(set({ reps: 10, partialReps: 2, weightKg: 10 }), 'Pushups', 80)).toEqual({
      externalLoadKg: 110,
      bodyweightProxyKg: 572,
      totalKg: 682,
    })
  })

  it('uses the custom bodyweight contribution in the derived volume split', () => {
    upsertCustomExercise(buildCustomExerciseRecord({
      name: 'Volume Push-Up',
      level: 'beginner',
      mechanic: 'compound',
      equipment: 'body only',
      bodyweightLoadFraction: 0.8,
      primaryMuscleGroupId: 1,
    }, 'custom_volume_push_up'))

    expect(volumeMixForSet(set({ reps: 10, weightKg: null }), 'custom_volume_push_up', 80)).toEqual({
      externalLoadKg: 0,
      bodyweightProxyKg: 640,
      totalKg: 640,
    })
  })

  it('summarizes the scoped mix and excludes warm-ups and timed rows', () => {
    const sets = [
      set({ id: 'pushup', workoutExerciseId: 'bw', reps: 10, weightKg: null }),
      set({ id: 'bench', workoutExerciseId: 'loaded', reps: 8, weightKg: 80 }),
      set({ id: 'warmup', workoutExerciseId: 'loaded', isWarmup: true }),
      set({ id: 'timed', workoutExerciseId: 'bw', reps: null, weightKg: null, durationS: 60 }),
    ]
    expect(summarizeVolumeMix(
      sets,
      new Map([
        ['bw', 'Pushups'],
        ['loaded', 'Barbell_Bench_Press_-_Medium_Grip'],
      ]),
      80,
    )).toEqual({
      externalLoadKg: 640,
      bodyweightProxyKg: 520,
      totalKg: 1160,
      workingSets: 2,
    })
  })

  it('excludes malformed rep rows and unresolved exercise links without producing non-finite totals', () => {
    const sets = [
      set({ id: 'valid', workoutExerciseId: 'loaded', reps: 8, weightKg: 80 }),
      set({ id: 'timed-with-reps', workoutExerciseId: 'loaded', setType: 'timed', durationS: 60 }),
      set({ id: 'duration-with-reps', workoutExerciseId: 'loaded', durationS: 60 }),
      set({ id: 'infinite-weight', workoutExerciseId: 'loaded', weightKg: Number.POSITIVE_INFINITY }),
      set({ id: 'infinite-multiplier', workoutExerciseId: 'loaded', multiplier: Number.POSITIVE_INFINITY }),
      set({ id: 'unresolved', workoutExerciseId: 'missing' }),
      set({ id: 'unknown-exercise', workoutExerciseId: 'unknown' }),
    ]

    const summary = summarizeVolumeMix(
      sets,
      new Map([
        ['loaded', 'Barbell_Bench_Press_-_Medium_Grip'],
        ['unknown', 'not-a-real-exercise'],
      ]),
      80,
    )

    expect(summary).toEqual({
      externalLoadKg: 640,
      bodyweightProxyKg: 0,
      totalKg: 640,
      workingSets: 1,
    })
    expect(Object.values(summary).every(Number.isFinite)).toBe(true)
    expect(volumeMixForSet(set({ reps: 10, weightKg: null }), 'Pushups', Number.NaN)).toEqual({
      externalLoadKg: 0,
      bodyweightProxyKg: 0,
      totalKg: 0,
    })
  })
})
