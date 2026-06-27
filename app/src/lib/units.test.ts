import { describe, it, expect } from 'vitest'
import { kgToLb, lbToKg, kgToDisplay, displayToKg, formatWeight } from './units'

describe('units', () => {
  it('converts kg to lb and back', () => {
    expect(kgToLb(100)).toBeCloseTo(220.462, 2)
    expect(lbToKg(220.462)).toBeCloseTo(100, 2)
  })

  it('round-trips a typed display value through kg storage', () => {
    const stored = displayToKg(135, 'lb')
    expect(kgToDisplay(stored, 'lb')).toBeCloseTo(135, 5)
  })

  it('passes kg through unchanged when units are kg', () => {
    expect(kgToDisplay(60, 'kg')).toBe(60)
    expect(displayToKg(60, 'kg')).toBe(60)
  })

  it('formats with the unit suffix', () => {
    expect(formatWeight(20, 'kg')).toBe('20 kg')
    expect(formatWeight(45.359237, 'lb', 0)).toBe('100 lb')
  })
})
