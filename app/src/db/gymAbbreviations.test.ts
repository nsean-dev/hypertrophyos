import { describe, expect, it } from 'vitest'
import { findBundledExerciseByName, normalizeExerciseName, normalizeSearchText } from './content'

describe('gym abbreviations', () => {
  it('matches shorthand exercise names from other apps and lifters', () => {
    expect(findBundledExerciseByName('BB Curl')?.id).toBe('Barbell_Curl')
    expect(findBundledExerciseByName('bb deadlift')?.id).toBe('Barbell_Deadlift')
    expect(findBundledExerciseByName('RDL')?.id).toBe('Romanian_Deadlift')
    expect(findBundledExerciseByName('DB Bench Press')?.id).toBe('Dumbbell_Bench_Press')
  })

  it('expands only whole words, on both the query and the indexed name', () => {
    expect(normalizeSearchText('DB press')).toBe('dumbbell press')
    // A library name that itself uses "DB" matches either spelling.
    expect(normalizeSearchText('Hammer Grip Incline DB Bench Press')).toContain('dumbbell bench press')
    expect(normalizeSearchText('dbx bbq')).toBe('dbx bbq')
    expect(normalizeExerciseName('Alt KB Row')).toBe(normalizeExerciseName('Alternating Kettlebell Row'))
  })
})
