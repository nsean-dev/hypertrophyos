import { describe, expect, it } from 'vitest'
import { parseWorkoutCsv } from '../lib/csv'
import { buildSampleWorkoutCsv } from './sampleWorkoutExport'

describe('buildSampleWorkoutCsv', () => {
  it('creates a current, synthetic workout that imports through the normal CSV path', () => {
    const loggedAt = Date.parse('2026-08-02T12:34:56.000Z')
    const csv = buildSampleWorkoutCsv(loggedAt)
    const rows = parseWorkoutCsv(csv)

    expect(rows).toHaveLength(3)
    expect(rows.map((row) => row.exercise)).toEqual([
      'Barbell Bench Press - Medium Grip',
      'Barbell Bench Press - Medium Grip',
      'Barbell Squat',
    ])
    expect(rows.every((row) => row.loggedAt === loggedAt)).toBe(true)
    expect(csv).not.toContain('WorkoutExport')
  })
})
