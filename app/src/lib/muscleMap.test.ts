import { describe, it, expect } from 'vitest'
import { MUSCLE_GROUPS, canonicalMuscleId, muscleName } from './muscleMap'

describe('muscleMap', () => {
  it('has exactly 14 canonical groups', () => {
    expect(MUSCLE_GROUPS).toHaveLength(14)
  })

  it('collapses raw labels into canonical groups', () => {
    // lats + middle back -> Upper Back
    expect(muscleName(canonicalMuscleId('lats')!)).toBe('Upper Back')
    expect(muscleName(canonicalMuscleId('middle back')!)).toBe('Upper Back')
    // traps + neck -> Traps
    expect(muscleName(canonicalMuscleId('neck')!)).toBe('Traps')
    // adductors + abductors -> Hips / Adductors
    expect(muscleName(canonicalMuscleId('abductors')!)).toBe('Hips / Adductors')
  })

  it('is case- and whitespace-insensitive', () => {
    expect(canonicalMuscleId(' Chest ')).toBe(canonicalMuscleId('chest'))
  })

  it('returns null for unknown labels', () => {
    expect(canonicalMuscleId('spleen')).toBeNull()
  })
})
