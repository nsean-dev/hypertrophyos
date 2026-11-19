import { describe, expect, it } from 'vitest'
import { rampedRir } from './rirRamp'

describe('rampedRir', () => {
  it('tightens from RIR 3 to RIR 1 across cycles and eases on a deload cycle', () => {
    expect([0, 1, 2, 3].map((c) => rampedRir(c, 4, false))).toEqual([3, 2, 2, 1])
    expect([0, 1, 2].map((c) => rampedRir(c, 3, false))).toEqual([3, 2, 1])
    expect(rampedRir(3, 4, true)).toBe(4)
    expect(rampedRir(0, 1, false)).toBe(3)
  })
})
