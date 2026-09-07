import { describe, expect, it } from 'vitest'
import { findMaxEffortPrompt, MAX_EFFORT_CONFIG, type MaxEffortExerciseHistory } from './maxEffort'
import { setEst1RM, STRENGTH_CONFIG } from './strength'
import { EXERCISES } from '../db/content'
import type { Exercise, ExerciseSet, MuscleRecoveryState } from '../types'

const NOW = 1_700_000_000_000
const DAY = 86_400_000

function exercise(id: string, name = id): Exercise {
  return {
    id,
    name,
    force: 'push',
    level: 'intermediate',
    mechanic: 'compound',
    equipment: 'barbell',
    category: 'strength',
    instructions: [],
    images: [],
    muscles: [{ muscleGroupId: 1, role: 'primary', weight: 1 }],
    isCustom: false,
    source: 'test',
  }
}

function set(id: string, loggedAt: number, overrides: Partial<ExerciseSet> = {}): ExerciseSet {
  return {
    id,
    workoutExerciseId: `${id}-we`,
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
    loggedAt,
    ...overrides,
  }
}

function history(
  id: string,
  weights: number[] = [80, 81, 82],
  overrides: Partial<ExerciseSet> = {},
): MaxEffortExerciseHistory {
  return {
    exercise: exercise(id),
    attempts: weights.map((weight, index) => ({
      sessionId: `${id}-session-${index}`,
      sets: [
        set(`${id}-set-${index}`, NOW - (weights.length - index) * 7 * DAY, {
          weightKg: weight,
          ...overrides,
        }),
        set(`${id}-set-${index}-second`, NOW - (weights.length - index) * 7 * DAY, {
          setIndex: 1,
          weightKg: weight,
          ...overrides,
        }),
      ],
    })),
  }
}

const RECOVERED: MuscleRecoveryState[] = [{
  muscleGroupId: 1,
  recoveredPct: 95,
  fatigue: 0,
  lastTrainedAt: NOW - 5 * DAY,
}]

describe('max-effort prompt engine', () => {
  it('requires consistent sets and recovered primary muscles before prompting', () => {
    const ready = findMaxEffortPrompt([history('ready')], RECOVERED, { now: NOW, bodyweightKg: 85 })
    expect(ready).not.toBeNull()
    expect(ready?.suggestedRepMin).toBe(MAX_EFFORT_CONFIG.suggestedRepMin)
    expect(ready?.reasons).toEqual(expect.arrayContaining([
      '95% recovered across the primary muscles.',
      '3 consistent sessions in the last 42 days.',
    ]))

    expect(findMaxEffortPrompt(
      [history('ready', [80, 81])],
      RECOVERED,
      { now: NOW, bodyweightKg: 85 },
    )).toBeNull()
    expect(findMaxEffortPrompt(
      [history('ready')],
      [{ ...RECOVERED[0], recoveredPct: 89 }],
      { now: NOW, bodyweightKg: 85 },
    )).toBeNull()
    expect(findMaxEffortPrompt([], RECOVERED, { now: NOW, bodyweightKg: 85 })).toBeNull()
  })

  it('requires stable recent performance and blocks failure or immediate repeat PR prompts', () => {
    expect(findMaxEffortPrompt(
      [history('declining', [100, 80, 70])],
      RECOVERED,
      { now: NOW, bodyweightKg: 85 },
    )).toBeNull()
    expect(findMaxEffortPrompt(
      [history('failure', [80, 81, 82], { hitFailure: true })],
      RECOVERED,
      { now: NOW, bodyweightKg: 85 },
    )).toBeNull()
    const incompleteFailure = history('incomplete-failure')
    incompleteFailure.attempts = [
      ...incompleteFailure.attempts,
      {
        sessionId: 'incomplete-failure-latest',
        sets: [set('incomplete-failure-set', NOW - DAY, {
          reps: null,
          weightKg: null,
          hitFailure: true,
        })],
      },
    ]
    expect(findMaxEffortPrompt([incompleteFailure], RECOVERED, { now: NOW, bodyweightKg: 85 })).toBeNull()
    const newPr = history('new-pr', [80, 81, 82])
    for (const latestSet of newPr.attempts[2].sets) latestSet.loggedAt = NOW - DAY
    expect(findMaxEffortPrompt([newPr], RECOVERED, { now: NOW, bodyweightKg: 85 })).toBeNull()
  })

  it('selects the best ready candidate deterministically and ignores non-strength exercises', () => {
    const stronger = history('stronger', [90, 91, 92])
    const weaker = history('weaker', [90, 85, 86])
    const cardio = history('cardio')
    cardio.exercise = { ...cardio.exercise, category: 'cardio' }
    const prompt = findMaxEffortPrompt([weaker, stronger, cardio], RECOVERED, {
      now: NOW,
      bodyweightKg: 85,
    })
    expect(prompt?.exerciseId).toBe('stronger')
    expect(prompt?.performanceRatio).toBe(1)
  })

  it('uses the existing bodyweight est-1RM rules for unloaded strength work', () => {
    const pullup = EXERCISES.find((item) => item.id === 'Pullups')!
    const pullupHistory: MaxEffortExerciseHistory = {
      exercise: pullup,
      attempts: [0, 1, 2].map((index) => ({
        sessionId: `pullup-session-${index}`,
        sets: [
          set(`pullup-set-${index}`, NOW - (3 - index) * 7 * DAY, { weightKg: null, reps: 5 }),
          set(`pullup-set-${index}-second`, NOW - (3 - index) * 7 * DAY, {
            setIndex: 1,
            weightKg: null,
            reps: 5,
          }),
        ],
      })),
    }
    const recovery = pullup.muscles
      .filter((muscle) => muscle.role === 'primary')
      .map((muscle) => ({
        muscleGroupId: muscle.muscleGroupId,
        recoveredPct: 95,
        fatigue: 0,
        lastTrainedAt: NOW - 5 * DAY,
      }))

    expect(findMaxEffortPrompt([pullupHistory], recovery, { now: NOW, bodyweightKg: 85 })?.exerciseId)
      .toBe('Pullups')
  })

  it('does not infer readiness for an exercise without a primary canonical muscle', () => {
    const noPrimary = history('no-primary')
    noPrimary.exercise = { ...noPrimary.exercise, muscles: [{ muscleGroupId: 1, role: 'secondary', weight: 0.5 }] }
    expect(findMaxEffortPrompt([noPrimary], RECOVERED, { now: NOW, bodyweightKg: 85 })).toBeNull()
  })
})

/*
 * This engine asks a lifter to load a bar heavily, so each gate is asserted at its exact value and
 * one step either side rather than by an example that happens to sit well inside the allowed region.
 * Every bound is read from MAX_EFFORT_CONFIG, so retuning a threshold moves these with it instead of
 * leaving them asserting a number nobody chose any more.
 */
describe('max-effort prompt: every gate at its exact boundary', () => {
  const CFG = MAX_EFFORT_CONFIG

  /** Sessions are `daysAgo` old; each entry is one session with the given per-set weights. */
  function build(sessions: { daysAgo: number; weights: number[]; hitFailure?: boolean }[]): MaxEffortExerciseHistory {
    return {
      exercise: exercise('bench'),
      attempts: sessions.map((session, sessionIndex) => ({
        sessionId: `session-${sessionIndex}`,
        sets: session.weights.map((weightKg, setIndex) =>
          set(`s-${sessionIndex}-${setIndex}`, NOW - session.daysAgo * DAY, {
            setIndex,
            weightKg,
            hitFailure: session.hitFailure ?? false,
          }),
        ),
      })),
    }
  }

  function recovered(pct: number): MuscleRecoveryState[] {
    return [{ muscleGroupId: 1, recoveredPct: pct, fatigue: 0, lastTrainedAt: NOW - 5 * DAY }]
  }

  function promptFor(
    history: MaxEffortExerciseHistory,
    recovery: MuscleRecoveryState[] = recovered(CFG.minimumRecoveryPct),
  ) {
    return findMaxEffortPrompt([history], recovery, { now: NOW, bodyweightKg: 80 })
  }

  /** Sessions spread one week apart, all identical weight, so only the varied gate decides. */
  function evenSessions(count: number, setsEach: number) {
    return Array.from({ length: count }, (_unused, i) => ({
      daysAgo: (count - i) * 7,
      weights: Array.from({ length: setsEach }, () => 80),
    }))
  }

  it('needs the minimum number of working sets, and one fewer is refused', () => {
    // Enough sessions either way; only the set count moves.
    const atMinimum = build([
      { daysAgo: 21, weights: [80, 80] },
      { daysAgo: 14, weights: [80] },
      { daysAgo: 7, weights: [80] },
    ])
    const oneShort = build([
      { daysAgo: 21, weights: [80] },
      { daysAgo: 14, weights: [80] },
      { daysAgo: 7, weights: [80] },
    ])
    expect(CFG.minimumWorkingSets).toBe(4)
    expect(promptFor(atMinimum), 'exactly minimumWorkingSets').not.toBeNull()
    expect(promptFor(oneShort), 'one set short').toBeNull()
  })

  it('needs the minimum number of sessions, and one fewer is refused', () => {
    // Both have enough sets; only the session count moves.
    expect(promptFor(build(evenSessions(CFG.minimumSessions, 2))), 'exactly minimumSessions').not.toBeNull()
    expect(promptFor(build(evenSessions(CFG.minimumSessions - 1, 3))), 'one session short').toBeNull()
  })

  it('needs the minimum recovery, and one percent below is refused', () => {
    const h = build(evenSessions(CFG.minimumSessions, 2))
    expect(promptFor(h, recovered(CFG.minimumRecoveryPct)), 'exactly at the floor').not.toBeNull()
    expect(promptFor(h, recovered(CFG.minimumRecoveryPct - 1)), 'one percent below').toBeNull()
  })

  it('locates the performance floor to within a thousandth on either side', () => {
    /*
     * What this can and cannot pin, stated plainly.
     *
     * It CAN pin that the gate exists and is applied: removing the performance check makes the
     * below-floor case prompt, and this reddens. What it deliberately does NOT catch is the floor
     * being RETUNED - the probes are derived from the config, so moving 0.95 to 0.90 moves them too
     * and nothing fails. That is the intended trade-off for config-derived bounds (a retune is a
     * decision, not a regression), and it was verified rather than assumed: changing the constant
     * reddens nothing, removing the gate reddens this test.
     *
     * It CANNOT pin whether the comparison is inclusive. est-1RM carries a bodyweight term as well
     * as the lifted load, so no weight produces a ratio bit-exactly equal to 0.95, and `>=` versus
     * `>` is therefore not observable through the public API. Mutating that operator reddens
     * nothing, and this comment exists so the next person reads that as a known limit rather than
     * as a gap to be filled.
     */
    const BEST = 100
    const BW = 80
    const est = (w: number) => setEst1RM(set('probe', NOW, { weightKg: w }), 'bench', BW, STRENGTH_CONFIG)
    const weightFor = (ratio: number) => {
      const slope = est(BEST + 1) - est(BEST)
      const intercept = est(BEST) - slope * BEST
      return (ratio * est(BEST) - intercept) / slope
    }
    const above = weightFor(CFG.minimumCurrentPerformanceRatio + 0.001)
    const below = weightFor(CFG.minimumCurrentPerformanceRatio - 0.001)

    // Self-check: the two probes must genuinely straddle the floor, or the assertions below are
    // asserting nothing.
    expect(est(above) / est(BEST)).toBeGreaterThan(CFG.minimumCurrentPerformanceRatio)
    expect(est(below) / est(BEST)).toBeLessThan(CFG.minimumCurrentPerformanceRatio)

    const withRecent = (recentWeight: number) => build([
      { daysAgo: 21, weights: [BEST, BEST] },
      { daysAgo: 10, weights: [recentWeight] },
      { daysAgo: 3, weights: [recentWeight] },
    ])
    const prompt = (w: number) =>
      findMaxEffortPrompt([withRecent(w)], recovered(CFG.minimumRecoveryPct), { now: NOW, bodyweightKg: BW })

    expect(prompt(above), 'a thousandth above the performance floor').not.toBeNull()
    expect(prompt(below), 'a thousandth below the performance floor').toBeNull()
  })

  it('waits out the PR cooldown, and prompts again once it has elapsed', () => {
    // The PR is the heaviest set; everything after it is lighter, so lastPRAt is that session.
    const withPrAt = (daysAgo: number) => build([
      { daysAgo: daysAgo + 14, weights: [90, 90] },
      { daysAgo, weights: [100] },
      { daysAgo: 1, weights: [96] },
    ])
    // now - lastPR < cooldown blocks, so exactly the cooldown is no longer "recent".
    expect(promptFor(withPrAt(CFG.prCooldownDays)), 'PR exactly at the cooldown').not.toBeNull()
    expect(promptFor(withPrAt(CFG.prCooldownDays - 1)), 'PR inside the cooldown').toBeNull()
  })

  it('refuses after a set taken to failure, however good everything else looks', () => {
    const sessions = evenSessions(CFG.minimumSessions, 2)
    const clean = build(sessions)
    const failed = build(sessions.map((s, i) => (i === sessions.length - 1 ? { ...s, hitFailure: true } : s)))
    expect(promptFor(clean), 'control: otherwise ready').not.toBeNull()
    expect(promptFor(failed), 'most recent attempt hit failure').toBeNull()
  })

  it('reports the rep range it is asking for, from config', () => {
    const prompt = promptFor(build(evenSessions(CFG.minimumSessions, 2)))
    expect(prompt?.suggestedRepMin).toBe(CFG.suggestedRepMin)
    expect(prompt?.suggestedRepMax).toBe(CFG.suggestedRepMax)
    expect(CFG.suggestedRepMin).toBeLessThanOrEqual(CFG.suggestedRepMax)
  })
})
