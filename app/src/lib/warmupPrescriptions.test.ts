import { describe, expect, it } from 'vitest'
import type { WarmupSetPrescription } from '../types'
import { remainingWarmupPrescriptions } from './warmupPrescriptions'

const RAMP: WarmupSetPrescription = { reps: 5, weightKg: 40 }
const NEXT_RAMP: WarmupSetPrescription = { reps: 3, weightKg: 60 }

describe('remaining warm-up prescriptions', () => {
  it('keeps later ramps available after an earlier ramp is logged', () => {
    expect(remainingWarmupPrescriptions([RAMP, NEXT_RAMP], [
      { reps: RAMP.reps, weightKg: RAMP.weightKg, isWarmup: true },
    ])).toEqual([NEXT_RAMP])
  })

  it('matches repeated identical ramps one logged row at a time', () => {
    const repeated = [RAMP, RAMP, NEXT_RAMP]

    expect(remainingWarmupPrescriptions(repeated, [
      { reps: RAMP.reps, weightKg: RAMP.weightKg, isWarmup: true },
    ])).toEqual([RAMP, NEXT_RAMP])
  })

  it('does not consume a ramp for working rows or nonmatching warm-ups', () => {
    expect(remainingWarmupPrescriptions([RAMP, NEXT_RAMP], [
      { reps: 5, weightKg: 40, isWarmup: false },
      { reps: 4, weightKg: 35, isWarmup: true },
    ])).toEqual([RAMP, NEXT_RAMP])
  })
})
