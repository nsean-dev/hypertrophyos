import { describe, expect, it } from 'vitest'
import { EMPTY_SET_MESSAGE, INVALID_SET_MESSAGE, resolveLoggedRepsAndWeight } from './setDraft'

const target = { targetReps: 8, targetWeightKg: 47.628 }
const typed = (over: Partial<Parameters<typeof resolveLoggedRepsAndWeight>[0]> = {}) => ({
  repsText: '',
  weightText: '',
  reps: null,
  weightKg: null,
  isWarmup: false,
  ...over,
})

describe('resolveLoggedRepsAndWeight', () => {
  it('logs the exact prescription for blank fields, not the rounded display value', () => {
    expect(resolveLoggedRepsAndWeight(typed(), target)).toEqual({ ok: true, reps: 8, weightKg: 47.628 })
  })

  it('keeps whatever was typed, including an explicit zero', () => {
    expect(resolveLoggedRepsAndWeight(typed({ repsText: '6', reps: 6 }), target))
      .toEqual({ ok: true, reps: 6, weightKg: 47.628 })
    expect(resolveLoggedRepsAndWeight(typed({ weightText: '0', weightKg: 0 }), target))
      .toEqual({ ok: true, reps: 8, weightKg: 0 })
  })

  it('never gives a warm-up the working target', () => {
    expect(resolveLoggedRepsAndWeight(typed({ isWarmup: true }), target))
      .toEqual({ ok: false, message: EMPTY_SET_MESSAGE })
    expect(resolveLoggedRepsAndWeight(typed({ isWarmup: true, repsText: '5', reps: 5 }), target))
      .toEqual({ ok: true, reps: 5, weightKg: null })
  })

  it('refuses typed text that is not a non-negative number instead of replacing it', () => {
    expect(resolveLoggedRepsAndWeight(typed({ repsText: '-2' }), target))
      .toEqual({ ok: false, message: INVALID_SET_MESSAGE })
    expect(resolveLoggedRepsAndWeight(typed({ weightText: 'abc' }), target))
      .toEqual({ ok: false, message: INVALID_SET_MESSAGE })
  })

  it('refuses a set that would have neither reps nor weight', () => {
    expect(resolveLoggedRepsAndWeight(typed(), { targetReps: null, targetWeightKg: null }))
      .toEqual({ ok: false, message: EMPTY_SET_MESSAGE })
  })

  it('logs a bodyweight target as reps only', () => {
    expect(resolveLoggedRepsAndWeight(typed(), { targetReps: 12, targetWeightKg: null }))
      .toEqual({ ok: true, reps: 12, weightKg: null })
  })
})
