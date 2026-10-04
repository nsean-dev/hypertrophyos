import { describe, it, expect } from 'vitest'
import { estimateCalories, estimateDurationMin, workoutDurationMin, CALORIES_CONFIG } from './calories'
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
    const sets = [
      set(),
      set({ id: 'w', isWarmup: true }),
      set({ id: 'typed-warmup', setType: 'warmup' }),
      set({ id: 'repless', reps: null }),
      set({ id: 'zero-reps', reps: 0 }),
      set({ id: 'negative-reps', reps: -1 }),
      set({ id: 'nan-reps', reps: Number.NaN }),
      set({ id: 'infinite-reps', reps: Number.POSITIVE_INFINITY }),
    ]
    expect(estimateCalories(sets, 80)).toBe(estimateCalories([set()], 80))
  })

  it.each([0, -1, Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY])(
    'returns zero for invalid bodyweight %s',
    (bodyweightKg) => {
      const calories = estimateCalories([set()], bodyweightKg)
      expect(calories).toBe(0)
      expect(Number.isFinite(calories)).toBe(true)
      expect(calories).toBeGreaterThanOrEqual(0)
    },
  )

  it('uses a real duration when provided', () => {
    const sets = [set()]
    const kcalPerMin = (CALORIES_CONFIG.met * 3.5 * 80) / 200
    expect(estimateCalories(sets, 80, 60)).toBe(Math.round(kcalPerMin * 60))
  })

  it('does not apply the resistance MET to mixed resistance and timed sessions', () => {
    const timedActivity = set({
      id: 'timed-activity',
      reps: null,
      weightKg: null,
      durationS: 600,
      setType: 'timed',
    })

    expect(estimateCalories([set(), timedActivity], 80, 60)).toBe(0)
  })

  it('does not apply the resistance MET to legacy duration rows in mixed sessions', () => {
    const legacyTimedActivity = set({
      id: 'legacy-timed-activity',
      reps: null,
      weightKg: null,
      durationS: 600,
    })

    expect(estimateCalories([set(), legacyTimedActivity], 80, 60)).toBe(0)
  })

  it.each([0, -1, Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY])(
    'falls back to the set-derived duration for invalid override %s',
    (durationMin) => {
      const sets = [set(), set({ id: 's2' })]
      const fallback = estimateCalories(sets, 80)
      expect(estimateCalories(sets, 80, durationMin)).toBe(fallback)
    },
  )

  it('uses custom config values for set-derived duration and calories', () => {
    const config = { met: 4, secondsPerSet: 30, restSeconds: 30 }
    const sets = [set(), set({ id: 's2' }), set({ id: 's3' })]
    expect(estimateDurationMin(sets.length, config)).toBe(3)
    expect(estimateCalories(sets, 70, undefined, config)).toBe(
      Math.round(((config.met * 3.5 * 70) / 200) * 3),
    )
  })

  it('rounds half calories up exactly after applying a positive duration override', () => {
    const config = { met: 1, secondsPerSet: 60, restSeconds: 0 }
    expect(estimateCalories([set()], 200, 1, config)).toBe(4)
  })

  it('is 0 with no bodyweight or no working sets', () => {
    expect(estimateCalories([set()], 0)).toBe(0)
    expect(estimateCalories([], 80)).toBe(0)
  })
})

describe('workoutDurationMin', () => {
  it('returns real minutes only for valid, ordered timestamps', () => {
    expect(workoutDurationMin(0, 30 * 60_000)).toBe(30)
    expect(workoutDurationMin(null, 1)).toBeUndefined()
    expect(workoutDurationMin(5, null)).toBeUndefined()
    expect(workoutDurationMin(10, 10)).toBeUndefined()
    expect(workoutDurationMin(20, 10)).toBeUndefined()
    expect(workoutDurationMin(Number.NaN, 10)).toBeUndefined()
  })
})
