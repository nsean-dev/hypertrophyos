import { afterEach, describe, it, expect } from 'vitest'
import {
  computeRecovery,
  decay,
  effectiveSegmentLoad,
  effectiveSetLoad,
  RECOVERY_CONFIG,
} from './recovery'
import { EXERCISES, removeCustomExercise, upsertCustomExercise } from '../db/content'
import { buildCustomExerciseRecord } from '../lib/customExercise'
import type { ExerciseSet, SetSegment } from '../types'

const HOUR = 3_600_000
const NOW = 1_700_000_000_000

// A chest-primary exercise (chest involvement 1.0) and bodyweight exercises.
const CHEST = EXERCISES.find((e) => e.muscles.some((m) => m.muscleGroupId === 1 && m.role === 'primary'))!
const PUSHUP = EXERCISES.find((e) => e.id === 'Pushups')!
const PULLUP = EXERCISES.find((e) => e.id === 'Pullups')!

function set(over: Partial<ExerciseSet> = {}): ExerciseSet {
  return {
    id: 's',
    workoutExerciseId: 'we1',
    setIndex: 0,
    reps: 8,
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
    loggedAt: NOW - 24 * HOUR,
    ...over,
  }
}

function segment(over: Partial<SetSegment> = {}): SetSegment {
  return {
    id: 'segment',
    exerciseSetId: 's',
    segmentIndex: 0,
    reps: 4,
    weightKg: 40,
    partialReps: null,
    rir: null,
    hitFailure: false,
    restSeconds: 15,
    loggedAt: NOW - 24 * HOUR,
    ...over,
  }
}

/** Construct a timestamp at a local calendar date/time without assuming a UTC offset. */
function localDateTime(dayOfMonth: number, hour: number): number {
  return new Date(2024, 0, dayOfMonth, hour, 0, 0, 0).getTime()
}

function chestSession(
  id: string,
  loggedAt: number,
  workoutExerciseId = 'we1',
): ExerciseSet[] {
  return [0, 1, 2].map((index) => set({
    id: `${id}-${index}`,
    workoutExerciseId,
    loggedAt,
  }))
}

describe('decay', () => {
  it('is 1 at dt=0 and 0.5 at one half-life', () => {
    expect(decay(0, 40)).toBe(1)
    expect(decay(40, 40)).toBeCloseTo(0.5, 5)
    expect(decay(80, 40)).toBeCloseTo(0.25, 5)
  })

  it('matches the spec worked-example factors', () => {
    expect(decay(24, 40)).toBeCloseTo(0.66, 2) // chest half-life
    expect(decay(24, 30)).toBeCloseTo(0.574, 3) // triceps half-life
  })

  it('treats zero and negative half-lives as fully decayed after elapsed time', () => {
    expect(decay(0, 0)).toBe(1)
    expect(decay(HOUR, 0)).toBe(0)
    expect(decay(HOUR, -40)).toBe(0)
  })
})

describe('effectiveSetLoad', () => {
  afterEach(() => removeCustomExercise('custom_recovery_push_up'))

  it('uses full reps x weight x multiplier when no partial reps are present', () => {
    expect(effectiveSetLoad(set({ reps: 8, weightKg: 80, multiplier: 1 }), CHEST.id, 80, 0.65)).toBe(640)
    expect(effectiveSetLoad(set({ reps: 10, weightKg: 20, multiplier: 2 }), CHEST.id, 80, 0.65)).toBe(400)
  })

  it('defaults missing or zero multipliers and ignores zero or absent weight', () => {
    const legacySet: Partial<ExerciseSet> = { ...set() }
    delete legacySet.multiplier

    expect(effectiveSetLoad(legacySet as ExerciseSet, CHEST.id, 80, 0.65)).toBe(640)
    expect(effectiveSetLoad(set({ multiplier: 0 }), CHEST.id, 80, 0.65)).toBe(640)
    expect(effectiveSetLoad(set({ weightKg: 0 }), CHEST.id, 80, 0.65)).toBe(0)
    expect(effectiveSetLoad(set({ weightKg: null }), CHEST.id, 80, 0.65)).toBe(0)
  })

  it('adds half-rep load credit for logged partial reps', () => {
    expect(effectiveSetLoad(set({ reps: 10, partialReps: 2, weightKg: 80 }), CHEST.id, 80, 0.65)).toBe(880)
  })

  it('uses a bodyweight proxy for unloaded bodyweight exercises', () => {
    const load = effectiveSetLoad(set({ reps: 10, weightKg: null }), PUSHUP.id, 80, 0.65)
    expect(load).toBeCloseTo(10 * 80 * 0.65, 5) // 520
  })

  it('uses exercise-specific fractions and added load for weighted bodyweight exercises', () => {
    const load = effectiveSetLoad(set({ reps: 5, weightKg: 20 }), PULLUP.id, 80, 0.65)
    expect(load).toBe(5 * (80 + 20))
  })

  it('uses a custom bodyweight contribution override', () => {
    upsertCustomExercise(buildCustomExerciseRecord({
      name: 'Recovery Push-Up',
      level: 'beginner',
      mechanic: 'compound',
      equipment: 'body only',
      bodyweightLoadFraction: 0.8,
      primaryMuscleGroupId: 1,
    }, 'custom_recovery_push_up'))

    expect(effectiveSetLoad(
      set({ reps: 10, weightKg: null }),
      'custom_recovery_push_up',
      80,
      0.65,
    )).toBe(640)
  })

  it('is 0 for sets with no reps (cardio/timed)', () => {
    expect(effectiveSetLoad(set({ reps: null, weightKg: null }), CHEST.id, 80, 0.65)).toBe(0)
  })

  it('loads grouped child bouts with parent multiplier, partial credit, and bodyweight proxy', () => {
    const parent = set({ multiplier: 2, setType: 'drop' })
    expect(effectiveSegmentLoad(
      segment({ reps: 5, partialReps: 2, weightKg: 30 }),
      parent,
      CHEST.id,
      80,
      0.65,
    )).toBe(360)
    expect(effectiveSegmentLoad(
      segment({ reps: 5, partialReps: 2, weightKg: null }),
      parent,
      PUSHUP.id,
      80,
      0.65,
    )).toBeCloseTo(6 * 80 * 0.65, 5)

    const legacyParent: Partial<ExerciseSet> = { ...parent }
    delete legacyParent.multiplier
    expect(effectiveSegmentLoad(
      segment({ reps: 5, weightKg: 30 }),
      legacyParent as ExerciseSet,
      CHEST.id,
      80,
      0.65,
    )).toBe(150)
    expect(effectiveSegmentLoad(
      segment({ reps: 5, weightKg: 30 }),
      { ...parent, multiplier: 0 },
      CHEST.id,
      80,
      0.65,
    )).toBe(150)
    expect(effectiveSegmentLoad(
      segment({ reps: 0, weightKg: 30 }),
      parent,
      CHEST.id,
      80,
      0.65,
    )).toBe(0)
    expect(effectiveSegmentLoad(
      segment({ reps: 5, weightKg: Number.NaN }),
      parent,
      CHEST.id,
      80,
      0.65,
    )).toBe(0)
    expect(effectiveSegmentLoad(
      segment({ reps: 5, weightKg: 0 }),
      parent,
      CHEST.id,
      80,
      0.65,
    )).toBe(0)
  })
})

describe('computeRecovery', () => {
  const map = new Map([['we1', CHEST.id]])
  const opts = {
    now: NOW,
    bodyweightKg: 80,
    experience: 'intermediate' as const,
    workoutIdByWe: new Map([['we1', 'workout-1']]),
  }

  it('matches the spec worked example: chest 3x8@80 reads ~37% recovered at 24h', () => {
    const sets = [0, 1, 2].map((i) => set({ id: `s${i}`, loggedAt: NOW - 24 * HOUR }))
    const states = computeRecovery(sets, map, opts)
    const chest = states.find((s) => s.muscleGroupId === 1)!
    // fatigue = 3 x 640 x decay(24,40) = 1267; capacity (intermediate default) = 2000
    // recovered = 100 x (1 - 1267/2000) ~= 37
    expect(chest.recoveredPct).toBe(37)
    expect(chest.lastTrainedAt).toBe(NOW - 24 * HOUR)
  })

  it('uses configured fallbacks when muscle config entries are missing', () => {
    const config = {
      ...RECOVERY_CONFIG,
      fallbackHalfLifeHours: 72,
      fallbackBaseCapacity: 1280,
      fallbackExperienceMultiplier: 2,
      halfLifeHours: {} as Record<number, number>,
      baseCapacity: {} as Record<number, number>,
      experienceMult: {} as typeof RECOVERY_CONFIG.experienceMult,
    }
    const chest = computeRecovery([set({ loggedAt: NOW - 72 * HOUR })], map, { ...opts, config })
      .find((state) => state.muscleGroupId === 1)!

    // 640 load units halve at the configured 72h; 320 / (1280 x 2) = 12.5% fatigue.
    expect(chest.fatigue).toBeCloseTo(0.125, 10)
    expect(chest.recoveredPct).toBe(88)
  })

  it('skips warm-up sets without training or fatiguing the muscle', () => {
    const chest = computeRecovery([set({ isWarmup: true })], map, opts)
      .find((state) => state.muscleGroupId === 1)!

    expect(chest.fatigue).toBe(0)
    expect(chest.recoveredPct).toBe(100)
    expect(chest.lastTrainedAt).toBeNull()
  })

  it('ignores warm-up and timed rows even when stale rep/load fields remain', () => {
    const rows = [
      set({
        id: 'typed-warmup-with-stale-load',
        workoutExerciseId: 'we-warmup',
        setType: 'warmup',
        isWarmup: false,
        loggedAt: NOW,
      }),
      set({
        id: 'typed-timed-with-stale-load',
        workoutExerciseId: 'we-timed',
        setType: 'timed',
        durationS: 30,
        loggedAt: NOW - HOUR,
      }),
      set({
        id: 'legacy-timed-with-stale-load',
        workoutExerciseId: 'we-legacy-timed',
        setType: null,
        durationS: 60,
        loggedAt: NOW - 2 * HOUR,
      }),
    ]
    const exerciseIds = new Map([
      ['we-warmup', CHEST.id],
      ['we-timed', CHEST.id],
      ['we-legacy-timed', CHEST.id],
    ])
    const workoutIds = new Map([
      ['we-warmup', 'workout-warmup'],
      ['we-timed', 'workout-timed'],
      ['we-legacy-timed', 'workout-legacy-timed'],
    ])
    const chest = computeRecovery(rows, exerciseIds, { ...opts, workoutIdByWe: workoutIds })
      .find((state) => state.muscleGroupId === 1)!

    expect(chest.fatigue).toBe(0)
    expect(chest.recoveredPct).toBe(100)
    expect(chest.lastTrainedAt).toBeNull()
  })

  it('uses a zero fatigue ratio when capacity is zero', () => {
    const config = {
      ...RECOVERY_CONFIG,
      baseCapacity: { ...RECOVERY_CONFIG.baseCapacity, 1: 0 },
    }
    const chest = computeRecovery([set({ loggedAt: NOW })], map, { ...opts, config })
      .find((state) => state.muscleGroupId === 1)!

    expect(chest.fatigue).toBe(0)
    expect(chest.recoveredPct).toBe(100)
    expect(chest.lastTrainedAt).toBe(NOW)
  })

  it('adds valid grouped bouts as fatigue events without increasing the logical set count', () => {
    const parent = set({ id: 'drop-parent', setType: 'drop', loggedAt: NOW - 24 * HOUR })
    const config = {
      ...RECOVERY_CONFIG,
      halfLifeHours: { ...RECOVERY_CONFIG.halfLifeHours, 1: Number.POSITIVE_INFINITY },
      baseCapacity: { ...RECOVERY_CONFIG.baseCapacity, 1: 2_000 },
    }
    const parentOnly = computeRecovery([parent], map, { ...opts, config })
      .find((state) => state.muscleGroupId === 1)!
    const withChild = computeRecovery([parent], map, {
      ...opts,
      config,
      segmentsBySet: new Map([[
        parent.id,
        [segment({
          exerciseSetId: parent.id,
          reps: 4,
          weightKg: 40,
          loggedAt: NOW - 12 * HOUR,
        })],
      ]]),
    }).find((state) => state.muscleGroupId === 1)!

    expect(parentOnly.recoveredPct).toBe(68)
    expect(withChild.recoveredPct).toBe(60)
    expect(withChild.lastTrainedAt).toBe(NOW - 12 * HOUR)
  })

  it('ignores child rows for foreign or non-grouped parents', () => {
    const parent = set({ id: 'plain-parent', setType: 'normal' })
    const baseline = computeRecovery([parent], map, opts)
    const withInvalidChildren = computeRecovery([parent], map, {
      ...opts,
      segmentsBySet: new Map([[
        parent.id,
        [segment({ exerciseSetId: 'foreign', reps: 100, weightKg: 100 })],
      ]]),
    })
    expect(withInvalidChildren).toEqual(baseline)
  })

  it('includes a child at the snapshot boundary while ignoring future and malformed child times', () => {
    const parent = set({ id: 'bounded-parent', setType: 'drop', loggedAt: NOW - HOUR })
    const boundaryChild = segment({ exerciseSetId: parent.id, loggedAt: NOW })
    const baseline = computeRecovery([parent], map, {
      ...opts,
      segmentsBySet: new Map([[parent.id, [boundaryChild]]]),
    })
    const withInvalidTimes = computeRecovery([parent], map, {
      ...opts,
      segmentsBySet: new Map([[parent.id, [
        boundaryChild,
        segment({ id: 'future-child', exerciseSetId: parent.id, loggedAt: NOW + 1 }),
        segment({ id: 'invalid-child', exerciseSetId: parent.id, loggedAt: Number.NaN }),
      ]]]),
    })

    expect(withInvalidTimes).toEqual(baseline)
    expect(withInvalidTimes.find((state) => state.muscleGroupId === 1)?.lastTrainedAt).toBe(NOW)
    expect(withInvalidTimes.every((state) => Number.isFinite(state.fatigue))).toBe(true)
  })

  it('leaves untrained muscles fresh (100%, never trained)', () => {
    const sets = [0, 1, 2].map((i) => set({ id: `s${i}` }))
    const states = computeRecovery(sets, map, opts)
    const quads = states.find((s) => s.muscleGroupId === 9)! // not worked by a chest press
    expect(quads.recoveredPct).toBe(100)
    expect(quads.lastTrainedAt).toBeNull()
  })

  it('older work has recovered more than identical recent work', () => {
    const recent = computeRecovery([set({ loggedAt: NOW - 24 * HOUR })], map, opts)
    const old = computeRecovery([set({ loggedAt: NOW - 8 * 24 * HOUR })], map, opts)
    const recentChest = recent.find((s) => s.muscleGroupId === 1)!.recoveredPct
    const oldChest = old.find((s) => s.muscleGroupId === 1)!.recoveredPct
    expect(oldChest).toBeGreaterThan(recentChest)
  })

  it('ignores future-dated sets instead of treating them as current fatigue', () => {
    const historical = computeRecovery([set({ loggedAt: NOW - 24 * HOUR })], map, opts)
    const withFuture = computeRecovery([
      set({ loggedAt: NOW - 24 * HOUR }),
      set({ id: 'future', loggedAt: NOW + HOUR }),
    ], map, opts)
    const historicalChest = historical.find((s) => s.muscleGroupId === 1)!
    const futureChest = withFuture.find((s) => s.muscleGroupId === 1)!

    expect(futureChest).toEqual(historicalChest)
  })

  it('includes a set exactly at the lookback cutoff and excludes one just before it', () => {
    const config = {
      ...RECOVERY_CONFIG,
      lookbackDays: 1,
      capacityWindowDays: 1,
      halfLifeHours: { ...RECOVERY_CONFIG.halfLifeHours, 1: Number.POSITIVE_INFINITY },
      baseCapacity: { ...RECOVERY_CONFIG.baseCapacity, 1: 640 },
    }
    const boundary = NOW - 24 * HOUR
    const boundaryOpts = { ...opts, config }
    const atCutoff = computeRecovery([set({ loggedAt: boundary })], map, boundaryOpts)
      .find((state) => state.muscleGroupId === 1)!
    const beforeCutoff = computeRecovery([set({ loggedAt: boundary - 1 })], map, boundaryOpts)
      .find((state) => state.muscleGroupId === 1)!

    expect(atCutoff.recoveredPct).toBe(0)
    expect(atCutoff.lastTrainedAt).toBe(boundary)
    expect(beforeCutoff.recoveredPct).toBe(100)
    expect(beforeCutoff.lastTrainedAt).toBeNull()
  })

  it('includes a session exactly at the capacity cutoff when personalizing capacity', () => {
    const config = {
      ...RECOVERY_CONFIG,
      lookbackDays: 1,
      capacityWindowDays: 2,
      capacityK: 2,
      halfLifeHours: { ...RECOVERY_CONFIG.halfLifeHours, 1: Number.POSITIVE_INFINITY },
      baseCapacity: { ...RECOVERY_CONFIG.baseCapacity, 1: 640 },
    }
    const boundary = NOW - 2 * 24 * HOUR
    const boundaryMap = new Map([
      ['we1', CHEST.id],
      ['we2', CHEST.id],
      ['we3', CHEST.id],
    ])
    const boundaryOpts = {
      ...opts,
      config,
      workoutIdByWe: new Map([
        ['we1', 'recent-workout'],
        ['we2', 'boundary-workout'],
        ['we3', 'outside-workout'],
      ]),
    }
    const recent = set({ id: 'recent', workoutExerciseId: 'we1', loggedAt: NOW - HOUR })
    const atCutoff = set({ id: 'at-capacity-cutoff', workoutExerciseId: 'we2', loggedAt: boundary })
    const justOutside = set({ id: 'outside-capacity-window', workoutExerciseId: 'we3', loggedAt: boundary - 1 })
    const chestOf = (sets: ExerciseSet[]) => computeRecovery(sets, boundaryMap, boundaryOpts)
      .find((state) => state.muscleGroupId === 1)!

    const withBoundary = chestOf([recent, atCutoff])
    const withoutBoundary = chestOf([recent, justOutside])

    expect(withBoundary.recoveredPct).toBe(50)
    expect(withoutBoundary.recoveredPct).toBe(0)
    expect(withBoundary.lastTrainedAt).toBe(recent.loggedAt)
    expect(withoutBoundary.lastTrainedAt).toBe(recent.loggedAt)
  })

  it('ignores missing workout-exercise and exercise-content links', () => {
    const known = [set({ id: 'known' })]
    const knownOnly = computeRecovery(known, map, opts)
    const withUnknownLinks = computeRecovery([
      ...known,
      set({ id: 'missing-workout-exercise', workoutExerciseId: 'we-missing' }),
      set({ id: 'missing-exercise', workoutExerciseId: 'we-unknown-exercise' }),
    ], new Map([
      ...map,
      ['we-unknown-exercise', 'exercise-does-not-exist'],
    ]), opts)

    expect(withUnknownLinks).toEqual(knownOnly)
  })

  it('does not mutate source sets or exercise links', () => {
    const sets = [
      set({ id: 'source-1', partialReps: 2 }),
      set({ id: 'source-2', loggedAt: NOW + HOUR }),
    ]
    const originalSets = sets.map((entry) => ({ ...entry }))
    const links = new Map(map)
    const originalLinks = new Map(links)

    computeRecovery(sets, links, opts)

    expect(sets).toEqual(originalSets)
    expect(links).toEqual(originalLinks)
  })

  it('returns a state for every one of the 14 muscle groups', () => {
    const states = computeRecovery([], map, opts)
    expect(states).toHaveLength(14)
    expect(states.every((s) => s.recoveredPct === 100)).toBe(true)
  })
})

describe('capacity comes from real training sessions, not incidental exposure', () => {
  // Regression: capacity was the mean of EVERY session bucket that touched the muscle, however
  // trivially. Capacity is the DENOMINATOR of fatigue_ratio, so a token accessory set shrank it
  // far more than it added fatigue — and logging a LITTLE extra work made a muscle read as
  // dramatically MORE fatigued. Because the generator skips any muscle under its recovery
  // threshold, that removed muscles from generated sessions outright.
  const DAY = 86_400_000
  const map = new Map([
    ['we1', CHEST.id],
    ['we2', CHEST.id],
    ['we3', CHEST.id],
  ])
  const opts = {
    now: NOW,
    bodyweightKg: 80,
    experience: 'intermediate' as const,
    workoutIdByWe: new Map([
      ['we1', 'recent-workout'],
      ['we2', 'prior-workout'],
      ['we3', 'token-workout'],
    ]),
  }

  // Two genuine chest sessions on separate days.
  const hard = [
    set({ id: 'h1', workoutExerciseId: 'we1', loggedAt: NOW - 24 * HOUR }),
    set({ id: 'h2', workoutExerciseId: 'we1', loggedAt: NOW - 24 * HOUR }),
    set({ id: 'h3', workoutExerciseId: 'we1', loggedAt: NOW - 24 * HOUR }),
    set({ id: 'p1', workoutExerciseId: 'we2', loggedAt: NOW - 7 * DAY }),
    set({ id: 'p2', workoutExerciseId: 'we2', loggedAt: NOW - 7 * DAY }),
    set({ id: 'p3', workoutExerciseId: 'we2', loggedAt: NOW - 7 * DAY }),
  ]
  const chestOf = (sets: ExerciseSet[]) =>
    computeRecovery(sets, map, opts).find((s) => s.muscleGroupId === 1)!

  it('a token session does not make the muscle read more fatigued', () => {
    const before = chestOf(hard)
    // One trivial set on its own day — a fraction of a real session's load.
    const after = chestOf([...hard, set({
      id: 'tiny',
      workoutExerciseId: 'we3',
      reps: 4,
      weightKg: 10,
      loggedAt: NOW - 3 * DAY,
    })])

    expect(after.recoveredPct).toBeLessThanOrEqual(before.recoveredPct)
    // Adding work may only cost the small fatigue it genuinely deposits.
    expect(before.recoveredPct - after.recoveredPct).toBeLessThanOrEqual(5)
  })

  it('still reads a genuinely hard recent session as fatigued', () => {
    // The floor must not mask real fatigue by inflating capacity.
    expect(chestOf(hard).recoveredPct).toBeLessThan(70)
  })

  it('keeps fatigue from unmapped workout slots but excludes them from capacity history', () => {
    const unmappedSets = [0, 1, 2].map((index) => set({
      id: `unmapped-${index}`,
      workoutExerciseId: 'we3',
      loggedAt: NOW,
    }))
    const workoutIdByWe = new Map([
      ['we1', 'recent-workout'],
      ['we2', 'prior-workout'],
    ])
    const recovery = computeRecovery([...hard, ...unmappedSets], map, {
      ...opts,
      workoutIdByWe,
      config: {
        ...RECOVERY_CONFIG,
        halfLifeHours: { ...RECOVERY_CONFIG.halfLifeHours, 1: Number.POSITIVE_INFINITY },
      },
    }).find((state) => state.muscleGroupId === 1)!

    // Two mapped sessions set capacity to 5,760; the unmapped 1,920 load still contributes fatigue.
    expect(recovery.recoveredPct).toBe(0)
  })

  it('keeps separate workouts on one local day as separate capacity sessions', () => {
    const capacityConfig = {
      ...RECOVERY_CONFIG,
      capacityK: 3,
      halfLifeHours: {
        ...RECOVERY_CONFIG.halfLifeHours,
        1: Number.POSITIVE_INFINITY,
      },
    }
    const localOpts = {
      now: localDateTime(10, 12),
      bodyweightKg: 80,
      experience: 'intermediate' as const,
      workoutIdByWe: new Map([
        ['we1', 'same-day-morning'],
        ['we2', 'same-day-evening'],
      ]),
      config: capacityConfig,
    }
    const sameDayWorkouts = [
      ...chestSession('same-day-morning', localDateTime(8, 9), 'we1'),
      ...chestSession('same-day-evening', localDateTime(8, 18), 'we2'),
    ]
    const mapWithTwoWorkoutExercises = new Map([
      ['we1', CHEST.id],
      ['we2', CHEST.id],
    ])

    const chest = computeRecovery(sameDayWorkouts, mapWithTwoWorkoutExercises, localOpts)
      .find((state) => state.muscleGroupId === 1)!
    expect(chest.recoveredPct).toBe(33)
  })

  it('keeps one workout together across local midnight and aggregates its exercise slots', () => {
    const capacityConfig = {
      ...RECOVERY_CONFIG,
      capacityK: 3,
      halfLifeHours: {
        ...RECOVERY_CONFIG.halfLifeHours,
        1: Number.POSITIVE_INFINITY,
      },
    }
    const localOpts = {
      now: localDateTime(10, 12),
      bodyweightKg: 80,
      experience: 'intermediate' as const,
      workoutIdByWe: new Map([
        ['we1', 'overnight-workout'],
        ['we2', 'overnight-workout'],
        ['we3', 'prior-workout'],
      ]),
      config: capacityConfig,
    }
    const acrossMidnight = [
      set({ id: 'overnight-before', workoutExerciseId: 'we1', reps: 2, loggedAt: localDateTime(8, 23) }),
      set({ id: 'overnight-after', workoutExerciseId: 'we2', reps: 2, loggedAt: localDateTime(9, 1) }),
      set({ id: 'prior-session', workoutExerciseId: 'we3', reps: 4, loggedAt: localDateTime(7, 9) }),
    ]
    const mapWithThreeWorkoutExercises = new Map([
      ['we1', CHEST.id],
      ['we2', CHEST.id],
      ['we3', CHEST.id],
    ])

    const chest = computeRecovery(acrossMidnight, mapWithThreeWorkoutExercises, localOpts)
      .find((state) => state.muscleGroupId === 1)!
    expect(chest.recoveredPct).toBe(33)
  })
})
