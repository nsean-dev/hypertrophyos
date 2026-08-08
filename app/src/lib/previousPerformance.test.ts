import { describe, expect, it } from 'vitest'
import type { ExerciseSet, Workout } from '../types'
import { selectPreviousExercisePerformance } from './previousPerformance'

const baseWorkout: Workout = {
  id: 'workout',
  name: 'Workout',
  status: 'completed',
  source: 'manual',
  startedAt: 1,
  completedAt: 2,
  programId: null,
  programTemplateId: null,
  programCycleIndex: null,
}

const set: ExerciseSet = {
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
  loggedAt: 2,
}

describe('selectPreviousExercisePerformance', () => {
  it('returns the newest completed session and excludes the current workout', () => {
    const previous = {
      workout: { ...baseWorkout, id: 'previous', name: 'Previous Push', completedAt: 20 },
      sets: [{ ...set, id: 'previous-set' }],
    }
    const older = {
      workout: { ...baseWorkout, id: 'older', name: 'Older Push', completedAt: 10 },
      sets: [{ ...set, id: 'older-set' }],
    }
    const current = {
      workout: { ...baseWorkout, id: 'current', name: 'Current Push', completedAt: 30 },
      sets: [{ ...set, id: 'current-set' }],
    }

    expect(selectPreviousExercisePerformance([older, current, previous], 'current')).toEqual({
      workoutId: 'previous',
      workoutName: 'Previous Push',
      date: 20,
      sets: previous.sets,
    })
  })

  it('ignores in-progress and empty sessions', () => {
    expect(selectPreviousExercisePerformance([
      {
        workout: { ...baseWorkout, id: 'active', status: 'in_progress' },
        sets: [set],
      },
      {
        workout: { ...baseWorkout, id: 'empty', completedAt: 30 },
        sets: [],
      },
    ], 'current')).toBeNull()
  })

  it('uses the latest logged set when a legacy session has no workout timestamps', () => {
    const legacy = {
      workout: { ...baseWorkout, id: 'legacy', completedAt: null, startedAt: null },
      sets: [{ ...set, loggedAt: 42 }],
    }

    expect(selectPreviousExercisePerformance([legacy], 'current')?.date).toBe(42)
  })

  it('excludes future sessions and rows at an explicit as-of boundary', () => {
    const asOf = 10
    const current = {
      workout: { ...baseWorkout, id: 'as-of', completedAt: asOf },
      sets: [
        { ...set, id: 'as-of-set', loggedAt: asOf },
        { ...set, id: 'future-row', loggedAt: asOf + 1 },
      ],
    }
    const future = {
      workout: { ...baseWorkout, id: 'future', completedAt: asOf + 1 },
      sets: [{ ...set, id: 'future-session-set', loggedAt: asOf + 1 }],
    }

    expect(selectPreviousExercisePerformance([future, current], 'active', asOf)).toEqual({
      workoutId: 'as-of',
      workoutName: 'Workout',
      date: asOf,
      sets: [current.sets[0]],
    })
  })
})
