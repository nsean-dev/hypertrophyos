import { describe, expect, it } from 'vitest'
import { summarizeProgramCycleComparison } from './programCycleComparison'
import type { ExerciseSet, Workout, WorkoutExercise } from '../types'

function workout(partial: Partial<Workout>): Workout {
  return {
    id: 'workout',
    name: 'Program day',
    status: 'completed',
    source: 'program',
    startedAt: 1,
    completedAt: 2,
    programId: 'program-1',
    programTemplateId: 'template-1',
    programCycleIndex: 0,
    generationReasons: [],
    ...partial,
  }
}

function slot(partial: Partial<WorkoutExercise>): WorkoutExercise {
  return {
    id: 'slot',
    workoutId: 'workout',
    exerciseId: 'Barbell_Bench_Press_-_Medium_Grip',
    orderIndex: 0,
    isFocus: false,
    supersetGroup: null,
    targetSets: 3,
    targetReps: 8,
    targetWeightKg: 80,
    restSeconds: 90,
    progressionAction: null,
    progressionReasons: [],
    selectionReasons: [],
    ...partial,
  }
}

function set(partial: Partial<ExerciseSet>): ExerciseSet {
  return {
    id: 'set',
    workoutExerciseId: 'slot',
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
    ...partial,
  }
}

describe('program cycle comparison', () => {
  it('uses the latest two cycles with logged work and includes active sessions', () => {
    const result = summarizeProgramCycleComparison(
      'program-1',
      [
        workout({ id: 'cycle-0', programCycleIndex: 0, status: 'completed' }),
        workout({ id: 'cycle-1', programCycleIndex: 1, status: 'in_progress' }),
        workout({ id: 'other-program', programId: 'program-2', programCycleIndex: 9 }),
        workout({ id: 'planned', status: 'planned', programCycleIndex: 2 }),
      ],
      [
        slot({ id: 'slot-0', workoutId: 'cycle-0' }),
        slot({ id: 'slot-1', workoutId: 'cycle-1' }),
        slot({ id: 'slot-1-bw', workoutId: 'cycle-1', exerciseId: 'Pushups' }),
        slot({ id: 'slot-other', workoutId: 'other-program' }),
        slot({ id: 'slot-planned', workoutId: 'planned' }),
      ],
      [
        set({ id: 'c0-1', workoutExerciseId: 'slot-0' }),
        set({ id: 'c0-warmup', workoutExerciseId: 'slot-0', isWarmup: true }),
        set({ id: 'c0-timed', workoutExerciseId: 'slot-0', reps: null, weightKg: null, durationS: 60 }),
        set({ id: 'c1-1', workoutExerciseId: 'slot-1', reps: 10, weightKg: 50 }),
        set({ id: 'c1-2', workoutExerciseId: 'slot-1', reps: 10, weightKg: 50 }),
        set({ id: 'c1-bw', workoutExerciseId: 'slot-1-bw', reps: 10, weightKg: null }),
        set({ id: 'other', workoutExerciseId: 'slot-other', weightKg: 100 }),
        set({ id: 'unknown', workoutExerciseId: 'unknown', weightKg: 200 }),
      ],
      80,
    )

    expect(result).toEqual({
      latest: {
        cycleIndex: 1,
        workoutCount: 1,
        workingSets: 3,
        reps: 30,
        volumeKg: 1520,
      },
      previous: {
        cycleIndex: 0,
        workoutCount: 1,
        workingSets: 1,
        reps: 8,
        volumeKg: 640,
      },
    })
  })

  it('returns one latest cycle when no earlier cycle has logged work', () => {
    expect(summarizeProgramCycleComparison(
      'program-1',
      [workout({ id: 'cycle-2', programCycleIndex: 2 })],
      [slot({ id: 'slot-2', workoutId: 'cycle-2' })],
      [set({ workoutExerciseId: 'slot-2' })],
      80,
    )).toEqual({
      latest: {
        cycleIndex: 2,
        workoutCount: 1,
        workingSets: 1,
        reps: 8,
        volumeKg: 640,
      },
      previous: null,
    })
  })

  it('skips empty cycle gaps and compares cycles with unequal sessions and set counts', () => {
    const result = summarizeProgramCycleComparison(
      'program-1',
      [
        workout({ id: 'cycle-0', programCycleIndex: 0 }),
        workout({ id: 'cycle-1-empty', programCycleIndex: 1 }),
        workout({ id: 'cycle-2-a', programCycleIndex: 2 }),
        workout({ id: 'cycle-2-b', programCycleIndex: 2, status: 'in_progress', completedAt: null }),
      ],
      [
        slot({ id: 'slot-0', workoutId: 'cycle-0' }),
        slot({ id: 'slot-1-empty', workoutId: 'cycle-1-empty' }),
        slot({ id: 'slot-2-a', workoutId: 'cycle-2-a' }),
        slot({ id: 'slot-2-b', workoutId: 'cycle-2-b' }),
      ],
      [
        set({ id: 'cycle-0-set', workoutExerciseId: 'slot-0' }),
        set({ id: 'cycle-1-warmup', workoutExerciseId: 'slot-1-empty', isWarmup: true }),
        set({ id: 'cycle-2-a-1', workoutExerciseId: 'slot-2-a', reps: 6, weightKg: 100 }),
        set({ id: 'cycle-2-a-2', workoutExerciseId: 'slot-2-a', reps: 6, weightKg: 100 }),
        set({ id: 'cycle-2-b-1', workoutExerciseId: 'slot-2-b', reps: 10, weightKg: 50 }),
      ],
      80,
    )

    expect(result).toEqual({
      latest: {
        cycleIndex: 2,
        workoutCount: 2,
        workingSets: 3,
        reps: 22,
        volumeKg: 1700,
      },
      previous: {
        cycleIndex: 0,
        workoutCount: 1,
        workingSets: 1,
        reps: 8,
        volumeKg: 640,
      },
    })
  })

  it('ignores future workout and set rows while keeping the exact boundary', () => {
    const asOf = 100
    const result = summarizeProgramCycleComparison(
      'program-1',
      [
        workout({ id: 'visible', programCycleIndex: 0, startedAt: 1, completedAt: asOf }),
        workout({ id: 'future-workout', programCycleIndex: 2, startedAt: asOf + 1, completedAt: asOf + 2 }),
      ],
      [
        slot({ id: 'visible-slot', workoutId: 'visible' }),
        slot({ id: 'future-slot', workoutId: 'future-workout' }),
      ],
      [
        set({ id: 'boundary', workoutExerciseId: 'visible-slot', loggedAt: asOf }),
        set({ id: 'future-set', workoutExerciseId: 'visible-slot', loggedAt: asOf + 1 }),
        set({ id: 'future-workout-set', workoutExerciseId: 'future-slot', loggedAt: asOf }),
      ],
      80,
      asOf,
    )

    expect(result).toEqual({
      latest: {
        cycleIndex: 0,
        workoutCount: 1,
        workingSets: 1,
        reps: 8,
        volumeKg: 640,
      },
      previous: null,
    })
  })

  it('returns null when the selected program has no valid logged work', () => {
    expect(summarizeProgramCycleComparison('program-1', [], [], [], 80)).toBeNull()
  })

  it('ignores malformed timestamps, rep counts, timed rows, and non-finite loads', () => {
    const result = summarizeProgramCycleComparison(
      'program-1',
      [workout({ id: 'cycle-0', programCycleIndex: 0 })],
      [slot({ id: 'slot-0', workoutId: 'cycle-0' })],
      [
        set({ id: 'valid', workoutExerciseId: 'slot-0', loggedAt: 10 }),
        set({ id: 'invalid-time', workoutExerciseId: 'slot-0', loggedAt: Number.NaN }),
        set({ id: 'invalid-reps', workoutExerciseId: 'slot-0', reps: Number.POSITIVE_INFINITY }),
        set({ id: 'timed-with-reps', workoutExerciseId: 'slot-0', setType: 'timed', durationS: 60 }),
        set({ id: 'invalid-load', workoutExerciseId: 'slot-0', weightKg: Number.POSITIVE_INFINITY }),
      ],
      80,
      10,
    )

    expect(result?.latest).toEqual({
      cycleIndex: 0,
      workoutCount: 1,
      workingSets: 1,
      reps: 8,
      volumeKg: 640,
    })
    expect(Object.values(result!.latest).every(Number.isFinite)).toBe(true)
    expect(summarizeProgramCycleComparison(
      'program-1',
      [workout({ id: 'cycle-0', programCycleIndex: 0 })],
      [slot({ id: 'slot-0', workoutId: 'cycle-0' })],
      [set({ workoutExerciseId: 'slot-0' })],
      80,
      Number.NaN,
    )).toBeNull()
  })
})
