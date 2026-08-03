import { describe, expect, it } from 'vitest'
import type { Exercise } from '../types'
import {
  exerciseMatchesAnyLimitation,
  exerciseMatchesLimitation,
  limitationLabel,
  normalizeLimitationTags,
} from './limitations'

function exercise(name: string, category = 'strength', instructions: string[] = []): Exercise {
  return {
    id: name.toLowerCase().replaceAll(' ', '-'),
    name,
    force: null,
    level: 'beginner',
    mechanic: 'compound',
    equipment: 'barbell',
    category,
    instructions,
    images: [],
    muscles: [],
    isCustom: false,
    source: 'test',
  }
}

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
    ['Overhead Barbell Press', 'avoid_overhead'],
    ['Barbell Bench Press', 'avoid_horizontal_press'],
    ['Goblet Squat', 'avoid_knee_dominant'],
    ['Romanian Deadlift', 'avoid_hip_hinge'],
    ['Cable Russian Twist', 'avoid_spinal_flexion_rotation'],
    ['Box Jump', 'avoid_impact'],
  ] as const)('matches the explicit %s movement marker', (name, tag) => {
    expect(exerciseMatchesLimitation(exercise(name, tag === 'avoid_impact' ? 'plyometrics' : 'strength'), tag)).toBe(true)
  })

  it('does not infer a limit from generic metadata alone', () => {
    const row = exercise('Seated Cable Row', 'strength', ['Pull the handle toward your torso.'])
    expect(exerciseMatchesAnyLimitation(row, [
      'avoid_overhead',
      'avoid_horizontal_press',
      'avoid_knee_dominant',
      'avoid_hip_hinge',
      'avoid_spinal_flexion_rotation',
      'avoid_impact',
    ])).toBe(false)
  })

  it('exposes stable user-facing labels', () => {
    expect(limitationLabel('avoid_spinal_flexion_rotation')).toBe('Spinal flexion / rotation')
  })
})
