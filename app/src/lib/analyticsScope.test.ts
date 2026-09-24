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

  it('returns every logged row for the undefined all-workouts scope', () => {
    const allSets = [...sets, set('orphan-set', 'missing-slot')]

    expect(selectAnalyticsSets(allSets, [], [], undefined)).toBe(allSets)
  })

  it('keeps an unavailable null scope empty even when matching program data exists', () => {
    expect(selectAnalyticsSets(sets, workoutExercises, workouts, null)).toEqual([])
  })

  it('excludes sets with missing workout or workout-exercise parents', () => {
    const scopedWorkouts = [workout('program-workout', 'program-1')]
    const scopedWorkoutExercises = [
      workoutExercise('program-slot', 'program-workout'),
      workoutExercise('orphan-slot', 'missing-workout'),
    ]
    const scopedSets = [
      set('program-set', 'program-slot'),
      set('orphan-workout-set', 'orphan-slot'),
      set('missing-slot-set', 'missing-slot'),
    ]

    expect(selectAnalyticsSets(scopedSets, scopedWorkoutExercises, scopedWorkouts, 'program-1')).toEqual([
      scopedSets[0],
    ])
  })

  it('excludes complete rows belonging to unrelated programs', () => {
    const scopedWorkouts = [
      workout('program-workout', 'program-1'),
      workout('other-program-workout', 'program-2'),
      workout('manual-workout', null),
    ]
    const scopedWorkoutExercises = [
      workoutExercise('program-slot', 'program-workout'),
      workoutExercise('other-program-slot', 'other-program-workout'),
      workoutExercise('manual-slot', 'manual-workout'),
    ]
    const scopedSets = [
      set('program-set', 'program-slot'),
      set('other-program-set', 'other-program-slot'),
      set('manual-set', 'manual-slot'),
    ]

    expect(selectAnalyticsSets(scopedSets, scopedWorkoutExercises, scopedWorkouts, 'program-1')).toEqual([
      scopedSets[0],
    ])
  })

  it('does not duplicate output when parent rows repeat and keeps repeated parent ids', () => {
    const programWorkout = workout('program-workout', 'program-1')
    const programSlot = workoutExercise('program-slot', 'program-workout')
    const firstSet = set('program-set-1', 'program-slot')
    const secondSet = set('program-set-2', 'program-slot')
    const scopedSets = [firstSet, secondSet]

    expect(selectAnalyticsSets(
      scopedSets,
      [programSlot, programSlot],
      [programWorkout, programWorkout],
      'program-1',
    )).toEqual(scopedSets)
  })

  it('does not mutate source arrays while selecting any scope', () => {
    const sourceWorkouts = [workout('other-workout', null), workout('program-workout', 'program-1')]
    const sourceWorkoutExercises = [
      workoutExercise('other-slot', 'other-workout'),
      workoutExercise('program-slot', 'program-workout'),
    ]
    const sourceSets = [set('other-set', 'other-slot'), set('program-set', 'program-slot')]
    const before = structuredClone({ sourceSets, sourceWorkoutExercises, sourceWorkouts })

    expect(selectAnalyticsSets(sourceSets, sourceWorkoutExercises, sourceWorkouts, 'program-1')).toEqual([
      sourceSets[1],
    ])
    expect(selectAnalyticsSets(sourceSets, sourceWorkoutExercises, sourceWorkouts, undefined)).toBe(sourceSets)
    expect(selectAnalyticsSets(sourceSets, sourceWorkoutExercises, sourceWorkouts, null)).toEqual([])
    expect(sourceSets).toEqual(before.sourceSets)
    expect(sourceWorkoutExercises).toEqual(before.sourceWorkoutExercises)
    expect(sourceWorkouts).toEqual(before.sourceWorkouts)
  })

  it('returns empty results for empty inputs without requiring parent rows', () => {
    const emptySets: ExerciseSet[] = []
    const emptyWorkoutExercises: WorkoutExercise[] = []
    const emptyWorkouts: Workout[] = []

    expect(selectAnalyticsSets(emptySets, emptyWorkoutExercises, emptyWorkouts, undefined)).toBe(emptySets)
    expect(selectAnalyticsSets(emptySets, emptyWorkoutExercises, emptyWorkouts, null)).toEqual([])
    expect(selectAnalyticsSets(emptySets, emptyWorkoutExercises, emptyWorkouts, 'program-1')).toEqual([])
  })
})
