import { describe, expect, it } from 'vitest'
import { effectiveRepCredit, PARTIAL_REP_LOAD_CREDIT } from './reps'

describe('effectiveRepCredit', () => {
  it('adds the fixed half-rep credit without changing full reps', () => {
    expect(effectiveRepCredit({ isWarmup: false, reps: 10, partialReps: 2 })).toBe(
      10 + 2 * PARTIAL_REP_LOAD_CREDIT,
    )
  })

  it('ignores partials without positive full reps and warm-up rows', () => {
    expect(effectiveRepCredit({ isWarmup: false, reps: null, partialReps: 3 })).toBe(0)
    expect(effectiveRepCredit({ isWarmup: false, reps: 0, partialReps: 3 })).toBe(0)
    expect(effectiveRepCredit({ isWarmup: true, reps: 10, partialReps: 3 })).toBe(0)
  })

  it('does not credit timed rows even if malformed rows also contain reps', () => {
    expect(effectiveRepCredit({ isWarmup: false, reps: 10, partialReps: 3, setType: 'timed', durationS: 30 })).toBe(0)
    expect(effectiveRepCredit({ isWarmup: false, reps: 10, partialReps: 3, durationS: 30 })).toBe(0)
  })

  it('treats missing and non-finite partial counts as no partial credit', () => {
    expect(effectiveRepCredit({ isWarmup: false, reps: 10 })).toBe(10)
    expect(effectiveRepCredit({ isWarmup: false, reps: 10, partialReps: Number.NaN })).toBe(10)
    expect(effectiveRepCredit({ isWarmup: false, reps: 10, partialReps: Number.POSITIVE_INFINITY })).toBe(10)
  })
})
