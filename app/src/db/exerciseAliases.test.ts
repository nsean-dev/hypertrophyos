import { describe, expect, it } from 'vitest'
import { EXERCISES, findExerciseByName, normalizeExerciseName } from './content'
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

  it('preserves representative high-confidence resolutions', () => {
    for (const [alias, exerciseId] of Object.entries(REPRESENTATIVE_ALIAS_IDS)) {
      expect(findExerciseByName(alias)?.id, alias).toBe(exerciseId)
    }
  })
})
