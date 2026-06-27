import { describe, it, expect } from 'vitest'
import { EXERCISES, findExerciseByName, getExercise } from './content'

describe('content / exercise matching', () => {
  it('loads the full dataset with normalized muscle links', () => {
    expect(EXERCISES.length).toBe(873)
    const bench = getExercise('Barbell_Bench_Press_-_Medium_Grip')
    expect(bench?.muscles.find((m) => m.role === 'primary')?.weight).toBe(1)
    expect(bench?.muscles.some((m) => m.role === 'secondary' && m.weight === 0.5)).toBe(true)
  })

  it('backfills equipment for every normalized exercise', () => {
    expect(EXERCISES.filter((e) => e.equipment == null).map((e) => e.id)).toEqual([])
    expect(getExercise('Decline_Push-Up')?.equipment).toBe('body only')
    expect(getExercise('Inverted_Row')?.equipment).toBe('body only')
    expect(getExercise('Trail_Running_Walking')?.equipment).toBe('body only')
  })

  it('matches exact dataset names', () => {
    expect(findExerciseByName('Barbell Bench Press - Medium Grip')?.id).toBe(
      'Barbell_Bench_Press_-_Medium_Grip',
    )
  })

  it('matches via the curated import alias map', () => {
    expect(findExerciseByName('Lat Pulldown')?.id).toBe('Wide-Grip_Lat_Pulldown')
    expect(findExerciseByName('Dumbbell Incline Bench Press')?.id).toBe('Incline_Dumbbell_Press')
    expect(findExerciseByName('Pull Up')?.id).toBe('Pullups')
  })

  it('matches via normalized token-set (plural / word order)', () => {
    // "Leg Extension" -> dataset "Leg Extensions"
    expect(findExerciseByName('Leg Extension')?.id).toBe('Leg_Extensions')
  })

  it('returns undefined for genuinely unknown exercises', () => {
    expect(findExerciseByName('Underwater Basket Weaving')).toBeUndefined()
  })
})
