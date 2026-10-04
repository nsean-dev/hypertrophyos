import { describe, it, expect } from 'vitest'
import {
  computeWeeklyTargetHistory,
  computeWeeklyTargets,
  maxWeeklySetsForFrequency,
  summarizeTargets,
  summarizeTargetsByRegion,
  targetDeficitMultipliers,
  TARGETS_CONFIG,
  targetsFor,
  weekBounds,
  type TargetsConfig,
} from './targets'
import { EXERCISES } from '../db/content'
import { MUSCLE_GROUPS } from '../lib/muscleMap'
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

  it('credits only positive rep-based work, not typed or legacy timed rows with stale reps', () => {
    const { muscles } = computeWeeklyTargets(
      [
        set(),
        set({ id: 'typed-timed', setType: 'timed', durationS: 60, reps: 15, weightKg: 120 }),
        set({ id: 'legacy-timed', durationS: 60, reps: 15, weightKg: 120 }),
        set({ id: 'typed-warmup', setType: 'warmup' }),
        set({ id: 'zero-reps', reps: 0 }),
        set({ id: 'negative-reps', reps: -2 }),
        set({ id: 'non-finite-reps', reps: Number.NaN }),
      ],
      map,
      { weekStart: start, weekEnd: end, goal: 'general' },
    )

    expect(muscles.find((m) => m.muscleGroupId === 1)!.completed).toBe(1)
  })

  it('anchors Monday and Sunday inputs to the same local Monday-to-Monday week', () => {
    const mondayInput = new Date(2024, 0, 1, 12, 34, 56, 789).getTime()
    const sundayInput = new Date(2024, 0, 7, 23, 59, 59, 999).getTime()
    const expectedStart = new Date(2024, 0, 1).getTime()
    const expectedEnd = new Date(2024, 0, 8).getTime()

    expect(weekBounds(mondayInput)).toEqual({ start: expectedStart, end: expectedEnd })
    expect(weekBounds(sundayInput)).toEqual({ start: expectedStart, end: expectedEnd })
  })

  it('uses local Monday midnights for week bounds across daylight-saving changes', () => {
    if (Intl.DateTimeFormat().resolvedOptions().timeZone === 'America/New_York') {
      expect(new Date(2024, 0, 1).getTimezoneOffset()).toBe(300)
    }
    const springBounds = weekBounds(new Date(2024, 2, 10, 12).getTime())
    expect(springBounds).toEqual({
      start: new Date(2024, 2, 4).getTime(),
      end: new Date(2024, 2, 11).getTime(),
    })

    const fallBounds = weekBounds(new Date(2024, 10, 3, 12).getTime())
    expect(fallBounds).toEqual({
      start: new Date(2024, 9, 28).getTime(),
      end: new Date(2024, 10, 4).getTime(),
    })
  })

  it('credits sets on the correct side of DST-shifted week boundaries', () => {
    const springBounds = weekBounds(new Date(2024, 2, 10, 12).getTime())
    const afterSpringWeek = new Date(2024, 2, 11, 0, 30).getTime()
    const springResult = computeWeeklyTargets([set({ loggedAt: afterSpringWeek })], map, {
      weekStart: springBounds.start,
      weekEnd: springBounds.end,
      goal: 'general',
    })
    expect(springResult.muscles.find((muscle) => muscle.muscleGroupId === 1)!.completed).toBe(0)

    const fallBounds = weekBounds(new Date(2024, 10, 3, 12).getTime())
    const beforeFallWeekEnd = new Date(2024, 10, 3, 23, 30).getTime()
    const fallResult = computeWeeklyTargets([set({ loggedAt: beforeFallWeekEnd })], map, {
      weekStart: fallBounds.start,
      weekEnd: fallBounds.end,
      goal: 'general',
    })
    expect(fallResult.muscles.find((muscle) => muscle.muscleGroupId === 1)!.completed).toBe(1)
  })

  it('scales targets by goal', () => {
    expect(targetsFor('build_muscle').get(1)!).toBeGreaterThan(targetsFor('strength').get(1)!)
  })

  it('uses configured base and goal defaults for missing custom-config entries', () => {
    const config = {
      ...TARGETS_CONFIG,
      baseWeeklySets: { 1: 5 } as Record<number, number>,
      goalMultiplier: { build_muscle: 1, strength: 1, endurance: 1 } as TargetsConfig['goalMultiplier'],
      fallbackBaseWeeklySets: 20,
      fallbackGoalMultiplier: 1.5,
    }

    const targets = targetsFor('general', config)
    expect(targets.get(1)).toBe(8)
    expect(targets.get(2)).toBe(30)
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

  it('uses configured floor and range for target-deficit weighting', () => {
    const config = {
      ...TARGETS_CONFIG,
      deficitMultiplierFloor: 0.25,
      deficitMultiplierRange: 1.5,
    }
    const multipliers = targetDeficitMultipliers([
      { muscleGroupId: 1, target: 10, completed: 0 },
      { muscleGroupId: 2, target: 10, completed: 10 },
      { muscleGroupId: 3, target: 0, completed: 0 },
    ], config)

    expect(multipliers.get(1)).toBeCloseTo(1.75, 5)
    expect(multipliers.get(2)).toBeCloseTo(0.25, 5)
    expect(multipliers.get(3)).toBeCloseTo(0.25, 5)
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

  it('keeps historical week starts on local Monday across daylight-saving changes', () => {
    const cases = [
      { latest: new Date(2024, 2, 11).getTime(), previous: new Date(2024, 2, 4).getTime() },
      { latest: new Date(2024, 10, 4).getTime(), previous: new Date(2024, 9, 28).getTime() },
    ]

    for (const { latest, previous } of cases) {
      const history = computeWeeklyTargetHistory([], new Map(), {
        latestWeekStart: latest,
        weeks: 2,
        goal: 'general',
      })
      expect(history.map(({ weekStart }) => weekStart)).toEqual([latest, previous])
    }
  })
})

/*
 * The summarizers take whatever array they are handed, so their safety rests entirely on the
 * producer. `computeWeeklyTargets` builds its rows from `MUSCLE_GROUPS.map(...)`, which is what
 * guarantees canonical, unique, complete ids - and that guarantee, not defensive normalization
 * inside the summarizers, is what these pin.
 *
 * Probed directly first: hand `summarizeTargets` a non-canonical id and it counts it while
 * `summarizeTargetsByRegion` drops it, so the overall total and the region rollup disagree. That is
 * unreachable from the real path today, but it becomes reachable the moment a muscle group is added
 * whose region is missing from REGION_ORDER - which is exactly what the partition test below
 * catches.
 */
describe('targets: the producer guarantees the summarizers depend on', () => {
  const canonicalIds = MUSCLE_GROUPS.map((g) => g.id)
  const opts = { weekStart: start, weekEnd: end, goal: 'build_muscle' as const }

  it('always emits every canonical muscle exactly once, in canonical order', () => {
    const { muscles } = computeWeeklyTargets([set()], new Map([['we1', CHEST.id]]), opts)

    expect(muscles.map((m) => m.muscleGroupId)).toEqual(canonicalIds)
    expect(new Set(muscles.map((m) => m.muscleGroupId)).size).toBe(muscles.length)
  })

  it('emits the same complete row set when there is nothing logged at all', () => {
    const { muscles, overallPct } = computeWeeklyTargets([], new Map(), opts)

    expect(muscles.map((m) => m.muscleGroupId)).toEqual(canonicalIds)
    expect(muscles.every((m) => m.completed === 0)).toBe(true)
    expect(overallPct).toBe(0)
  })

  it.each([
    ['a set whose slot has no exercise mapping', new Map<string, string>()],
    ['a set mapped to an exercise id that does not exist', new Map([['we1', 'not-a-real-exercise-id']])],
  ] as const)('ignores %s without dropping a muscle row or throwing', (_label, mapping) => {
    const { muscles, overallPct } = computeWeeklyTargets([set()], mapping, opts)

    expect(muscles.map((m) => m.muscleGroupId)).toEqual(canonicalIds)
    expect(muscles.every((m) => m.completed === 0)).toBe(true)
    expect(overallPct).toBe(0)
  })

  it('partitions every canonical muscle into exactly one region', () => {
    // If a muscle's region were mistyped, or a region dropped from REGION_ORDER, the overall
    // summary would count it and no region would - the divergence probed above, reached through a
    // plausible edit rather than corrupt data.
    const { muscles } = computeWeeklyTargets([set()], new Map([['we1', CHEST.id]]), opts)
    const overall = summarizeTargets(muscles)
    const regions = summarizeTargetsByRegion(muscles)

    expect(regions.reduce((sum, r) => sum + r.muscleCount, 0)).toBe(canonicalIds.length)
    expect(regions.reduce((sum, r) => sum + r.target, 0)).toBe(overall.target)
    expect(regions.reduce((sum, r) => sum + r.completed, 0)).toBe(overall.completed)
  })

  it('keeps canonical names untouched by any of this', () => {
    // The ids are the contract between engine and UI; the names are the contract with the user.
    expect(MUSCLE_GROUPS.map((g) => g.name)).toEqual([
      'Chest', 'Shoulders', 'Triceps', 'Upper Back', 'Lower Back', 'Traps', 'Biceps', 'Forearms',
      'Quadriceps', 'Hamstrings', 'Glutes', 'Calves', 'Hips / Adductors', 'Abdominals',
    ])
  })
})

describe('targets: engine math at the display boundaries', () => {
  it.each([
    ['zero completion', 0, 10, 0, 0],
    ['one set short of the target', 9, 10, 90, 0],
    ['exactly on target', 10, 10, 100, 1],
    ['over target', 25, 10, 100, 1],
  ] as const)('reports %s as pct=%i and goalsHit=%i consistently', (_label, completed, target, pct, hit) => {
    const summary = summarizeTargets([{ muscleGroupId: 1, target, completed }])

    // The percentage is capped for display, but raw completion is retained beside it - the UI
    // shows "25 / 10" at 100%, never a percentage above 100 and never a rewritten count.
    expect(summary.overallPct).toBe(pct)
    expect(summary.goalsHit).toBe(hit)
    expect(summary.completed).toBe(completed)
    expect(summary.cappedCompleted).toBe(Math.min(completed, target))
  })

  it('never reports progress against a zero target', () => {
    const summary = summarizeTargets([{ muscleGroupId: 1, target: 0, completed: 5 }])

    // Dividing by a zero target would be Infinity; a muscle with no target cannot be "hit" either.
    expect(summary.overallPct).toBe(0)
    expect(summary.goalsHit).toBe(0)
    expect(Number.isFinite(summary.overallPct)).toBe(true)
  })
})
