import { describe, expect, it } from 'vitest'
import {
  EXERCISES,
  findBundledExerciseByName,
  findExerciseByName,
  normalizeExerciseName,
} from './content'
import { EXERCISE_ALIASES } from './exerciseAliases'

const REPRESENTATIVE_ALIAS_IDS = {
  'machine fly': 'Butterfly',
  'cable lateral raise': 'Cable_Seated_Lateral_Raise',
  'cable shoulder internal rotation': 'Cable_Internal_Rotation',
  'cable tricep pushdown': 'Triceps_Pushdown',
  'assisted pull up': 'Band_Assisted_Pull-Up',
  'machine leg press': 'Leg_Press',
  walking: 'Walking_Treadmill',
  'stair stepper': 'Stairmaster',
} as const

describe('curated exercise alias map', () => {
  it('keeps every alias key non-empty and normalized for lookup', () => {
    for (const alias of Object.keys(EXERCISE_ALIASES)) {
      expect(alias.trim(), `Alias key "${alias}" must be non-empty`).not.toBe('')
      expect(normalizeExerciseName(alias), `Alias key "${alias}" must normalize`).not.toBe('')
      expect(alias, `Alias key "${alias}" must be lowercase and trimmed`).toBe(
        alias.trim().toLowerCase(),
      )
    }
  })

  it('points every alias at a bundled exercise id', () => {
    const bundledIds = new Set(
      EXERCISES.filter((exercise) => !exercise.isCustom).map((exercise) => exercise.id),
    )

    for (const [alias, exerciseId] of Object.entries(EXERCISE_ALIASES)) {
      expect(bundledIds.has(exerciseId), `${alias} -> ${exerciseId}`).toBe(true)
    }
  })

  it('resolves every alias to exactly one shipped catalog exercise', () => {
    const bundledExercises = EXERCISES.filter((exercise) => !exercise.isCustom)

    for (const [alias, exerciseId] of Object.entries(EXERCISE_ALIASES)) {
      const matches = bundledExercises.filter((exercise) => exercise.id === exerciseId)
      expect(matches, `${alias} -> ${exerciseId} must identify one catalog row`).toHaveLength(1)
      expect(findBundledExerciseByName(alias)?.id, alias).toBe(exerciseId)
    }
  })

  it('does not let an alias shadow a different exercise canonical name', () => {
    const bundledExercises = EXERCISES.filter((exercise) => !exercise.isCustom)

    for (const [alias, exerciseId] of Object.entries(EXERCISE_ALIASES)) {
      const normalizedAlias = normalizeExerciseName(alias)
      const shadowingExercises = bundledExercises.filter((exercise) =>
        exercise.id !== exerciseId && (
          exercise.name.trim().toLowerCase() === alias ||
          normalizeExerciseName(exercise.name) === normalizedAlias
        ),
      )

      expect(shadowingExercises, `${alias} must not shadow another canonical exercise`).toEqual([])
    }
  })

  it('preserves representative high-confidence resolutions', () => {
    for (const [alias, exerciseId] of Object.entries(REPRESENTATIVE_ALIAS_IDS)) {
      expect(findExerciseByName(alias)?.id, alias).toBe(exerciseId)
    }
  })
})

describe('Strong and Hevy default exercise names', () => {
  it.each([
    ['Lat Pulldown (Cable)', 'Wide-Grip_Lat_Pulldown'],
    ['Leg Extension (Machine)', 'Leg_Extensions'],
    ['Overhead Press (Barbell)', 'Standing_Military_Press'],
    ['Romanian Deadlift (Barbell)', 'Romanian_Deadlift'],
    ['Incline Bench Press (Barbell)', 'Barbell_Incline_Bench_Press_-_Medium_Grip'],
    ['Hammer Curl (Dumbbell)', 'Hammer_Curls'],
    ['Seated Leg Curl (Machine)', 'Seated_Leg_Curl'],
    ['Triceps Rope Pushdown', 'Triceps_Pushdown_-_Rope_Attachment'],
    ['Bench Press (Barbell)', 'Barbell_Bench_Press_-_Medium_Grip'],
    ['Squat (Barbell)', 'Barbell_Squat'],
  ])('matches %s to the library lift', (name, id) => {
    expect(findExerciseByName(name)?.id).toBe(id)
  })
})
