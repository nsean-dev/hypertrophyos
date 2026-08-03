import { describe, expect, it } from 'vitest'
import { summarizeTopExercises } from './exerciseInsights'
import type { ExerciseSet } from '../types'

function set(partial: Partial<ExerciseSet>): ExerciseSet {
  return {
    id: 'set',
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

describe('exercise insights', () => {
  it('ranks working exercises by volume including bodyweight proxy load', () => {
    const result = summarizeTopExercises(
      [
        set({ id: 'bench-1', workoutExerciseId: 'bench', reps: 8, weightKg: 80 }),
        set({ id: 'bench-2', workoutExerciseId: 'bench', reps: 8, weightKg: 80 }),
        set({ id: 'pushup-1', workoutExerciseId: 'pushups', reps: 20, weightKg: null }),
        set({ id: 'warmup', workoutExerciseId: 'bench', isWarmup: true }),
        set({ id: 'timed', workoutExerciseId: 'pushups', reps: null, weightKg: null, durationS: 60 }),
      ],
      new Map([
        ['bench', 'Barbell_Bench_Press_-_Medium_Grip'],
        ['pushups', 'Pushups'],
      ]),
      new Map([
        ['Barbell_Bench_Press_-_Medium_Grip', 'Bench press'],
        ['Pushups', 'Push-ups'],
      ]),
      80,
    )

    expect(result).toEqual([
      {
        exerciseId: 'Barbell_Bench_Press_-_Medium_Grip',
        exerciseName: 'Bench press',
        workingSets: 2,
        reps: 16,
        volumeKg: 1280,
      },
      {
        exerciseId: 'Pushups',
        exerciseName: 'Push-ups',
        workingSets: 1,
        reps: 20,
        volumeKg: 1040,
      },
    ])
  })

  it('uses deterministic tie breaks and ignores unknown or non-positive rows', () => {
    const result = summarizeTopExercises(
      [
        set({ id: 'z', workoutExerciseId: 'z', reps: 10, weightKg: 50 }),
        set({ id: 'a', workoutExerciseId: 'a', reps: 10, weightKg: 50 }),
        set({ id: 'zero', workoutExerciseId: 'a', reps: 0 }),
        set({ id: 'unknown', workoutExerciseId: 'unknown', reps: 10, weightKg: 100 }),
      ],
      new Map([
        ['z', 'Barbell_Bench_Press_-_Medium_Grip'],
        ['a', 'Dumbbell_Bench_Press'],
      ]),
      new Map([
        ['Barbell_Bench_Press_-_Medium_Grip', 'Zed lift'],
        ['Dumbbell_Bench_Press', 'A lift'],
      ]),
      80,
      1,
    )

    expect(result).toEqual([
      {
        exerciseId: 'Dumbbell_Bench_Press',
        exerciseName: 'A lift',
        workingSets: 1,
        reps: 10,
        volumeKg: 500,
      },
    ])
  })
})
