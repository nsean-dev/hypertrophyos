import { describe, expect, it } from 'vitest'
import {
  ACTIVITY_CONFIG,
  activityDurationFromInput,
  activityModeForExercise,
  activityModeForWorkoutExercise,
  formatActivityDuration,
} from './activity'

describe('activity helpers', () => {
  it('classifies cardio and stretching without changing strength exercises', () => {
    expect(activityModeForExercise({ category: 'cardio' })).toBe('cardio')
    expect(activityModeForExercise({ category: 'stretching' })).toBe('timed')
    expect(activityModeForExercise({ category: 'strength' })).toBeNull()
  })

  it('routes a generated strength duration target through timed logging', () => {
    expect(activityModeForWorkoutExercise({ category: 'strength' }, { targetDurationS: 30 })).toBe('timed')
    expect(activityModeForWorkoutExercise({ category: 'strength' }, { targetDurationS: null })).toBeNull()
    expect(activityModeForWorkoutExercise({ category: 'strength' }, { targetDurationS: 0 })).toBeNull()
    expect(activityModeForWorkoutExercise({ category: 'strength' }, { targetDurationS: -1 })).toBeNull()
    expect(activityModeForWorkoutExercise({ category: 'strength' }, { targetDurationS: Number.POSITIVE_INFINITY })).toBeNull()
    expect(activityModeForWorkoutExercise({ category: 'cardio' }, { targetDurationS: 30 })).toBe('cardio')
  })

  it('keeps explicit activity routing when no generated target is present', () => {
    expect(activityModeForWorkoutExercise({ category: 'stretching' }, { targetDurationS: null })).toBe('timed')
    expect(activityModeForWorkoutExercise({ category: 'cardio' }, { targetDurationS: null })).toBe('cardio')
  })

  it.each([
    ['cardio', 'cardio'],
    ['stretching', 'timed'],
  ] as const)('keeps %s routing ahead of every generated target shape', (category, mode) => {
    for (const targetDurationS of [undefined, null, 0, -1, 0.1, 60, NaN, Infinity, -Infinity]) {
      expect(activityModeForWorkoutExercise({ category }, { targetDurationS })).toBe(mode)
    }
  })

  it('requires a usable generated target for non-activity categories', () => {
    for (const category of ['strength', 'plyometrics', 'unknown']) {
      for (const targetDurationS of [undefined, null, 0, -1, NaN, Infinity, -Infinity]) {
        expect(activityModeForWorkoutExercise({ category }, { targetDurationS })).toBeNull()
      }
      for (const targetDurationS of [Number.MIN_VALUE, 0.1, 1, 60]) {
        expect(activityModeForWorkoutExercise({ category }, { targetDurationS })).toBe('timed')
      }
    }
  })

  it('formats duration as minutes and seconds', () => {
    expect(formatActivityDuration(0)).toBe('0:00')
    expect(formatActivityDuration(-1)).toBe('0:00')
    expect(formatActivityDuration(59.9)).toBe('0:59')
    expect(formatActivityDuration(60)).toBe('1:00')
    expect(formatActivityDuration(65.9)).toBe('1:05')
    expect(formatActivityDuration(Number.NaN)).toBe('0:00')
    expect(formatActivityDuration(Number.POSITIVE_INFINITY)).toBe('0:00')
    expect(formatActivityDuration(Number.NEGATIVE_INFINITY)).toBe('0:00')
    expect(formatActivityDuration(-Number.MIN_VALUE)).toBe('0:00')
  })

  it('preserves long imported durations instead of applying the timer-entry cap', () => {
    const examples = [
      [86461.9, '1441:01'],
      [172865.5, '2881:05'],
      [Number.MAX_SAFE_INTEGER, '150119987579016:31'],
      [1e21, '16666666666666666666:40'],
    ] as const
    for (const [seconds, expected] of examples) expect(formatActivityDuration(seconds)).toBe(expected)
  })

  it('keeps the largest finite elapsed duration decimal and numerically intact', () => {
    const formatted = formatActivityDuration(Number.MAX_VALUE)
    expect(formatted).toMatch(/^\d+:[0-5]\d$/)
    const [minutes, seconds] = formatted.split(':').map(BigInt)
    expect(minutes * 60n + seconds).toBe(BigInt(Number.MAX_VALUE))
  })

  it('normalizes positive timer input and rejects invalid values', () => {
    expect(activityDurationFromInput(65.9)).toBe(65)
    expect(activityDurationFromInput(0.1)).toBe(1)
    expect(activityDurationFromInput(0)).toBeNull()
    expect(activityDurationFromInput(-1)).toBeNull()
    expect(activityDurationFromInput(Number.NaN)).toBeNull()
    expect(activityDurationFromInput(null)).toBeNull()
    expect(activityDurationFromInput(Number.POSITIVE_INFINITY)).toBeNull()
    expect(activityDurationFromInput(Number.NEGATIVE_INFINITY)).toBeNull()
  })

  it('floors, bounds, and deterministically normalizes timer input at exact boundaries', () => {
    const cap = ACTIVITY_CONFIG.maxTimerSeconds
    const examples = [
      [Number.MIN_VALUE, 1], [0.999, 1], [1, 1], [1.999, 1],
      [cap - 1, cap - 1], [cap - 0.1, cap - 1], [cap, cap],
      [cap + 0.9, cap], [cap + 1, cap], [Number.MAX_VALUE, cap],
      [-Number.MIN_VALUE, null], [-0, null],
    ] as const
    for (const [input, expected] of examples) {
      expect(activityDurationFromInput(input)).toBe(expected)
      expect(activityDurationFromInput(input)).toBe(expected)
    }
  })
})
