import { describe, expect, it } from 'vitest'
import {
  listOnDemandWorkouts,
  ON_DEMAND_WORKOUTS,
  resolveOnDemandWorkout,
} from './onDemandWorkouts'

describe('on-demand workout catalog', () => {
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
