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

describe('formatWeight grouping', () => {
  it('groups thousands and keeps trimmed decimals', () => {
    expect(formatWeight(4645.2, 'lb', 0)).toBe('10,241 lb')
    expect(formatWeight(1800, 'kg', 0)).toBe('1,800 kg')
    expect(formatWeight(47.628, 'lb', 1)).toBe('105 lb')
    expect(formatWeight(52.5, 'kg', 1)).toBe('52.5 kg')
  })
})
