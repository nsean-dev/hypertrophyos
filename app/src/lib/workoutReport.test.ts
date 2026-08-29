import { describe, expect, it } from 'vitest'
import { buildPlannedWorkoutReport, buildWorkoutReport } from './workoutReport'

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

  it('reports completed exercise count without hiding partial detail rows', () => {
    const report = buildWorkoutReport({
      workoutName: 'Partial day',
      completedLabel: 'Completed',
      completedExerciseCount: 1,
      volumeKg: 400,
      calories: 100,
      units: 'kg',
      exercises: [
        { name: 'Completed lift', sets: [{ reps: 8, weightKg: 50, isWarmup: false, multiplier: 1 }] },
        { name: 'Warm-up only', sets: [{ reps: 5, weightKg: 20, isWarmup: true, multiplier: 1 }] },
        { name: 'Unlogged slot', sets: [] },
      ],
    })

    expect(report).toContain('1 exercises - 400 kg volume')
    expect(report).toContain('Completed lift')
    expect(report).toContain('Warm-up only')
    expect(report).toContain('Unlogged slot')
  })

  it('formats a prescription-only summary without completed metrics', () => {
    const report = buildPlannedWorkoutReport({
      workoutName: 'Upper A',
      statusLabel: 'Planned workout',
      units: 'lb',
      exercises: [
        {
          name: 'Bench Press',
          targetSets: 3,
          targetReps: 10,
          minReps: 8,
          maxReps: 12,
          targetWeightKg: 60,
          restSeconds: 90,
          targetRir: 2,
          setType: 'backoff',
          tempoNotes: '3-1-1',
          isFocus: true,
        },
        {
          name: 'Bike',
          targetSets: 4,
          targetReps: null,
          targetWeightKg: null,
          targetDurationS: 30,
          roundDurationsS: [30, 30, 30, 30],
          restSeconds: 15,
        },
      ],
    })

    expect(report).toContain('Planned workout')
    expect(report).toContain('1. Bench Press')
    expect(report).toContain('Focus · 3 sets · 8-12 reps (target 10) · @ 132.3 lb · rest 90s · target RIR 2 · Back-off · tempo 3-1-1')
    expect(report).toContain('2. Bike')
    expect(report).toContain('4 timed rounds (30s / 30s / 30s / 30s) · rest 15s')
    expect(report).not.toContain('volume')
    expect(report).not.toContain('kcal')
  })

  it('does not leak malformed numeric values or turn timed rows into rep/load summaries', () => {
    const report = buildWorkoutReport({
      workoutName: 'Mixed activity',
      completedLabel: 'Completed',
      durationMin: Number.POSITIVE_INFINITY,
      volumeKg: Number.NaN,
      calories: Number.POSITIVE_INFINITY,
      units: 'kg',
      exercises: [
        {
          name: 'Intervals',
          sets: [
            {
              reps: Number.NaN,
              weightKg: Number.POSITIVE_INFINITY,
              isWarmup: false,
              multiplier: Number.NaN,
              partialReps: -3,
              durationS: 60,
              setType: 'timed',
              rir: Number.NaN,
            },
          ],
        },
      ],
    })

    expect(report).toContain('1 exercises - 0 kg volume')
    expect(report).toContain('1. - · Timed')
    expect(report).not.toMatch(/NaN|Infinity|\+-3 partial/)
    expect(report).not.toContain(' min')
    expect(report).not.toContain(' kcal')
  })

  it('omits malformed planned values while preserving a valid timed prescription', () => {
    const report = buildPlannedWorkoutReport({
      workoutName: 'Defensive plan',
      statusLabel: 'Planned workout',
      units: 'lb',
      exercises: [
        {
          name: 'Malformed strength',
          targetSets: Number.NaN,
          targetReps: -4,
          targetWeightKg: Number.POSITIVE_INFINITY,
          restSeconds: Number.NaN,
          targetRir: Number.POSITIVE_INFINITY,
        },
        {
          name: 'Intervals',
          targetSets: 2,
          targetReps: null,
          targetWeightKg: null,
          targetDurationS: 30,
          roundDurationsS: [30, Number.NaN, -1, 45],
          restSeconds: 10,
        },
      ],
    })

    expect(report).toContain('Open sets · reps open')
    expect(report).toContain('2 timed rounds (30s / 45s) · rest 10s')
    expect(report).not.toMatch(/NaN|Infinity/)
  })
})
