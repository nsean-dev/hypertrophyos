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

  it('formats duration as minutes and seconds', () => {
    expect(formatActivityDuration(0)).toBe('0:00')
    expect(formatActivityDuration(-1)).toBe('0:00')
    expect(formatActivityDuration(59.9)).toBe('0:59')
    expect(formatActivityDuration(60)).toBe('1:00')
    expect(formatActivityDuration(65.9)).toBe('1:05')
    expect(formatActivityDuration(Number.NaN)).toBe('0:00')
    expect(formatActivityDuration(Number.POSITIVE_INFINITY)).toBe('0:00')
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

  it('floors fractional durations at the 24-hour cap boundary', () => {
    const cap = ACTIVITY_CONFIG.maxTimerSeconds

    expect(activityDurationFromInput(cap - 0.1)).toBe(cap - 1)
    expect(activityDurationFromInput(cap + 0.9)).toBe(cap)
  })
})
