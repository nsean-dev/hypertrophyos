import { afterEach, describe, it, expect } from 'vitest'
import {
  est1RM,
  setEst1RM,
  estimateRepMaxes,
  computeStrength,
  computeStrengthSeries,
  computeMuscleScoreSeries,
  computeExercise1RMSeries,
  findPRSetIds,
  recencyWeight,
  STRENGTH_CONFIG,
  workingWeightFromEst1RM,
} from './strength'
import { EXERCISES, removeCustomExercise, upsertCustomExercise } from '../db/content'
import { buildCustomExerciseRecord } from '../lib/customExercise'
import type { ExerciseSet } from '../types'

const CHEST = EXERCISES.find((e) => e.muscles.some((m) => m.muscleGroupId === 1 && m.role === 'primary'))!
const PULLUP = EXERCISES.find((e) => e.id === 'Pullups')!
const HAMSTRING_STRETCH = EXERCISES.find((e) => e.id === '90_90_Hamstring')!
const NOW = 1_700_000_000_000

function set(over: Partial<ExerciseSet> = {}): ExerciseSet {
  return {
    id: 's',
    workoutExerciseId: 'we1',
    setIndex: 0,
    reps: 5,
    weightKg: 80,
    durationS: null,
    distanceM: null,
    incline: null,
    resistance: null,
    isWarmup: false,
    note: null,
    multiplier: 1,
    rir: null,
    hitFailure: false,
    loggedAt: NOW,
    ...over,
  }
}

describe('recencyWeight', () => {
  it('returns zero when the half-life is non-positive', () => {
    expect(recencyWeight(7, 0)).toBe(0)
    expect(recencyWeight(7, -1)).toBe(0)
  })
})

describe('est1RM', () => {
  it('Epley: 80 x 5 -> ~93.3kg (spec worked example)', () => {
    expect(STRENGTH_CONFIG.estimator).toBe('epley')
    expect(est1RM(80, 5, STRENGTH_CONFIG)).toBeCloseTo(93.33, 1)
  })
  /*
   * This test's NAME was always right and its assertion was always wrong: it expected 103.33 for a
   * single, with a comment excusing the drift, while `Strength-Scoring-Spec.md` §1 states "For
   * `reps = 1`, est_1rm = weight (correct)" and the function's own doc comment promises a low-rep
   * guard. Raw Epley credits a true 100 kg single as 103.3 kg, so the app reported a PR the user
   * never lifted. Corrected to the specified behaviour rather than the shipped behaviour.
   */
  it('reps of 1 returns the weight (spec: low-rep guard)', () => {
    expect(est1RM(100, 1, STRENGTH_CONFIG)).toBe(100)
    expect(est1RM(60, 1, STRENGTH_CONFIG)).toBe(60)
  })
  it('never reports an estimate below the weight actually lifted', () => {
    for (const reps of [1, 2, 3, 5, 8, 12, 20]) {
      expect(est1RM(100, reps, STRENGTH_CONFIG)).toBeGreaterThanOrEqual(100)
    }
  })
  it('is monotonic in reps up to the cap, so more reps never estimate a weaker 1RM', () => {
    let prev = 0
    for (const reps of [1, 2, 3, 4, 5, 8, 12]) {
      const v = est1RM(100, reps, STRENGTH_CONFIG)
      expect(v).toBeGreaterThanOrEqual(prev)
      prev = v
    }
  })
  it('caps reps so endurance sets do not inflate 1RM', () => {
    expect(est1RM(50, 30, STRENGTH_CONFIG)).toBe(est1RM(50, 12, STRENGTH_CONFIG))
  })
  it('inverts the Epley estimate for a target rep count', () => {
    expect(workingWeightFromEst1RM(est1RM(80, 5, STRENGTH_CONFIG), 5)).toBeCloseTo(80, 5)
  })
  // The inverse must mirror the low-rep guard, or seeding a single-rep target would prescribe
  // 3.2% BELOW the estimate it was derived from.
  it('round-trips at every rep count including 1', () => {
    for (const reps of [1, 2, 3, 5, 8, 12]) {
      expect(workingWeightFromEst1RM(est1RM(80, reps, STRENGTH_CONFIG), reps, STRENGTH_CONFIG)).toBeCloseTo(80, 5)
    }
  })
  it('uses Brzycki with its own rep cap and an exact inverse', () => {
    const cfg = { ...STRENGTH_CONFIG, estimator: 'brzycki' as const }

    expect(est1RM(80, 5, cfg)).toBeCloseTo(90, 5)
    expect(est1RM(80, 1, cfg)).toBe(80)
    expect(est1RM(80, 20, cfg)).toBeCloseTo(est1RM(80, 9, cfg), 8)
    for (const reps of [1, 2, 3, 5, 9]) {
      expect(workingWeightFromEst1RM(est1RM(80, reps, cfg), reps, cfg)).toBeCloseTo(80, 5)
    }
    expect(workingWeightFromEst1RM(90, 37, cfg)).toBe(0)
  })
  it('returns zero for non-finite or non-positive inputs', () => {
    expect(est1RM(Number.NaN, 5, STRENGTH_CONFIG)).toBe(0)
    expect(est1RM(80, Number.POSITIVE_INFINITY, STRENGTH_CONFIG)).toBe(0)
    expect(est1RM(0, 5, STRENGTH_CONFIG)).toBe(0)
  })
  it('returns zero for non-finite or non-positive estimates and rep targets', () => {
    expect(workingWeightFromEst1RM(Number.NaN, 5)).toBe(0)
    expect(workingWeightFromEst1RM(0, 5)).toBe(0)
    expect(workingWeightFromEst1RM(100, Number.NaN)).toBe(0)
    expect(workingWeightFromEst1RM(100, 0)).toBe(0)
  })
})

describe('setEst1RM', () => {
  afterEach(() => removeCustomExercise('custom_strength_push_up'))

  it('uses multiplier for loaded sets', () => {
    expect(setEst1RM(set({ weightKg: 20, reps: 10, multiplier: 2 }), CHEST.id, 85, STRENGTH_CONFIG)).toBeCloseTo(
      est1RM(40, 10, STRENGTH_CONFIG),
      5,
    )
  })
  it('defaults a zero multiplier to one for bodyweight and loaded sets', () => {
    expect(setEst1RM(set({ weightKg: 20, multiplier: 0 }), PULLUP.id, 80, STRENGTH_CONFIG)).toBeCloseTo(
      est1RM(100, 5, STRENGTH_CONFIG),
      5,
    )
    expect(setEst1RM(set({ weightKg: 20, multiplier: 0 }), CHEST.id, 85, STRENGTH_CONFIG)).toBeCloseTo(
      est1RM(20, 5, STRENGTH_CONFIG),
      5,
    )
  })

  it('keeps partial reps out of full-rep strength calculations', () => {
    const full = setEst1RM(set({ reps: 5, weightKg: 80 }), CHEST.id, 85, STRENGTH_CONFIG)
    const partial = setEst1RM(set({ reps: 5, partialReps: 3, weightKg: 80 }), CHEST.id, 85, STRENGTH_CONFIG)
    expect(partial).toBe(full)
  })
  it('is 0 for warm-ups', () => {
    expect(setEst1RM(set({ isWarmup: true }), CHEST.id, 85, STRENGTH_CONFIG)).toBe(0)
  })
  it('excludes typed warm-ups and timed activity even if legacy rep/load fields are present', () => {
    const map = new Map([['we1', CHEST.id]])
    const nonStrengthRows = [
      set({ id: 'typed-warmup', setType: 'warmup', reps: 5, weightKg: 140 }),
      set({ id: 'typed-timed', setType: 'timed', durationS: 600, reps: 8, weightKg: 120 }),
      set({ id: 'legacy-timed', durationS: 600, reps: 8, weightKg: 120 }),
    ]

    for (const row of nonStrengthRows) {
      expect(setEst1RM(row, CHEST.id, 85, STRENGTH_CONFIG)).toBe(0)
      expect(estimateRepMaxes([row], CHEST.id, 85).oneRmKg).toBe(0)
      expect(computeStrength([row], map, { now: NOW, bodyweightKg: 85 }).perExercise).toEqual(new Map())
      expect(findPRSetIds([row], CHEST.id, 85)).toEqual(new Set())
    }
  })
  it('uses exercise-specific bodyweight loads and added load', () => {
    expect(setEst1RM(set({ reps: 5, weightKg: null }), PULLUP.id, 80, STRENGTH_CONFIG)).toBeCloseTo(
      est1RM(80, 5, STRENGTH_CONFIG),
      5,
    )
    expect(setEst1RM(set({ reps: 5, weightKg: 20 }), PULLUP.id, 80, STRENGTH_CONFIG)).toBeCloseTo(
      est1RM(100, 5, STRENGTH_CONFIG),
      5,
    )
  })

  it('uses a custom bodyweight contribution override', () => {
    upsertCustomExercise(buildCustomExerciseRecord({
      name: 'Strength Push-Up',
      level: 'beginner',
      mechanic: 'compound',
      equipment: 'body only',
      bodyweightLoadFraction: 0.8,
      primaryMuscleGroupId: 1,
    }, 'custom_strength_push_up'))

    expect(setEst1RM(
      set({ reps: 5, weightKg: null }),
      'custom_strength_push_up',
      80,
      STRENGTH_CONFIG,
    )).toBeCloseTo(est1RM(64, 5, STRENGTH_CONFIG), 5)
  })
  it('uses the configured estimator for loaded and bodyweight working sets', () => {
    const cfg = { ...STRENGTH_CONFIG, estimator: 'brzycki' as const }

    expect(setEst1RM(set({ reps: 5, weightKg: 80 }), CHEST.id, 85, cfg)).toBeCloseTo(90, 5)
    expect(setEst1RM(set({ reps: 5, weightKg: null }), PULLUP.id, 80, cfg)).toBeCloseTo(
      est1RM(80, 5, cfg),
      5,
    )
  })
  it('does not produce strength from passive zero-fraction mobility work', () => {
    expect(setEst1RM(set({ reps: 10, weightKg: null }), HAMSTRING_STRETCH.id, 80, STRENGTH_CONFIG)).toBe(0)
  })
})

describe('estimateRepMaxes', () => {
  it('projects 3RM and 10RM from the best valid working-set est-1RM', () => {
    const estimates = estimateRepMaxes(
      [
        set({ id: 'warmup', weightKg: 140, isWarmup: true }),
        set({ id: 'best', weightKg: 90, reps: 3 }),
        set({ id: 'backoff', weightKg: 80, reps: 5 }),
        set({ id: 'invalid', weightKg: null, reps: 8 }),
      ],
      CHEST.id,
      85,
    )

    expect(estimates.oneRmKg).toBeCloseTo(99, 5)
    expect(estimates.threeRmKg).toBeCloseTo(90, 5)
    expect(estimates.tenRmKg).toBeCloseTo(74.25, 5)
  })

  it('inverts the selected Brzycki relation for its rep-max projections', () => {
    const cfg = { ...STRENGTH_CONFIG, estimator: 'brzycki' as const }
    const estimates = estimateRepMaxes([set({ id: 'best', weightKg: 90, reps: 3 })], CHEST.id, 85, cfg)
    const oneRm = 90 * 36 / 34

    expect(estimates.oneRmKg).toBeCloseTo(oneRm, 5)
    expect(estimates.threeRmKg).toBeCloseTo(90, 5)
    expect(estimates.tenRmKg).toBeCloseTo(oneRm * 27 / 36, 5)
  })
})

describe('computeStrength', () => {
  const map = new Map([['we1', CHEST.id]])

  it('scores a chest lift near the reference band (~90 for bench 80x5 @ 85kg bw)', () => {
    const scores = computeStrength([set({ reps: 5, weightKg: 80 })], map, { now: NOW, bodyweightKg: 85 })
    const chest = scores.perMuscle.find((s) => s.muscleGroupId === 1)!
    expect(chest.score).toBeGreaterThanOrEqual(85)
    expect(chest.score).toBeLessThanOrEqual(95)
    expect(scores.perExercise.get(CHEST.id)).toBeCloseTo(93.33, 1)
    expect(scores.overall).toBeGreaterThan(0)
  })
  it('uses the configured estimator for current exercise strength values', () => {
    const cfg = { ...STRENGTH_CONFIG, estimator: 'brzycki' as const }
    const scores = computeStrength([set({ reps: 5, weightKg: 80 })], new Map([['we1', CHEST.id]]), {
      now: NOW,
      bodyweightKg: 85,
      config: cfg,
    })

    expect(scores.perExercise.get(CHEST.id)).toBeCloseTo(90, 5)
  })

  it('leaves untrained muscles at 0', () => {
    const scores = computeStrength([set()], map, { now: NOW, bodyweightKg: 85 })
    expect(scores.perMuscle.find((s) => s.muscleGroupId === 9)!.score).toBe(0) // quads
  })

  it('includes untrained muscle groups as zero in the overall-score denominator', () => {
    const scores = computeStrength([set({ reps: 5, weightKg: 80 })], map, {
      now: NOW,
      bodyweightKg: 85,
    })
    const expectedNumerator = scores.perMuscle.reduce((sum, muscle) => {
      const weight = STRENGTH_CONFIG.regionWeight[muscle.muscleGroupId]
        ?? STRENGTH_CONFIG.fallbackRegionWeight
      return sum + muscle.score * weight
    }, 0)
    const expectedDenominator = scores.perMuscle.reduce((sum, muscle) => {
      return sum + (STRENGTH_CONFIG.regionWeight[muscle.muscleGroupId]
        ?? STRENGTH_CONFIG.fallbackRegionWeight)
    }, 0)

    expect(scores.overall).toBe(Math.round(expectedNumerator / expectedDenominator))
    expect(scores.overall).toBeLessThan(scores.perMuscle.find((muscle) => muscle.muscleGroupId === 1)!.score)
  })

  it('skips sets whose workout exercise has no exercise-id mapping', () => {
    const scores = computeStrength([set({ workoutExerciseId: 'missing-we' })], new Map(), {
      now: NOW,
      bodyweightKg: 85,
    })
    expect(scores.perExercise).toEqual(new Map())
    expect(scores.overall).toBe(0)
  })

  it('skips sets whose estimated 1RM is zero', () => {
    const scores = computeStrength([set({ weightKg: 0 })], map, { now: NOW, bodyweightKg: 85 })
    expect(scores.perExercise).toEqual(new Map())
    expect(scores.overall).toBe(0)
  })

  it('does not aggregate muscle scores when bodyweight is zero', () => {
    const scores = computeStrength([set()], map, { now: NOW, bodyweightKg: 0 })
    expect(scores.perExercise.get(CHEST.id)).toBeCloseTo(est1RM(80, 5, STRENGTH_CONFIG), 5)
    expect(scores.perMuscle.every((score) => score.score === 0)).toBe(true)
    expect(scores.overall).toBe(0)
  })

  it('skips a mapped exercise that is missing from the exercise library', () => {
    const missingExerciseId = 'missing-exercise'
    const scores = computeStrength(
      [set({ weightKg: null })],
      new Map([['we1', missingExerciseId]]),
      { now: NOW, bodyweightKg: 85 },
    )
    expect(scores.perExercise.get(missingExerciseId)).toBeGreaterThan(0)
    expect(scores.perMuscle.every((score) => score.score === 0)).toBe(true)
    expect(scores.overall).toBe(0)
  })

  it('uses configured reference-ratio and region-weight fallbacks when entries are missing', () => {
    const config = {
      ...STRENGTH_CONFIG,
      fallbackRefRatio: 2,
      fallbackRegionWeight: 0.25,
      refRatio: { 2: 2, 3: 3, 14: 4 } as Record<number, number>,
      regionWeight: { 2: 1, 3: 1, 14: 1 } as Record<number, number>,
    }
    const scores = computeStrength([set({ weightKg: 40 })], map, {
      now: NOW,
      bodyweightKg: 85,
      config,
    })
    const chest = scores.perMuscle.find((score) => score.muscleGroupId === 1)!
    const expectedChest = Math.min(
      config.scoreCap,
      Math.round(config.scoreAnchor * (est1RM(40, 5, config) / 85) / config.fallbackRefRatio),
    )
    expect(chest.score).toBe(expectedChest)
    const weightedScore = scores.perMuscle.reduce((sum, score) => {
      const weight = config.regionWeight[score.muscleGroupId] ?? config.fallbackRegionWeight
      return sum + score.score * weight
    }, 0)
    const totalWeight = scores.perMuscle.reduce(
      (sum, score) => sum + (config.regionWeight[score.muscleGroupId] ?? config.fallbackRegionWeight),
      0,
    )
    expect(scores.overall).toBe(Math.round(weightedScore / totalWeight))
  })

  it('ignores sets outside the recency window', () => {
    const old = set({ loggedAt: NOW - 200 * 86_400_000 })
    const scores = computeStrength([old], map, { now: NOW, bodyweightKg: 85 })
    expect(scores.overall).toBe(0)
  })

  it('aggregates representative lifts by involvement and recency', () => {
    const secondaryChest = EXERCISES.find(
      (exercise) =>
        exercise.id !== CHEST.id &&
        exercise.muscles.some((muscle) => muscle.muscleGroupId === 1 && muscle.role === 'secondary') &&
        !exercise.muscles.some((muscle) => muscle.muscleGroupId === 1 && muscle.role === 'primary'),
    )!
    expect(secondaryChest).toBeDefined()
    const recent = set({
      id: 'recent',
      workoutExerciseId: 'we1',
      reps: 5,
      weightKg: 60,
      loggedAt: NOW,
    })
    const older = set({
      id: 'older',
      workoutExerciseId: 'we2',
      reps: 5,
      weightKg: 100,
      loggedAt: NOW - STRENGTH_CONFIG.recencyHalfLifeDays * 86_400_000,
    })
    const scores = computeStrength(
      [recent, older],
      new Map([
        ['we1', CHEST.id],
        ['we2', secondaryChest.id],
      ]),
      { now: NOW, bodyweightKg: 85 },
    )
    const chest = scores.perMuscle.find((score) => score.muscleGroupId === 1)!
    const recentIndex = est1RM(60, 5, STRENGTH_CONFIG) / 85
    const olderIndex = est1RM(100, 5, STRENGTH_CONFIG) / 85
    const secondaryWeight = secondaryChest.muscles.find(
      (muscle) => muscle.muscleGroupId === 1 && muscle.role === 'secondary',
    )!.weight
    const olderWeight = secondaryWeight * recencyWeight(
      STRENGTH_CONFIG.recencyHalfLifeDays,
      STRENGTH_CONFIG.recencyHalfLifeDays,
    )
    const expectedIndex = (recentIndex + olderIndex * olderWeight) / (1 + olderWeight)
    const expected = Math.round((STRENGTH_CONFIG.scoreAnchor * expectedIndex) / STRENGTH_CONFIG.refRatio[1])
    expect(chest.score).toBe(expected)
    expect(recencyWeight(STRENGTH_CONFIG.recencyHalfLifeDays, STRENGTH_CONFIG.recencyHalfLifeDays)).toBeCloseTo(0.5)
  })
})

describe('computeStrengthSeries', () => {
  const map = new Map([['we1', CHEST.id]])
  const WEEK = 7 * 86_400_000

  it('shows a real as-of trend and excludes future sets (not a flat "now" line)', () => {
    // Light bench 12 weeks ago, heavy bench now. Recency window is 42d, so the early
    // active-day point sees only the light set; if future sets leaked, it would already
    // read the heavy score and the series would be flat.
    const sets = [
      set({ id: 'light', reps: 5, weightKg: 60, loggedAt: NOW - 12 * WEEK }),
      set({ id: 'heavy', reps: 5, weightKg: 110, loggedAt: NOW }),
    ]
    const series = computeStrengthSeries(sets, map, { now: NOW, bodyweightKg: 85, weeks: 16 })
    expect(series.length).toBeGreaterThanOrEqual(2)
    expect(series[series.length - 1].overall).toBeGreaterThan(series[0].overall)
  })

  it('emits one point per active local day and keeps same-day sets in one as-of snapshot', () => {
    const sets = [
      set({ id: 'old', weightKg: 60, loggedAt: NOW - 2 * 86_400_000 }),
      set({ id: 'old-best', weightKg: 80, loggedAt: NOW - 2 * 86_400_000 + 1_000 }),
      set({ id: 'today', weightKg: 90, loggedAt: NOW }),
      set({ id: 'future', weightKg: 200, loggedAt: NOW + 86_400_000 }),
    ]

    const series = computeExercise1RMSeries(sets, map, CHEST.id, {
      now: NOW,
      bodyweightKg: 85,
      weeks: 1,
    })

    expect(series).toHaveLength(2)
    expect(series[0].value).toBeCloseTo(est1RM(80, 5, STRENGTH_CONFIG), 1)
    expect(series[1].value).toBeCloseTo(est1RM(90, 5, STRENGTH_CONFIG), 1)
  })

  it('returns an empty series when there is no scored history', () => {
    expect(computeStrengthSeries([], map, { now: NOW, bodyweightKg: 85 })).toEqual([])
  })

  it('uses the configured default chart window when no timeframe is supplied', () => {
    const sets = [
      set({ id: 'older', reps: 5, weightKg: 60, loggedAt: NOW - 12 * WEEK }),
      set({ id: 'recent', reps: 5, weightKg: 90, loggedAt: NOW }),
    ]
    const defaultSeries = computeExercise1RMSeries(sets, map, CHEST.id, {
      now: NOW,
      bodyweightKg: 85,
    })
    const shorterSeries = computeExercise1RMSeries(sets, map, CHEST.id, {
      now: NOW,
      bodyweightKg: 85,
      config: { ...STRENGTH_CONFIG, defaultSeriesWindowWeeks: 8 },
    })

    expect(STRENGTH_CONFIG.defaultSeriesWindowWeeks).toBe(16)
    expect(defaultSeries).toHaveLength(2)
    expect(shorterSeries).toHaveLength(1)
    expect(shorterSeries[0].date).toBe(defaultSeries[1].date)
  })

  it('per-muscle and per-exercise series trend up as the lift gets heavier', () => {
    const sets = [
      set({ id: 'light', reps: 5, weightKg: 60, loggedAt: NOW - 12 * WEEK }),
      set({ id: 'heavy', reps: 5, weightKg: 110, loggedAt: NOW }),
    ]
    const muscle = computeMuscleScoreSeries(sets, map, 1, { now: NOW, bodyweightKg: 85, weeks: 16 })
    expect(muscle.length).toBeGreaterThanOrEqual(2)
    expect(muscle[muscle.length - 1].value).toBeGreaterThan(muscle[0].value)

    const ex = computeExercise1RMSeries(sets, map, CHEST.id, { now: NOW, bodyweightKg: 85, weeks: 16 })
    expect(ex.length).toBeGreaterThanOrEqual(2)
    expect(ex[ex.length - 1].value).toBeCloseTo(est1RM(110, 5, STRENGTH_CONFIG), 1)
  })

  it('drops an active day when its recency window contains no sets', () => {
    const config = { ...STRENGTH_CONFIG, recencyWindowDays: 0 }
    expect(computeExercise1RMSeries(
      [set({ loggedAt: NOW - 86_400_000 })],
      map,
      CHEST.id,
      { now: NOW, bodyweightKg: 85, weeks: 1, config },
    )).toEqual([])
  })

  it('omits null and zero values for muscle, exercise, and overall series', () => {
    const options = { now: NOW, bodyweightKg: 85, weeks: 1 }
    const sets = [set()]
    expect(computeMuscleScoreSeries(sets, map, 999, options)).toEqual([])
    expect(computeExercise1RMSeries(sets, map, 'missing-exercise', options)).toEqual([])
    expect(computeStrengthSeries(sets, map, { ...options, bodyweightKg: 0 })).toEqual([])
  })
})

describe('findPRSetIds', () => {
  it('flags each new running-max est-1RM as a PR', () => {
    const sets = [
      set({ id: 'a', weightKg: 60, loggedAt: NOW - 3 * 86_400_000 }),
      set({ id: 'b', weightKg: 80, loggedAt: NOW - 2 * 86_400_000 }),
      set({ id: 'c', weightKg: 70, loggedAt: NOW - 1 * 86_400_000 }), // not a PR
    ]
    const prs = findPRSetIds(sets, CHEST.id, 85)
    expect(prs.has('a')).toBe(true)
    expect(prs.has('b')).toBe(true)
    expect(prs.has('c')).toBe(false)
  })
  it('uses the configured formula when deciding whether a set is a new estimated-max PR', () => {
    const sets = [
      set({ id: 'five-rep', loggedAt: NOW - 1, reps: 5, weightKg: 100 }),
      set({ id: 'nine-rep', loggedAt: NOW, reps: 9, weightKg: 89 }),
    ]
    const brzycki = { ...STRENGTH_CONFIG, estimator: 'brzycki' as const }

    expect([...findPRSetIds(sets, CHEST.id, 85)]).toEqual(['five-rep'])
    expect([...findPRSetIds(sets, CHEST.id, 85, brzycki)]).toEqual(['five-rep', 'nine-rep'])
  })

  /*
   * "Was this a PR?" must be a function of the data, not of the order the caller happened to hand
   * the sets over in. Before the total ordering, two sets at one millisecond gave two different
   * answers depending on array order - the lighter one earned a badge purely by being passed first.
   */
  it('returns the same PRs no matter what order the sets arrive in', () => {
    const sets = [
      set({ id: 'light', setIndex: 0, weightKg: 90, loggedAt: NOW }),
      set({ id: 'heavy', setIndex: 1, weightKg: 100, loggedAt: NOW }),
    ]
    const forwards = findPRSetIds(sets, CHEST.id, 85)
    const backwards = findPRSetIds([...sets].reverse(), CHEST.id, 85)
    expect([...backwards].sort()).toEqual([...forwards].sort())
  })

  it('uses setIndex as the within-session order when the timestamps are identical', () => {
    // Logged lighter-then-heavier in the same millisecond: the 90 really was the best at the time,
    // so both are PRs - the same answer distinct timestamps would give.
    const sets = [
      set({ id: 'second', setIndex: 1, weightKg: 100, loggedAt: NOW }),
      set({ id: 'first', setIndex: 0, weightKg: 90, loggedAt: NOW }),
    ]
    const prs = findPRSetIds(sets, CHEST.id, 85)
    expect(prs.has('first')).toBe(true)
    expect(prs.has('second')).toBe(true)
  })

  it('credits only the strongest set when the instant and the set index both tie', () => {
    // Same millisecond AND same index: there is no ordering information left, so a weaker set must
    // not collect a PR badge it cannot have earned.
    const sets = [
      set({ id: 'weaker', setIndex: 0, weightKg: 90, loggedAt: NOW }),
      set({ id: 'stronger', setIndex: 0, weightKg: 100, loggedAt: NOW }),
    ]
    for (const ordering of [sets, [...sets].reverse()]) {
      const prs = findPRSetIds(ordering, CHEST.id, 85)
      expect([...prs]).toEqual(['stronger'])
    }
  })

  it('credits the same one of two identical sets every time', () => {
    // Same instant, same index, same load: equal est-1RMs, so only one can be the PR and nothing in
    // the data prefers either. The id stabiliser is what stops that coin-flip landing differently
    // between renders of the same history.
    const sets = [
      set({ id: 'b-set', setIndex: 0, weightKg: 100, loggedAt: NOW }),
      set({ id: 'a-set', setIndex: 0, weightKg: 100, loggedAt: NOW }),
    ]
    for (const ordering of [sets, [...sets].reverse()]) {
      expect([...findPRSetIds(ordering, CHEST.id, 85)]).toEqual(['a-set'])
    }
  })

  it('treats identical ids as equal in the final sort key', () => {
    const sets = [
      set({ id: 'same-set', setIndex: 0, weightKg: 100, loggedAt: NOW }),
      set({ id: 'same-set', setIndex: 0, weightKg: 100, loggedAt: NOW }),
    ]
    expect([...findPRSetIds(sets, CHEST.id, 85)]).toEqual(['same-set'])
  })
})
