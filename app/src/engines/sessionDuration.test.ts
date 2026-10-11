import { describe, expect, it } from 'vitest'

import { generateWorkout, estimateSessionSeconds, setBudget, GENERATOR_CONFIG, type GeneratorInput } from './generator'

import type { MuscleRecoveryState, PlanConfig } from '../types'



const PLAN: PlanConfig = {

  id: 'singleton',

  workoutsPerWeek: 4,

  scheduleDays: [1, 3, 5, 6],

  sessionDurationMin: 45,

  experience: 'intermediate',

  trainingSplit: 'push_pull_legs',

  goal: 'build_muscle',

  fitnessDiscipline: 'general_fitness',

  exerciseVariability: 'balanced',

  focusExercisesEnabled: true,

  warmupSetsEnabled: true,

  circuitsSupersetsEnabled: false,

  timedIntervalsEnabled: false,

  cardioEnabled: false,

  stretchingEnabled: false,

  activeGymProfileId: null,

  equipment: [],

  bodyweightOnly: false,

  focusMuscleTargets: [],

  deprioritizedMuscleGroupIds: [],

  limitationTags: [],

  limitationNotes: null,

  loadingIncrementKg: 2.5,

  availableWeightsKg: [],

  dumbbellWeightsKg: [],

  kettlebellWeightsKg: [],

  cableWeightsKg: [],

  machineWeightsKg: [],

  bandResistanceKg: [],

  barWeightKg: 20,

  availablePlatesKg: [25, 20, 15, 10, 5, 2.5, 1.25],

}



const freshRecovery = (): MuscleRecoveryState[] =>

  Array.from({ length: 14 }, (_, i) => ({

    muscleGroupId: i + 1,

    fatigue: 0,

    recoveredPct: 100,

    lastTrainedAt: null,

  }))



const input = (plan: PlanConfig, day: 'push' | 'pull' | 'legs' | 'upper' | 'lower' | 'full'): GeneratorInput => ({

  plan,

  recovery: freshRecovery(),

  bodyweightKg: 80,

  lastWeightByExercise: new Map(),

  recentExerciseIds: new Set<string>(),

  day,

})



const DAYS = ['push', 'pull', 'legs', 'upper', 'lower', 'full'] as const

const EXPERIENCES = ['beginner', 'intermediate', 'advanced'] as const

const DURATIONS = [30, 45, 60, 90] as const



/*

 * A generated session must fit the time the user said they had.

 *

 * This had no test, and the gap was expensive: `setBudget` priced a session in working sets only,

 * while the real session also spends time on warm-up rungs and on compound rest (1.25x base).

 * Measured across this whole matrix, 71 of 72 configurations ran over the requested length - the

 * worst, intermediate/45min/full-body, at 154%: a 69-minute session for a 45-minute request.

 *

 * The tolerance is deliberately 1.10 rather than 1.00. `setBudget` cannot know the compound vs

 * isolation mix before exercises are chosen, so it prices rest at the experience base rate; a

 * compound-heavy day legitimately lands slightly over. `utilization` (0.8) is the slack that

 * absorbs it. Anything beyond 10% means the model has drifted from what the gym floor will

 * actually cost, which is the failure this guard exists to catch.

 */

describe('session duration promise', () => {

  it.each(EXPERIENCES)('keeps every %s session inside the requested duration', (experience) => {

    const offenders: string[] = []

    for (const sessionDurationMin of DURATIONS) {

      for (const day of DAYS) {

        const plan = { ...PLAN, experience, sessionDurationMin }

        const generated = generateWorkout(input(plan, day))

        if (generated.exercises.length === 0) continue

        const ratio = estimateSessionSeconds(generated.exercises, GENERATOR_CONFIG) / (sessionDurationMin * 60)

        if (ratio > 1.1) {

          offenders.push(`${experience}/${sessionDurationMin}min/${day} = ${Math.round(ratio * 100)}%`)

        }

      }

    }

    expect(offenders).toEqual([])

  })



  it('charges warm-up time to the budget, and returns it when warm-ups are off', () => {

    const withWarmups = setBudget(PLAN, GENERATOR_CONFIG)

    const withoutWarmups = setBudget({ ...PLAN, warmupSetsEnabled: false }, GENERATOR_CONFIG)

    expect(withoutWarmups).toBeGreaterThan(withWarmups)

  })



  it('counts warm-up sets and rest, not just working sets', () => {

    const plan = { ...PLAN, sessionDurationMin: 45 }

    const generated = generateWorkout(input(plan, 'full'))

    const warmupCount = generated.exercises.reduce((sum, e) => sum + (e.warmupSets?.length ?? 0), 0)

    expect(warmupCount).toBeGreaterThan(0)



    // Stripping the warm-ups must lower the estimate, or they are not being counted at all.

    const stripped = generated.exercises.map((e) => ({ ...e, warmupSets: null }))

    expect(estimateSessionSeconds(stripped, GENERATOR_CONFIG)).toBeLessThan(

      estimateSessionSeconds(generated.exercises, GENERATOR_CONFIG),

    )

  })

})

/*
 * The weekly-volume warning exists because the old reachability check only ever looked at the
 * per-muscle session cap (9 sets), never at whether the session had room to give. A user whose
 * targets need far more training time than their schedule provides was told nothing at all, and
 * simply watched the Targets tab never fill.
 */
describe('weekly volume reachability', () => {
  it('warns when the schedule cannot supply the weekly targets', () => {
    const plan = { ...PLAN, workoutsPerWeek: 4, sessionDurationMin: 45 }
    const generated = generateWorkout(input(plan, 'push'))
    const warning = generated.generationReasons.find((r) => r.startsWith('Weekly volume warning'))
    expect(warning).toBeDefined()
    expect(warning).toMatch(/working sets/)
    expect(warning).toMatch(/% short/)
  })

  it('uses singular wording for a one-workout week', () => {
    const plan = { ...PLAN, workoutsPerWeek: 1, sessionDurationMin: 45 }
    const warning = generateWorkout(input(plan, 'push')).generationReasons.find((r) => r.startsWith('Weekly volume warning'))
    expect(warning).toMatch(/^Weekly volume warning: 1 session of 45 minutes provides about /)
  })

  it('stays quiet when the schedule genuinely provides enough time', () => {
    // Long, frequent sessions: capacity stops being the obstacle, so the warning must not cry wolf.
    const roomy = { ...PLAN, workoutsPerWeek: 6, sessionDurationMin: 180 }
    const generated = generateWorkout(input(roomy, 'push'))
    expect(
      generated.generationReasons.find((r) => r.startsWith('Weekly volume warning')),
    ).toBeUndefined()
  })

  it('reports one binding constraint, not two overlapping ones', () => {
    const plan = { ...PLAN, workoutsPerWeek: 4, sessionDurationMin: 45 }
    const reasons = generateWorkout(input(plan, 'push')).generationReasons
    const volume = reasons.filter((r) => r.startsWith('Weekly volume warning'))
    const cap = reasons.filter((r) => r.startsWith('Weekly target warning'))

    // Time is the real limit here, so the per-muscle cap warning must stay quiet: a 12-set session
    // shared across muscles never reaches the 9-set-per-muscle ceiling it would blame.
    expect(volume).toHaveLength(1)
    expect(cap).toHaveLength(0)
  })


})
