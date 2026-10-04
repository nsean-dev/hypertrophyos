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
      exercise('negative-order', -1, null),
      exercise('fractional-order', 1.5, null),
      exercise('second', 2, null),
      exercise('first', 1, null),
    ])

    expect(sections.flatMap((section) => section.exercises.map((item) => item.exerciseId))).toEqual([
      'first',
      'second',
      'fractional-order',
      'invalid-order',
      'negative-order',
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

  it('keeps malformed group ids standalone instead of merging unrelated rows', () => {
    const sections = buildWorkoutSections([
      exercise('nan-a', 0, Number.NaN),
      exercise('nan-b', 1, Number.NaN),
      exercise('infinite-a', 2, Number.POSITIVE_INFINITY),
      exercise('infinite-b', 3, Number.POSITIVE_INFINITY),
      exercise('negative-a', 4, -1),
      exercise('negative-b', 5, -1),
      exercise('valid-a', 6, 2),
      exercise('valid-b', 7, 2),
    ])

    expect(sections.map((section) => section.supersetGroup)).toEqual([
      null,
      null,
      null,
      null,
      null,
      null,
      2,
    ])
    expect(sections.at(-1)?.exercises.map((item) => item.id)).toEqual(['valid-a', 'valid-b'])
  })

  it('rejects a malformed new group id before changing source rows', () => {
    const rows = [exercise('a', 0, null), exercise('b', 1, null)]
    const snapshot = JSON.stringify(rows)

    expect(() => buildGroupedWorkoutExercises(rows, new Set(['a', 'b']), Number.NaN)).toThrow(
      /group id/i,
    )
    expect(() => buildGroupedWorkoutExercises(rows, new Set(['a', 'b']), -1)).toThrow(/group id/i)
    expect(JSON.stringify(rows)).toBe(snapshot)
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

/*
 * Task acceptance: a block holds exactly the selected exercises in source order, never absorbs an
 * unrelated one, and grouping/ungrouping is presentation-only - it must never touch a logged set or
 * change which exercise a slot points at.
 */
describe('superset grouping invariants', () => {
  const roster = () => [
    exercise('a', 0, null),
    exercise('b', 1, null),
    exercise('c', 2, null),
    exercise('d', 3, null),
  ]

  it('never absorbs the exercise sitting between two selected slots', () => {
    const next = buildGroupedWorkoutExercises(roster(), new Set(['a', 'c']), 1)

    const sections = buildWorkoutSections(next)
    expect(sections.map((section) => section.exercises.map((item) => item.id))).toEqual([
      ['a', 'c'],
      ['b'],
      ['d'],
    ])
    // 'b' moved aside, but it is still ungrouped and still its own section.
    expect(next.find((item) => item.id === 'b')?.supersetGroup).toBeNull()
  })

  it('places the block at the first selected position when the selection spans the whole list', () => {
    const next = buildGroupedWorkoutExercises(roster(), new Set(['b', 'd']), 7)

    expect(next.map((item) => item.id)).toEqual(['a', 'b', 'd', 'c'])
    expect(next.map((item) => item.orderIndex)).toEqual([0, 1, 2, 3])
  })

  it('groups the final two slots without disturbing the ones before them', () => {
    const next = buildGroupedWorkoutExercises(roster(), new Set(['c', 'd']), 2)

    expect(next.map((item) => item.id)).toEqual(['a', 'b', 'c', 'd'])
    expect(next.filter((item) => item.supersetGroup === 2).map((item) => item.id)).toEqual(['c', 'd'])
  })

  it('refuses a group id that is already in use so a block cannot swallow another group', () => {
    const rows = [
      exercise('a', 0, 4),
      exercise('b', 1, 4),
      exercise('c', 2, null),
      exercise('d', 3, null),
    ]

    expect(() => buildGroupedWorkoutExercises(rows, new Set(['c', 'd']), 4)).toThrow(/already in use/)
  })

  it('refuses an empty selection', () => {
    expect(() => buildGroupedWorkoutExercises(roster(), new Set([]), 1)).toThrow(/at least two/)
  })

  it('compacts order indices that arrive with gaps', () => {
    const sparse = [
      exercise('a', 0, null),
      exercise('b', 5, null),
      exercise('c', 40, null),
    ]

    const next = buildGroupedWorkoutExercises(sparse, new Set(['a', 'c']), 1)

    expect(next.map((item) => item.orderIndex)).toEqual([0, 1, 2])
    expect(next.map((item) => item.id)).toEqual(['a', 'c', 'b'])
  })

  it('leaves every other group untouched when ungrouping an id that is not present', () => {
    const rows = [
      exercise('a', 0, 1),
      exercise('b', 1, 1),
      exercise('c', 2, 2),
      exercise('d', 3, 2),
    ]

    const next = buildUngroupedWorkoutExercises(rows, 99)

    expect(next.map((item) => item.supersetGroup)).toEqual([1, 1, 2, 2])
    expect(next.map((item) => item.id)).toEqual(['a', 'b', 'c', 'd'])
  })

  it('survives grouping and ungrouping the same slots repeatedly', () => {
    const start = roster()

    let next = buildGroupedWorkoutExercises(start, new Set(['a', 'c']), 1)
    next = buildUngroupedWorkoutExercises(next, 1)
    expect(next.every((item) => item.supersetGroup === null)).toBe(true)

    // Re-grouping the same pair must be accepted again, and land in the same shape.
    const regrouped = buildGroupedWorkoutExercises(next, new Set(['a', 'c']), 1)
    expect(regrouped.map((item) => item.id)).toEqual(['a', 'c', 'b', 'd'])
    expect(regrouped.filter((item) => item.supersetGroup === 1).map((item) => item.id)).toEqual(['a', 'c'])
  })

  it('changes only supersetGroup and orderIndex - never the slot or the exercise it points at', () => {
    const before = roster()
    const after = buildGroupedWorkoutExercises(before, new Set(['b', 'd']), 3)

    expect([...after.map((item) => item.id)].sort()).toEqual([...before.map((item) => item.id)].sort())
    expect(after).toHaveLength(before.length)

    for (const item of after) {
      const original = before.find((candidate) => candidate.id === item.id)!
      // Everything the workout is actually executed from must be byte-identical.
      expect({ ...item, supersetGroup: null, orderIndex: 0 }).toEqual({
        ...original,
        supersetGroup: null,
        orderIndex: 0,
      })
      expect(item.exerciseId).toBe(original.exerciseId)
      expect(item.targetSets).toBe(original.targetSets)
      expect(item.targetReps).toBe(original.targetReps)
      expect(item.targetWeightKg).toBe(original.targetWeightKg)
      expect(item.restSeconds).toBe(original.restSeconds)
    }
  })

  it('does not mutate the array it was given', () => {
    const before = roster()
    const snapshot = JSON.stringify(before)

    buildGroupedWorkoutExercises(before, new Set(['a', 'c']), 1)
    buildUngroupedWorkoutExercises(before, 1)

    expect(JSON.stringify(before)).toBe(snapshot)
  })
})
