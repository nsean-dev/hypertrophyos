import { describe, it, expect } from 'vitest'
import {
  computeWeeklyTargetHistory,
  computeWeeklyTargets,
  maxWeeklySetsForFrequency,
  summarizeTargets,
  summarizeTargetsByRegion,
  targetDeficitMultipliers,
  targetsFor,
  weekBounds,
} from './targets'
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
    rir: null,
    hitFailure: false,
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

  it('keeps weekly progress set-based when partial reps are logged', () => {
    const { muscles } = computeWeeklyTargets([set({ partialReps: 4 })], map, {
      weekStart: start,
      weekEnd: end,
      goal: 'general',
    })
    expect(muscles.find((m) => m.muscleGroupId === 1)!.completed).toBe(1)
  })

  it('ignores warm-ups and out-of-week sets', () => {
    const { muscles } = computeWeeklyTargets(
      [set({ isWarmup: true }), set({ id: 'old', loggedAt: start - 86_400_000 })],
      map,
      { weekStart: start, weekEnd: end, goal: 'general' },
    )
    expect(muscles.find((m) => m.muscleGroupId === 1)!.completed).toBe(0)
  })

  it('anchors Monday and Sunday inputs to the same local Monday-to-Monday week', () => {
    const mondayInput = new Date(2024, 0, 1, 12, 34, 56, 789).getTime()
    const sundayInput = new Date(2024, 0, 7, 23, 59, 59, 999).getTime()
    const expectedStart = new Date(2024, 0, 1).getTime()
    const expectedEnd = new Date(2024, 0, 8).getTime()

    expect(weekBounds(mondayInput)).toEqual({ start: expectedStart, end: expectedEnd })
    expect(weekBounds(sundayInput)).toEqual({ start: expectedStart, end: expectedEnd })
  })

  it('scales targets by goal', () => {
    expect(targetsFor('build_muscle').get(1)!).toBeGreaterThan(targetsFor('strength').get(1)!)
  })

  it('computes the per-session-cap ceiling for weekly target reachability', () => {
    expect(maxWeeklySetsForFrequency(1, 9)).toBe(9)
    expect(maxWeeklySetsForFrequency(2, 9)).toBe(18)
    expect(maxWeeklySetsForFrequency(0, 9)).toBe(0)
  })

  it('deficit multiplier: behind -> >1, met -> <=0.5', () => {
    const m = targetDeficitMultipliers([
      { muscleGroupId: 1, target: 10, completed: 0 },
      { muscleGroupId: 2, target: 10, completed: 10 },
    ])
    expect(m.get(1)!).toBeCloseTo(1.5, 5)
    expect(m.get(2)!).toBeCloseTo(0.5, 5)
  })

  it('summarizes overall target progress with capped completion', () => {
    const summary = summarizeTargets([
      { muscleGroupId: 1, target: 10, completed: 12 },
      { muscleGroupId: 2, target: 10, completed: 5 },
    ])
    expect(summary.completed).toBe(17)
    expect(summary.cappedCompleted).toBe(15)
    expect(summary.overallPct).toBe(75)
    expect(summary.goalsHit).toBe(1)
  })

  it('rolls targets up by push/pull/legs/core regions', () => {
    const regions = summarizeTargetsByRegion([
      { muscleGroupId: 1, target: 10, completed: 8 },
      { muscleGroupId: 2, target: 10, completed: 10 },
      { muscleGroupId: 4, target: 10, completed: 5 },
      { muscleGroupId: 14, target: 10, completed: 0 },
    ])
    const push = regions.find((r) => r.region === 'push')!
    const pull = regions.find((r) => r.region === 'pull')!
    const core = regions.find((r) => r.region === 'core')!
    expect(push.completed).toBe(18)
    expect(push.goalsHit).toBe(1)
    expect(pull.completed).toBe(5)
    expect(core.target).toBe(10)
  })

  it('returns zero summaries for regions without canonical muscle rows', () => {
    const source = [{ muscleGroupId: 1, target: 10, completed: 2 }]
    const before = source.map((muscle) => ({ ...muscle }))
    const emptyRegions = summarizeTargetsByRegion(source).filter((summary) => summary.region !== 'push')

    expect(emptyRegions).toEqual([
      { region: 'pull', target: 0, completed: 0, cappedCompleted: 0, overallPct: 0, goalsHit: 0, muscleCount: 0 },
      { region: 'legs', target: 0, completed: 0, cappedCompleted: 0, overallPct: 0, goalsHit: 0, muscleCount: 0 },
      { region: 'core', target: 0, completed: 0, cappedCompleted: 0, overallPct: 0, goalsHit: 0, muscleCount: 0 },
    ])
    expect(source).toEqual(before)
  })

  it('uses the neutral deficit multiplier for zero-target canonical muscles', () => {
    const source = [
      { muscleGroupId: 1, target: 0, completed: 0 },
      { muscleGroupId: 14, target: 0, completed: 4 },
    ]
    const before = source.map((muscle) => ({ ...muscle }))

    expect(targetDeficitMultipliers(source)).toEqual(
      new Map([
        [1, 0.5],
        [14, 0.5],
      ]),
    )
    expect(source).toEqual(before)
  })

  it('caps all over-complete targets at 100% while retaining raw completion', () => {
    const source = [
      { muscleGroupId: 1, target: 10, completed: 15 },
      { muscleGroupId: 14, target: 4, completed: 6 },
    ]
    const before = source.map((muscle) => ({ ...muscle }))

    expect(summarizeTargets(source)).toEqual({
      target: 14,
      completed: 21,
      cappedCompleted: 14,
      overallPct: 100,
      goalsHit: 2,
      muscleCount: 2,
    })
    expect(source).toEqual(before)
  })

  it('builds recent weekly history newest first', () => {
    const history = computeWeeklyTargetHistory(
      [
        set({ id: 'current', loggedAt: start + 86_400_000 }),
        set({ id: 'prior', loggedAt: start - 86_400_000 }),
      ],
      map,
      { latestWeekStart: start, weeks: 2, goal: 'general' },
    )
    expect(history).toHaveLength(2)
    expect(history[0].weekStart).toBe(start)
    expect(history[0].completed).toBeGreaterThan(0)
    expect(history[1].weekStart).toBe(start - 7 * 86_400_000)
    expect(history[1].completed).toBeGreaterThan(0)
  })
})
