import { describe, it, expect } from 'vitest'
import {
  parseFinite,
  parseNonNegative,
  sanitizeFinite,
  sanitizeNonNegative,
  sanitizeMultiplier,
  clamp,
} from './num'

describe('num parsing', () => {
  it('parses valid decimals incl. exponent and leading dot', () => {
    expect(parseFinite('60')).toBe(60)
    expect(parseFinite(' 27.5 ')).toBe(27.5)
    expect(parseFinite('.5')).toBe(0.5)
    expect(parseFinite('1e3')).toBe(1000)
    expect(parseFinite('-5')).toBe(-5)
  })

  it('preserves signed zero through finite guards', () => {
    expect(Object.is(parseFinite('-0'), -0)).toBe(true)
    expect(Object.is(parseNonNegative('-0'), -0)).toBe(true)
    expect(Object.is(sanitizeFinite(-0), -0)).toBe(true)
    expect(Object.is(sanitizeNonNegative(-0), -0)).toBe(true)
  })

  it('accepts finite decimal exponent limits and rejects overflow', () => {
    expect(parseFinite('1e308')).toBe(1e308)
    expect(parseFinite('-1e308')).toBe(-1e308)
    expect(parseFinite('5e-324')).toBe(Number.MIN_VALUE)
    expect(parseFinite('1e-324')).toBe(0)
    expect(parseFinite('1e309')).toBeNull()
    expect(parseFinite('-1e309')).toBeNull()
  })

  it('rejects junk, hex, and non-finite', () => {
    for (const bad of ['', '12k', '0xFF', '1,000', 'Infinity', 'NaN', '1 2', 'abc']) {
      expect(parseFinite(bad)).toBeNull()
    }
  })

  it('parseNonNegative rejects negatives', () => {
    expect(parseNonNegative('60')).toBe(60)
    expect(parseNonNegative('-5')).toBeNull()
    expect(parseNonNegative('0xFF')).toBeNull()
  })

  it('sanitizes already-numeric values', () => {
    expect(sanitizeFinite(NaN)).toBeNull()
    expect(sanitizeFinite(Infinity)).toBeNull()
    expect(sanitizeFinite(5)).toBe(5)
    expect(sanitizeNonNegative(-2)).toBeNull()
    expect(sanitizeNonNegative(NaN)).toBeNull()
    expect(sanitizeNonNegative(2)).toBe(2)
  })

  it('rejects null and undefined at numeric guard boundaries', () => {
    for (const empty of [null, undefined]) {
      expect(sanitizeFinite(empty)).toBeNull()
      expect(sanitizeNonNegative(empty)).toBeNull()
    }
  })

  it('multiplier falls back to 1 for bad input', () => {
    expect(sanitizeMultiplier(2)).toBe(2)
    expect(sanitizeMultiplier(Number.MIN_VALUE)).toBe(Number.MIN_VALUE)
    expect(sanitizeMultiplier(0)).toBe(1)
    expect(sanitizeMultiplier(-0)).toBe(1)
    expect(sanitizeMultiplier(-Number.MIN_VALUE)).toBe(1)
    expect(sanitizeMultiplier(-1)).toBe(1)
    expect(sanitizeMultiplier(NaN)).toBe(1)
    expect(sanitizeMultiplier(Infinity)).toBe(1)
    expect(sanitizeMultiplier(-Infinity)).toBe(1)
    expect(sanitizeMultiplier(null)).toBe(1)
    expect(sanitizeMultiplier(undefined)).toBe(1)
  })

  it('clamps into range, non-finite collapses to min', () => {
    expect(clamp(50, 0, 100)).toBe(50)
    expect(clamp(0, 0, 100)).toBe(0)
    expect(clamp(100, 0, 100)).toBe(100)
    expect(clamp(-5, 0, 100)).toBe(0)
    expect(clamp(999, 0, 100)).toBe(100)
    expect(clamp(NaN, 0, 100)).toBe(0)
    expect(clamp(Infinity, 0, 100)).toBe(0)
    expect(clamp(-Infinity, 0, 100)).toBe(0)
  })
})
