import { describe, expect, it } from 'vitest'
import exercises from '../data/exercises.json'
import { MUSCLE_GROUPS } from './muscleMap'
import { EXERCISES } from '../db/content'
import { STAPLE_EXERCISE_IDS } from './stapleExercises'

describe('staple exercises', () => {
  it('lists only exercises that exist in the bundled dataset', () => {
    const ids = new Set((exercises as { id: string }[]).map((e) => e.id))
    const missing = [...STAPLE_EXERCISE_IDS].filter((id) => !ids.has(id))
    expect(missing).toEqual([])
  })

  it('covers every canonical muscle group with at least one primary staple', () => {
    const uncovered = MUSCLE_GROUPS.filter((group) => !EXERCISES.some((ex) =>
      STAPLE_EXERCISE_IDS.has(ex.id) &&
      ex.muscles.some((m) => m.role === 'primary' && m.muscleGroupId === group.id),
    )).map((group) => group.name)
    expect(uncovered).toEqual([])
  })
})
