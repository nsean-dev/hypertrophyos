import { describe, it, expect } from 'vitest'
import { EXERCISES, findExerciseByName, getExercise } from './content'

describe('content / exercise matching', () => {
  it('loads the full dataset with normalized muscle links', () => {
    expect(EXERCISES.length).toBe(875)
    const bench = getExercise('Barbell_Bench_Press_-_Medium_Grip')
    expect(bench?.muscles.find((m) => m.role === 'primary')?.weight).toBe(1)
    expect(bench?.muscles.some((m) => m.role === 'secondary' && m.weight === 0.5)).toBe(true)
  })

  it('loads app-authored modern exercise entries with source metadata', () => {
    const deadHang = findExerciseByName('Dead Hang')
    expect(deadHang).toMatchObject({
      id: 'Dead_Hang',
      source: 'hypertrophyos',
      equipment: 'other',
      category: 'strength',
    })
    expect(deadHang?.muscles.some((m) => m.role === 'primary' && m.weight === 1)).toBe(true)

    const combo = findExerciseByName('Biceps Curl To Shoulder Press')
    expect(combo).toMatchObject({
      id: 'Biceps_Curl_To_Shoulder_Press',
      source: 'hypertrophyos',
      equipment: 'dumbbell',
      mechanic: 'compound',
    })
    expect(combo?.muscles.filter((m) => m.role === 'primary')).toHaveLength(2)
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
    expect(findExerciseByName('Bayesian Curl')?.id).toBe('Standing_Biceps_Cable_Curl')
    expect(findExerciseByName('Behind the Back Cable Bicep Curl')?.id).toBe(
      'Standing_Biceps_Cable_Curl',
    )
    expect(findExerciseByName('Reverse Pec Deck')?.id).toBe('Reverse_Machine_Flyes')
    expect(findExerciseByName('Dumbbell Goblet Squat')?.id).toBe('Goblet_Squat')
    expect(findExerciseByName('Cable Shoulder External Rotation')?.id).toBe(
      'External_Rotation_with_Cable',
    )
    expect(findExerciseByName('Reverse Grip Pull Down')?.id).toBe('Underhand_Cable_Pulldowns')
  })

  it('matches via normalized token-set (plural / word order)', () => {
    // "Leg Extension" -> dataset "Leg Extensions"
    expect(findExerciseByName('Leg Extension')?.id).toBe('Leg_Extensions')
  })

  it('returns undefined for genuinely unknown exercises', () => {
    expect(findExerciseByName('Underwater Basket Weaving')).toBeUndefined()
  })
})
