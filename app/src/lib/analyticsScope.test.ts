import { describe, expect, it } from 'vitest'
import { selectAnalyticsSets } from './analyticsScope'
import type { ExerciseSet, Workout, WorkoutExercise } from '../types'

function workout(id: string, programId: string | null): Workout {
  return {
    id,
    name: id,
    status: 'completed',
    source: programId ? 'program' : 'manual',
    startedAt: 1,
    completedAt: 2,
    programId,
    programTemplateId: null,
    programCycleIndex: null,
    generationReasons: [],
  }
}

function workoutExercise(id: string, workoutId: string): WorkoutExercise {
  return {
    id,
    workoutId,
    exerciseId: `exercise-${id}`,
    orderIndex: 0,
    isFocus: false,
    supersetGroup: null,
    targetSets: 3,
    targetReps: 8,
    targetWeightKg: 50,
    targetRir: null,
    targetDurationS: null,
    roundDurationsS: null,
    roundRestSeconds: null,
    warmupSets: null,
    restSeconds: 90,
    progressionAction: null,
    progressionReasons: [],
  }
}

function set(id: string, workoutExerciseId: string): ExerciseSet {
  return {
    id,
    workoutExerciseId,
    setIndex: 0,
    reps: 8,
    weightKg: 50,
    durationS: null,
    distanceM: null,
    incline: null,
    resistance: null,
    isWarmup: false,
    note: null,
    multiplier: 1,
    partialReps: null,
    rir: 2,
    hitFailure: false,
    loggedAt: 1,
  }
}

describe('selectAnalyticsSets', () => {
  const workouts = [workout('program-workout', 'program-1'), workout('other-workout', null)]
  const workoutExercises = [
    workoutExercise('program-slot', 'program-workout'),
    workoutExercise('other-slot', 'other-workout'),
  ]
  const sets = [set('program-set', 'program-slot'), set('other-set', 'other-slot')]

  it('keeps only sets linked to the selected program', () => {
    expect(selectAnalyticsSets(sets, workoutExercises, workouts, 'program-1')).toEqual([sets[0]])
  })

  it('preserves the all-workouts default and keeps an unavailable scope empty', () => {
    expect(selectAnalyticsSets(sets, workoutExercises, workouts, undefined)).toBe(sets)
    expect(selectAnalyticsSets(sets, workoutExercises, workouts, null)).toEqual([])
  })
})
