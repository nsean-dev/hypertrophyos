import { describe, it, expect } from 'vitest'
import {
  PLATE_CONFIG,
  barbellLoadingIncrementKg,
  calcPlates,
  matchingBarbellPreset,
  plateConfigFromKgInventory,
  platesList,
  standardBarbellEquipmentKg,
} from './plates'
import { kgToDisplay } from './units'

describe('calcPlates (kg)', () => {
  it('100kg on a 20kg bar = 25 + 15 per side', () => {
    const r = calcPlates(100, 'kg')
    expect(platesList(r)).toEqual([25, 15])
    expect(r.achieved).toBe(100)
    expect(r.remainder).toBe(0)
  })

  it('60kg = a single 20 per side', () => {
    const r = calcPlates(60, 'kg')
    expect(platesList(r)).toEqual([20])
    expect(r.achieved).toBe(60)
  })

  it('uses the greedy heaviest-first breakdown (140kg = 25+25+10)', () => {
    const r = calcPlates(140, 'kg')
    expect(platesList(r)).toEqual([25, 25, 10]) // 60/side
    expect(r.achieved).toBe(140)
  })

  it('reports an unloadable remainder when the target is not divisible', () => {
    const r = calcPlates(61, 'kg') // 20.5/side; smallest plate is 1.25
    expect(r.achieved).toBe(60)
    expect(r.remainder).toBe(1) // 0.5 short per side x2
  })

  it('handles a bare bar and below-bar targets', () => {
    expect(calcPlates(20, 'kg').perSide).toEqual([])
    expect(calcPlates(20, 'kg').achieved).toBe(20)
    const below = calcPlates(10, 'kg')
    expect(below.perSide).toEqual([])
    expect(below.remainder).toBe(-10) // below the bar
  })

  it('avoids float drift on 2.5/1.25 plates', () => {
    const r = calcPlates(25, 'kg') // 2.5/side
    expect(platesList(r)).toEqual([2.5])
    expect(r.achieved).toBe(25)
  })

  it('uses custom kg bar and plate inventory', () => {
    const cfg = plateConfigFromKgInventory(15, [10, 5, 2.5])
    const r = calcPlates(55, 'kg', cfg)
    expect(r.bar).toBe(15)
    expect(platesList(r)).toEqual([10, 10])
    expect(r.achieved).toBe(55)
  })

  it('uses the default inventory when no custom plates are configured', () => {
    const cfg = plateConfigFromKgInventory(20, [])

    expect(cfg.platesKg).toEqual(PLATE_CONFIG.platesKg)
    expect(platesList(calcPlates(100, 'kg', cfg))).toEqual([25, 15])
  })

  it('sorts an unsorted inventory before applying greedy loading', () => {
    const cfg = plateConfigFromKgInventory(20, [2.5, 15, 25, 10])

    expect(cfg.platesKg).toEqual([25, 15, 10, 2.5])
    expect(platesList(calcPlates(100, 'kg', cfg))).toEqual([25, 15])
  })

  it('retains duplicate denominations without changing the greedy result', () => {
    const cfg = plateConfigFromKgInventory(20, [5, 10, 5])

    // Duplicate entries remain an observed inventory value; greedy counting is still deterministic.
    expect(cfg.platesKg).toEqual([10, 5, 5])
    expect(platesList(calcPlates(50, 'kg', cfg))).toEqual([10, 5])
  })

  it('filters zero and other non-positive denominations from a usable inventory', () => {
    const cfg = plateConfigFromKgInventory(20, [0, 10, -5])

    expect(cfg.platesKg).toEqual([10])
    expect(platesList(calcPlates(40, 'kg', cfg))).toEqual([10])
  })

  it('keeps an all-invalid non-empty inventory unusable instead of restoring defaults', () => {
    const cfg = plateConfigFromKgInventory(20, [0, -5, Number.NaN, Number.POSITIVE_INFINITY])
    const r = calcPlates(40, 'kg', cfg)

    expect(cfg.platesKg).toEqual([])
    expect(cfg.platesLb).toEqual([])
    expect(r.perSide).toEqual([])
    expect(r.achieved).toBe(20)
    expect(r.remainder).toBe(20)
  })

  it('derives the barbell loading increment from the smallest paired plates', () => {
    expect(barbellLoadingIncrementKg([20, 10, 5])).toBe(10)
    expect(barbellLoadingIncrementKg([])).toBe(2.5)
  })

  it('falls back to the default increment when no usable inventory denomination remains', () => {
    // This helper's fallback is separate from calcPlates, which keeps the inventory unusable.
    expect(barbellLoadingIncrementKg([0, -5, Number.NaN])).toBe(2.5)
  })
})

describe('calcPlates (lb)', () => {
  it('135lb on a 45lb bar = a single 45 per side', () => {
    const r = calcPlates(135, 'lb')
    expect(platesList(r)).toEqual([45])
    expect(r.achieved).toBe(135)
  })

  it('225lb = 45 + 45 per side', () => {
    const r = calcPlates(225, 'lb')
    expect(platesList(r)).toEqual([45, 45]) // 90/side
    expect(r.achieved).toBe(225)
  })

  it('converts custom kg inventory for lb displays', () => {
    const cfg = plateConfigFromKgInventory(20.4117, [20.4117])
    const r = calcPlates(135, 'lb', cfg)
    expect(r.bar).toBeCloseTo(45, 2)
    expect(platesList(r)).toEqual([45])
    expect(r.achieved).toBeCloseTo(135, 2)
  })

  it('treats an exact configured bar target as bar-only at the kg and lb boundaries', () => {
    const kgCfg = plateConfigFromKgInventory(15, [5])
    const kg = calcPlates(15, 'kg', kgCfg)
    expect(kg).toEqual({ perSide: [], bar: 15, achieved: 15, remainder: 0 })

    const lbCfg = plateConfigFromKgInventory(15, [5])
    const lb = calcPlates(lbCfg.barLb, 'lb', lbCfg)
    expect(lb).toEqual({ perSide: [], bar: lbCfg.barLb, achieved: lbCfg.barLb, remainder: 0 })
  })

  it('keeps kg inventory exact while rounding converted lb display denominations', () => {
    const cfg = plateConfigFromKgInventory(20, [2.5, 1.25])
    const target = cfg.barLb + cfg.platesLb[0] * 2
    const r = calcPlates(target, 'lb', cfg)

    expect(cfg.barKg).toBe(20)
    expect(cfg.platesKg).toEqual([2.5, 1.25])
    expect(cfg.barLb).toBe(44.092)
    expect(cfg.platesLb).toEqual([5.512, 2.756])
    expect(platesList(r)).toEqual([5.512])
    expect(r.achieved).toBeCloseTo(target, 10)
    expect(r.remainder).toBeCloseTo(0, 10)
  })
})

describe('standard barbell presets', () => {
  it('stores the lb preset in kg that reads back as whole US plates', () => {
    const lb = standardBarbellEquipmentKg('lb')
    const cfg = plateConfigFromKgInventory(lb.barWeightKg, lb.availablePlatesKg)
    expect(cfg.barLb).toBeCloseTo(45, 2)
    expect(cfg.platesLb.map((p) => Math.round(p * 100) / 100)).toEqual([45, 35, 25, 10, 5, 2.5])
    expect(kgToDisplay(lb.loadingIncrementKg, 'lb')).toBeCloseTo(5, 2)
  })

  it('loads every 5 lb step exactly with lb plates, so no suggestion is left short', () => {
    const lb = standardBarbellEquipmentKg('lb')
    const cfg = plateConfigFromKgInventory(lb.barWeightKg, lb.availablePlatesKg)
    for (let steps = 9; steps <= 120; steps += 1) {
      // Suggested loads are multiples of the stored kg step, displayed in lb.
      const target = kgToDisplay(steps * lb.loadingIncrementKg, 'lb')
      const result = calcPlates(target, 'lb', cfg)
      expect(Math.abs(result.remainder)).toBeLessThan(0.01)
    }
    const r135 = calcPlates(kgToDisplay(27 * lb.loadingIncrementKg, 'lb'), 'lb', cfg)
    expect(r135.perSide.map((p) => [Math.round(p.weight * 10) / 10, p.count])).toEqual([[45, 1]])
  })

  it('keeps the kg preset equal to the long-standing kg defaults', () => {
    expect(standardBarbellEquipmentKg('kg')).toEqual({
      barWeightKg: 20,
      availablePlatesKg: [25, 20, 15, 10, 5, 2.5, 1.25],
      loadingIncrementKg: 2.5,
    })
  })

  it('recognizes which preset a setup matches, ignoring plate order', () => {
    const lb = standardBarbellEquipmentKg('lb')
    expect(matchingBarbellPreset(standardBarbellEquipmentKg('kg'))).toBe('kg')
    expect(matchingBarbellPreset({ ...lb, availablePlatesKg: [...lb.availablePlatesKg].reverse() })).toBe('lb')
    expect(matchingBarbellPreset({ ...lb, barWeightKg: 15 })).toBeNull()
    expect(matchingBarbellPreset({ ...standardBarbellEquipmentKg('kg'), availablePlatesKg: [] })).toBe('kg')
    expect(matchingBarbellPreset({ ...lb, availablePlatesKg: lb.availablePlatesKg.slice(1) })).toBeNull()
  })
})
