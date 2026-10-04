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

/*
 * A deload is an instruction to back off, so the safe direction for a malformed cycle position is
 * to deload rather than to keep pushing. `safeCycleCount` and `safeCycleIndex` clamp every input
 * before the boundary is decided, and none of that clamping was pinned - it is the difference
 * between a corrupt cycle index producing a rest week and producing another heavy one.
 */
describe('program deload: cycle position is clamped before the boundary is decided', () => {
  it.each([
    ['an index past the end counts as the last cycle', 'last_cycle', 99, 3, true],
    ['an index past the end is not the first cycle', 'first_cycle', 99, 3, false],
    ['a negative index counts as the first cycle', 'first_cycle', -5, 3, true],
    ['a negative index is not the last cycle', 'last_cycle', -5, 3, false],
    ['a fractional index rounds to its nearest cycle', 'last_cycle', 1.6, 3, true],
    ['a NaN index falls back to the first cycle', 'first_cycle', Number.NaN, 3, true],
  ] as const)('%s', (_label, mode, index, count, expected) => {
    expect(isProgramDeloadCycle(mode, index, count)).toBe(expected)
  })

  it.each([
    ['a NaN cycle count', Number.NaN],
    ['a zero cycle count', 0],
    ['a negative cycle count', -4],
  ] as const)('treats %s as a single-cycle program', (_label, count) => {
    // A one-cycle program is simultaneously its own first and last cycle, so both modes deload.
    expect(isProgramDeloadCycle('first_cycle', 0, count)).toBe(true)
    expect(isProgramDeloadCycle('last_cycle', 0, count)).toBe(true)
  })

  it('never deloads under the none mode, whatever the cycle position', () => {
    for (const [index, count] of [[0, 1], [0, 4], [3, 4], [99, 3], [-5, 3], [Number.NaN, Number.NaN]] as const) {
      expect(isProgramDeloadCycle('none', index, count), `index ${index} of ${count}`).toBe(false)
    }
  })

  it('applies the deload for a clamped out-of-range index, not just a well-formed one', () => {
    // The clamp is not cosmetic: it decides whether these slots actually get backed off.
    const deloaded = applyProgramDeload(
      [strengthSlot],
      new Map([[strengthSlot.id, recommendation]]),
      new Map(),
      { mode: 'last_cycle', cycleIndex: 99, cycleCount: 3 },
    )
    const adjusted = deloaded.get(strengthSlot.id)
    expect(adjusted?.reasons[0]).toContain('Scheduled last program cycle deload.')
    expect(adjusted?.targetSets).toBeLessThan(recommendation.targetSets)
  })
})
