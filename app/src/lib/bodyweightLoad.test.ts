import { describe, expect, it } from 'vitest'
import {
  BODYWEIGHT_LOAD_FRACTIONS,
  DEFAULT_BODYWEIGHT_LOAD_FRACTION,
  bodyweightLoadFractionFor,
  bodyweightWorkingLoadKg,
} from './bodyweightLoad'
import { EXERCISES } from '../db/content'

describe('bodyweight load fractions', () => {
  it('has an explicit fraction for every body-only dataset exercise', () => {
    const missing = EXERCISES.filter((e) => e.equipment === 'body only' && BODYWEIGHT_LOAD_FRACTIONS[e.id] == null)
    expect(missing.map((e) => e.id)).toEqual([])
  })

  it('keeps fractions in a conservative valid range', () => {
    for (const [id, fraction] of Object.entries(BODYWEIGHT_LOAD_FRACTIONS)) {
      expect(Number.isFinite(fraction), id).toBe(true)
      expect(fraction, id).toBeGreaterThanOrEqual(0)
      expect(fraction, id).toBeLessThanOrEqual(1.25)
    }
  })

  it('distinguishes movement-specific proxy loads', () => {
    expect(bodyweightLoadFractionFor('Pushups')).toBe(0.65)
    expect(bodyweightLoadFractionFor('Pullups')).toBe(1)
    expect(bodyweightLoadFractionFor('Incline_Push-Up')).toBe(0.45)
    expect(bodyweightLoadFractionFor('90_90_Hamstring')).toBe(0)
  })

  it('falls back safely for custom or unknown bodyweight exercises', () => {
    expect(bodyweightLoadFractionFor('custom-bodyweight-lift')).toBe(DEFAULT_BODYWEIGHT_LOAD_FRACTION)
  })

  it('prefers an explicit custom fraction, including an intentional zero', () => {
    expect(bodyweightLoadFractionFor('custom-bodyweight-lift', 0.65, 0.8)).toBe(0.8)
    expect(bodyweightLoadFractionFor('custom-bodyweight-lift', 0.65, 0)).toBe(0)
    expect(bodyweightWorkingLoadKg('custom-bodyweight-lift', 80, null, 1, 0.65, 0.8)).toBe(64)
    expect(bodyweightWorkingLoadKg('custom-bodyweight-lift', 80, 10, 1, 0.65, 0)).toBe(10)
  })

  it('adds logged external load to the bodyweight proxy for weighted bodyweight work', () => {
    expect(bodyweightWorkingLoadKg('Pullups', 80, null, 1)).toBe(80)
    expect(bodyweightWorkingLoadKg('Pullups', 80, 20, 1)).toBe(100)
    expect(bodyweightWorkingLoadKg('Bench_Dips', 80, 10, 1)).toBe(54)
  })
})
