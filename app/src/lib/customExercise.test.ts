import { describe, expect, it } from 'vitest'
import { buildCustomExerciseRecord } from './customExercise'

describe('buildCustomExerciseRecord', () => {
  it('normalizes a custom strength row with canonical weighted muscles', () => {
    const exercise = buildCustomExerciseRecord(
      {
        name: '  Landmine Press  ',
        force: ' push ',
        level: 'intermediate',
        mechanic: 'compound',
        equipment: ' landmine ',
        instructions: ['  Brace your trunk. ', '', 'Press upward.'],
        primaryMuscleGroupId: 2,
        secondaryMuscleGroupIds: [1, 3, 2, 999],
      },
      'custom_landmine_press',
    )

    expect(exercise).toMatchObject({
      id: 'custom_landmine_press',
      name: 'Landmine Press',
      force: 'push',
      equipment: 'landmine',
      category: 'strength',
      isCustom: true,
      source: 'user',
      images: [],
      instructions: ['Brace your trunk.', 'Press upward.'],
    })
    expect(exercise.muscles).toEqual([
      { muscleGroupId: 2, role: 'primary', weight: 1 },
      { muscleGroupId: 1, role: 'secondary', weight: 0.5 },
      { muscleGroupId: 3, role: 'secondary', weight: 0.5 },
    ])
  })

  it('requires a name, canonical primary muscle, and custom id prefix', () => {
    expect(() => buildCustomExerciseRecord({
      name: ' ',
      level: 'beginner',
      mechanic: null,
      primaryMuscleGroupId: 1,
    }, 'custom_blank')).toThrow(/name is required/i)
    expect(() => buildCustomExerciseRecord({
      name: 'Lift',
      level: 'beginner',
      mechanic: null,
      primaryMuscleGroupId: 99,
    }, 'custom_lift')).toThrow(/primary muscle/i)
    expect(() => buildCustomExerciseRecord({
      name: 'Lift',
      level: 'beginner',
      mechanic: null,
      primaryMuscleGroupId: 1.5,
    }, 'custom_lift')).toThrow(/primary muscle/i)
    expect(() => buildCustomExerciseRecord({
      name: 'Lift',
      level: 'beginner',
      mechanic: null,
      primaryMuscleGroupId: 1,
    }, 'lift')).toThrow(/custom_/i)
  })
})
