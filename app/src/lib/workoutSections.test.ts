import { describe, expect, it } from 'vitest'
import {
  buildGroupedWorkoutExercises,
  buildUngroupedWorkoutExercises,
  buildWorkoutSections,
  deriveGuidedIndex,
} from './workoutSections'
import type { WorkoutExercise } from '../types'

function exercise(id: string, orderIndex: number, supersetGroup: number | null): WorkoutExercise {
  return {
    id,
    workoutId: 'workout-1',
    exerciseId: id,
    orderIndex,
    isFocus: false,
    supersetGroup,
    targetSets: 3,
    targetReps: 8,
    targetWeightKg: 50,
    restSeconds: 60,
    progressionAction: null,
    progressionReasons: [],
  }
}

describe('buildWorkoutSections', () => {
  it('moves separated members of a valid group into one first-seen section', () => {
    const sections = buildWorkoutSections([
      exercise('a', 0, 1),
      exercise('solo', 1, null),
      exercise('b', 2, 1),
      exercise('c', 3, 2),
      exercise('d', 4, 2),
    ])

    expect(sections.map((section) => section.supersetGroup)).toEqual([1, null, 2])
    expect(sections.map((section) => section.exercises.map((item) => item.exerciseId))).toEqual([
      ['a', 'b'],
      ['solo'],
      ['c', 'd'],
    ])
  })

  it('treats a lone group member as a standalone exercise', () => {
    const sections = buildWorkoutSections([exercise('solo-group-member', 0, 4)])

    expect(sections).toEqual([{ supersetGroup: null, exercises: [exercise('solo-group-member', 0, 4)] }])
  })

  it('preserves standalone order and the relative order within each group', () => {
    const sections = buildWorkoutSections([
      exercise('first', 0, null),
      exercise('group-a', 1, 7),
      exercise('group-b', 2, 7),
      exercise('last', 3, null),
    ])

    expect(sections.flatMap((section) => section.exercises.map((item) => item.exerciseId))).toEqual([
      'first',
      'group-a',
      'group-b',
      'last',
    ])
  })

  it('sorts malformed order values after valid source rows without throwing', () => {
    const sections = buildWorkoutSections([
      exercise('invalid-order', Number.NaN, null),
      exercise('second', 2, null),
      exercise('first', 1, null),
    ])

    expect(sections.flatMap((section) => section.exercises.map((item) => item.exerciseId))).toEqual([
      'first',
      'second',
      'invalid-order',
    ])
  })

  it('keeps a three-member circuit in one ordered execution section', () => {
    const sections = buildWorkoutSections([
      exercise('push', 0, 4),
      exercise('legs', 1, 4),
      exercise('core', 2, 4),
    ])

    expect(sections).toHaveLength(1)
    expect(sections[0].supersetGroup).toBe(4)
    expect(sections[0].exercises.map((item) => item.exerciseId)).toEqual(['push', 'legs', 'core'])
  })

  it('groups selected slots at the first selected position and compacts order indices', () => {
    const rows = [
      exercise('first', 0, null),
      exercise('second', 1, null),
      exercise('third', 2, null),
      exercise('fourth', 3, null),
    ]

    const grouped = buildGroupedWorkoutExercises(rows, new Set(['second', 'fourth']), 7)

    expect(grouped.map((item) => item.exerciseId)).toEqual(['first', 'second', 'fourth', 'third'])
    expect(grouped.map((item) => item.orderIndex)).toEqual([0, 1, 2, 3])
    expect(grouped.slice(1, 3).map((item) => item.supersetGroup)).toEqual([7, 7])
  })

  it('rejects a one-slot or cross-workout grouping request', () => {
    const rows = [exercise('first', 0, null), exercise('second', 1, null)]

    expect(() => buildGroupedWorkoutExercises(rows, new Set(['first']), 1)).toThrow(
      'A superset needs at least two exercises.',
    )
    expect(() => buildGroupedWorkoutExercises(rows, new Set(['first', 'missing']), 1)).toThrow(
      'Every selected exercise must belong to the workout.',
    )
    expect(() => buildGroupedWorkoutExercises(
      [exercise('grouped', 0, 3), exercise('available', 1, null)],
      new Set(['grouped', 'available']),
      4,
    )).toThrow('Selected exercises must be ungrouped.')
  })

  it('ungroups one group while preserving other groups and order', () => {
    const rows = [
      exercise('first', 4, 2),
      exercise('second', 8, 2),
      exercise('third', 12, 3),
    ]

    const ungrouped = buildUngroupedWorkoutExercises(rows, 2)

    expect(ungrouped.map((item) => item.orderIndex)).toEqual([0, 1, 2])
    expect(ungrouped.map((item) => item.supersetGroup)).toEqual([null, null, 3])
  })
})

describe('deriveGuidedIndex', () => {
  it('starts at the first required slot and never skips an untouched slot', () => {
    const first = exercise('first', 0, 1)
    const second = { ...exercise('second', 1, 1), targetSets: 1 }
    const activity = {
      ...exercise('activity', 2, null),
      targetSets: 1,
      targetReps: null,
      targetDurationS: 30,
    }
    const execution = buildWorkoutSections([first, second, activity]).flatMap((section) => section.exercises)

    expect(deriveGuidedIndex(execution, [])).toBe(0)
    expect(deriveGuidedIndex(execution, [
      { workoutExerciseId: first.id, isWarmup: true },
      { workoutExerciseId: second.id, isWarmup: false },
      { workoutExerciseId: 'removed-slot', isWarmup: false },
    ])).toBe(0)
    expect(deriveGuidedIndex(execution, [
      { workoutExerciseId: first.id, isWarmup: false },
      { workoutExerciseId: first.id, isWarmup: false },
      { workoutExerciseId: first.id, isWarmup: false },
      { workoutExerciseId: second.id, isWarmup: false },
    ])).toBe(2)
  })

  it('keeps the last slot selected after every strength and activity slot is complete', () => {
    const execution = [
      exercise('strength', 0, null),
      { ...exercise('activity', 1, null), targetSets: 1, targetReps: null, targetDurationS: 30 },
    ]

    expect(deriveGuidedIndex(execution, [
      { workoutExerciseId: 'strength', isWarmup: false },
      { workoutExerciseId: 'strength', isWarmup: false },
      { workoutExerciseId: 'strength', isWarmup: false },
      { workoutExerciseId: 'activity', isWarmup: false },
    ])).toBe(1)
  })

  it('handles empty and malformed prescriptions defensively', () => {
    expect(deriveGuidedIndex([], [])).toBe(0)

    const malformed = [
      { ...exercise('nan-target', 0, null), targetSets: Number.NaN },
      { ...exercise('zero-target', 1, null), targetSets: 0 },
      { ...exercise('missing-target', 2, null), targetSets: null },
    ]

    expect(deriveGuidedIndex(malformed, [
      { workoutExerciseId: 'not-in-execution', isWarmup: false },
    ])).toBe(0)
    expect(deriveGuidedIndex(malformed, [
      { workoutExerciseId: 'nan-target', isWarmup: false },
    ])).toBe(1)
    expect(deriveGuidedIndex(malformed, [
      { workoutExerciseId: 'nan-target', isWarmup: false },
      { workoutExerciseId: 'zero-target', isWarmup: false },
      { workoutExerciseId: 'missing-target', isWarmup: false },
    ])).toBe(2)
  })
})
