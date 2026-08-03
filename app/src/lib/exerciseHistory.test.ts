import { describe, expect, it } from 'vitest'
import { summarizeExerciseHistory } from './exerciseHistory'
import type { ExerciseSet } from '../types'

function set(overrides: Partial<ExerciseSet> = {}): ExerciseSet {
  return {
    id: 'set',
    workoutExerciseId: 'we',
    setIndex: 0,
    reps: 8,
    weightKg: 80,
    durationS: null,
    distanceM: null,
    incline: null,
    resistance: null,
    isWarmup: false,
    note: null,
    multiplier: 1,
    rir: null,
    hitFailure: false,
    loggedAt: 0,
    ...overrides,
  }
}

describe('summarizeExerciseHistory', () => {
  it('summarizes loaded working sets and excludes warm-ups, timed rows, and invalid reps', () => {
    const summary = summarizeExerciseHistory(
      [
        set({ id: 'bench', reps: 8, weightKg: 80 }),
        set({ id: 'dumbbells', reps: 10, weightKg: 20, multiplier: 2 }),
        set({ id: 'warmup', reps: 12, weightKg: 40, isWarmup: true }),
        set({ id: 'timed', reps: null, weightKg: null, durationS: 60 }),
        set({ id: 'zero', reps: 0 }),
      ],
      'Barbell_Bench_Press_-_Medium_Grip',
      80,
    )

    expect(summary).toEqual({
      totalVolumeKg: 1040,
      bestSetVolumeKg: 640,
      heaviestWeightKg: 80,
      totalReps: 18,
      bestSetReps: 10,
      totalSets: 2,
    })
  })

  it('includes the shared bodyweight proxy in volume while keeping external weight at zero', () => {
    expect(summarizeExerciseHistory([set({ reps: 10, weightKg: null })], 'Pushups', 80)).toEqual({
      totalVolumeKg: 520,
      bestSetVolumeKg: 520,
      heaviestWeightKg: 0,
      totalReps: 10,
      bestSetReps: 10,
      totalSets: 1,
    })
  })
})
