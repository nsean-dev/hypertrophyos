import { describe, expect, it } from 'vitest'
import {
  applyProgramDeload,
  isProgramDeloadCycle,
} from './programDeload'
import type { ProgressionRecommendation } from './progression'

const recommendation: ProgressionRecommendation = {
  targetSets: 3,
  targetReps: 10,
  targetWeightKg: 100,
  action: 'add_reps',
  reasons: ['The normal recommendation adds reps.'],
}

const strengthSlot = {
  id: 'slot-strength',
  targetSets: 3,
  targetReps: 10,
  targetWeightKg: 100,
  targetDurationS: null,
}

describe('program deload', () => {
  it('identifies only the configured boundary cycle', () => {
    expect(isProgramDeloadCycle('none', 0, 4)).toBe(false)
    expect(isProgramDeloadCycle('first_cycle', 0, 4)).toBe(true)
    expect(isProgramDeloadCycle('first_cycle', 1, 4)).toBe(false)
    expect(isProgramDeloadCycle('last_cycle', 2, 4)).toBe(false)
    expect(isProgramDeloadCycle('last_cycle', 3, 4)).toBe(true)
    expect(isProgramDeloadCycle('first_cycle', 0, 1)).toBe(true)
    expect(isProgramDeloadCycle('last_cycle', 0, 1)).toBe(true)
  })

  it('reduces sets and load after normal progression using equipment rounding', () => {
    const result = applyProgramDeload(
      [strengthSlot],
      new Map([[strengthSlot.id, recommendation]]),
      new Map([[strengthSlot.id, { availableWeightsKg: [80, 90, 100] }]]),
      { mode: 'first_cycle', cycleIndex: 0, cycleCount: 4 },
    )

    expect(result.get(strengthSlot.id)).toMatchObject({
      targetSets: 2,
      targetReps: 10,
      targetWeightKg: 90,
      action: 'deload',
    })
    expect(result.get(strengthSlot.id)?.reasons.join(' ')).toMatch(/scheduled first program cycle deload/i)
    expect(result.get(strengthSlot.id)?.reasons.join(' ')).toMatch(/rounded down/i)
  })

  it('uses the saved prescription when history is absent and skips timed or rep-less slots', () => {
    const timedSlot = {
      id: 'slot-timed',
      targetSets: 1,
      targetReps: null,
      targetWeightKg: null,
      targetDurationS: 300,
    }
    const repLessSlot = {
      id: 'slot-repless',
      targetSets: 3,
      targetReps: null,
      targetWeightKg: null,
      targetDurationS: null,
    }
    const result = applyProgramDeload(
      [strengthSlot, timedSlot, repLessSlot],
      new Map(),
      new Map(),
      { mode: 'last_cycle', cycleIndex: 3, cycleCount: 4 },
    )

    expect(result.get(strengthSlot.id)).toMatchObject({
      targetSets: 2,
      targetReps: 10,
      targetWeightKg: 90,
      action: 'deload',
    })
    expect(result.get(strengthSlot.id)?.reasons.join(' ')).toMatch(/saved target was used/i)
    expect(result.has(timedSlot.id)).toBe(false)
    expect(result.has(repLessSlot.id)).toBe(false)
  })

  it('keeps the load when the equipment inventory has no lighter option', () => {
    const result = applyProgramDeload(
      [strengthSlot],
      new Map([[strengthSlot.id, recommendation]]),
      new Map([[strengthSlot.id, { availableWeightsKg: [100] }]]),
      { mode: 'last_cycle', cycleIndex: 3, cycleCount: 4 },
    )

    expect(result.get(strengthSlot.id)).toMatchObject({
      targetSets: 2,
      targetWeightKg: 100,
      action: 'deload',
    })
    expect(result.get(strengthSlot.id)?.reasons.join(' ')).toMatch(/no lighter configured load/i)
  })

  it('returns an independent recommendation map when the current cycle is not a deload', () => {
    const recommendations = new Map([[strengthSlot.id, recommendation]])
    const result = applyProgramDeload(
      [strengthSlot],
      recommendations,
      new Map(),
      { mode: 'first_cycle', cycleIndex: 1, cycleCount: 4 },
    )

    expect(result).toEqual(recommendations)
    expect(result).not.toBe(recommendations)
  })
})
