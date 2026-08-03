import { describe, expect, it } from 'vitest'
import { buildWorkoutReport } from './workoutReport'

describe('buildWorkoutReport', () => {
  it('formats a portable workout summary', () => {
    const report = buildWorkoutReport({
      workoutName: 'Push Day',
      completedLabel: 'June 27, 2026',
      durationMin: 44.4,
      volumeKg: 1800,
      calories: 240,
      units: 'kg',
      exercises: [
        {
          name: 'Bench Press',
          sets: [
            { reps: 8, weightKg: 60, isWarmup: true, multiplier: 1 },
            { reps: 10, weightKg: 80, isWarmup: false, multiplier: 1, partialReps: 2, rir: 2, hitFailure: true },
            { reps: null, weightKg: null, isWarmup: false, multiplier: 0.5 },
          ],
        },
      ],
    })

    expect(report).toContain('Push Day')
    expect(report).toContain('1 exercises - 1800 kg volume')
    expect(report).toContain('44 min')
    expect(report).toContain('W1. 8 reps x 60 kg')
    expect(report).toContain('2. 10 reps +2 partial x 80 kg - RIR 2, failure')
    expect(report).toContain('3. - (x0.5)')
  })
})
