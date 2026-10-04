import { describe, expect, it } from 'vitest'
import type { ExerciseSet, Workout, WorkoutExercise } from '../types'
import {
  buildPreviousExerciseCandidates,
  selectPreviousExercisePerformance,
  type PreviousExerciseCandidate,
} from './previousPerformance'

const EXERCISE_ID = 'Barbell_Bench_Press_-_Medium_Grip'
const OTHER_EXERCISE_ID = 'Dumbbell_Bench_Press'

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

function exerciseSet(
  id: string,
  workoutExerciseId = 'we',
  loggedAt = 2,
  overrides: Partial<ExerciseSet> = {},
): ExerciseSet {
  return {
    id,
    workoutExerciseId,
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
    loggedAt,
    ...overrides,
  }
}

function candidate(
  id: string,
  completedAt: number | null,
  sets: ExerciseSet[],
  overrides: Partial<PreviousExerciseCandidate> = {},
): PreviousExerciseCandidate {
  return {
    workout: { ...baseWorkout, id, name: id, completedAt },
    exerciseId: EXERCISE_ID,
    sets,
    ...overrides,
  }
}

function selection(
  asOf = 100,
  currentWorkoutId = 'current',
  currentExerciseId = EXERCISE_ID,
) {
  return { asOf, currentWorkoutId, currentExerciseId }
}

describe('selectPreviousExercisePerformance', () => {
  it('returns the newest completed same-exercise session and excludes the current workout', () => {
    const previous = candidate('previous', 20, [exerciseSet('previous-set')])
    const older = candidate('older', 10, [exerciseSet('older-set')])
    const current = candidate('current', 30, [exerciseSet('current-set')])

    expect(selectPreviousExercisePerformance([older, current, previous], selection())).toEqual({
      workoutId: 'previous',
      workoutName: 'previous',
      date: 20,
      sets: previous.sets,
    })
  })

  it('ignores in-progress, empty, and unrelated-exercise sessions', () => {
    expect(selectPreviousExercisePerformance([
      candidate('active', 30, [exerciseSet('active-set')], {
        workout: { ...baseWorkout, id: 'active', status: 'in_progress' },
      }),
      candidate('empty', 30, []),
      candidate('other-exercise', 40, [exerciseSet('other-set')], {
        exerciseId: OTHER_EXERCISE_ID,
      }),
    ], selection())).toBeNull()
  })

  it('uses the latest eligible logged set when a legacy session has no workout timestamps', () => {
    const legacy = candidate('legacy', null, [
      exerciseSet('past', 'legacy-slot', 42),
      exerciseSet('future', 'legacy-slot', 101),
    ], {
      workout: { ...baseWorkout, id: 'legacy', completedAt: null, startedAt: null },
    })

    expect(selectPreviousExercisePerformance([legacy], selection())?.date).toBe(42)
  })

  it('excludes future sessions and rows while including the exact as-of boundary', () => {
    const asOf = 10
    const boundary = candidate('boundary', asOf, [
      exerciseSet('as-of-set', 'boundary-slot', asOf),
      exerciseSet('future-row', 'boundary-slot', asOf + 1),
    ])
    const future = candidate('future', asOf + 1, [
      exerciseSet('future-session-set', 'future-slot', asOf + 1),
    ])

    expect(selectPreviousExercisePerformance([future, boundary], selection(asOf))).toEqual({
      workoutId: 'boundary',
      workoutName: 'boundary',
      date: asOf,
      sets: [boundary.sets[0]],
    })
  })

  it('orders same-day sessions by exact time and breaks an exact tie by workout id', () => {
    const day = 1_700_000_000_000
    const morning = candidate('morning', day + 1_000, [exerciseSet('morning-set', 'morning-slot', day + 900)])
    const evening = candidate('evening', day + 10_000, [exerciseSet('evening-set', 'evening-slot', day + 9_000)])

    expect(selectPreviousExercisePerformance([morning, evening], selection(day + 20_000))?.workoutId)
      .toBe('evening')

    const alpha = candidate('alpha', day + 15_000, [exerciseSet('alpha-set', 'alpha-slot', day + 14_000)])
    const zulu = candidate('zulu', day + 15_000, [exerciseSet('zulu-set', 'zulu-slot', day + 14_000)])
    expect(selectPreviousExercisePerformance([zulu, alpha], selection(day + 20_000))?.workoutId)
      .toBe('alpha')
  })

  it('returns exact warm-up, timed, and unilateral rows in deterministic source order', () => {
    const supplied = [
      exerciseSet('right', 'slot', 10, { setIndex: 2, side: 'right' }),
      exerciseSet('timed', 'slot', 10, { setIndex: 1, reps: null, durationS: 60, setType: 'timed' }),
      exerciseSet('left-b', 'slot', 10, { setIndex: 0, side: 'left' }),
      exerciseSet('left-a', 'slot', 10, { setIndex: 0, side: 'left' }),
      exerciseSet('warmup', 'slot', 9, { setIndex: 0, isWarmup: true, setType: 'warmup' }),
    ]
    const performance = selectPreviousExercisePerformance(
      [candidate('previous', 20, supplied)],
      selection(),
    )

    expect(performance?.sets.map((row) => row.id)).toEqual([
      'warmup',
      'left-a',
      'left-b',
      'timed',
      'right',
    ])
    expect(supplied.map((row) => row.id)).toEqual([
      'right',
      'timed',
      'left-b',
      'left-a',
      'warmup',
    ])
  })

  it('returns null for an invalid evaluation time', () => {
    expect(selectPreviousExercisePerformance(
      [candidate('previous', 20, [exerciseSet('set')])],
      selection(Number.NaN),
    )).toBeNull()
  })
})

describe('buildPreviousExerciseCandidates', () => {
  const current = { id: 'we_current', workoutId: 'w_current', exerciseId: EXERCISE_ID }
  const done = (id: string): Workout => ({ ...baseWorkout, id, status: 'completed' })
  const slot = (
    id: string,
    workoutId: string,
    exerciseId = EXERCISE_ID,
  ): Pick<WorkoutExercise, 'id' | 'workoutId' | 'exerciseId'> => ({ id, workoutId, exerciseId })

  it('groups sets from past completed same-exercise sessions', () => {
    const candidates = buildPreviousExerciseCandidates(
      [slot('we_a', 'w_a')],
      new Map([['w_a', done('w_a')]]),
      new Map([['we_a', [exerciseSet('s1', 'we_a', 10)]]]),
      current,
    )
    expect(candidates).toHaveLength(1)
    expect(candidates[0].workout.id).toBe('w_a')
    expect(candidates[0].exerciseId).toBe(EXERCISE_ID)
    expect(candidates[0].sets).toHaveLength(1)
  })

  it('excludes the slot being viewed and its whole workout', () => {
    const candidates = buildPreviousExerciseCandidates(
      [
        slot('we_current', 'w_current'),
        slot('we_sibling', 'w_current'),
      ],
      new Map([['w_current', done('w_current')]]),
      new Map([
        ['we_current', [exerciseSet('s1', 'we_current', 10)]],
        ['we_sibling', [exerciseSet('s2', 'we_sibling', 11)]],
      ]),
      current,
    )
    expect(candidates).toEqual([])
  })

  it('excludes unrelated exercises and mismatched workout or set associations', () => {
    const candidates = buildPreviousExerciseCandidates(
      [
        slot('we_other', 'w_other', OTHER_EXERCISE_ID),
        slot('we_bad_workout', 'w_bad_workout'),
        slot('we_bad_set', 'w_bad_set'),
      ],
      new Map([
        ['w_other', done('w_other')],
        ['w_bad_workout', done('different-id')],
        ['w_bad_set', done('w_bad_set')],
      ]),
      new Map([
        ['we_other', [exerciseSet('other', 'we_other', 10)]],
        ['we_bad_workout', [exerciseSet('bad-workout', 'we_bad_workout', 10)]],
        ['we_bad_set', [exerciseSet('bad-set', 'some-other-slot', 10)]],
      ]),
      current,
    )

    expect(candidates).toEqual([])
  })

  it('excludes workouts that are not completed, and slots that were not fetched', () => {
    const candidates = buildPreviousExerciseCandidates(
      [
        slot('we_in_progress', 'w_in_progress'),
        slot('we_missing', 'w_missing'),
      ],
      new Map([['w_in_progress', { ...baseWorkout, id: 'w_in_progress', status: 'in_progress' as const }]]),
      new Map([['we_in_progress', [exerciseSet('s1', 'we_in_progress', 10)]]]),
      current,
    )
    expect(candidates).toEqual([])
  })

  it('excludes a slot with no logged sets', () => {
    const candidates = buildPreviousExerciseCandidates(
      [slot('we_empty', 'w_a')],
      new Map([['w_a', done('w_a')]]),
      new Map([['we_empty', []]]),
      current,
    )
    expect(candidates).toEqual([])
  })

  it('merges two same-exercise slots from the same session into one candidate', () => {
    const candidates = buildPreviousExerciseCandidates(
      [
        slot('we_a1', 'w_a'),
        slot('we_a2', 'w_a'),
      ],
      new Map([['w_a', done('w_a')]]),
      new Map([
        ['we_a1', [exerciseSet('s1', 'we_a1', 10)]],
        ['we_a2', [exerciseSet('s2', 'we_a2', 11)]],
      ]),
      current,
    )
    expect(candidates).toHaveLength(1)
    expect(candidates[0].sets).toHaveLength(2)
  })

  it('does not mutate the caller-supplied set arrays', () => {
    const slotSets = [exerciseSet('s1', 'we_a1', 10)]
    buildPreviousExerciseCandidates(
      [
        slot('we_a1', 'w_a'),
        slot('we_a2', 'w_a'),
      ],
      new Map([['w_a', done('w_a')]]),
      new Map([['we_a1', slotSets], ['we_a2', [exerciseSet('s2', 'we_a2', 11)]]]),
      current,
    )
    expect(slotSets).toHaveLength(1)
  })
})
