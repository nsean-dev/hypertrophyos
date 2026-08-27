import { describe, expect, it } from 'vitest'
import type { ExerciseSet, Workout } from '../types'
import { buildPreviousExerciseCandidates, selectPreviousExercisePerformance } from './previousPerformance'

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

/*
 * The hook that feeds this had no coverage, which is how it kept issuing two queries per
 * historical occurrence - on every ExerciseLogCard, re-running on every logged set. Batching the
 * reads is only safe if the exclusions survive exactly, so these pin the rules rather than the
 * shape.
 */
describe('buildPreviousExerciseCandidates', () => {
  const current = { id: 'we_current', workoutId: 'w_current' }
  const done = (id: string): Workout => ({ ...baseWorkout, id, status: 'completed' })
  const setFor = (id: string, slot: string, loggedAt: number): ExerciseSet => ({
    ...set,
    id,
    workoutExerciseId: slot,
    loggedAt,
  })

  it('groups sets from past completed sessions', () => {
    const candidates = buildPreviousExerciseCandidates(
      [{ id: 'we_a', workoutId: 'w_a' }],
      new Map([['w_a', done('w_a')]]),
      new Map([['we_a', [setFor('s1', 'we_a', 10)]]]),
      current,
    )
    expect(candidates).toHaveLength(1)
    expect(candidates[0].workout.id).toBe('w_a')
    expect(candidates[0].sets).toHaveLength(1)
  })

  it('excludes the slot being viewed and its whole workout', () => {
    const candidates = buildPreviousExerciseCandidates(
      [
        { id: 'we_current', workoutId: 'w_current' },
        { id: 'we_sibling', workoutId: 'w_current' },
      ],
      new Map([['w_current', done('w_current')]]),
      new Map([
        ['we_current', [setFor('s1', 'we_current', 10)]],
        ['we_sibling', [setFor('s2', 'we_sibling', 11)]],
      ]),
      current,
    )
    expect(candidates).toEqual([])
  })

  it('excludes workouts that are not completed, and slots that were not fetched', () => {
    const candidates = buildPreviousExerciseCandidates(
      [
        { id: 'we_in_progress', workoutId: 'w_in_progress' },
        { id: 'we_missing', workoutId: 'w_missing' },
      ],
      new Map([['w_in_progress', { ...baseWorkout, id: 'w_in_progress', status: 'in_progress' as const }]]),
      new Map([['we_in_progress', [setFor('s1', 'we_in_progress', 10)]]]),
      current,
    )
    expect(candidates).toEqual([])
  })

  it('excludes a slot with no logged sets', () => {
    const candidates = buildPreviousExerciseCandidates(
      [{ id: 'we_empty', workoutId: 'w_a' }],
      new Map([['w_a', done('w_a')]]),
      new Map([['we_empty', []]]),
      current,
    )
    expect(candidates).toEqual([])
  })

  it('merges two slots from the same session into one candidate', () => {
    const candidates = buildPreviousExerciseCandidates(
      [
        { id: 'we_a1', workoutId: 'w_a' },
        { id: 'we_a2', workoutId: 'w_a' },
      ],
      new Map([['w_a', done('w_a')]]),
      new Map([
        ['we_a1', [setFor('s1', 'we_a1', 10)]],
        ['we_a2', [setFor('s2', 'we_a2', 11)]],
      ]),
      current,
    )
    expect(candidates).toHaveLength(1)
    expect(candidates[0].sets).toHaveLength(2)
  })

  it('does not mutate the caller-supplied set arrays', () => {
    const slotSets = [setFor('s1', 'we_a1', 10)]
    buildPreviousExerciseCandidates(
      [
        { id: 'we_a1', workoutId: 'w_a' },
        { id: 'we_a2', workoutId: 'w_a' },
      ],
      new Map([['w_a', done('w_a')]]),
      new Map([['we_a1', slotSets], ['we_a2', [setFor('s2', 'we_a2', 11)]]]),
      current,
    )
    expect(slotSets).toHaveLength(1)
  })
})
