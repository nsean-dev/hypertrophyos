import { describe, expect, it } from 'vitest'
import { findMaxEffortPrompt, MAX_EFFORT_CONFIG, type MaxEffortExerciseHistory } from './maxEffort'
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
