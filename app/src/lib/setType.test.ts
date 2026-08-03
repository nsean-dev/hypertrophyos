import { describe, expect, it } from 'vitest'
import {
  canonicalSetType,
  effectiveSetType,
  inferSetType,
  normalizeSetType,
  normalizeWorkingSetType,
} from './setType'

describe('set type contracts', () => {
  it('infers safe categories for legacy rows', () => {
    expect(inferSetType({ isWarmup: true, durationS: 0 })).toBe('warmup')
    expect(inferSetType({ isWarmup: false, durationS: 45 })).toBe('timed')
    expect(inferSetType({ isWarmup: false, durationS: 0 })).toBe('normal')
    expect(effectiveSetType({ setType: null, isWarmup: false, durationS: null })).toBe('normal')
  })

  it('prefers an explicit category and rejects unsupported values', () => {
    expect(canonicalSetType({ setType: 'backoff', isWarmup: true, durationS: null })).toBe('backoff')
    expect(normalizeSetType(null)).toBeNull()
    expect(() => normalizeSetType('dropset')).toThrow(/one of: normal, warmup, backoff, timed, amrap/)
  })

  it('keeps planned defaults limited to atomic working-set categories', () => {
    expect(normalizeWorkingSetType('backoff')).toBe('backoff')
    expect(normalizeWorkingSetType('')).toBeNull()
    expect(() => normalizeWorkingSetType('warmup')).toThrow(/normal, backoff, amrap/)
    expect(() => normalizeWorkingSetType('timed')).toThrow(/normal, backoff, amrap/)
  })
})
