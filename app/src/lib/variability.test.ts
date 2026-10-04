import { describe, expect, it } from 'vitest'

import type { Variability } from '../types'
import { VARIABILITY_DESCRIPTIONS, variabilityGenerationReason } from './variability'

const EXPECTED_VARIABILITY_DESCRIPTIONS = {
  consistent: 'Repeat familiar lifts when eligible so progress is easier to compare.',
  balanced: 'Balance familiar lifts with eligible new options.',
  varied: 'Favor eligible lifts not used recently when possible.',
} satisfies Record<Variability, string>

const VARIABILITIES = Object.keys(EXPECTED_VARIABILITY_DESCRIPTIONS) as Variability[]

describe('variability generation explanations', () => {
  it('keeps every type-level preference with stable, distinct user-facing copy', () => {
    expect(VARIABILITY_DESCRIPTIONS).toEqual(EXPECTED_VARIABILITY_DESCRIPTIONS)
    expect(Object.keys(VARIABILITY_DESCRIPTIONS)).toEqual(Object.keys(EXPECTED_VARIABILITY_DESCRIPTIONS))
    expect(new Set(Object.values(VARIABILITY_DESCRIPTIONS)).size).toBe(VARIABILITIES.length)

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
    expect(reasons).toEqual(
      VARIABILITIES.map(
        (variability) => `Exercise rotation preference: ${EXPECTED_VARIABILITY_DESCRIPTIONS[variability]}`,
      ),
    )
  })

  it.each([undefined, null, '', 'chaotic', 42, {}] as unknown[])('uses the balanced explanation for invalid runtime value %#', (value) => {
    const reason = variabilityGenerationReason(value as Variability)

    expect(reason).toBe(`Exercise rotation preference: ${EXPECTED_VARIABILITY_DESCRIPTIONS.balanced}`)
    expect(reason).not.toContain('undefined')
  })

  it('freezes the exported descriptions without allowing mutation', () => {
    const before = { ...VARIABILITY_DESCRIPTIONS }

    expect(Object.isFrozen(VARIABILITY_DESCRIPTIONS)).toBe(true)
    expect(() => Object.assign(VARIABILITY_DESCRIPTIONS, { consistent: 'Changed' })).toThrow(TypeError)
    expect(VARIABILITY_DESCRIPTIONS).toEqual(before)
  })
})
