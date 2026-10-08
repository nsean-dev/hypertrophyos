import { describe, expect, it } from 'vitest'
import { findExerciseByName, getExercise } from '../db/content'
import {
  listOnDemandWorkouts,
  ON_DEMAND_WORKOUTS,
  resolveOnDemandWorkoutDefinition,
  resolveOnDemandWorkout,
} from './onDemandWorkouts'

describe('on-demand workout catalog', () => {
  it('keeps the authored slugs stable and unique', () => {
    expect(ON_DEMAND_WORKOUTS.map((workout) => workout.slug)).toEqual([
      'bodyweight-foundation',
      'quick-bodyweight-strength',
      'minimal-upper-body',
      'lower-body-core',
      'dumbbell-foundation',
      'full-body-dumbbell',
      'resistance-band-basics',
      'barbell-basics',
      'pull-and-arms',
      'kettlebell-conditioning',
      'cable-push-and-triceps',
      'barbell-lower-body',
      'dumbbell-lower-and-pull',
      'bodyweight-core-conditioning',
      'steady-cardio-starter',
      'cardio-interval-rounds',
      'mobility-reset',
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
        if (exercise.targetDurationS != null) {
          expect(exercise.targetDurationS).toBeGreaterThan(0)
          expect(exercise.targetSets).toBeGreaterThan(0)
          expect(exercise.targetReps).toBeNull()
        } else {
          expect(exercise.targetSets).toBeGreaterThan(0)
          expect(exercise.targetReps).toBeGreaterThan(0)
        }
        expect(exercise.restSeconds).toBeGreaterThan(0)
      }
    }
  })

  it('keeps timed cardio and stretching entries in the activity prescription shape', () => {
    for (const [slug, category] of [
      ['steady-cardio-starter', 'cardio'],
      ['mobility-reset', 'stretching'],
    ] as const) {
      const workout = resolveOnDemandWorkout(slug)
      expect(workout).toBeDefined()
      expect(workout?.exercises.every((exercise) => exercise.targetDurationS != null)).toBe(true)
      expect(workout?.exercises.every((exercise) => exercise.targetSets === 1)).toBe(true)
      expect(workout?.exercises.every((exercise) => exercise.targetReps === null)).toBe(true)
      expect(workout?.exercises.every((exercise) => getExercise(exercise.exerciseId)?.category === category)).toBe(true)
    }
  })

  it('resolves a fixed multi-round timed cardio preset through the activity contract', () => {
    const workout = resolveOnDemandWorkout('cardio-interval-rounds')
    const exercise = workout?.exercises[0]

    expect(exercise).toMatchObject({
      targetSets: 6,
      targetReps: null,
      targetDurationS: 45,
    })
    expect(getExercise(exercise?.exerciseId ?? '')?.category).toBe('cardio')
  })

  it('returns no workout for an unknown slug', () => {
    expect(resolveOnDemandWorkout('not-a-real-workout')).toBeUndefined()
  })

  it('hides the whole entry when any referenced exercise is unavailable', () => {
    const definition = ON_DEMAND_WORKOUTS[0]
    const missingName = definition.exercises[1].exerciseName

    const resolved = resolveOnDemandWorkoutDefinition(
      definition,
      (name) => name === missingName ? undefined : findExerciseByName(name),
    )

    expect(resolved).toBeNull()
  })

  it('hides malformed authored entries instead of resolving unsafe prescriptions', () => {
    const source = structuredClone(ON_DEMAND_WORKOUTS[0])
    const empty = { ...source, exercises: [] }
    const zeroSets = {
      ...source,
      exercises: source.exercises.map((exercise, index) =>
        index === 0 ? { ...exercise, targetSets: 0 } : exercise,
      ),
    }
    const timedStrength = {
      ...source,
      exercises: source.exercises.map((exercise, index) =>
        index === 0 ? { ...exercise, targetReps: null, targetDurationS: 30 } : exercise,
      ),
    }

    expect(resolveOnDemandWorkoutDefinition({ ...source, durationMin: 0 })).toBeNull()
    expect(resolveOnDemandWorkoutDefinition(empty)).toBeNull()
    expect(resolveOnDemandWorkoutDefinition(zeroSets)).toBeNull()
    expect(resolveOnDemandWorkoutDefinition(timedStrength)).toBeNull()
  })
})
