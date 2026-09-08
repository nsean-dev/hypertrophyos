import { describe, expect, it } from 'vitest'
import {
  SET_TYPE_VALUES,
  WORKING_SET_TYPE_VALUES,
  canonicalSetType,
  effectiveSetType,
  inferSetType,
  normalizeSetType,
  normalizeWorkingSetType,
  parseSetType,
  parseWorkingSetType,
} from './setType'

describe('set type contracts', () => {
  it('preserves the declared values and parses every supported category', () => {
    expect(SET_TYPE_VALUES).toEqual(['normal', 'warmup', 'backoff', 'timed', 'amrap', 'drop', 'myo'])
    expect(WORKING_SET_TYPE_VALUES).toEqual(['normal', 'backoff', 'amrap'])
    expect(SET_TYPE_VALUES.map((value) => parseSetType(value))).toEqual(SET_TYPE_VALUES)
    expect(WORKING_SET_TYPE_VALUES.map((value) => parseWorkingSetType(value))).toEqual(WORKING_SET_TYPE_VALUES)
    expect(parseWorkingSetType('warmup')).toBeNull()
    expect(parseWorkingSetType('timed')).toBeNull()
    expect(parseWorkingSetType('drop')).toBeNull()
    expect(parseWorkingSetType('myo')).toBeNull()
  })

  it('returns null for absent, empty, unsupported, and non-string parser inputs', () => {
    const invalidInputs: unknown[] = [null, undefined, '', 'dropset', 0, false, {}, []]

    for (const value of invalidInputs) {
      expect(parseSetType(value)).toBeNull()
      expect(parseWorkingSetType(value)).toBeNull()
    }
  })

  it('normalizes absent values but reports exact labeled errors for invalid values', () => {
    expect(normalizeSetType(null)).toBeNull()
    expect(normalizeSetType(undefined)).toBeNull()
    expect(normalizeSetType('')).toBeNull()
    expect(normalizeSetType('amrap')).toBe('amrap')
    expect(() => normalizeSetType('dropset', 'workoutSet.setType')).toThrowError(
      new Error('workoutSet.setType must be one of: normal, warmup, backoff, timed, amrap, drop, myo'),
    )
    expect(() => normalizeSetType(42, 'workoutSet.setType')).toThrowError(
      new Error('workoutSet.setType must be one of: normal, warmup, backoff, timed, amrap, drop, myo'),
    )
  })

  it('normalizes only working-set categories and labels rejected categories', () => {
    expect(normalizeWorkingSetType(null)).toBeNull()
    expect(normalizeWorkingSetType(undefined)).toBeNull()
    expect(normalizeWorkingSetType('')).toBeNull()
    expect(normalizeWorkingSetType('normal')).toBe('normal')
    expect(normalizeWorkingSetType('backoff')).toBe('backoff')
    expect(normalizeWorkingSetType('amrap')).toBe('amrap')
    expect(() => normalizeWorkingSetType('warmup', 'templateExercise.setType')).toThrowError(
      new Error('templateExercise.setType must be one of: normal, backoff, amrap'),
    )
    expect(() => normalizeWorkingSetType('timed', 'templateExercise.setType')).toThrowError(
      new Error('templateExercise.setType must be one of: normal, backoff, amrap'),
    )
    expect(() => normalizeWorkingSetType(false, 'templateExercise.setType')).toThrowError(
      new Error('templateExercise.setType must be one of: normal, backoff, amrap'),
    )
  })

  it('infers warm-up before duration and times only strictly positive legacy durations', () => {
    expect(inferSetType({ isWarmup: true, durationS: Number.MIN_VALUE })).toBe('warmup')
    expect(inferSetType({ isWarmup: true, durationS: 0 })).toBe('warmup')
    expect(inferSetType({ isWarmup: false, durationS: Number.MIN_VALUE })).toBe('timed')
    expect(inferSetType({ isWarmup: false, durationS: 45 })).toBe('timed')
    expect(inferSetType({ isWarmup: false, durationS: null })).toBe('normal')
    expect(inferSetType({ isWarmup: false, durationS: 0 })).toBe('normal')
    expect(inferSetType({ isWarmup: false, durationS: -Number.MIN_VALUE })).toBe('normal')
    expect(inferSetType({ isWarmup: false, durationS: Number.NaN })).toBe('normal')
  })

  it('uses explicit valid types before legacy flags and rejects invalid explicit types', () => {
    expect(effectiveSetType({ setType: 'backoff', isWarmup: true, durationS: 30 })).toBe('backoff')
    expect(effectiveSetType({ setType: 'normal', isWarmup: false, durationS: 30 })).toBe('normal')
    expect(effectiveSetType({ setType: 'timed', isWarmup: true, durationS: 30 })).toBe('timed')
    expect(effectiveSetType({ setType: null, isWarmup: true, durationS: 30 })).toBe('warmup')
    expect(() => effectiveSetType({ setType: 'dropset' as never, isWarmup: false, durationS: 0 })).toThrowError(
      new Error('setType must be one of: normal, warmup, backoff, timed, amrap, drop, myo'),
    )
  })

  it.each([
    [0, 'normal'],
    [-Number.MIN_VALUE, 'normal'],
  ] as const)('keeps a legacy row with duration %s in the normal fallback', (durationS, expected) => {
    const row = { setType: null, isWarmup: false, durationS }

    expect(effectiveSetType(row)).toBe(expected)
    expect(canonicalSetType(row)).toBe(expected)
  })

  it('applies canonical fallback rules without treating malformed warm-up flags as explicit', () => {
    expect(canonicalSetType({ setType: 'amrap', isWarmup: true, durationS: 30 })).toBe('amrap')
    expect(canonicalSetType({ setType: 'timed', isWarmup: true, durationS: 0 })).toBe('timed')
    expect(canonicalSetType({ setType: '', isWarmup: true, durationS: 30 })).toBe('warmup')
    expect(canonicalSetType({ setType: undefined, isWarmup: false, durationS: Number.MIN_VALUE })).toBe('timed')
    expect(canonicalSetType({ setType: null, isWarmup: false, durationS: 0 })).toBe('normal')
    expect(canonicalSetType({ setType: null, isWarmup: false, durationS: -1 })).toBe('normal')
    expect(canonicalSetType({ isWarmup: 1 as unknown as boolean, durationS: 0 })).toBe('normal')
    expect(() => canonicalSetType({ setType: 'unknown' }, 'backup.setType')).toThrowError(
      new Error('backup.setType must be one of: normal, warmup, backoff, timed, amrap, drop, myo'),
    )
  })

  it('does not mutate input rows or exported value arrays', () => {
    const setTypeValuesBefore = [...SET_TYPE_VALUES]
    const workingSetTypeValuesBefore = [...WORKING_SET_TYPE_VALUES]
    const row = { setType: null, isWarmup: false, durationS: 0 }
    const rowBefore = { ...row }

    expect(inferSetType(row)).toBe('normal')
    expect(effectiveSetType(row)).toBe('normal')
    expect(canonicalSetType(row)).toBe('normal')
    expect(row).toEqual(rowBefore)
    expect(SET_TYPE_VALUES).toEqual(setTypeValuesBefore)
    expect(WORKING_SET_TYPE_VALUES).toEqual(workingSetTypeValuesBefore)
  })
})
