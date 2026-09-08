import { describe, expect, it } from 'vitest'
import { DEFAULT_PLAN, DEFAULT_SETTINGS } from './db'
import {
  buildSetSegmentRecord,
  normalizeHypertrophyOSBackup,
  renumberSetSegments,
} from './operations'
import type { ExerciseSet, SetSegment } from '../types'

function parentSet(partial: Partial<ExerciseSet> = {}): ExerciseSet {
  return {
    id: 'set-1',
    workoutExerciseId: 'we-1',
    setIndex: 0,
    reps: 10,
    weightKg: 100,
    durationS: null,
    distanceM: null,
    incline: null,
    resistance: null,
    setType: 'drop',
    side: null,
    isWarmup: false,
    note: null,
    multiplier: 1,
    partialReps: null,
    rir: 1,
    hitFailure: false,
    loggedAt: 5_000,
    ...partial,
  }
}

function segment(partial: Partial<SetSegment> = {}): SetSegment {
  return {
    id: 'segment-1',
    exerciseSetId: 'set-1',
    segmentIndex: 0,
    reps: 6,
    weightKg: 80,
    partialReps: null,
    rir: null,
    hitFailure: false,
    restSeconds: null,
    loggedAt: 5_000,
    ...partial,
  }
}

describe('SetSegment record contract', () => {
  it('builds a sanitized child at the next index and inherits the parent timestamp', () => {
    expect(buildSetSegmentRecord(parentSet({ setType: 'myo' }), 2, 'segment-x', {
      reps: 5.6,
      weightKg: 70,
      partialReps: 1.6,
      rir: 12,
      hitFailure: true,
      restSeconds: 14.6,
    })).toEqual({
      id: 'segment-x',
      exerciseSetId: 'set-1',
      segmentIndex: 2,
      reps: 6,
      weightKg: 70,
      partialReps: 2,
      rir: 10,
      hitFailure: true,
      restSeconds: 15,
      loggedAt: 5_000,
    })
  })

  it('requires positive reps and a non-warm-up, non-timed drop/myo parent', () => {
    expect(() => buildSetSegmentRecord(parentSet(), 0, 'zero', { reps: 0 })).toThrow(
      /positive whole number/i,
    )
    expect(() => buildSetSegmentRecord(parentSet({ setType: 'normal' }), 0, 'plain', { reps: 5 })).toThrow(
      /drop or myo/i,
    )
    expect(() => buildSetSegmentRecord(parentSet({ isWarmup: true }), 0, 'warmup', { reps: 5 })).toThrow(
      /warm-up/i,
    )
    expect(() => buildSetSegmentRecord(parentSet({ durationS: 30 }), 0, 'timed', { reps: 5 })).toThrow(
      /timed/i,
    )
  })

  it('renumbers stable child order without mutating the input rows', () => {
    const rows = [
      segment({ id: 'b', segmentIndex: 3 }),
      segment({ id: 'a', segmentIndex: 0 }),
      segment({ id: 'c', segmentIndex: 3 }),
    ]
    const before = structuredClone(rows)

    expect(renumberSetSegments(rows).map((row) => [row.id, row.segmentIndex])).toEqual([
      ['b', 1],
      ['c', 2],
    ])
    expect(rows).toEqual(before)
  })
})

function backupFixture(options: {
  version?: number
  parent?: Partial<Record<string, unknown>>
  segments?: unknown[]
} = {}) {
  return {
    app: 'HypertrophyOS',
    version: options.version ?? 9,
    exportedAt: 6_000,
    data: {
      settings: structuredClone(DEFAULT_SETTINGS),
      planConfig: structuredClone(DEFAULT_PLAN),
      workouts: [{
        id: 'workout-1',
        name: 'Grouped session',
        status: 'completed',
        source: 'manual',
        startedAt: 1_000,
        completedAt: 5_000,
        programId: null,
        programTemplateId: null,
        programCycleIndex: null,
      }],
      workoutExercises: [{
        id: 'we-1',
        workoutId: 'workout-1',
        exerciseId: 'Barbell_Bench_Press_-_Medium_Grip',
        orderIndex: 0,
        isFocus: false,
      }],
      exerciseSets: [{
        id: 'set-1',
        workoutExerciseId: 'we-1',
        setIndex: 0,
        reps: 10,
        weightKg: 100,
        durationS: null,
        distanceM: null,
        incline: null,
        resistance: null,
        setType: 'drop',
        isWarmup: false,
        note: null,
        multiplier: 1,
        partialReps: null,
        rir: 1,
        hitFailure: false,
        loggedAt: 5_000,
        ...options.parent,
      }],
      exerciseSetSegments: options.segments ?? [
        {
          id: 'segment-1',
          exerciseSetId: 'set-1',
          segmentIndex: 0,
          reps: 8,
          weightKg: 80,
          partialReps: 2,
          rir: 0,
          hitFailure: true,
          restSeconds: 10,
          loggedAt: 5_010,
        },
      ],
      bodyMetrics: [],
    },
  }
}

describe('backup v9 SetSegment contract', () => {
  it('preserves every child effort field and upgrades pre-v9 files to an empty child array', () => {
    const current = normalizeHypertrophyOSBackup(backupFixture())
    expect(current.version).toBe(9)
    expect(current.data.exerciseSetSegments).toEqual([
      segment({
        reps: 8,
        partialReps: 2,
        rir: 0,
        hitFailure: true,
        restSeconds: 10,
        loggedAt: 5_010,
      }),
    ])

    const legacy = backupFixture({ version: 8 })
    legacy.data.exerciseSets[0].setType = 'normal'
    const upgraded = normalizeHypertrophyOSBackup(legacy)
    expect(upgraded.version).toBe(9)
    expect(upgraded.data.exerciseSetSegments).toEqual([])
  })

  it('rejects orphaned or non-grouped child relationships', () => {
    expect(() => normalizeHypertrophyOSBackup(backupFixture({
      segments: [{ ...segment(), exerciseSetId: 'missing' }],
    }))).toThrow(/missing set/i)
    expect(() => normalizeHypertrophyOSBackup(backupFixture({
      parent: { setType: 'normal' },
    }))).toThrow(/non-grouped/i)
  })

  it('rejects duplicate ids and non-contiguous sibling indexes', () => {
    expect(() => normalizeHypertrophyOSBackup(backupFixture({
      segments: [segment(), { ...segment(), segmentIndex: 1 }],
    }))).toThrow(/duplicate exercise set segment/i)
    expect(() => normalizeHypertrophyOSBackup(backupFixture({
      segments: [segment({ id: 'segment-gap', segmentIndex: 1 })],
    }))).toThrow(/non-contiguous segment indexes/i)
  })

  it('rejects grouped parents that conflict with warm-up or timed semantics', () => {
    expect(() => normalizeHypertrophyOSBackup(backupFixture({
      parent: { isWarmup: true },
    }))).toThrow(/both a warm-up and a drop set/i)
    expect(() => normalizeHypertrophyOSBackup(backupFixture({
      parent: { durationS: 30 },
    }))).toThrow(/both timed and a drop set/i)
  })
})
