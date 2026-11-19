import { describe, expect, it } from 'vitest'
import { buildPlannedWorkoutReport, buildWorkoutReport } from './workoutReport'
import type {
  PlannedWorkoutReportExercise,
  WorkoutReportInput,
  WorkoutReportSet,
} from './workoutReport'
import { SET_TYPE_LABELS } from './setType'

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
    expect(report).toContain('1 exercise - 1,800 kg volume')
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

    expect(report).toContain('1 exercise - 400 kg volume')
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

    expect(report).toContain('1 exercise - 0 kg volume')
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

/*
 * The report is what a lifter shares, so a wrong number here is a publicly wrong number, and a
 * leaked NaN is a public "NaN". The existing malformed-value test proves that for one shaped input;
 * these assert it as a property over every field that can arrive broken, plus the empty and
 * over-counted shapes the builder has to survive.
 */
describe('workout report: nothing malformed can reach the shared text', () => {
  const BROKEN = [Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY, -1, null, undefined] as const

  function baseSet(over: Partial<WorkoutReportSet> = {}): WorkoutReportSet {
    return { reps: 8, weightKg: 60, isWarmup: false, multiplier: 1, ...over }
  }

  function report(over: Partial<WorkoutReportInput> = {}): string {
    return buildWorkoutReport({
      workoutName: 'Push Day',
      completedLabel: 'Completed today',
      volumeKg: 1000,
      calories: 200,
      units: 'kg',
      exercises: [{ name: 'Bench Press', sets: [baseSet()] }],
      ...over,
    })
  }

  const forbidden = /NaN|Infinity|undefined|null|\[object Object\]/

  it.each(BROKEN.map((v) => [String(v), v] as const))(
    'keeps a broken top-level number (%s) out of the output',
    (_label, value) => {
      const text = report({
        volumeKg: value as number,
        calories: value as number,
        durationMin: value as number,
        completedExerciseCount: value as number,
      })
      expect(text).not.toMatch(forbidden)
    },
  )

  it.each(BROKEN.map((v) => [String(v), v] as const))(
    'keeps a broken set-level number (%s) out of the output',
    (_label, value) => {
      const text = report({
        exercises: [{
          name: 'Bench Press',
          sets: [baseSet({
            reps: value as number,
            weightKg: value as number,
            multiplier: value as number,
            partialReps: value as number,
            durationS: value as number,
            rir: value as number,
          })],
        }],
      })
      expect(text).not.toMatch(forbidden)
    },
  )

  it('renders a workout with no exercises at all rather than throwing', () => {
    const text = report({ exercises: [] })

    expect(text).toContain('Push Day')
    expect(text).toContain('0 exercises')
    expect(text).not.toMatch(forbidden)
  })

  it('renders an exercise carrying no sets', () => {
    const text = report({ exercises: [{ name: 'Bench Press', sets: [] }] })

    expect(text).toContain('Bench Press')
    expect(text).not.toMatch(forbidden)
  })

  it('never claims more completed exercises than it lists', () => {
    // The count comes from the caller and the detail rows from this input; a caller that
    // over-reports must not produce "9 exercises" above a single row.
    const text = report({
      completedExerciseCount: 9,
      exercises: [{ name: 'Bench Press', sets: [baseSet()] }],
    })
    expect(text).toMatch(/\b1 exercise\b(?!s)/)
  })

  it('falls back to the detail count when the caller gives no count at all', () => {
    const text = report({
      completedExerciseCount: undefined,
      exercises: [
        { name: 'Bench Press', sets: [baseSet()] },
        { name: 'Row', sets: [baseSet()] },
      ],
    })
    expect(text).toContain('2 exercises')
  })
})

describe('planned report: a prescription with nothing valid still says something', () => {
  function planned(over: Partial<PlannedWorkoutReportExercise> = {}): string {
    return buildPlannedWorkoutReport({
      workoutName: 'Push Day',
      statusLabel: 'Planned',
      units: 'kg',
      exercises: [{
        name: 'Bench Press',
        targetSets: null,
        targetReps: null,
        targetWeightKg: null,
        restSeconds: null,
        ...over,
      }],
    })
  }

  it('says so explicitly when every prescription field is absent', () => {
    // "Open sets · reps open" is the honest reading of an empty prescription; a blank line would
    // read as a rendering failure.
    const text = planned()
    expect(text).toContain('Bench Press')
    expect(text).not.toMatch(/NaN|Infinity|undefined|null/)
    expect(text.split('\n').filter((line) => line.trim() === '')).not.toHaveLength(0)
  })

  it('keeps a zero rest target, which is a real instruction, and drops a negative one', () => {
    expect(planned({ restSeconds: 0 })).toContain('rest 0s')
    expect(planned({ restSeconds: -30 })).not.toContain('rest')
  })

  it('omits the set-type label only when the type is the default', () => {
    expect(planned({ setType: 'normal' })).not.toContain(SET_TYPE_LABELS.backoff)
    expect(planned({ setType: 'backoff' })).toContain(SET_TYPE_LABELS.backoff)
    expect(planned({ setType: 'amrap' })).toContain(SET_TYPE_LABELS.amrap)
  })

  it('prefers explicit timed rounds over a single target duration', () => {
    const text = planned({ roundDurationsS: [30, 45], targetDurationS: 60, targetSets: 3 })
    expect(text).toContain('2 timed rounds')
    expect(text).toContain('30s / 45s')
    expect(text).not.toContain('60s each')
  })

  it('drops non-positive round durations rather than printing them', () => {
    const text = planned({ roundDurationsS: [30, 0, -5, Number.NaN] })
    expect(text).toContain('1 timed rounds')
    expect(text).not.toMatch(/NaN|-5s|\b0s\b/)
  })

  it('labels timed targets and boundary rep prescriptions', () => {
    const text = buildPlannedWorkoutReport({
      workoutName: 'Boundary plan',
      statusLabel: 'Planned',
      units: 'kg',
      exercises: [
        {
          name: 'Open interval',
          targetSets: null,
          targetReps: null,
          targetWeightKg: null,
          targetDurationS: 30,
          restSeconds: null,
        },
        {
          name: 'Single interval',
          targetSets: 1,
          targetReps: null,
          targetWeightKg: null,
          targetDurationS: 30,
          restSeconds: null,
        },
        {
          name: 'Repeated intervals',
          targetSets: 3,
          targetReps: null,
          targetWeightKg: null,
          targetDurationS: 30,
          restSeconds: null,
        },
        {
          name: 'Single set',
          targetSets: 1,
          targetReps: 8,
          targetWeightKg: null,
          restSeconds: null,
        },
        {
          name: 'Fixed reps',
          targetSets: 2,
          targetReps: 8,
          minReps: 8,
          maxReps: 8,
          targetWeightKg: null,
          restSeconds: null,
        },
        {
          name: 'Bounded reps',
          targetSets: 2,
          targetReps: 8,
          minReps: 8,
          maxReps: 12,
          targetWeightKg: null,
          restSeconds: null,
        },
        {
          name: 'Reps only',
          targetSets: null,
          targetReps: 6,
          targetWeightKg: null,
          restSeconds: null,
        },
      ],
    })

    expect(text).toContain('1. Open interval\n30s timed\n')
    expect(text).toContain('2. Single interval\n1 timed round · 30s each\n')
    expect(text).toContain('3. Repeated intervals\n3 timed rounds · 30s each\n')
    expect(text).toContain('4. Single set\n1 set · 8 reps\n')
    expect(text).toContain('5. Fixed reps\n2 sets · 8 reps\n')
    expect(text).toContain('6. Bounded reps\n2 sets · 8-12 reps\n')
    expect(text).not.toContain('target 8')
    expect(text).toMatch(/7\. Reps only\nOpen sets · 6 reps$/)
  })
})
