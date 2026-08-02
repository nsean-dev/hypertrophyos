import { describe, expect, it } from 'vitest'
import { buildWorkoutSections } from './workoutSections'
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
})
