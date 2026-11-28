import { describe, expect, it } from 'vitest'

import type { TrainingSplit } from '../types'
import { TRAINING_SPLIT_OPTIONS, trainingSplitOption, type TrainingSplitOption } from './trainingSplits'

const EXPECTED_SPLIT_VALUES = {
  full_body: true,
  upper_lower: true,
  push_pull_legs: true,
  push_pull_hinge_squat: true,
  push_pull_legs_upper_lower: true,
} satisfies Record<TrainingSplit, true>

const EXPECTED_SPLIT_OPTIONS = [
  {
    value: 'full_body',
    label: 'Full Body',
    description: 'Touches the major regions in every session.',
    tradeoff: 'Spreads work across the body, so each muscle gets fewer focused sets per workout.',
  },
  {
    value: 'upper_lower',
    label: 'Upper / Lower',
    description: 'Alternates upper-body and lower-body emphasis.',
    tradeoff: 'Gives each region more focused sessions, but repeats each region less often at lower frequencies.',
  },
  {
    value: 'push_pull_legs',
    label: 'Push / Pull / Legs',
    description: 'Cycles pressing, pulling, and leg emphasis.',
    tradeoff: 'Creates the narrowest sessions, but each emphasis returns less often when training fewer than three days per week.',
  },
  {
    value: 'push_pull_hinge_squat',
    label: 'Push / Pull / Hinge / Squat',
    description: 'Splits leg work into a hip-hinge day and a squat day.',
    tradeoff: 'Gives legs two focused days, so it fits four or more workouts per week; fewer leaves some days out each week.',
  },
  {
    value: 'push_pull_legs_upper_lower',
    label: 'Push / Pull / Legs / Upper / Lower',
    description: 'A five-day rotation: push, pull, legs, then an upper and a lower day.',
    tradeoff: 'Hits each region about twice a week at five workouts; with fewer, the rotation spills into the next week.',
  },
] as const

describe('training split options', () => {
  it('keeps every type-level split in the documented order with stable distinct copy', () => {
    expect(TRAINING_SPLIT_OPTIONS).toEqual(EXPECTED_SPLIT_OPTIONS)
    expect(TRAINING_SPLIT_OPTIONS.map((option) => option.value)).toEqual(Object.keys(EXPECTED_SPLIT_VALUES))
    expect(new Set(TRAINING_SPLIT_OPTIONS.map((option) => option.label)).size).toBe(
      TRAINING_SPLIT_OPTIONS.length,
    )
    expect(new Set(TRAINING_SPLIT_OPTIONS.map((option) => option.description)).size).toBe(
      TRAINING_SPLIT_OPTIONS.length,
    )
    expect(new Set(TRAINING_SPLIT_OPTIONS.map((option) => option.tradeoff)).size).toBe(
      TRAINING_SPLIT_OPTIONS.length,
    )
  })

  it('returns the selected split explanation', () => {
    expect(trainingSplitOption('upper_lower')).toEqual(EXPECTED_SPLIT_OPTIONS[1])
  })

  it.each([undefined, null, '', 'not-a-split', 42, {}] as unknown[])('uses the full-body option for invalid runtime value %#', (value) => {
    const fallback = trainingSplitOption(value as TrainingSplit)

    expect(fallback).toBe(TRAINING_SPLIT_OPTIONS[0])
    expect(fallback).toEqual(EXPECTED_SPLIT_OPTIONS[0])
    expect(Object.values(fallback).every((part) => typeof part === 'string' && part.trim() !== '')).toBe(true)
  })

  it('freezes the exported option collection and its nested records', () => {
    const before = TRAINING_SPLIT_OPTIONS.map((option) => ({ ...option }))

    expect(Object.isFrozen(TRAINING_SPLIT_OPTIONS)).toBe(true)
    for (const option of TRAINING_SPLIT_OPTIONS) expect(Object.isFrozen(option)).toBe(true)

    expect(() =>
      (TRAINING_SPLIT_OPTIONS as unknown as TrainingSplitOption[]).push({
        value: 'full_body',
        label: 'Changed',
        description: 'Changed',
        tradeoff: 'Changed',
      }),
    ).toThrow(TypeError)
    expect(() => Object.assign(TRAINING_SPLIT_OPTIONS[0], { label: 'Changed' })).toThrow(TypeError)
    expect(TRAINING_SPLIT_OPTIONS).toEqual(before)
  })
})
