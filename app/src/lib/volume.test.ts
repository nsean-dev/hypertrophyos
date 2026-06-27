import { describe, it, expect } from 'vitest'
import { effectiveLoad, totalVolumeKg, workingSetCount } from './volume'
import type { ExerciseSet } from '../types'

function set(partial: Partial<ExerciseSet>): ExerciseSet {
  return {
    id: 'x',
    workoutExerciseId: 'we',
    setIndex: 0,
    reps: 10,
    weightKg: 50,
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
    ...partial,
  }
}

describe('volume', () => {
  it('computes effective load as reps x weight x multiplier', () => {
    expect(effectiveLoad(set({ reps: 8, weightKg: 80, multiplier: 1 }))).toBe(640)
    // dumbbells: multiplier 2
    expect(effectiveLoad(set({ reps: 10, weightKg: 20, multiplier: 2 }))).toBe(400)
  })

  it('excludes warm-up sets from load', () => {
    expect(effectiveLoad(set({ isWarmup: true }))).toBe(0)
  })

  it('treats sets without reps/weight as zero load', () => {
    expect(effectiveLoad(set({ reps: null }))).toBe(0)
    expect(effectiveLoad(set({ weightKg: null }))).toBe(0)
  })

  it('sums working-set volume and counts working sets', () => {
    const sets = [
      set({ reps: 8, weightKg: 80 }), // 640
      set({ reps: 8, weightKg: 80, isWarmup: true }), // excluded
      set({ reps: 5, weightKg: 100 }), // 500
    ]
    expect(totalVolumeKg(sets)).toBe(1140)
    expect(workingSetCount(sets)).toBe(2)
  })
})
