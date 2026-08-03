import { describe, expect, it } from 'vitest'
import {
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
    expect(activityModeForWorkoutExercise({ category: 'cardio' }, { targetDurationS: 30 })).toBe('cardio')
  })

  it('formats duration as minutes and seconds', () => {
    expect(formatActivityDuration(0)).toBe('0:00')
    expect(formatActivityDuration(65.9)).toBe('1:05')
    expect(formatActivityDuration(Number.NaN)).toBe('0:00')
  })

  it('normalizes positive timer input and rejects invalid values', () => {
    expect(activityDurationFromInput(65.9)).toBe(65)
    expect(activityDurationFromInput(0)).toBeNull()
    expect(activityDurationFromInput(null)).toBeNull()
    expect(activityDurationFromInput(Number.POSITIVE_INFINITY)).toBeNull()
    expect(activityDurationFromInput(100000)).toBe(86400)
  })
})
