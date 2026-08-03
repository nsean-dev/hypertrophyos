import { describe, expect, it } from 'vitest'
import {
  listOnDemandWorkouts,
  ON_DEMAND_WORKOUTS,
  resolveOnDemandWorkout,
} from './onDemandWorkouts'

describe('on-demand workout catalog', () => {
  it('keeps the authored slugs stable and unique', () => {
    expect(ON_DEMAND_WORKOUTS.map((workout) => workout.slug)).toEqual([
      'bodyweight-foundation',
      'minimal-upper-body',
      'lower-body-core',
      'dumbbell-foundation',
      'full-body-dumbbell',
      'barbell-basics',
      'pull-and-arms',
      'kettlebell-conditioning',
      'cable-push-and-triceps',
      'barbell-lower-body',
      'dumbbell-lower-and-pull',
      'bodyweight-core-conditioning',
    ])
    expect(new Set(ON_DEMAND_WORKOUTS.map((workout) => workout.slug)).size).toBe(
      ON_DEMAND_WORKOUTS.length,
    )
  })

  it('resolves every bundled exercise reference without partial sessions', () => {
    const workouts = listOnDemandWorkouts()

    expect(workouts).toHaveLength(ON_DEMAND_WORKOUTS.length)
    for (const workout of workouts) {
      expect(workout.slug).toBeTruthy()
      expect(workout.exercises.length).toBeGreaterThan(0)
      for (const exercise of workout.exercises) {
        expect(exercise.exerciseId).toBeTruthy()
        expect(exercise.targetSets).toBeGreaterThan(0)
        expect(exercise.targetReps).toBeGreaterThan(0)
        expect(exercise.restSeconds).toBeGreaterThan(0)
      }
    }
  })

  it('returns no workout for an unknown slug', () => {
    expect(resolveOnDemandWorkout('not-a-real-workout')).toBeUndefined()
  })
})
