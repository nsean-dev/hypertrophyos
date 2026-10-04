import { describe, expect, it } from 'vitest'
import type { ExerciseSet, Workout, WorkoutExercise } from '../types'
import { countCompletedExerciseSessions, sortLibraryExercises } from './exerciseFrequency'

const NOW = 1_000

function workout(id: string, status: Workout['status'] = 'completed', completedAt = 100): Workout {
  return {
    id, name: id, status, source: 'manual', startedAt: 50, completedAt,
    programId: null, programTemplateId: null, programCycleIndex: null,
  }
}

function slot(id: string, workoutId: string, exerciseId: string): WorkoutExercise {
  return {
    id, workoutId, exerciseId, orderIndex: 0, isFocus: false, supersetGroup: null,
    targetSets: null, targetReps: null, targetWeightKg: null, restSeconds: null,
    progressionAction: null, progressionReasons: [],
  }
}

function set(workoutExerciseId: string, overrides: Partial<ExerciseSet> = {}): ExerciseSet {
  return {
    id: `${workoutExerciseId}-set`, workoutExerciseId, setIndex: 0, reps: 8,
    weightKg: 50, durationS: null, distanceM: null, incline: null, resistance: null,
    isWarmup: false, note: null, multiplier: 1, rir: null, hitFailure: false, loggedAt: 100,
    ...overrides,
  }
}

describe('completed exercise frequency', () => {
  it('counts each exercise once per completed workout, not once per slot or set', () => {
    const counts = countCompletedExerciseSessions(
      [workout('done-1'), workout('done-2'), workout('active', 'in_progress'), workout('future', 'completed', 1_001)],
      [slot('p1', 'done-1', 'press'), slot('p2', 'done-1', 'press'), slot('p3', 'done-2', 'press'),
        slot('p4', 'active', 'press'), slot('p5', 'future', 'press'), slot('s1', 'done-1', 'squat')],
      [set('p1'), set('p1', { id: 'p1-second', setIndex: 1 }), set('p2'), set('p3'),
        set('p4'), set('p5'), set('s1', { isWarmup: true })],
      NOW,
    )

    expect(counts.get('press')).toBe(2)
    expect(counts.has('squat')).toBe(false)
  })

  it('includes completed cardio/timed work but excludes empty, warm-up and future sets', () => {
    const counts = countCompletedExerciseSessions(
      [workout('done')],
      [slot('bike', 'done', 'stationary-bike'), slot('warm', 'done', 'press'),
        slot('empty', 'done', 'row'), slot('future', 'done', 'squat')],
      [set('bike', { reps: null, durationS: 900 }),
        set('warm', { setType: 'warmup', isWarmup: false }),
        set('empty', { reps: 0, weightKg: 100 }),
        set('future', { loggedAt: NOW + 1 })],
      NOW,
    )

    expect([...counts]).toEqual([['stationary-bike', 1]])
    expect(countCompletedExerciseSessions([workout('done')], [slot('bike', 'done', 'bike')],
      [set('bike', { reps: null, durationS: null, distanceM: 5, loggedAt: NOW })], NOW).get('bike')).toBe(1)
    expect(countCompletedExerciseSessions([workout('done')], [slot('bike', 'done', 'bike')],
      [set('bike')], Number.NaN).size).toBe(0)
  })

  it('sorts the full pool by completed sessions, then A–Z; A–Z remains available', () => {
    const exercises = [
      { id: 'bike', name: 'Stationary Bike' },
      { id: 'squat', name: 'Bodyweight Squat' },
      { id: 'press', name: 'Barbell Bench Press' },
      { id: 'curl', name: 'Barbell Curl' },
    ]
    const counts = new Map([['bike', 300], ['curl', 20]])

    expect(sortLibraryExercises(exercises, counts, 'most_completed').map((exercise) => exercise.id))
      .toEqual(['bike', 'curl', 'press', 'squat'])
    expect(sortLibraryExercises(exercises, counts, 'alphabetical').map((exercise) => exercise.id))
      .toEqual(['press', 'curl', 'squat', 'bike'])
    expect(exercises[0]?.id).toBe('bike') // input is not mutated
  })
})

describe('sortLibraryExercises staples', () => {
  const list = [
    { id: '3_4_Sit-Up', name: '3/4 Sit-Up' },
    { id: 'Barbell_Squat', name: 'Barbell Squat' },
    { id: 'Ab_Crunch_Machine', name: 'Ab Crunch Machine' },
    { id: 'Barbell_Bench_Press_-_Medium_Grip', name: 'Barbell Bench Press - Medium Grip' },
  ]

  it('puts staple lifts before other equal-count exercises, after anything used more', () => {
    const counts = new Map([['Ab_Crunch_Machine', 2]])
    expect(sortLibraryExercises(list, counts, 'most_completed').map((e) => e.id)).toEqual([
      'Ab_Crunch_Machine',
      'Barbell_Bench_Press_-_Medium_Grip',
      'Barbell_Squat',
      '3_4_Sit-Up',
    ])
  })

  it('leaves Name A-Z purely alphabetical', () => {
    expect(sortLibraryExercises(list, new Map(), 'alphabetical').map((e) => e.id)).toEqual([
      '3_4_Sit-Up',
      'Ab_Crunch_Machine',
      'Barbell_Bench_Press_-_Medium_Grip',
      'Barbell_Squat',
    ])
  })
})
