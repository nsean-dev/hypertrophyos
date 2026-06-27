import { describe, it, expect } from 'vitest'
import { estimateCalories, estimateDurationMin, CALORIES_CONFIG } from './calories'
import type { ExerciseSet } from '../types'

function set(over: Partial<ExerciseSet> = {}): ExerciseSet {
  return {
    id: 's',
    workoutExerciseId: 'we1',
    setIndex: 0,
    reps: 8,
    weightKg: 60,
    durationS: null,
    distanceM: null,
    incline: null,
    resistance: null,
    isWarmup: false,
    note: null,
    multiplier: 1,
    rir: null,
    hitFailure: false,
    loggedAt: 1,
    ...over,
  }
}

describe('calories', () => {
  it('estimates duration from working-set count', () => {
    // 16 sets x (40 + 75)s / 60 = ~30.7 min
    expect(estimateDurationMin(16)).toBeCloseTo(30.67, 1)
  })

  it('estimates kcal via the MET formula over set-derived duration', () => {
    const sets = Array.from({ length: 16 }, (_, i) => set({ id: `s${i}` }))
    // kcal/min = 5*3.5*80/200 = 7; 7 * 30.67 ~= 215
    expect(estimateCalories(sets, 80)).toBe(215)
  })

  it('excludes warm-ups and repless sets from the count', () => {
    const sets = [set(), set({ id: 'w', isWarmup: true }), set({ id: 'c', reps: null })]
    expect(estimateCalories(sets, 80)).toBe(estimateCalories([set()], 80))
  })

  it('uses a real duration when provided', () => {
    const sets = [set()]
    const kcalPerMin = (CALORIES_CONFIG.met * 3.5 * 80) / 200
    expect(estimateCalories(sets, 80, 60)).toBe(Math.round(kcalPerMin * 60))
  })

  it('is 0 with no bodyweight or no working sets', () => {
    expect(estimateCalories([set()], 0)).toBe(0)
    expect(estimateCalories([], 80)).toBe(0)
  })
})
