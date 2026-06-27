import { describe, it, expect } from 'vitest'
import { computeWeeklyTargets, targetsFor, weekBounds, targetDeficitMultipliers } from './targets'
import { EXERCISES } from '../db/content'
import type { ExerciseSet } from '../types'

const CHEST = EXERCISES.find((e) => e.muscles.some((m) => m.muscleGroupId === 1 && m.role === 'primary'))!
const NOW = 1_700_000_000_000
const { start, end } = weekBounds(NOW)

function set(over: Partial<ExerciseSet> = {}): ExerciseSet {
  return {
    id: 's',
    workoutExerciseId: 'we1',
    setIndex: 0,
    reps: 8,
    weightKg: 60,
    durationS: null,
    distanceM: null,
    incline: null,
    resistance: null,
    isWarmup: false,
    note: null,
    multiplier: 1,
    loggedAt: start + 86_400_000, // inside the week
    ...over,
  }
}

describe('targets', () => {
  const map = new Map([['we1', CHEST.id]])

  it('credits primary muscle 1.0 per working set', () => {
    const { muscles } = computeWeeklyTargets([set(), set({ id: 's2' })], map, {
      weekStart: start,
      weekEnd: end,
      goal: 'general',
    })
    const chest = muscles.find((m) => m.muscleGroupId === 1)!
    expect(chest.completed).toBe(2) // 2 working sets x 1.0
  })

  it('credits a chest exercise secondary (e.g. triceps) at 0.5', () => {
    // CHEST exercise has secondary muscles (triceps/shoulders); each set adds 0.5.
    const secondary = CHEST.muscles.find((m) => m.role === 'secondary')
    if (!secondary) return
    const { muscles } = computeWeeklyTargets([set()], map, { weekStart: start, weekEnd: end, goal: 'general' })
    expect(muscles.find((m) => m.muscleGroupId === secondary.muscleGroupId)!.completed).toBe(0.5)
  })

  it('ignores warm-ups and out-of-week sets', () => {
    const { muscles } = computeWeeklyTargets(
      [set({ isWarmup: true }), set({ id: 'old', loggedAt: start - 86_400_000 })],
      map,
      { weekStart: start, weekEnd: end, goal: 'general' },
    )
    expect(muscles.find((m) => m.muscleGroupId === 1)!.completed).toBe(0)
  })

  it('scales targets by goal', () => {
    expect(targetsFor('build_muscle').get(1)!).toBeGreaterThan(targetsFor('strength').get(1)!)
  })

  it('deficit multiplier: behind -> >1, met -> <=0.5', () => {
    const m = targetDeficitMultipliers([
      { muscleGroupId: 1, target: 10, completed: 0 },
      { muscleGroupId: 2, target: 10, completed: 10 },
    ])
    expect(m.get(1)!).toBeCloseTo(1.5, 5)
    expect(m.get(2)!).toBeCloseTo(0.5, 5)
  })
})
