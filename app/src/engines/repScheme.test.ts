import { describe, expect, it } from 'vitest'
import { applyRepScheme, loadAtOrBelow, schemeRepTarget } from './repScheme'
import type { ProgressionRecommendation } from './progression'

const ctx = (scheme: 'static' | 'linear' | 'reverse_linear' | 'undulating', cycleIndex = 0, trainingDayIndex = 0) =>
  ({ scheme, cycleIndex, cycleCount: 4, trainingDayIndex })

describe('schemeRepTarget', () => {
  it('walks linear high-to-low and reverse linear low-to-high across cycles', () => {
    expect([0, 1, 2, 3].map((c) => schemeRepTarget([6, 12], ctx('linear', c)))).toEqual([12, 10, 8, 6])
    expect([0, 1, 2, 3].map((c) => schemeRepTarget([6, 12], ctx('reverse_linear', c)))).toEqual([6, 8, 10, 12])
  })
  it('rotates undulating days high, moderate, low and leaves static alone', () => {
    expect([0, 1, 2, 3].map((d) => schemeRepTarget([6, 12], ctx('undulating', 0, d)))).toEqual([12, 9, 6, 12])
    expect(schemeRepTarget([6, 12], ctx('static'))).toBeNull()
    expect(schemeRepTarget([12, 6], ctx('linear'))).toBeNull()
  })
  it('uses the top of the range when a program has one cycle', () => {
    expect(schemeRepTarget([6, 12], { scheme: 'linear', cycleIndex: 0, cycleCount: 1, trainingDayIndex: 0 })).toBe(12)
  })
})

describe('loadAtOrBelow', () => {
  it('rounds down to inventory or increments and never below the bar', () => {
    expect(loadAtOrBelow(23, { availableWeightsKg: [10, 20, 25] })).toBe(20)
    expect(loadAtOrBelow(5, { availableWeightsKg: [10, 20] })).toBe(10)
    expect(loadAtOrBelow(63.9, { incrementKg: 2.5 })).toBe(62.5)
    expect(loadAtOrBelow(10, { incrementKg: 2.5, barWeightKg: 20 })).toBe(20)
    expect(loadAtOrBelow(1.2, { incrementKg: 2.5 })).toBe(2.5)
  })
})

describe('applyRepScheme', () => {
  const slot = { id: 's1', targetSets: 3, targetReps: 10, targetWeightKg: 60, targetDurationS: null }
  const rec: ProgressionRecommendation = { targetSets: 3, targetReps: 10, targetWeightKg: 60, action: 'hold', reasons: ['base'] }
  it('moves reps to the scheme target and matches load by estimated max, rounded down', () => {
    const out = applyRepScheme([slot], new Map([['s1', rec]]), new Map([['s1', [6, 12] as const]]),
      new Map([['s1', { incrementKg: 2.5 }]]), ctx('linear', 3))
    // 60 kg x 10 -> est 80 kg -> 6 reps = 66.7 kg -> 65 kg.
    expect(out.get('s1')).toMatchObject({ targetReps: 6, targetWeightKg: 65, targetSets: 3 })
    expect(out.get('s1')?.reasons[0]).toBe('base')
    expect(out.get('s1')?.reasons[1]).toMatch(/Linear rep scheme: 6 reps/)
  })
  it('leaves static programs and timed slots unchanged', () => {
    const recs = new Map([['s1', rec]])
    const ranges = new Map([['s1', [6, 12] as const]])
    expect(applyRepScheme([slot], recs, ranges, new Map(), ctx('static')).get('s1')).toBe(rec)
    expect(applyRepScheme([{ ...slot, targetDurationS: 60 }], recs, ranges, new Map(), ctx('linear', 3)).get('s1')).toBe(rec)
  })
  it('uses the saved slot when there is no history, and keeps bodyweight lifts unloaded', () => {
    const out = applyRepScheme([{ ...slot, targetWeightKg: null }], new Map(), new Map([['s1', [6, 12] as const]]),
      new Map(), ctx('reverse_linear', 0))
    expect(out.get('s1')).toMatchObject({ targetReps: 6, targetWeightKg: null, targetSets: 3 })
  })
})
