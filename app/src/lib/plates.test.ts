import { describe, it, expect } from 'vitest'
import { barbellLoadingIncrementKg, calcPlates, plateConfigFromKgInventory, platesList } from './plates'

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

  it('derives the barbell loading increment from the smallest paired plates', () => {
    expect(barbellLoadingIncrementKg([20, 10, 5])).toBe(10)
    expect(barbellLoadingIncrementKg([])).toBe(2.5)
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
})
