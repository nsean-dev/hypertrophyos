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

    expect(svg).toContain('1 exercises')
    expect(svg).not.toContain('0 min')
    expect(svg).not.toContain('0 kcal')
    expect(svg).toContain('1 timed entry')
  })
})
