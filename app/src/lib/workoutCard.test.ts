import { describe, expect, it } from 'vitest'
import type { WorkoutReportInput } from './workoutReport'
import { buildWorkoutCardSvg } from './workoutCard'

const BASE_INPUT: WorkoutReportInput = {
  workoutName: 'Upper Body A',
  completedLabel: '8/3/2026',
  durationMin: 45,
  volumeKg: 980,
  calories: 315,
  units: 'kg',
  exercises: [
    {
      name: 'Barbell Bench Press',
      sets: [
        { reps: 5, weightKg: 40, isWarmup: true, multiplier: 1 },
        { reps: 8, weightKg: 60, isWarmup: false, multiplier: 1 },
      ],
    },
    {
      name: 'Treadmill',
      sets: [{ reps: null, weightKg: null, isWarmup: false, multiplier: 1 }],
    },
  ],
}

function input(overrides: Partial<WorkoutReportInput> = {}): WorkoutReportInput {
  return { ...BASE_INPUT, ...overrides }
}

describe('buildWorkoutCardSvg', () => {
  it('escapes user text and bounds long sessions to a compact card', () => {
    const svg = buildWorkoutCardSvg(input({
      workoutName: 'Push & <Pull> "Today"',
      exercises: Array.from({ length: 9 }, (_, index) => ({
        name: index === 0 ? 'A'.repeat(80) : `Exercise ${index + 1}`,
        sets: [{ reps: 8, weightKg: 60, isWarmup: false, multiplier: 1 }],
      })),
    }))

    expect(svg).toContain('Push &amp; &lt;Pull&gt; &quot;Today&quot;')
    expect(svg).not.toContain('Push & <Pull>')
    expect(svg).toContain('9 exercises')
    expect(svg).toContain('+ 1 more exercises')
    expect(svg).toContain(`${'A'.repeat(43)}…`)
    expect(svg).not.toContain('A'.repeat(80))
    expect(svg).toContain('1 working set · top 60 kg')
  })

  it('omits unavailable optional metrics and summarizes timed entries', () => {
    const svg = buildWorkoutCardSvg(input({
      completedLabel: '',
      durationMin: 0,
      calories: 0,
      exercises: [BASE_INPUT.exercises[1]],
    }))

    expect(svg).toMatch(/\b1 exercise\b(?!s)/)
    expect(svg).not.toContain('0 min')
    expect(svg).not.toContain('0 kcal')
    expect(svg).toContain('1 timed entry')
  })

  it('uses completed exercise count while retaining partial detail rows', () => {
    const svg = buildWorkoutCardSvg(input({ completedExerciseCount: 1 }))

    expect(svg).toMatch(/\b1 exercise\b(?!s)/)
    expect(svg).toContain('Barbell Bench Press')
    expect(svg).toContain('Treadmill')
    expect(svg).not.toContain('2 exercises')
  })

  it('keeps malformed metrics finite and timed rows out of rep/load summaries', () => {
    const svg = buildWorkoutCardSvg(input({
      durationMin: Number.POSITIVE_INFINITY,
      volumeKg: Number.NaN,
      calories: Number.POSITIVE_INFINITY,
      exercises: [{
        name: 'Intervals',
        sets: [{
          reps: 99,
          weightKg: Number.POSITIVE_INFINITY,
          durationS: 60,
          setType: 'timed',
          isWarmup: false,
          multiplier: 1,
        }],
      }],
    }))

    expect(svg).toContain('0 kg')
    expect(svg).toContain('1 timed entry')
    expect(svg).not.toMatch(/NaN|Infinity|top /)
  })
})

/*
 * Every case above builds the card in kilograms, so the pounds branch of its weight formatting had
 * never run. This card is shared out of the app, so a relabelled weight travels further than any
 * other display in it.
 */
describe('buildWorkoutCardSvg in pounds', () => {
  it('converts the volume and top weight rather than relabelling them', () => {
    const svg = buildWorkoutCardSvg(input({ units: 'lb' }))

    // 980 kg is 2,161 lb; the heaviest working set, 60 kg, is 132.3 lb.
    expect(svg).toContain('2,161 lb')
    expect(svg).toContain('132.3 lb')
    expect(svg).not.toContain('980 lb')
    expect(svg).not.toContain('60 lb')
  })
})
