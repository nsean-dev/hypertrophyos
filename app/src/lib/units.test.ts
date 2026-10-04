import { describe, it, expect } from 'vitest'
import { kgToLb, lbToKg, kgToDisplay, displayToKg, formatWeight, cmToDisplay, displayToCm, lengthUnit } from './units'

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

describe('body measurement lengths', () => {
  it('shows inches for pound users and keeps centimeters for kilogram users', () => {
    expect(lengthUnit('lb')).toBe('in')
    expect(lengthUnit('kg')).toBe('cm')
    expect(cmToDisplay(81.28, 'lb')).toBeCloseTo(32)
    expect(cmToDisplay(81.28, 'kg')).toBe(81.28)
    expect(displayToCm(32, 'lb')).toBeCloseTo(81.28)
    expect(displayToCm(80, 'kg')).toBe(80)
  })
})
