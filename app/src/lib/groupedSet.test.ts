import { describe, expect, it } from 'vitest'
import {
  copyBoutDrafts,
  isGroupedSetType,
  newBoutDraft,
  normalizePlannedSetType,
  parseBoutDraft,
  parsePlannedSetType,
  validateGroupedBout,
} from './groupedSet'
import type { SetSegment } from '../types'

describe('planned set type', () => {
  it('accepts every loggable type, including drop and myo, for a slot default', () => {
    expect(['normal', 'backoff', 'amrap', 'drop', 'myo'].map(parsePlannedSetType)).toEqual([
      'normal', 'backoff', 'amrap', 'drop', 'myo',
    ])
    expect(parsePlannedSetType('warmup')).toBeNull()
    expect(parsePlannedSetType('timed')).toBeNull()
    expect(parsePlannedSetType('cluster')).toBeNull()
    expect(parsePlannedSetType(42)).toBeNull()
  })

  it('normalizes blank/absent to null and rejects an unsupported value with a labeled message', () => {
    expect(normalizePlannedSetType(null)).toBeNull()
    expect(normalizePlannedSetType(undefined)).toBeNull()
    expect(normalizePlannedSetType('')).toBeNull()
    expect(normalizePlannedSetType('drop')).toBe('drop')
    expect(normalizePlannedSetType('myo')).toBe('myo')
    expect(() => normalizePlannedSetType('warmup', 'templateExercise.setType')).toThrowError(
      new Error('templateExercise.setType must be one of: normal, backoff, amrap, drop, myo'),
    )
  })
})

describe('grouped set entry', () => {
  it('uses editable type-specific defaults, keeping explicit zero load', () => {
    expect(newBoutDraft('myo', '0')).toMatchObject({ weight: '0', reps: '', restSeconds: '15' })
    expect(newBoutDraft('drop').restSeconds).toBe('')
    expect(['drop', 'myo', 'amrap', null, 'warmup'].map(isGroupedSetType)).toEqual([true, true, false, false, false])
  })

  it('converts lbs at the boundary and keeps blank optionals distinct from zero', () => {
    const draft = { ...newBoutDraft('myo', '22.0462262185'), reps: '5', partialReps: '0', rir: '0', hitFailure: true }
    const before = { ...draft }
    expect(parseBoutDraft(draft, 'lb', 'Bout 1')).toMatchObject({ reps: 5, weightKg: expect.closeTo(10, 6), partialReps: 0, rir: 0, hitFailure: true, restSeconds: 15 })
    expect(parseBoutDraft({ ...newBoutDraft('drop'), reps: '4' }, 'kg', 'Bout')).toMatchObject({ weightKg: null, rir: null, partialReps: null, restSeconds: null })
    expect(draft).toEqual(before)
  })

  it.each([
    ['reps', ''], ['reps', '0'], ['reps', '3.5'], ['reps', '-1'],
    ['partialReps', '1.2'], ['weight', '-3'], ['weight', 'Infinity'],
    ['rir', '11'], ['restSeconds', '2.2'], ['restSeconds', 'oops'],
  ])('rejects malformed %s=%s without discarding the draft', (field, value) => {
    const draft = { ...newBoutDraft('drop'), reps: '4', [field]: value }
    const before = { ...draft }
    expect(() => parseBoutDraft(draft, 'kg', 'Bout 2')).toThrow(/Bout 2/)
    expect(draft).toEqual(before)
  })

  it('validates direct numeric callers before sanitizers round or clear malformed values', () => {
    for (const patch of [{ reps: 0.9 }, { weightKg: NaN }, { rir: 12 }, { partialReps: -1 }, { restSeconds: 1.5 }]) {
      expect(() => validateGroupedBout({ reps: 4, ...patch }, 'Parent')).toThrow(/Parent/)
    }
    expect(() => validateGroupedBout({ reps: 4, weightKg: 100, rir: 0, restSeconds: 0 }, 'Bout')).not.toThrow()
  })

  it('copies an ordered, independent shape without changing source rows', () => {
    const base: SetSegment = { id: 'first', exerciseSetId: 's1', segmentIndex: 0, reps: 5, weightKg: 10, partialReps: 0, rir: 2, hitFailure: false, restSeconds: null, loggedAt: 1000 }
    const rows = [{ ...base, id: 'second', segmentIndex: 1, reps: 3, restSeconds: 15 }, base]
    const before = structuredClone(rows)
    const drafts = copyBoutDrafts(rows, 'lb')
    expect(drafts.map((draft) => [draft.reps, draft.restSeconds])).toEqual([['5', ''], ['3', '15']])
    expect(drafts[0].weight).toBe('22.05')
    drafts[0].reps = '9'
    expect(rows).toEqual(before)
  })
})
