import { describe, expect, it } from 'vitest'
import type { Exercise } from '../types'
import {
  exerciseMatchesAnyLimitation,
  exerciseMatchesLimitation,
  limitationLabel,
  normalizeLimitationTags,
} from './limitations'

function exercise(
  name: string,
  category = 'strength',
  instructions: string[] = [],
  metadata: Pick<Exercise, 'equipment' | 'muscles'> = { equipment: 'barbell', muscles: [] },
): Exercise {
  return {
    id: name.toLowerCase().replaceAll(' ', '-'),
    name,
    force: null,
    level: 'beginner',
    mechanic: 'compound',
    equipment: metadata.equipment,
    category,
    instructions,
    images: [],
    muscles: metadata.muscles,
    isCustom: false,
    source: 'test',
  }
}

const ALL_LIMITATION_TAGS = [
  'avoid_overhead',
  'avoid_horizontal_press',
  'avoid_knee_dominant',
  'avoid_hip_hinge',
  'avoid_spinal_flexion_rotation',
  'avoid_impact',
] as const

describe('movement limitations', () => {
  it('normalizes known tags, removes duplicates, and keeps the documented order', () => {
    expect(
      normalizeLimitationTags([
        'avoid_hip_hinge',
        'unknown',
        'avoid_overhead',
        'avoid_hip_hinge',
        3,
      ]),
    ).toEqual(['avoid_overhead', 'avoid_hip_hinge'])
    expect(normalizeLimitationTags(null)).toEqual([])
  })

  it.each([
    ['overhead work', 'Overhead Barbell Press', 'avoid_overhead'],
    ['horizontal pressing', 'Barbell Bench Press', 'avoid_horizontal_press'],
    ['knee-dominant work', 'Goblet Squat', 'avoid_knee_dominant'],
    ['hip hinging', 'Romanian Deadlift', 'avoid_hip_hinge'],
    ['spinal flexion / rotation', 'Cable Russian Twist', 'avoid_spinal_flexion_rotation'],
    ['high impact', 'Box Jump', 'avoid_impact'],
  ] as const)('returns true for the %s family when its marker is explicit in the name', (family, name, tag) => {
    expect(exerciseMatchesLimitation(exercise(name), tag), `expected ${family} to match`).toBe(true)
  })

  it.each([
    ['overhead work', 'Seated Lateral Raise', 'avoid_overhead'],
    ['horizontal pressing', 'Chest-Supported Row', 'avoid_horizontal_press'],
    ['knee-dominant work', 'Seated Leg Curl', 'avoid_knee_dominant'],
    ['hip hinging', 'Hip Abduction Machine', 'avoid_hip_hinge'],
    ['spinal flexion / rotation', 'Pallof Press', 'avoid_spinal_flexion_rotation'],
    ['high impact', 'Standing Calf Raise', 'avoid_impact'],
  ] as const)('returns false for the %s family when no explicit marker is present', (family, name, tag) => {
    expect(exerciseMatchesLimitation(exercise(name), tag), `expected ${family} not to match`).toBe(false)
  })

  it('returns true for high impact when the category is plyometrics without a text marker', () => {
    const row = exercise('Medicine Ball Throw', 'Plyometrics', ['Throw the ball forward.'])
    expect(exerciseMatchesLimitation(row, 'avoid_impact')).toBe(true)
  })

  it('returns false for every family when only generic equipment and muscle metadata suggest a body area', () => {
    const row = exercise('General Strength Movement', 'strength', ['Move with control.'], {
      equipment: 'dumbbell',
      muscles: [
        { muscleGroupId: 1, role: 'primary', weight: 1 },
        { muscleGroupId: 2, role: 'secondary', weight: 0.5 },
      ],
    })
    expect(exerciseMatchesAnyLimitation(row, ALL_LIMITATION_TAGS)).toBe(false)
  })

  it('returns true for any-tag when one selected family has an explicit marker', () => {
    expect(exerciseMatchesAnyLimitation(exercise('Box Jump'), [
      'avoid_overhead',
      'avoid_impact',
    ])).toBe(true)
  })

  it('returns false for any-tag when no selected family has an explicit marker', () => {
    expect(exerciseMatchesAnyLimitation(exercise('Seated Cable Row'), [
      'avoid_overhead',
      'avoid_horizontal_press',
    ])).toBe(false)
  })

  it('exposes stable user-facing labels', () => {
    expect(limitationLabel('avoid_spinal_flexion_rotation')).toBe('Spinal flexion / rotation')
  })
})
