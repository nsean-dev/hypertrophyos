import { describe, expect, it } from 'vitest'
import { TRAINING_SPLIT_OPTIONS, trainingSplitOption } from './trainingSplits'

describe('training split options', () => {
  it('covers every generator-supported split with a distinct explanation', () => {
    expect(TRAINING_SPLIT_OPTIONS.map((option) => option.value)).toEqual([
      'full_body',
      'upper_lower',
      'push_pull_legs',
    ])
    expect(new Set(TRAINING_SPLIT_OPTIONS.map((option) => option.label)).size).toBe(3)
    for (const option of TRAINING_SPLIT_OPTIONS) {
      expect(option.description.length).toBeGreaterThan(20)
      expect(option.tradeoff.length).toBeGreaterThan(30)
    }
  })

  it('returns the selected split explanation', () => {
    expect(trainingSplitOption('upper_lower')).toMatchObject({
      label: 'Upper / Lower',
      description: 'Alternates upper-body and lower-body emphasis.',
    })
  })
})
