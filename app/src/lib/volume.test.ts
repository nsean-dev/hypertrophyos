import { afterEach, describe, it, expect } from 'vitest'
import { upsertCustomExercise, removeCustomExercise } from '../db/content'
import { buildCustomExerciseRecord } from './customExercise'
import {
  effectiveLoad,
  effectiveSegmentRepCredit,
  isWorkingSet,
  parentEffectiveLoad,
  segmentLoad,
  segmentsForSet,
  summarizeVolumeMix,
  totalVolumeKg,
  volumeMixForSet,
  workingSetCount,
} from './volume'
import type { ExerciseSet, SetSegment } from '../types'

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

function segment(partial: Partial<SetSegment> = {}): SetSegment {
  return {
    id: 'segment',
    exerciseSetId: 'x',
    segmentIndex: 0,
    reps: 6,
    weightKg: 40,
    partialReps: null,
    rir: null,
    hitFailure: false,
    restSeconds: null,
    loggedAt: 0,
    ...partial,
  }
}

describe('volume', () => {
  afterEach(() => removeCustomExercise('custom_volume_push_up'))

  describe('isWorkingSet', () => {
    it('rejects a warm-up even when it has reps and weight', () => {
      expect(isWorkingSet(set({ isWarmup: true }))).toBe(false)
    })

    it('rejects a timed row even when it has reps and weight', () => {
      expect(isWorkingSet(set({ durationS: 30 }))).toBe(false)
    })

    it('rejects a zero-rep row', () => {
      expect(isWorkingSet(set({ reps: 0 }))).toBe(false)
    })

    it('accepts a null-weight bodyweight row with positive reps', () => {
      expect(isWorkingSet(set({ weightKg: null }))).toBe(true)
    })
  })

  describe('segmentsForSet', () => {
    it('returns only segments belonging to the requested grouped set', () => {
      const parent = set({ id: 'parent', setType: 'drop' })
      const own = segment({ id: 'own', exerciseSetId: parent.id })
      const foreign = segment({ id: 'foreign', exerciseSetId: 'other-set' })

      expect(segmentsForSet(parent, [own, foreign])).toEqual([own])
    })

    it('excludes segments logged after the as-of boundary', () => {
      const parent = set({ id: 'parent', setType: 'myo' })
      const boundary = segment({ id: 'boundary', exerciseSetId: parent.id, loggedAt: 100 })
      const future = segment({ id: 'future', exerciseSetId: parent.id, loggedAt: 101 })

      expect(segmentsForSet(parent, [boundary, future], 100)).toEqual([boundary])
    })
  })

  describe('effectiveSegmentRepCredit', () => {
    it('credits full reps plus half credit for each partial rep', () => {
      expect(effectiveSegmentRepCredit(segment({ reps: 6 }))).toBe(6)
      expect(effectiveSegmentRepCredit(segment({ reps: 6, partialReps: 2 }))).toBe(7)
    })
  })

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

  it('adds valid drop/myo child bouts without changing the logical set count', () => {
    const parent = set({ setType: 'drop', reps: 10, partialReps: 2, weightKg: 50, multiplier: 2 })
    const children = [
      segment({ reps: 6, partialReps: 2, weightKg: 40 }),
      segment({ id: 'segment-2', segmentIndex: 1, reps: 4, weightKg: 30 }),
    ]

    expect(parentEffectiveLoad(parent)).toBe(1_100)
    expect(segmentLoad(children[0], 2)).toBe(560)
    expect(effectiveLoad(parent, children)).toBe(1_900)
    expect(totalVolumeKg([parent], new Map([[parent.id, children]]))).toBe(1_900)
    expect(workingSetCount([parent])).toBe(1)
  })

  it('ignores foreign children and children attached to a non-grouped parent', () => {
    const child = segment({ exerciseSetId: 'some-other-set' })
    expect(effectiveLoad(set({ setType: 'drop' }), [child])).toBe(500)
    expect(effectiveLoad(set({ setType: 'normal' }), [segment()])).toBe(500)
  })

  it('keeps future or malformed child timestamps outside an as-of volume snapshot', () => {
    const parent = set({ setType: 'drop', loggedAt: 100 })
    const children = [
      segment({ id: 'boundary', loggedAt: 100 }),
      segment({ id: 'future', segmentIndex: 1, reps: 4, weightKg: 30, loggedAt: 101 }),
      segment({ id: 'invalid-time', segmentIndex: 2, reps: 100, weightKg: 100, loggedAt: Number.NaN }),
    ]
    const segmentsBySet = new Map([[parent.id, children]])

    expect(effectiveLoad(parent, children, 100)).toBe(740)
    expect(totalVolumeKg([parent], segmentsBySet, 100)).toBe(740)
    expect(volumeMixForSet(
      parent,
      'Barbell_Bench_Press_-_Medium_Grip',
      80,
      children,
      100,
    )).toEqual({ externalLoadKg: 740, bodyweightProxyKg: 0, totalKg: 740 })
    expect(summarizeVolumeMix(
      [parent],
      new Map([['we', 'Barbell_Bench_Press_-_Medium_Grip']]),
      80,
      segmentsBySet,
      100,
    )).toEqual({ externalLoadKg: 740, bodyweightProxyKg: 0, totalKg: 740, workingSets: 1 })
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

  it('adds grouped bodyweight bouts to proxy volume while preserving parent-only reps', () => {
    const parent = set({ id: 'push', setType: 'myo', reps: 10, weightKg: null })
    const children = [
      segment({ exerciseSetId: 'push', reps: 5, partialReps: 2, weightKg: null }),
    ]
    expect(volumeMixForSet(parent, 'Pushups', 80, children)).toEqual({
      externalLoadKg: 0,
      bodyweightProxyKg: 832,
      totalKg: 832,
    })
    expect(summarizeVolumeMix(
      [parent],
      new Map([['we', 'Pushups']]),
      80,
      new Map([[parent.id, children]]),
    )).toEqual({
      externalLoadKg: 0,
      bodyweightProxyKg: 832,
      totalKg: 832,
      workingSets: 1,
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
