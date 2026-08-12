import { describe, expect, it } from 'vitest'
import {
  applyScheduledDeloadRecommendation,
  recommendProgression,
  selectProgressionBase,
  type ProgressionPrescription,
  type ProgressionSetPerformance,
  type LoadingConstraints,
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
      performance: sets([6, 6, 5]),
      loading: { incrementKg: 5 },
    })

    expect(rec.action).toBe('deload')
    expect(rec.targetWeightKg).toBe(15)
  })

  it('uses the larger increase step when high RIR shows spare capacity', () => {
    const rec = recommendProgression({
      prescription: { ...BASE, reps: 12 },
      performance: sets([12, 12, 12], { rir: 4 }),
    })

    expect(rec.action).toBe('increase_weight')
    expect(rec.targetWeightKg).toBe(105)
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

  it('selects original, latest, or current progression bases with fallback reasons', () => {
    const original = { ...BASE, weightKg: 80 }
    const latest = { ...BASE, weightKg: 90 }
    const current = { ...BASE, weightKg: 95 }

    expect(selectProgressionBase({
      mode: 'original_template',
      originalTemplate: original,
      latestLogged: latest,
      currentRecommendation: current,
    }).prescription).toBe(original)

    expect(selectProgressionBase({
      mode: 'latest_logged',
      originalTemplate: original,
      currentRecommendation: current,
    })).toMatchObject({ prescription: current, source: 'current_recommendation' })

    expect(selectProgressionBase({
      mode: 'current_recommendation',
      latestLogged: latest,
    }).prescription).toBe(latest)
  })
})
