import { describe, expect, it } from 'vitest'

import type { Variability } from '../types'
import { VARIABILITY_DESCRIPTIONS, variabilityGenerationReason } from './variability'

const VARIABILITIES: Variability[] = ['consistent', 'balanced', 'varied']

describe('variability generation explanations', () => {
  it('provides a non-empty description for every supported preference', () => {
    for (const variability of VARIABILITIES) {
      expect(VARIABILITY_DESCRIPTIONS[variability].trim()).not.toBe('')
    }
  })

  it.each(VARIABILITIES)('includes the current %s description in its generation reason', (variability) => {
    const reason = variabilityGenerationReason(variability)

    expect(reason).toContain('Exercise rotation preference:')
    expect(reason).toContain(VARIABILITY_DESCRIPTIONS[variability])
  })

  it('keeps familiar-repeat, balanced, and recent-rotation reasons distinct and deterministic', () => {
    const reasons = VARIABILITIES.map((variability) => variabilityGenerationReason(variability))

    expect(new Set(reasons).size).toBe(VARIABILITIES.length)
    expect(reasons[0]).toContain('Repeat familiar lifts')
    expect(reasons[1]).toContain('Balance familiar lifts')
    expect(reasons[2]).toContain('not used recently')
    expect(reasons).toEqual(VARIABILITIES.map((variability) => variabilityGenerationReason(variability)))
  })
})
