import { describe, expect, it } from 'vitest'
import type { WarmupSetPrescription } from '../types'
import { remainingWarmupPrescriptions, upcomingWarmups } from './warmupPrescriptions'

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

describe('upcomingWarmups', () => {
  const warm = (reps: number, weightKg: number) => ({ reps, weightKg, isWarmup: true })
  it('ramps 50% then 75% of the target and empties after the ramp or any working set', () => {
    expect(upcomingWarmups(null, 100, [])).toEqual([{ reps: 5, weightKg: 50 }, { reps: 3, weightKg: 75 }])
    expect(upcomingWarmups(null, 100, [warm(5, 50)])).toEqual([{ reps: 3, weightKg: 75 }])
    expect(upcomingWarmups(null, 100, [warm(5, 50), warm(3, 75)])).toEqual([])
    expect(upcomingWarmups(null, 100, [{ reps: 8, weightKg: 100, isWarmup: false }])).toEqual([])
    expect(upcomingWarmups(null, null, [])).toEqual([])
  })
  it('follows an authored plan instead of the default ramp', () => {
    const plan = [{ reps: 10, weightKg: 20 }, { reps: 5, weightKg: 40 }, { reps: 2, weightKg: 60 }]
    expect(upcomingWarmups(plan, 100, [warm(10, 20)])).toEqual(plan.slice(1))
  })
})

describe('upcomingWarmups rounding', () => {
  it('rounds the default ramp to loadable weights without exceeding the working target', () => {
    const toFive = (kg: number) => Math.round(kg / 5) * 5
    expect(upcomingWarmups(null, 57, [], toFive)).toEqual([{ reps: 5, weightKg: 30 }, { reps: 3, weightKg: 45 }])
    expect(upcomingWarmups(null, 10, [], () => 20)).toEqual([{ reps: 5, weightKg: 10 }, { reps: 3, weightKg: 10 }])
  })
})
