import { describe, expect, it } from 'vitest'
import {
  BODYWEIGHT_LOAD_FRACTIONS,
  DEFAULT_BODYWEIGHT_LOAD_FRACTION,
  MAX_BODYWEIGHT_LOAD_FRACTION,
  bodyweightLoadFractionFor,
  bodyweightWorkingLoadKg,
  isBodyweightExercise,
  normalizeBodyweightLoadFraction,
} from './bodyweightLoad'
import type { Exercise } from '../types'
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

/*
 * Two exported functions had no tests at all, and the load calculation's boundaries were unpinned.
 * These feed volume, estimated 1RM and every strength signal, so a silent change here moves numbers
 * a lifter uses to decide what to load next week.
 *
 * The bounds below derive from the exported constants rather than literals, so retuning the ceiling
 * moves the tests with it instead of leaving them asserting a number nobody chose any more.
 */
describe('bodyweight load: the validation entry point', () => {
  it('passes a blank fraction through so legacy and unset rows keep their fallback', () => {
    // null is "no custom fraction", which is different from a custom fraction of zero.
    expect(normalizeBodyweightLoadFraction(null)).toBeNull()
    expect(normalizeBodyweightLoadFraction(undefined)).toBeNull()
  })

  it('accepts the full documented range including both ends', () => {
    expect(normalizeBodyweightLoadFraction(0)).toBe(0)
    expect(normalizeBodyweightLoadFraction(MAX_BODYWEIGHT_LOAD_FRACTION)).toBe(
      MAX_BODYWEIGHT_LOAD_FRACTION,
    )
  })

  it.each([
    ['just past the ceiling', MAX_BODYWEIGHT_LOAD_FRACTION + 0.01],
    ['negative', -0.01],
    ['NaN', Number.NaN],
    ['Infinity', Number.POSITIVE_INFINITY],
  ] as const)('rejects %s with a message naming the bound', (_label, value) => {
    expect(() => normalizeBodyweightLoadFraction(value)).toThrow(
      new RegExp(String(MAX_BODYWEIGHT_LOAD_FRACTION)),
    )
  })
})

describe('bodyweight load: what counts as a bodyweight exercise', () => {
  it('treats missing equipment as bodyweight, not as unknown', () => {
    // The dataset ships rows with null equipment - `equipmentBackfill` exists for exactly that -
    // and an unloaded row must still earn a proxy load rather than scoring zero work.
    expect(isBodyweightExercise({ equipment: 'body only' } as Exercise)).toBe(true)
    expect(isBodyweightExercise({ equipment: null } as unknown as Exercise)).toBe(true)
    expect(isBodyweightExercise(undefined)).toBe(true)
  })

  it('does not treat an equipped exercise as bodyweight', () => {
    expect(isBodyweightExercise({ equipment: 'barbell' } as Exercise)).toBe(false)
    expect(isBodyweightExercise({ equipment: 'machine' } as Exercise)).toBe(false)
  })
})

describe('bodyweight load: working-load boundaries', () => {
  it('credits nothing when there is no bodyweight to work against', () => {
    // A missing bodyweight must not silently become a proxy load computed from zero, and must not
    // let external weight through as though the bodyweight portion were valid.
    expect(bodyweightWorkingLoadKg('Pullups', 0, 10, 1)).toBe(0)
    expect(bodyweightWorkingLoadKg('Pullups', -80, 10, 1)).toBe(0)
  })

  it('floors assistance rather than subtracting it', () => {
    // Negative added load is not reachable from the UI (weight inputs go through parseNonNegative),
    // so this is the defensive floor: assistance is not representable, and a negative value must
    // never reduce the proxy below the bodyweight share or produce a negative total.
    expect(bodyweightWorkingLoadKg('Pullups', 80, -20, 1)).toBe(80)
    expect(bodyweightWorkingLoadKg('Pullups', 80, -20, 1)).toBeGreaterThanOrEqual(0)
  })

  it('scales the added load by the multiplier and never the bodyweight share', () => {
    const base = bodyweightWorkingLoadKg('Pullups', 80, 20, 1)
    const doubled = bodyweightWorkingLoadKg('Pullups', 80, 20, 2)
    // Bodyweight is 80 at fraction 1.0; only the 20kg added is multiplied.
    expect(base).toBe(100)
    expect(doubled).toBe(120)
    expect(doubled - base).toBe(20)
  })

  it('reads a zero multiplier as one, matching normalizedMultiplier in volume', () => {
    // `multiplier || 1` is the same convention volume.ts uses, so a legacy or blank 0 behaves
    // identically in both places rather than zeroing the set in one of them.
    expect(bodyweightWorkingLoadKg('Pullups', 80, 20, 0)).toBe(
      bodyweightWorkingLoadKg('Pullups', 80, 20, 1),
    )
  })

  it('clamps an out-of-range explicit fraction at read time even though the validator throws', () => {
    // Two entry points, two deliberate policies: normalizeBodyweightLoadFraction rejects bad user
    // input at write time, while the read path clamps so a corrupt stored row still renders a
    // bounded number instead of an absurd one.
    expect(bodyweightWorkingLoadKg('x', 80, null, 1, DEFAULT_BODYWEIGHT_LOAD_FRACTION, 99)).toBe(
      80 * MAX_BODYWEIGHT_LOAD_FRACTION,
    )
    expect(bodyweightLoadFractionFor('x', DEFAULT_BODYWEIGHT_LOAD_FRACTION, -5)).toBe(0)
  })
})
