import { describe, expect, it } from 'vitest'

import { EXERCISE_SET_SIDES, normalizeExerciseSetSide } from './laterality'

describe('exercise-set laterality', () => {
  it('keeps the supported side values in their documented order without mutation', () => {
    const before = [...EXERCISE_SET_SIDES]

    expect(EXERCISE_SET_SIDES).toEqual(['left', 'right'])
    expect(EXERCISE_SET_SIDES).toHaveLength(2)
    expect(normalizeExerciseSetSide('left')).toBe('left')
    expect(normalizeExerciseSetSide('right')).toBe('right')
    expect(EXERCISE_SET_SIDES).toEqual(before)
  })

  it.each(['left', 'right'] as const)('returns the supported %s side unchanged', (side) => {
    expect(normalizeExerciseSetSide(side)).toBe(side)
  })

  it('keeps bilateral and legacy omitted sides as null', () => {
    expect(normalizeExerciseSetSide(null)).toBeNull()
    expect(normalizeExerciseSetSide(undefined)).toBeNull()
  })

  it.each([null, undefined, '', ' ', 'LEFT', 'Right', ' left ', 'center', 0, 42, {}, []])(
    'normalizes malformed side input #%# to null',
    (value) => {
      expect(normalizeExerciseSetSide(value)).toBeNull()
    },
  )
})
