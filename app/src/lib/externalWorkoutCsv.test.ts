import { describe, expect, it } from 'vitest'
import { previewExternalWorkoutCsv } from './externalWorkoutCsv'

const STRONG = `Date,Workout Name,Duration,Exercise Name,Set Order,Weight,Reps,Distance,Seconds,Notes,Workout Notes,RPE
2026-10-12 07:00:00,Push A,45m,Bench Press (Barbell),1,100,8,,,"steady, controlled",,8
2026-10-12 18:00:00,Legs,1h 5m,Barbell Squat,1,120,5,,,,,9`

const HEVY = `title,start_time,end_time,description,exercise_title,superset_id,exercise_notes,set_index,set_type,weight_lbs,reps,distance_miles,duration_seconds,rpe
Push,"5 Jan 2026, 17:00","5 Jan 2026, 18:00",,Bench Press (Barbell),,,0,failure,225,5,,,10
Push,"5 Jan 2026, 17:00","5 Jan 2026, 18:00",,Mystery Lift,,,0,normal,20,10,,,
Push,"32 Jan 2026, 17:00","32 Jan 2026, 18:00",,Bench Press (Barbell),,,1,normal,100,8,,,`

describe('external workout CSV preview', () => {
  it('keeps two Strong workouts on the same day separate and converts selected weight units', () => {
    const kg = previewExternalWorkoutCsv(STRONG)
    expect(kg).toMatchObject({ source: 'Strong', setsFound: 2, matchedSets: 2, rowsSkipped: 0, needsStrongWeightUnit: true })
    expect(kg.sessions).toHaveLength(2)
    expect(kg.sessions.map((session) => session.name)).toEqual(['Legs', 'Push A'])
    expect(kg.sessions[1].completedAt! - kg.sessions[1].loggedAt).toBe(45 * 60_000)
    expect(kg.sessions[1].exercises[0].rows[0]).toMatchObject({ weightKg: 100, note: 'steady, controlled', rir: 2 })

    const lb = previewExternalWorkoutCsv(STRONG, 'lb')
    expect(lb.sessions[1].exercises[0].rows[0].weightKg).toBeCloseTo(45.359237, 6)
  })

  it('reads Hevy pounds, failure sets, and explicit unmatched names while skipping invalid dates', () => {
    const preview = previewExternalWorkoutCsv(HEVY)
    expect(preview).toMatchObject({ source: 'Hevy', setsFound: 2, matchedSets: 1, rowsSkipped: 1 })
    expect(preview.unmatchedExercises).toEqual(['Mystery Lift'])
    expect(preview.sessions).toHaveLength(1)
    const set = preview.sessions[0].exercises[0].rows[0]
    expect(set.weightKg).toBeCloseTo(102.05828325, 5)
    expect(set).toMatchObject({ setType: 'amrap', hitFailure: true, rir: 0 })
  })

  it('honors a labeled Strong weight column over the fallback unit selection', () => {
    const labeledKg = STRONG.replace('Set Order,Weight,Reps', 'Set Order,Weight (kg),Reps')
    const labeledLb = STRONG.replace('Set Order,Weight,Reps', 'Set Order,Weight (lbs),Reps')
    expect(previewExternalWorkoutCsv(labeledKg, 'lb').needsStrongWeightUnit).toBe(false)
    expect(previewExternalWorkoutCsv(labeledKg, 'lb').sessions[1].exercises[0].rows[0].weightKg).toBe(100)
    expect(previewExternalWorkoutCsv(labeledLb, 'kg').sessions[1].exercises[0].rows[0].weightKg)
      .toBeCloseTo(45.359237, 6)
  })

  it('rejects unknown formats and files with no valid logged set', () => {
    expect(() => previewExternalWorkoutCsv('Date,Exercise,Reps\n2026-10-12,Bench,8')).toThrow(/not a recognized Strong or Hevy/i)
    expect(() => previewExternalWorkoutCsv('Date,Workout Name,Exercise Name,Set Order,Weight,Reps\n2026-10-12,Push,Bench,1,-100,8'))
      .toThrow(/no valid workout sets/i)
  })
})
