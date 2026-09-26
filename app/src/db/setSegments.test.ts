// @vitest-environment node

import 'fake-indexeddb/auto'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { db, DEFAULT_PLAN, DEFAULT_SETTINGS } from './db'
import {
  addSetSegment,
  buildSetSegmentRecord,
  deleteSetSegment,
  listSetSegments,
  normalizeHypertrophyOSBackup,
  renumberSetSegments,
  restoreHypertrophyOSBackup,
  updateSet,
  updateSetSegment,
} from './operations'
import type { ExerciseSet, SetSegment } from '../types'
import type { SetSegmentPatch } from './operations'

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
  it('builds a validated child at the next index and inherits the parent timestamp', () => {
    expect(buildSetSegmentRecord(parentSet({ setType: 'myo' }), 2, 'segment-x', {
      reps: 5,
      weightKg: 70,
      partialReps: 1,
      rir: 10,
      hitFailure: true,
      restSeconds: 14,
    })).toEqual({
      id: 'segment-x',
      exerciseSetId: 'set-1',
      segmentIndex: 2,
      reps: 5,
      weightKg: 70,
      partialReps: 1,
      rir: 10,
      hitFailure: true,
      restSeconds: 14,
      loggedAt: 5_000,
    })
  })

  it.each([
    ['fractional reps', { reps: 5.6 }],
    ['negative load', { reps: 5, weightKg: -1 }],
    ['fractional partial reps', { reps: 5, partialReps: 1.5 }],
    ['out-of-range RIR', { reps: 5, rir: 11 }],
    ['fractional rest', { reps: 5, restSeconds: 1.5 }],
    ['non-boolean failure flag', { reps: 5, hitFailure: 'yes' as unknown as boolean }],
  ])('rejects malformed child input: %s', (_label, input) => {
    expect(() => buildSetSegmentRecord(parentSet(), 0, 'invalid', input)).toThrow(/follow-on bout/i)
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

const updateCases: Array<{
  label: string
  patch: SetSegmentPatch
  expected: Partial<SetSegment>
}> = [
  { label: 'reps', patch: { reps: 8 }, expected: { reps: 8 } },
  { label: 'weightKg', patch: { weightKg: 0 }, expected: { weightKg: 0 } },
  { label: 'partialReps', patch: { partialReps: 0 }, expected: { partialReps: 0 } },
  { label: 'rir', patch: { rir: 0 }, expected: { rir: 0 } },
  { label: 'hitFailure', patch: { hitFailure: false }, expected: { hitFailure: false } },
  { label: 'restSeconds', patch: { restSeconds: 0 }, expected: { restSeconds: 0 } },
  { label: 'loggedAt', patch: { loggedAt: 6_000 }, expected: { loggedAt: 6_000 } },
]

const invalidSegmentPatches: Array<{ label: string; patch: SetSegmentPatch }> = [
  { label: 'fractional reps', patch: { reps: 7.6 } },
  { label: 'negative load', patch: { weightKg: -4 } },
  { label: 'fractional partial reps', patch: { partialReps: 1.5 } },
  { label: 'out-of-range RIR', patch: { rir: 11 } },
  { label: 'fractional rest', patch: { restSeconds: 1.5 } },
  { label: 'invalid failure flag', patch: { hitFailure: 'yes' as unknown as boolean } },
]

const invalidGroupedParentPatches: Array<{ label: string; patch: SetSegmentPatch }> = [
  { label: 'fractional reps', patch: { reps: 7.6 } },
  { label: 'negative load', patch: { weightKg: -4 } },
  { label: 'fractional partial reps', patch: { partialReps: 1.5 } },
  { label: 'out-of-range RIR', patch: { rir: 11 } },
  { label: 'invalid failure flag', patch: { hitFailure: 'yes' as unknown as boolean } },
]

describe('live SetSegment mutations', () => {
  beforeEach(async () => {
    await db.delete()
    await db.open()
  })

  afterEach(async () => {
    vi.restoreAllMocks()
    await db.delete()
  })

  it.each(updateCases)('updates only the $label field and stores the valid value', async ({
    patch,
    expected,
  }) => {
    const parent = parentSet()
    const child = segment({
      reps: 4,
      weightKg: 40,
      partialReps: 1,
      rir: 2,
      hitFailure: true,
      restSeconds: 30,
      loggedAt: 5_000,
    })
    await db.exerciseSets.put(parent)
    await db.exerciseSetSegments.put(child)

    await updateSetSegment(child.id, patch)

    expect(await db.exerciseSetSegments.get(child.id)).toEqual({ ...child, ...expected })
    expect(await db.exerciseSets.get(parent.id)).toEqual(parent)
  })

  it.each(invalidSegmentPatches)('rejects $label edits without changing the stored child', async ({ patch }) => {
    const parent = parentSet()
    const child = segment()
    await db.exerciseSets.put(parent)
    await db.exerciseSetSegments.put(child)

    await expect(updateSetSegment(child.id, patch)).rejects.toThrow()

    expect(await db.exerciseSetSegments.get(child.id)).toEqual(child)
    expect(await db.exerciseSets.get(parent.id)).toEqual(parent)
  })

  it.each(invalidSegmentPatches)('rejects adding a child with $label before writing any row', async ({ patch }) => {
    const parent = parentSet()
    await db.exerciseSets.put(parent)

    await expect(addSetSegment(parent.id, { reps: 5, ...patch })).rejects.toThrow()

    expect(await db.exerciseSetSegments.toArray()).toEqual([])
    expect(await db.exerciseSets.get(parent.id)).toEqual(parent)
  })

  it.each(invalidGroupedParentPatches)('rejects $label grouped-parent edits without changing source rows', async ({ patch }) => {
    const parent = parentSet({ setType: 'myo' })
    const child = segment()
    await db.exerciseSets.put(parent)
    await db.exerciseSetSegments.put(child)

    await expect(updateSet(parent.id, patch)).rejects.toThrow()

    expect(await db.exerciseSets.get(parent.id)).toEqual(parent)
    expect(await db.exerciseSetSegments.get(child.id)).toEqual(child)
  })

  it('keeps ordinary-set field normalization unchanged', async () => {
    const parent = parentSet({ setType: 'normal' })
    await db.exerciseSets.put(parent)

    await updateSet(parent.id, { reps: 7.6 })

    expect(await db.exerciseSets.get(parent.id)).toMatchObject({ reps: 8 })
  })

  it('keeps edited set timestamps positive using the shared fallback', async () => {
    const parent = parentSet({ setType: 'normal' })
    await db.exerciseSets.put(parent)
    vi.spyOn(Date, 'now').mockReturnValue(9_999)

    await updateSet(parent.id, { loggedAt: Number.NaN })

    expect(await db.exerciseSets.get(parent.id)).toMatchObject({ loggedAt: 9_999 })
  })

  it('treats undefined patch values as omitted and null as an explicit clear', async () => {
    const parent = parentSet({ setType: 'myo', weightKg: 90, partialReps: 2, rir: 3 })
    const child = segment({
      weightKg: 80,
      partialReps: 1,
      rir: 2,
      restSeconds: 15,
      loggedAt: 6_000,
    })
    await db.exerciseSets.put(parent)
    await db.exerciseSetSegments.put(child)

    await updateSet(parent.id, {
      weightKg: undefined,
      partialReps: undefined,
      rir: undefined,
      hitFailure: undefined,
    })
    await updateSetSegment(child.id, {
      weightKg: undefined,
      partialReps: undefined,
      rir: undefined,
      restSeconds: undefined,
      hitFailure: undefined,
      loggedAt: undefined,
    })

    expect(await db.exerciseSets.get(parent.id)).toEqual(parent)
    expect(await db.exerciseSetSegments.get(child.id)).toEqual(child)

    await updateSet(parent.id, { weightKg: null, partialReps: null, rir: null })
    await updateSetSegment(child.id, {
      weightKg: null,
      partialReps: null,
      rir: null,
      restSeconds: null,
    })

    expect(await db.exerciseSets.get(parent.id)).toMatchObject({
      weightKg: null,
      partialReps: null,
      rir: null,
    })
    expect(await db.exerciseSetSegments.get(child.id)).toMatchObject({
      weightKg: null,
      partialReps: null,
      rir: null,
      restSeconds: null,
      loggedAt: child.loggedAt,
    })
  })

  it('rejects a missing segment id without modifying an existing row or its parent', async () => {
    const parent = parentSet()
    const child = segment()
    await db.exerciseSets.put(parent)
    await db.exerciseSetSegments.put(child)

    await expect(updateSetSegment('missing-segment', { reps: 12 })).rejects.toThrow(
      /set segment not found/i,
    )

    expect(await db.exerciseSetSegments.get(child.id)).toEqual(child)
    expect(await db.exerciseSets.get(parent.id)).toEqual(parent)
  })

  it('rejects a segment whose parent set is missing without modifying the orphan row', async () => {
    const orphan = segment({ exerciseSetId: 'missing-parent' })
    await db.exerciseSetSegments.put(orphan)

    await expect(updateSetSegment(orphan.id, { weightKg: 25 })).rejects.toThrow(
      /missing parent set/i,
    )

    expect(await db.exerciseSetSegments.get(orphan.id)).toEqual(orphan)
    expect(await db.exerciseSets.toArray()).toEqual([])
  })

  it('deletes absent children as a no-op and only writes when sibling indexes change', async () => {
    const parent = parentSet()
    const first = segment({ id: 'segment-a', segmentIndex: 0 })
    const second = segment({ id: 'segment-b', segmentIndex: 1 })
    const third = segment({ id: 'segment-c', segmentIndex: 2 })
    await db.exerciseSets.put(parent)
    await db.exerciseSetSegments.bulkPut([first, second, third])
    const bulkPut = vi.spyOn(db.exerciseSetSegments, 'bulkPut')

    await deleteSetSegment('missing-segment')
    expect(await listSetSegments(parent.id)).toEqual([first, second, third])
    expect(bulkPut).not.toHaveBeenCalled()
    expect(await db.exerciseSets.get(parent.id)).toEqual(parent)

    await deleteSetSegment(second.id)
    expect(await listSetSegments(parent.id)).toEqual([first, { ...third, segmentIndex: 1 }])
    expect(bulkPut).toHaveBeenCalledTimes(1)
    expect(await db.exerciseSets.get(parent.id)).toEqual(parent)

    bulkPut.mockClear()
    await deleteSetSegment(third.id)
    expect(await listSetSegments(parent.id)).toEqual([first])
    expect(bulkPut).not.toHaveBeenCalled()
    expect(await db.exerciseSets.get(parent.id)).toEqual(parent)

    await deleteSetSegment(third.id)
    expect(await listSetSegments(parent.id)).toEqual([first])
    expect(bulkPut).not.toHaveBeenCalled()
    expect(await db.exerciseSets.get(parent.id)).toEqual(parent)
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
      progressPhotos: [],
      gymProfiles: [],
      gymEquipment: [],
      programs: [],
      workoutTemplates: [],
      templateExercises: [],
      programCycleOverrides: [],
      exerciseFeedback: [],
      customExercises: [],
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

  it.each([
    ['fractional reps', { reps: 6.5 }],
    ['negative load', { weightKg: -0.5 }],
    ['fractional partial reps', { partialReps: 2.5 }],
    ['out-of-range RIR', { rir: 11 }],
    ['fractional rest', { restSeconds: 2.5 }],
    ['non-boolean failure flag', { hitFailure: 'true' }],
  ])('rejects a v9 child with %s instead of silently coercing it', (_label, invalidField) => {
    expect(() => normalizeHypertrophyOSBackup(backupFixture({
      segments: [{ ...segment(), ...invalidField }],
    }))).toThrow()
  })
})

describe('SetSegment restore atomicity', () => {
  beforeEach(async () => {
    await db.delete()
    await db.open()
  })

  afterEach(async () => {
    vi.restoreAllMocks()
    await db.delete()
  })

  it('preserves every local table when a child in the backup violates its numeric contract', async () => {
    await restoreHypertrophyOSBackup(JSON.stringify(backupFixture()))
    const before = await Promise.all(db.tables.map((table) => table.toArray()))
    const invalid = backupFixture({ segments: [{ ...segment(), reps: 6.5 }] })

    await expect(restoreHypertrophyOSBackup(JSON.stringify(invalid))).rejects.toThrow(/whole number/i)

    const after = await Promise.all(db.tables.map((table) => table.toArray()))
    expect(after).toEqual(before)
  })
})
