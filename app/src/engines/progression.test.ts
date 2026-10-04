import { describe, expect, it } from 'vitest'
import {
  PROGRESSION_CONFIG,
  applyScheduledDeloadRecommendation,
  recommendProgression,
  selectProgressionBase,
  type LoadingConstraints,
  type ProgressionPrescription,
  type ProgressionSetPerformance,
} from './progression'

const BASE: ProgressionPrescription = {
  sets: 3,
  reps: 8,
  weightKg: 100,
  repRange: [8, 12],
}

function sets(reps: number[], over: Partial<ProgressionSetPerformance> = {}): ProgressionSetPerformance[] {
  return reps.map((rep) => ({ reps: rep, weightKg: 100, ...over }))
}

describe('progression', () => {
  it('adds reps in reps-first mode when all working sets hit the current target', () => {
    const rec = recommendProgression({
      prescription: BASE,
      performance: sets([8, 9, 8]),
    })

    expect(rec.action).toBe('add_reps')
    expect(rec.targetReps).toBe(9)
    expect(rec.targetWeightKg).toBe(100)
  })

  it('increases load and resets reps when all sets reach the top of the range', () => {
    const rec = recommendProgression({
      prescription: { ...BASE, reps: 12 },
      performance: sets([12, 12, 13]),
    })

    expect(rec.action).toBe('increase_weight')
    expect(rec.targetReps).toBe(8)
    expect(rec.targetWeightKg).toBe(102.5)
  })

  it('holds when all reps were earned at a lighter load than the prescription', () => {
    const rec = recommendProgression({
      prescription: { ...BASE, reps: 12 },
      performance: sets([12, 12, 12]).map((set) => ({ ...set, weightKg: 80 })),
    })

    expect(rec).toMatchObject({ action: 'hold', targetReps: 12, targetWeightKg: 100 })
    expect(rec.reasons.join(' ')).toMatch(/logged at a different load/i)
  })

  it('tolerates display rounding when the logged load is within the configured kg tolerance', () => {
    const rec = recommendProgression({
      prescription: BASE,
      performance: sets([8, 8, 8]).map((set) => ({ ...set, weightKg: 100.04 })),
    })

    expect(rec.action).toBe('add_reps')
  })

  it('holds when a positive target has explicitly unloaded working sets', () => {
    const rec = recommendProgression({
      prescription: BASE,
      performance: sets([8, 8, 8]).map((set) => ({ ...set, weightKg: null })),
    })

    expect(rec).toMatchObject({ action: 'hold', targetReps: 8, targetWeightKg: 100 })
    expect(rec.reasons.join(' ')).toMatch(/logged at a different load/i)
  })

  it('preserves legacy progression when performance omits its load field', () => {
    const rec = recommendProgression({
      prescription: BASE,
      performance: [{ reps: 8 }, { reps: 8 }, { reps: 8 }],
    })

    expect(rec.action).toBe('add_reps')
  })

  it('blocks earned load increases when explicit equipment has no heavier option', () => {
    const rec = recommendProgression({
      prescription: { ...BASE, reps: 12 },
      performance: sets([12, 12, 12]),
      loading: { availableWeightsKg: [90, 100] },
    })

    expect(rec.action).toBe('blocked')
    expect(rec.targetWeightKg).toBe(100)
    expect(rec.reasons.join(' ')).toMatch(/no heavier load/i)
  })

  it('deloads after a severe miss of the lower rep bound', () => {
    const rec = recommendProgression({
      prescription: BASE,
      performance: sets([6, 6, 5]),
    })

    expect(rec.action).toBe('deload')
    expect(rec.targetReps).toBe(8)
    expect(rec.targetWeightKg).toBe(90)
  })

  it('never prescribes below the bar floor across a sweep of scheduled deloads', () => {
    const loading = { incrementKg: 5, barWeightKg: 20 } as LoadingConstraints
    const currentWeights = Array.from({ length: 721 }, (_, index) => 20 + index * 0.25)

    for (const currentWeight of currentWeights) {
      const rec = applyScheduledDeloadRecommendation(
        {
          targetSets: 3,
          targetReps: 8,
          targetWeightKg: currentWeight,
          action: 'hold',
          reasons: [],
        },
        loading,
      )

      expect(rec.targetWeightKg, `current weight ${currentWeight} kg`).toBeGreaterThanOrEqual(20)
    }
  })

  it('reports the existing blocked reason when a scheduled deload reaches the bar floor', () => {
    const rec = applyScheduledDeloadRecommendation(
      {
        targetSets: 3,
        targetReps: 8,
        targetWeightKg: 20,
        action: 'hold',
        reasons: [],
      },
      { incrementKg: 5, barWeightKg: 20 } as LoadingConstraints,
    )

    expect(rec.action).toBe('deload')
    expect(rec.targetWeightKg).toBe(20)
    expect(rec.reasons.join(' ')).toMatch(/no lighter configured load is available/i)
  })

  it('ignores explicit inventory entries below the bar floor', () => {
    const rec = applyScheduledDeloadRecommendation(
      {
        targetSets: 3,
        targetReps: 8,
        targetWeightKg: 20,
        action: 'hold',
        reasons: [],
      },
      { availableWeightsKg: [10, 15, 20], barWeightKg: 20 } as LoadingConstraints,
    )

    expect(rec.targetWeightKg).toBe(20)
    expect(rec.reasons.join(' ')).toMatch(/no lighter configured load is available/i)
  })

  it('still rounds a satisfiable scheduled deload down above a distant bar floor', () => {
    const rec = applyScheduledDeloadRecommendation(
      {
        targetSets: 4,
        targetReps: 8,
        targetWeightKg: 103,
        action: 'hold',
        reasons: [],
      },
      { incrementKg: 5, barWeightKg: 20 } as LoadingConstraints,
    )

    expect(rec.action).toBe('deload')
    expect(rec.targetSets).toBe(3)
    expect(rec.targetWeightKg).toBe(90)
  })

  it('keeps non-barbell progression behavior unchanged when no bar floor is supplied', () => {
    const rec = recommendProgression({
      prescription: { ...BASE, weightKg: 20 },
      performance: sets([6, 6, 5]).map((set) => ({ ...set, weightKg: 20 })),
      loading: { incrementKg: 5 },
    })

    expect(rec.action).toBe('deload')
    expect(rec.targetWeightKg).toBe(15)
  })

  it('holds instead of using a larger increase step when RIR is high', () => {
    // Evidence review: high reported spare reps are an effort miss, not a reason to reward the
    // set with a faster load jump. The next prescription must bring work closer to failure first.
    const rec = recommendProgression({
      prescription: { ...BASE, reps: 12 },
      performance: sets([12, 12, 12], { rir: 4 }),
    })

    expect(rec.action).toBe('hold')
    expect(rec.targetWeightKg).toBe(100)
    expect(rec.reasons.join(' ')).toMatch(/too far from failure/i)
  })

  it('holds instead of increasing load when working sets are too far from failure', () => {
    const rec = recommendProgression({
      prescription: BASE,
      performance: sets([8, 8, 8], { rir: 4 }),
    })

    expect(rec.action).toBe('hold')
    expect(rec.targetWeightKg).toBe(100)
    expect(rec.reasons.join(' ')).toMatch(/too far from failure/i)
  })

  it('increases weight from the lower bound in weight-first mode', () => {
    const rec = recommendProgression({
      prescription: BASE,
      performance: sets([8, 8, 9]),
      mode: 'weight_first',
    })

    expect(rec.action).toBe('increase_weight')
    expect(rec.targetReps).toBe(8)
    expect(rec.targetWeightKg).toBe(102.5)
  })

  it('holds the prior target when progression history is empty', () => {
    const rec = recommendProgression({
      prescription: BASE,
      performance: [],
    })

    expect(rec).toMatchObject({
      targetSets: 3,
      targetReps: 8,
      targetWeightKg: 100,
      action: 'hold',
    })
    expect(rec.reasons).toEqual(['No recent working sets are available yet.'])
  })

  it('prefers explicit inventory over the increment for an earned load increase', () => {
    const rec = recommendProgression({
      prescription: { ...BASE, reps: 12 },
      performance: sets([12, 12, 12]),
      loading: { availableWeightsKg: [100, 103], incrementKg: 5 },
    })

    expect(rec).toMatchObject({
      action: 'increase_weight',
      targetReps: 8,
      targetWeightKg: 103,
    })
    expect(rec.reasons).toEqual([
      'All working sets met the progression rule, so load increases.',
      'Target weight was rounded to the next available equipment load.',
    ])
  })

  it('uses the configured increment when explicit inventory is empty', () => {
    const rec = recommendProgression({
      prescription: { ...BASE, reps: 12 },
      performance: sets([12, 12, 12]),
      loading: { availableWeightsKg: [], incrementKg: 5 },
    })

    expect(rec).toMatchObject({
      action: 'increase_weight',
      targetReps: 8,
      targetWeightKg: 105,
    })
    expect(rec.reasons).toEqual([
      'All working sets met the progression rule, so load increases.',
      'Target weight was rounded to the nearest 5 kg step.',
    ])
  })

  it('selects each available progression source and reports its source reason', () => {
    const original = { ...BASE, weightKg: 80 }
    const latest = { ...BASE, weightKg: 90 }
    const current = { ...BASE, weightKg: 95 }

    expect(selectProgressionBase({
      mode: 'original_template',
      originalTemplate: original,
      latestLogged: latest,
      currentRecommendation: current,
    })).toEqual({
      prescription: original,
      source: 'original_template',
      reasons: ['Using original template as the progression base.'],
    })

    expect(selectProgressionBase({
      mode: 'latest_logged',
      originalTemplate: original,
      latestLogged: latest,
      currentRecommendation: current,
    })).toEqual({
      prescription: latest,
      source: 'latest_logged',
      reasons: ['Using latest logged as the progression base.'],
    })

    expect(selectProgressionBase({
      mode: 'current_recommendation',
      latestLogged: latest,
      currentRecommendation: current,
    })).toEqual({
      prescription: current,
      source: 'current_recommendation',
      reasons: ['Using current recommendation as the progression base.'],
    })
  })

  it('falls back to the current recommendation when latest logged values are unavailable', () => {
    const original = { ...BASE, weightKg: 80 }
    const current = { ...BASE, weightKg: 95 }

    expect(selectProgressionBase({
      mode: 'latest_logged',
      originalTemplate: original,
      latestLogged: null,
      currentRecommendation: current,
    })).toEqual({
      prescription: current,
      source: 'current_recommendation',
      reasons: ['latest logged was unavailable; using current recommendation instead.'],
    })
  })

  it('falls back to the latest logged base when the current recommendation is unavailable', () => {
    const latest = { ...BASE, weightKg: 90 }

    expect(selectProgressionBase({
      mode: 'current_recommendation',
      latestLogged: latest,
      currentRecommendation: null,
    })).toEqual({
      prescription: latest,
      source: 'latest_logged',
      reasons: ['current recommendation was unavailable; using latest logged instead.'],
    })
  })

  it('falls back to the original template after later progression sources are unavailable', () => {
    const original = { ...BASE, weightKg: 80 }

    expect(selectProgressionBase({
      mode: 'latest_logged',
      originalTemplate: original,
      latestLogged: null,
      currentRecommendation: null,
    })).toEqual({
      prescription: original,
      source: 'original_template',
      reasons: ['latest logged was unavailable; using original template instead.'],
    })
  })

  it('returns no progression base and an explicit reason when every source is unavailable', () => {
    expect(selectProgressionBase({
      mode: 'current_recommendation',
      originalTemplate: null,
      latestLogged: null,
      currentRecommendation: null,
    })).toEqual({
      prescription: null,
      source: null,
      reasons: ['No usable progression base is available.'],
    })
  })
})

/*
 * Exact decision boundaries, expressed through PROGRESSION_CONFIG rather than literals so a config
 * change moves the tests with it instead of silently invalidating them.
 *
 * These are the safety-critical edges: one rep either side of `severeMissReps` decides whether a
 * lifter is told to hold or to strip 10% off the bar, and one RIR either side of
 * `highRirThreshold` decides whether effort counted at all.
 */
describe('progression safety boundaries', () => {
  const [lo] = BASE.repRange
  const severeAt = lo - PROGRESSION_CONFIG.severeMissReps      // 6 with lo=8, severeMissReps=2
  const justAbove = severeAt + 1                                // 7 - a miss, but not a severe one

  it('holds one rep above the severe-miss edge', () => {
    const rec = recommendProgression({ prescription: BASE, performance: sets([justAbove, lo, lo]) })
    expect(rec.action).toBe('hold')
    expect(rec.targetWeightKg).toBe(BASE.weightKg)
  })

  it('deloads exactly at the severe-miss edge', () => {
    const rec = recommendProgression({ prescription: BASE, performance: sets([severeAt, lo, lo]) })
    expect(rec.action).toBe('deload')
    // the load must come DOWN, never up, when someone is failing
    expect(rec.targetWeightKg).toBeLessThan(BASE.weightKg as number)
  })

  it('treats the single worst set as the severe miss, not the average', () => {
    // Two strong sets must not mask one badly failed set.
    const rec = recommendProgression({ prescription: BASE, performance: sets([12, 12, severeAt]) })
    expect(rec.action).toBe('deload')
  })

  it('proceeds one RIR below the high-RIR threshold', () => {
    const rir = PROGRESSION_CONFIG.highRirThreshold - 1
    const rec = recommendProgression({ prescription: BASE, performance: sets([lo, lo, lo], { rir }) })
    expect(rec.action).toBe('add_reps')
  })

  it('holds exactly at the high-RIR threshold', () => {
    const rir = PROGRESSION_CONFIG.highRirThreshold
    const rec = recommendProgression({ prescription: BASE, performance: sets([lo, lo, lo], { rir }) })
    expect(rec.action).toBe('hold')
  })

  it('holds after zero RIR instead of rewarding failure with more reps', () => {
    const rec = recommendProgression({ prescription: BASE, performance: sets([lo, lo, lo], { rir: 0 }) })
    expect(rec.action).toBe('hold')
    expect(rec.targetReps).toBe(BASE.reps)
    expect(rec.targetWeightKg).toBe(BASE.weightKg)
    expect(rec.reasons.join(' ')).toMatch(/failure or zero RIR/i)
  })

  it('holds at the top of the rep range when a set explicitly hit failure', () => {
    const prescription = { ...BASE, reps: BASE.repRange[1] }
    const rec = recommendProgression({
      prescription,
      performance: sets([12, 12, 12], { hitFailure: true }),
    })

    expect(rec.action).toBe('hold')
    expect(rec.targetReps).toBe(prescription.reps)
    expect(rec.targetWeightKg).toBe(prescription.weightKg)
    expect(rec.reasons.join(' ')).toMatch(/failure or zero RIR/i)
  })

  it('deloads on a severe miss even when fewer sets than prescribed were completed', () => {
    // Order matters: an incomplete session normally just holds, but a severe miss outranks that.
    const rec = recommendProgression({ prescription: BASE, performance: sets([severeAt]) })
    expect(rec.action).toBe('deload')
  })

  it('holds - never increases - when an incomplete session had no severe miss', () => {
    const rec = recommendProgression({ prescription: BASE, performance: sets([12]) })
    expect(rec.action).toBe('hold')
    expect(rec.targetWeightKg).toBe(BASE.weightKg)
  })
})
