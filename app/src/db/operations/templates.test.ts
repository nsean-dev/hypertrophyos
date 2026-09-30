import type { AtomicMemoryRow } from './testing/memoryDb'
import { beforeEach,describe,expect,it,vi } from 'vitest'

const { atomicDb, idControl } = await vi.hoisted(() => import('./testing/memoryDb'))

vi.mock('../db', async () =>
  (await import('./testing/memoryDb')).mockDbModule(await vi.importActual<typeof import('../db')>('../db')),
)

beforeEach(() => {
  idControl.make = null
})

import {
buildImportedProgramRecords,
buildImportedTemplateRecords,adaptTemplateExercisesToLatestLogged,
latestLoggedWeightAt,
latestProgressionSessionByExerciseAt,adaptTemplateExercisesWithProgression,buildProgramCycleOverrideRecord,exportWorkoutTemplateJson,importProgramJson,
importWorkoutTemplateJson,recommendTemplateProgression,normalizeProgramExport,
normalizeWorkoutTemplateExport,parseProgramExportJson,
parseWorkoutTemplateExportJson
} from '../operations'
import { EXERCISES } from '../content'
import { DEFAULT_PLAN } from '../db'
import type { ProgressionSetPerformance } from '../../engines/progression'
import type {
WorkoutExercise
} from '../../types'
import { loggedSet,idGen,portableCustomExercise,portableCustomImportValidationCases,tpl,te,progressionHistorySession,atomicProgramRecord,atomicTransactionTables,programSourceSnapshot,backupSourceSnapshot } from './testing/fixtures'

describe('adaptTemplateExercisesWithProgression', () => {
  // These fixtures sit at the TOP of the plan-goal rep band on purpose — that is what selects the
  // increase_weight branch. The build_muscle band widened from 8-12 to 8-15 (see
  // Workout-Generator-Spec.md), so 12 is now mid-band and would advance by reps instead. The reps
  // are moved to 15 rather than the assertions being flipped, so the tests keep pinning weight
  // advancement, which is what they were written to cover.
  it('uses the latest working performance to advance reps or weight without mutating the template shape', () => {
    const source = te({ targetSets: 3, targetReps: 15, targetWeightKg: 100 })
    const performance: ProgressionSetPerformance[] = [
      { reps: 15, weightKg: 100, isWarmup: true },
      { reps: 15, weightKg: 100, rir: 1, hitFailure: false },
      { reps: 15, weightKg: 100, rir: 1, hitFailure: false },
      { reps: 15, weightKg: 100, rir: 1, hitFailure: false },
    ]

    const adapted = adaptTemplateExercisesWithProgression(
      [source],
      {
        ...DEFAULT_PLAN,
        availableWeightsKg: [100, 105],
      },
      new Map([[source.exerciseId, progressionHistorySession(performance)]]),
    )

    expect(adapted[0]).toMatchObject({
      id: source.id,
      templateId: source.templateId,
      targetSets: 3,
      targetReps: 8,
      targetWeightKg: 105,
    })
    expect(source.targetReps).toBe(15)
    expect(source.targetWeightKg).toBe(100)
  })

  it('uses the latest logged weight when the template has no weight target', () => {
    const source = te({ targetReps: 15, targetWeightKg: null })
    const performance: ProgressionSetPerformance[] = [
      { reps: 15, weightKg: 60 },
      { reps: 15, weightKg: 60 },
      { reps: 15, weightKg: 60 },
    ]

    const adapted = adaptTemplateExercisesWithProgression(
      [source],
      { ...DEFAULT_PLAN, availableWeightsKg: [60, 62.5] },
      new Map([[source.exerciseId, progressionHistorySession(performance)]]),
    )

    expect(adapted[0].targetWeightKg).toBe(62.5)
    expect(adapted[0].targetReps).toBe(8)
  })

  it('leaves slots without usable history unchanged', () => {
    const source = te({ targetReps: 10, targetWeightKg: 60 })
    const performance: ProgressionSetPerformance[] = [
      { reps: null, weightKg: 60, isWarmup: true },
    ]

    const adapted = adaptTemplateExercisesWithProgression(
      [source],
      DEFAULT_PLAN,
      new Map([[source.exerciseId, progressionHistorySession(performance)]]),
    )

    expect(adapted).toEqual([source])
  })
})

describe('progression history time boundaries', () => {
  it('keeps future logged sets out of latest weight and session performance selection', () => {
    const exerciseId = EXERCISES[0].id
    const workoutExercises: Array<Pick<WorkoutExercise, 'id' | 'exerciseId'> & Partial<Pick<WorkoutExercise, 'targetSets' | 'targetReps' | 'targetWeightKg'>>> = [
      { id: 'we-old', exerciseId, targetSets: 3, targetReps: 9, targetWeightKg: 80 },
      { id: 'we-future', exerciseId, targetSets: 3, targetReps: 12, targetWeightKg: 120 },
    ]
    const sets = [
      loggedSet({ id: 'old', workoutExerciseId: 'we-old', loggedAt: 10, weightKg: 80 }),
      loggedSet({ id: 'future', workoutExerciseId: 'we-future', loggedAt: 11, reps: 12, weightKg: 120 }),
    ]

    expect(latestLoggedWeightAt(sets, workoutExercises, exerciseId, 10)).toBe(80)
    expect(latestProgressionSessionByExerciseAt(
      workoutExercises,
      sets,
      new Set([exerciseId]),
      10,
    ).get(exerciseId)).toEqual({
      prescription: { targetSets: 3, targetReps: 9, targetWeightKg: 80 },
      performance: [{ reps: 8, weightKg: 80, isWarmup: false, rir: null, hitFailure: false }],
    })
  })

  it('returns no sessions for an empty request and ignores unrelated workout slots', () => {
    const workoutExercises: Pick<WorkoutExercise, 'id' | 'exerciseId'>[] = [
      { id: 'we-target', exerciseId: 'target' },
      { id: 'we-other', exerciseId: 'other' },
    ]
    const sets = [
      loggedSet({ id: 'target-set', workoutExerciseId: 'we-target', loggedAt: 10, reps: 8 }),
      loggedSet({ id: 'other-set', workoutExerciseId: 'we-other', loggedAt: 20, reps: 12 }),
    ]

    expect(latestProgressionSessionByExerciseAt(workoutExercises, sets, new Set(), 100)).toEqual(new Map())
    expect(latestProgressionSessionByExerciseAt(
      workoutExercises,
      sets,
      new Set(['target']),
      100,
    )).toEqual(new Map([
      ['target', {
        prescription: { targetSets: null, targetReps: null, targetWeightKg: null },
        performance: [{ reps: 8, weightKg: 60, isWarmup: false, rir: null, hitFailure: false }],
      }],
    ]))
  })

  it('does not treat warm-up-only or zero/repless sessions as progression history', () => {
    const workoutExercises: Pick<WorkoutExercise, 'id' | 'exerciseId'>[] = [
      { id: 'we-warmup', exerciseId: 'warmup-only' },
      { id: 'we-empty', exerciseId: 'empty' },
    ]
    const sets = [
      loggedSet({ id: 'warmup', workoutExerciseId: 'we-warmup', isWarmup: true, reps: 8 }),
      loggedSet({ id: 'zero', workoutExerciseId: 'we-empty', reps: 0 }),
      loggedSet({ id: 'repless', workoutExerciseId: 'we-empty', reps: null }),
    ]

    expect(latestProgressionSessionByExerciseAt(
      workoutExercises,
      sets,
      new Set(['warmup-only', 'empty']),
      100,
    )).toEqual(new Map())
  })

  it('excludes legacy timed rows from saved-plan progression and session ordering', () => {
    const workoutExercises: Array<
      Pick<WorkoutExercise, 'id' | 'exerciseId'> &
      Partial<Pick<WorkoutExercise, 'targetSets' | 'targetReps' | 'targetWeightKg'>>
    > = [
      { id: 'we-newest-valid', exerciseId: 'bench', targetSets: 3, targetReps: 8, targetWeightKg: 90 },
      { id: 'we-mixed-legacy', exerciseId: 'bench', targetSets: 3, targetReps: 8, targetWeightKg: 80 },
      { id: 'we-timed-only', exerciseId: 'bench', targetSets: 3, targetReps: 8, targetWeightKg: 70 },
    ]
    const sets = [
      loggedSet({
        id: 'newest-valid-working',
        workoutExerciseId: 'we-newest-valid',
        loggedAt: 250,
        reps: 8,
        weightKg: 90,
      }),
      loggedSet({
        id: 'mixed-valid-working',
        workoutExerciseId: 'we-mixed-legacy',
        loggedAt: 200,
        reps: 8,
        weightKg: 80,
      }),
      loggedSet({
        id: 'mixed-stale-timed',
        workoutExerciseId: 'we-mixed-legacy',
        loggedAt: 280,
        reps: 15,
        weightKg: 120,
        durationS: 60,
      }),
      loggedSet({
        id: 'timed-only-stale',
        workoutExerciseId: 'we-timed-only',
        loggedAt: 300,
        reps: 15,
        weightKg: 150,
        durationS: 60,
        setType: 'timed',
      }),
    ]

    expect(latestProgressionSessionByExerciseAt(
      workoutExercises,
      sets,
      new Set(['bench']),
      300,
    )).toEqual(new Map([
      ['bench', {
        prescription: { targetSets: 3, targetReps: 8, targetWeightKg: 90 },
        performance: [{ reps: 8, weightKg: 90, isWarmup: false, rir: null, hitFailure: false }],
      }],
    ]))
  })

  it('keeps the newest session, rejects older and lower-id ties, and sorts its sets', () => {
    const workoutExercises: Pick<WorkoutExercise, 'id' | 'exerciseId'>[] = [
      { id: 'we_latest', exerciseId: 'bench' },
      { id: 'we_older', exerciseId: 'bench' },
      { id: 'we_equal_low', exerciseId: 'bench' },
    ]
    const sets = [
      loggedSet({
        id: 'latest-working',
        workoutExerciseId: 'we_latest',
        setIndex: 1,
        loggedAt: 300,
        reps: 10,
        weightKg: 100,
        rir: 1,
        hitFailure: true,
      }),
      loggedSet({
        id: 'latest-warmup',
        workoutExerciseId: 'we_latest',
        setIndex: 0,
        loggedAt: 290,
        reps: 5,
        weightKg: 60,
        isWarmup: true,
      }),
      loggedSet({ id: 'older', workoutExerciseId: 'we_older', loggedAt: 200, reps: 12, weightKg: 90 }),
      loggedSet({ id: 'equal-low', workoutExerciseId: 'we_equal_low', loggedAt: 300, reps: 8, weightKg: 80 }),
    ]

    expect(latestProgressionSessionByExerciseAt(
      workoutExercises,
      sets,
      new Set(['bench']),
      300,
    )).toEqual(new Map([
      ['bench', {
        prescription: { targetSets: null, targetReps: null, targetWeightKg: null },
        performance: [
          { reps: 5, weightKg: 60, isWarmup: true, rir: null, hitFailure: false },
          { reps: 10, weightKg: 100, isWarmup: false, rir: 1, hitFailure: true },
        ],
      }],
    ]))
  })

  it('keeps a higher-id equal-time session and sorts equal-index sets by logged time', () => {
    const workoutExercises: Pick<WorkoutExercise, 'id' | 'exerciseId'>[] = [
      { id: 'we-a', exerciseId: 'bench' },
      { id: 'we-z', exerciseId: 'bench' },
      { id: 'we-empty', exerciseId: '' },
    ]
    const sets = [
      loggedSet({ id: 'low-session', workoutExerciseId: 'we-a', loggedAt: 300, reps: 8, weightKg: 80 }),
      loggedSet({ id: 'high-late', workoutExerciseId: 'we-z', setIndex: 0, loggedAt: 300, reps: 10, weightKg: 100 }),
      loggedSet({ id: 'high-early', workoutExerciseId: 'we-z', setIndex: 0, loggedAt: 290, reps: 9, weightKg: 90 }),
      loggedSet({ id: 'empty-exercise', workoutExerciseId: 'we-empty', loggedAt: 300, reps: 8 }),
    ]

    expect(latestProgressionSessionByExerciseAt(
      workoutExercises,
      sets,
      new Set(['bench', '']),
      300,
    )).toEqual(new Map([
      ['bench', {
        prescription: { targetSets: null, targetReps: null, targetWeightKg: null },
        performance: [
          { reps: 9, weightKg: 90, isWarmup: false, rir: null, hitFailure: false },
          { reps: 10, weightKg: 100, isWarmup: false, rir: null, hitFailure: false },
        ],
      }],
    ]))
  })
})

describe('recommendTemplateProgression', () => {
  it('holds when logged reps were completed below the prescribed load', () => {
    const source = te({
      id: 'te_holds_on_mismatched_load',
      targetSets: 3,
      targetReps: 8,
      targetWeightKg: 100,
      minReps: 8,
      maxReps: 15,
    })
    const session = progressionHistorySession(
      [{ reps: 8, weightKg: 80 }, { reps: 8, weightKg: 80 }, { reps: 8, weightKg: 80 }],
      { targetSets: 3, targetReps: 8, targetWeightKg: 100 },
    )

    const recommendation = recommendTemplateProgression(
      [source],
      DEFAULT_PLAN,
      new Map([[source.exerciseId, session]]),
    ).get(source.id)

    expect(recommendation).toMatchObject({
      targetSets: 3,
      targetReps: 8,
      targetWeightKg: 100,
      action: 'hold',
    })
    expect(recommendation?.reasons.join(' ')).toMatch(/logged at a different load/i)
  })

  it('continues from the latest workout target while leaving the saved template unchanged', () => {
    const source = te({
      id: 'te_progresses_from_last_workout',
      targetSets: 3,
      targetReps: 8,
      targetWeightKg: 100,
      minReps: 8,
      maxReps: 15,
    })
    const session = progressionHistorySession(
      [{ reps: 9, weightKg: 100 }, { reps: 9, weightKg: 100 }, { reps: 9, weightKg: 100 }],
      { targetSets: 3, targetReps: 9, targetWeightKg: 100 },
    )

    const recommendation = recommendTemplateProgression(
      [source],
      DEFAULT_PLAN,
      new Map([[source.exerciseId, session]]),
    ).get(source.id)

    expect(recommendation).toMatchObject({
      targetSets: 3,
      targetReps: 10,
      targetWeightKg: 100,
      action: 'add_reps',
    })
    expect(source).toMatchObject({ targetSets: 3, targetReps: 8, targetWeightKg: 100 })
  })

  it('continues weight increases from the latest recommended load', () => {
    const source = te({
      id: 'te_weight_progression_repeat',
      targetSets: 3,
      targetReps: 15,
      targetWeightKg: 100,
      minReps: 8,
      maxReps: 15,
    })
    const session = progressionHistorySession(
      [{ reps: 15, weightKg: 105 }, { reps: 15, weightKg: 105 }, { reps: 15, weightKg: 105 }],
      { targetSets: 3, targetReps: 8, targetWeightKg: 105 },
    )

    const recommendation = recommendTemplateProgression(
      [source],
      DEFAULT_PLAN,
      new Map([[source.exerciseId, session]]),
    ).get(source.id)

    expect(recommendation).toMatchObject({
      targetSets: 3,
      targetReps: 8,
      targetWeightKg: 110,
      action: 'increase_weight',
    })
  })

  it('keeps current slot set count and uses an explicit cycle prescription as its baseline', () => {
    const source = te({
      id: 'te_cycle_baseline',
      targetSets: 3,
      targetReps: 10,
      targetWeightKg: 80,
      minReps: 8,
      maxReps: 12,
    })
    const session = progressionHistorySession(
      [{ reps: 10, weightKg: 80 }, { reps: 10, weightKg: 80 }],
      { targetSets: 2, targetReps: 12, targetWeightKg: 100 },
    )

    const recommendation = recommendTemplateProgression(
      [source],
      DEFAULT_PLAN,
      new Map([[source.exerciseId, session]]),
      new Set([source.id]),
    ).get(source.id)

    expect(recommendation).toMatchObject({
      targetSets: 3,
      targetReps: 10,
      targetWeightKg: 80,
      action: 'hold',
    })
  })

  it('returns per-slot explanations for strength history and skips duration slots', () => {
    // Top of the widened build_muscle band (8-15) so this still exercises increase_weight.
    const source = te({ id: 'te_strength', targetSets: 3, targetReps: 15, targetWeightKg: 100 })
    const timed = te({ id: 'te_timed', targetDurationS: 30, targetReps: null, targetWeightKg: null })
    const performance: ProgressionSetPerformance[] = [
      { reps: 15, weightKg: 100 },
      { reps: 15, weightKg: 100 },
      { reps: 15, weightKg: 100 },
    ]

    const recommendations = recommendTemplateProgression(
      [source, timed],
      { ...DEFAULT_PLAN, availableWeightsKg: [100, 105] },
      new Map([[source.exerciseId, progressionHistorySession(performance)]]),
    )

    expect(recommendations.get(source.id)).toMatchObject({
      targetSets: 3,
      targetReps: 8,
      targetWeightKg: 105,
      action: 'increase_weight',
    })
    expect(recommendations.has(timed.id)).toBe(false)
  })

  it('uses a template slot range instead of the plan goal range', () => {
    const source = te({
      id: 'te_custom_range',
      targetSets: 3,
      targetReps: 8,
      targetWeightKg: 100,
      minReps: 6,
      maxReps: 8,
    })
    const performance: ProgressionSetPerformance[] = [
      { reps: 8, weightKg: 100 },
      { reps: 8, weightKg: 100 },
      { reps: 8, weightKg: 100 },
    ]

    const recommendation = recommendTemplateProgression(
      [source],
      { ...DEFAULT_PLAN, availableWeightsKg: [100, 105] },
      new Map([[source.exerciseId, progressionHistorySession(performance)]]),
    ).get(source.id)

    expect(recommendation).toMatchObject({
      targetReps: 6,
      targetWeightKg: 105,
      action: 'increase_weight',
    })
  })

  it('uses a slot progression mode instead of the plan goal default', () => {
    const source = te({
      id: 'te_weight_first',
      targetSets: 3,
      targetReps: 8,
      targetWeightKg: 100,
      minReps: 8,
      maxReps: 12,
      progressionMode: 'weight_first',
    })
    const performance: ProgressionSetPerformance[] = [
      { reps: 8, weightKg: 100 },
      { reps: 8, weightKg: 100 },
      { reps: 8, weightKg: 100 },
    ]

    const recommendation = recommendTemplateProgression(
      [source],
      { ...DEFAULT_PLAN, goal: 'build_muscle', availableWeightsKg: [100, 105] },
      new Map([[source.exerciseId, progressionHistorySession(performance)]]),
    ).get(source.id)

    expect(recommendation).toMatchObject({
      targetReps: 8,
      targetWeightKg: 105,
      action: 'increase_weight',
    })
  })
})

describe('Workout template JSON export/import', () => {
  beforeEach(() => {
    atomicDb.reset()
  })

  function templateExportFixture() {
    return {
      app: 'HypertrophyOS',
      kind: 'workout_template',
      version: 1,
      exportedAt: 2000,
      data: {
        template: tpl({
          id: 'wt_exported',
          name: '  Push Template  ',
          source: 'from_workout',
          sourceWorkoutId: 'w_remote',
          programId: 'prog_remote',
          programOrderIndex: 3,
          createdAt: 1000,
          updatedAt: 1500,
        }),
        templateExercises: [
          te({
            id: 'te_late',
            templateId: 'wt_exported',
            exerciseId: EXERCISES[1].id,
            orderIndex: 4,
            targetWeightKg: -5,
            minReps: 6,
            maxReps: 10,
            progressionMode: 'reps_first',
          }),
          te({
            id: 'te_early',
            templateId: 'wt_exported',
            exerciseId: EXERCISES[2].id,
            orderIndex: 1,
          }),
        ],
        customExercises: [] as unknown[],
      },
    }
  }

  async function seedPortableTemplate(
    customExercises: readonly ReturnType<typeof portableCustomExercise>[],
  ): Promise<string> {
    const template = tpl({
      id: 'wt_custom_validation',
      name: 'Custom validation template',
      source: 'manual',
      sourceWorkoutId: null,
    })
    await atomicDb.workoutTemplates.put(template)
    for (const [index, custom] of customExercises.entries()) {
      await atomicDb.customExercises.put(custom)
      await atomicDb.templateExercises.put(te({
        id: `te_custom_validation_${index}`,
        templateId: template.id,
        exerciseId: custom.id,
        orderIndex: index,
      }))
    }
    return template.id
  }

  it('normalizes a portable template file with backup-grade sanitation', () => {
    const exported = normalizeWorkoutTemplateExport(templateExportFixture())

    expect(exported.app).toBe('HypertrophyOS')
    expect(exported.kind).toBe('workout_template')
    expect(exported.version).toBe(1)
    expect(exported.exportedAt).toBe(2000)
    expect(exported.data.template.name).toBe('Push Template')
    expect(exported.data.templateExercises[0].targetWeightKg).toBeNull()
    expect(exported.data.templateExercises[0].minReps).toBe(6)
    expect(exported.data.templateExercises[0].maxReps).toBe(10)
    expect(exported.data.templateExercises[0].progressionMode).toBe('reps_first')
  })

  it('canonicalizes positive timed prescriptions during portable import normalization', () => {
    const fixture = templateExportFixture()
    fixture.data.templateExercises[0] = te({
      ...fixture.data.templateExercises[0],
      targetSets: 2,
      targetReps: 12,
      targetWeightKg: 80,
      setType: 'amrap',
      minReps: 8,
      maxReps: 12,
      progressionMode: 'weight_first',
      tempoNotes: '3-1-1',
      targetRir: 2,
      targetDurationS: 30,
      roundDurationsS: [30, 45],
      roundRestSeconds: [15, 20],
      warmupSets: [{ reps: 5, weightKg: 40 }],
    })

    const normalized = normalizeWorkoutTemplateExport(fixture).data.templateExercises[0]

    expect(normalized).toMatchObject({
      targetSets: 2,
      targetReps: null,
      targetWeightKg: null,
      setType: null,
      minReps: null,
      maxReps: null,
      progressionMode: null,
      tempoNotes: null,
      targetRir: null,
      targetDurationS: 30,
      roundDurationsS: [30, 45],
      roundRestSeconds: [15, 20],
      warmupSets: null,
    })
  })

  it('builds imported template records with fresh standalone ids and contiguous order', () => {
    const exported = normalizeWorkoutTemplateExport(templateExportFixture())
    const result = buildImportedTemplateRecords(exported, { now: 8000, makeId: idGen() })

    expect(result.template.id).toBe('wt_1')
    expect(result.template.name).toBe('Push Template')
    expect(result.template.source).toBe('manual')
    expect(result.template.sourceWorkoutId).toBeNull()
    expect(result.template.programId).toBeNull()
    expect(result.template.programOrderIndex).toBeNull()
    expect(result.template.createdAt).toBe(8000)
    expect(result.template.updatedAt).toBe(8000)

    expect(result.templateExercises.map((t) => t.id)).toEqual(['te_2', 'te_3'])
    expect(result.templateExercises.map((t) => t.templateId)).toEqual(['wt_1', 'wt_1'])
    expect(result.templateExercises.map((t) => t.orderIndex)).toEqual([0, 1])
    expect(result.templateExercises.map((t) => t.exerciseId)).toEqual([
      EXERCISES[2].id,
      EXERCISES[1].id,
    ])
    expect(result.templateExercises[1].minReps).toBe(6)
    expect(result.templateExercises[1].maxReps).toBe(10)
    expect(result.templateExercises[1].progressionMode).toBe('reps_first')
  })

  it('imports referenced custom exercise content with a fresh remapped id', () => {
    const fixture = templateExportFixture()
    const custom = portableCustomExercise()
    fixture.data.customExercises = [custom]
    fixture.data.templateExercises[0].exerciseId = custom.id

    const exported = normalizeWorkoutTemplateExport(fixture)
    const result = buildImportedTemplateRecords(exported, { now: 8000, makeId: idGen() })

    expect(result.customExercises).toMatchObject([
      { id: 'custom_2', name: 'Personal Export Press', isCustom: true, source: 'user' },
    ])
    expect(result.templateExercises.find((exercise) => exercise.exerciseId === 'custom_2')).toBeDefined()
    expect(result.templateExercises.some((exercise) => exercise.exerciseId === custom.id)).toBe(false)
  })

  it.each(portableCustomImportValidationCases)(
    'rejects %s before a portable template import writes anything',
    async (_name, mutate, error) => {
      const fixture = templateExportFixture()
      mutate(fixture.data as unknown as Record<string, unknown>)
      const before = await backupSourceSnapshot()

      await expect(importWorkoutTemplateJson(JSON.stringify(fixture))).rejects.toThrow(error)

      expect(await backupSourceSnapshot()).toEqual(before)
      expect(atomicDb.transactionTables).toEqual([])
    },
  )

  it('normalizes blank portable aliases away while preserving the usable aliases', () => {
    const fixture = templateExportFixture()
    const custom = portableCustomExercise()
    custom.aliases = ['   ', 'Useful Export Alias']
    fixture.data.customExercises = [custom]

    const normalized = normalizeWorkoutTemplateExport(fixture)

    expect(normalized.data.customExercises?.[0]?.aliases).toEqual(['Useful Export Alias'])
  })

  it.each([
    ['blank persisted name', (customExercises: ReturnType<typeof portableCustomExercise>[]) => {
      customExercises[0]!.name = '   '
    }, /must have a name/i],
    ['bundled persisted name', (customExercises: ReturnType<typeof portableCustomExercise>[]) => {
      customExercises[0]!.name = 'Pushups'
    }, /duplicates bundled exercise/i],
    ['duplicate persisted names', (customExercises: ReturnType<typeof portableCustomExercise>[]) => {
      customExercises.push(portableCustomExercise('custom_second_validation'))
      customExercises[1]!.name = customExercises[0]!.name
      customExercises[1]!.aliases = []
    }, /duplicate custom exercise name/i],
    ['alias matching another persisted custom name', (customExercises: ReturnType<typeof portableCustomExercise>[]) => {
      customExercises[0]!.name = 'First Persisted Press'
      const second = portableCustomExercise('custom_second_validation')
      second.name = 'Second Persisted Press'
      second.aliases = ['First Persisted Press']
      customExercises.push(second)
    }, /conflicts with a custom exercise name/i],
    ['duplicate persisted aliases', (customExercises: ReturnType<typeof portableCustomExercise>[]) => {
      customExercises[0]!.aliases = ['Shared Persisted Alias']
      const second = portableCustomExercise('custom_second_validation')
      second.name = 'Second Persisted Press'
      second.aliases = ['Shared Persisted Alias']
      customExercises.push(second)
    }, /duplicate custom exercise alias/i],
    ['alias matching a bundled exercise', (customExercises: ReturnType<typeof portableCustomExercise>[]) => {
      customExercises[0]!.aliases = ['Pushups']
    }, /matches bundled exercise/i],
  ] as const)(
    'rejects %s while exporting a portable custom definition',
    async (_name, mutate, error) => {
      const customExercises = [portableCustomExercise('custom_first_validation')]
      mutate(customExercises)
      const templateId = await seedPortableTemplate(customExercises)
      const before = await backupSourceSnapshot()

      await expect(exportWorkoutTemplateJson(templateId)).rejects.toThrow(error)

      expect(await backupSourceSnapshot()).toEqual(before)
    },
  )

  it('skips blank aliases while exporting a portable custom definition', async () => {
    const custom = portableCustomExercise('custom_blank_alias_validation')
    custom.aliases = ['   ', 'Kept Persisted Alias']
    const templateId = await seedPortableTemplate([custom])
    const before = await backupSourceSnapshot()

    const exported = JSON.parse(await exportWorkoutTemplateJson(templateId)) as {
      data: { customExercises: ReturnType<typeof portableCustomExercise>[] }
    }

    expect(exported.data.customExercises).toHaveLength(1)
    expect(exported.data.customExercises[0]?.aliases).toEqual(['   ', 'Kept Persisted Alias'])
    expect(await backupSourceSnapshot()).toEqual(before)
  })

  it('rejects a portable export row that does not retain the custom id prefix', async () => {
    const custom = portableCustomExercise('custom_proxy_validation')
    const template = tpl({
      id: 'wt_proxy_validation',
      name: 'Proxy validation template',
      source: 'manual',
      sourceWorkoutId: null,
    })
    await atomicDb.workoutTemplates.put(template)
    await atomicDb.templateExercises.put(te({
      id: 'te_proxy_validation',
      templateId: template.id,
      exerciseId: custom.id,
    }))
    const before = await backupSourceSnapshot()
    let idReads = 0
    const corrupt = new Proxy(custom, {
      get(target, property, receiver) {
        if (property === 'id') {
          idReads += 1
          return idReads === 1 ? custom.id : 'portable_id_without_prefix'
        }
        return Reflect.get(target, property, receiver)
      },
    })
    const read = vi.spyOn(atomicDb.customExercises, 'toArray')
      .mockResolvedValue([corrupt as unknown as AtomicMemoryRow])

    try {
      await expect(exportWorkoutTemplateJson(template.id)).rejects.toThrow(/custom_.*prefix/i)
    } finally {
      read.mockRestore()
    }

    expect(idReads).toBeGreaterThan(1)
    expect(await backupSourceSnapshot()).toEqual(before)
  })

  it('rejects a portable template custom exercise reference without its definition', () => {
    const fixture = templateExportFixture()
    fixture.data.templateExercises[0].exerciseId = 'custom_missing'

    expect(() => normalizeWorkoutTemplateExport(fixture)).toThrow(/missing custom exercise/i)
  })

  it('rejects an exercise that points outside the exported template', () => {
    const fixture = templateExportFixture()
    fixture.data.templateExercises[0].templateId = 'wt_other'

    expect(() => normalizeWorkoutTemplateExport(fixture)).toThrow(/different template/i)
  })

  it('rejects duplicate portable template exercise ids before import remapping', () => {
    const fixture = templateExportFixture()
    fixture.data.templateExercises.push({ ...fixture.data.templateExercises[0] })

    expect(() => normalizeWorkoutTemplateExport(fixture)).toThrow(/duplicate template exercise/i)
  })

  it('reports wrong files and invalid JSON clearly', () => {
    const wrongKind = templateExportFixture()
    wrongKind.kind = 'backup'
    expect(() => normalizeWorkoutTemplateExport(wrongKind)).toThrow(/wrong kind/i)

    const wrongVersion = templateExportFixture()
    wrongVersion.version = 2
    expect(() => normalizeWorkoutTemplateExport(wrongVersion)).toThrow(/unsupported.*template version/i)

    expect(() => parseWorkoutTemplateExportJson('{nope')).toThrow(/not valid JSON/i)
  })
})

describe('Program JSON export/import', () => {
  beforeEach(() => {
    atomicDb.reset()
  })

  function programExportFixture() {
    return {
      app: 'HypertrophyOS',
      kind: 'program',
      version: 1,
      exportedAt: 7000,
      data: {
        program: {
          id: 'prog_old',
          name: '  Program  ',
          notes: null,
          status: 'active',
          source: 'manual',
          cycleCount: 4,
          currentCycleIndex: 2,
          currentTemplateIndex: 1,
          workoutsPerWeek: 3,
          scheduleDays: [1, 3, 5],
          sessionDurationMin: 45,
          trainingSplit: 'upper_lower',
          goal: 'build_muscle',
          focusExerciseIds: [] as string[],
          gymProfileId: null,
          deloadMode: 'none',
          createdAt: 1000,
          updatedAt: 2000,
        },
        workoutTemplates: [
          tpl({ id: 'wt_second', name: 'Lower', programId: 'prog_old', programOrderIndex: 1 }),
          tpl({ id: 'wt_first', name: 'Upper', programId: 'prog_old', programOrderIndex: 0 }),
        ],
        templateExercises: [
          te({ id: 'te_second', templateId: 'wt_second', orderIndex: 0, exerciseId: EXERCISES[1].id }),
          te({ id: 'te_first', templateId: 'wt_first', orderIndex: 0, exerciseId: EXERCISES[0].id }),
        ],
        programCycleOverrides: [
          {
            id: 'pco_old',
            programId: 'prog_old',
            cycleIndex: 2,
            templateExerciseId: 'te_first',
            exerciseId: null as string | null,
            targetSets: 4,
            targetReps: 8,
            targetWeightKg: 65,
            setType: null,
            minReps: null,
            maxReps: null,
            progressionMode: null,
            tempoNotes: null,
            targetRir: null,
            targetDurationS: null,
            roundDurationsS: null,
            roundRestSeconds: null,
            restSeconds: 120,
            createdAt: 3000,
            updatedAt: 4000,
          },
        ],
        customExercises: [] as unknown[],
      },
    }
  }

  it('normalizes a portable program export', () => {
    const exported = normalizeProgramExport(programExportFixture())
    expect(exported.kind).toBe('program')
    expect(exported.data.program.name).toBe('Program')
    expect(exported.data.program.focusMuscleTargets).toEqual([])
    expect(exported.data.program.deprioritizedMuscleGroupIds).toEqual([])
    expect(exported.data.program.focusExerciseIds).toEqual([])
    expect(exported.data.workoutTemplates).toHaveLength(2)
    expect(exported.data.workoutTemplates.every((template) => template.isRestDay === false)).toBe(true)
    expect(exported.data.templateExercises).toHaveLength(2)
    expect(exported.data.programCycleOverrides).toHaveLength(1)
    expect(exported.data.programCycleOverrides?.[0]?.exerciseId).toBeNull()
  })

  it('defaults optional pack fields, drops unknown data, and leaves the source object untouched', () => {
    const fixture = programExportFixture()
    const program = fixture.data.program as unknown as Record<string, unknown>
    const override = fixture.data.programCycleOverrides[0] as unknown as Record<string, unknown>
    delete program.focusExerciseIds
    delete program.deloadMode
    delete override.exerciseId
    ;(fixture as unknown as Record<string, unknown>).unknownRoot = { overwrite: true }
    ;(fixture.data as unknown as Record<string, unknown>).unknownData = ['ignored']
    program.unknownProgramField = 'ignored'
    ;(fixture.data.workoutTemplates[0] as unknown as Record<string, unknown>).unknownTemplateField = true
    ;(fixture.data.templateExercises[0] as unknown as Record<string, unknown>).unknownSlotField = 999
    override.unknownOverrideField = 'ignored'
    const before = structuredClone(fixture)

    const exported = normalizeProgramExport(fixture)

    expect(exported.data.program).toMatchObject({
      revision: 0,
      focusMuscleTargets: [],
      deprioritizedMuscleGroupIds: [],
      focusExerciseIds: [],
      deloadMode: 'none',
    })
    expect(exported.data.workoutTemplates.every((template) =>
      template.programRevision === 0 && template.isRestDay === false
    )).toBe(true)
    expect(exported.data.programCycleOverrides?.[0]?.exerciseId).toBeNull()
    expect(exported).not.toHaveProperty('unknownRoot')
    expect(exported.data).not.toHaveProperty('unknownData')
    expect(exported.data.program).not.toHaveProperty('unknownProgramField')
    expect(exported.data.workoutTemplates[0]).not.toHaveProperty('unknownTemplateField')
    expect(exported.data.templateExercises[0]).not.toHaveProperty('unknownSlotField')
    expect(exported.data.programCycleOverrides?.[0]).not.toHaveProperty('unknownOverrideField')
    expect(fixture).toEqual(before)
  })

  it('defaults an omitted cycle-override collection for legacy program packs', () => {
    const fixture = programExportFixture()
    delete (fixture.data as unknown as Record<string, unknown>).programCycleOverrides

    expect(normalizeProgramExport(fixture).data.programCycleOverrides).toEqual([])
  })

  it('preserves valid rest slots and rejects exercise rows under them', () => {
    const fixture = programExportFixture()
    fixture.data.workoutTemplates = [
      tpl({ id: 'wt_rest', name: 'Recovery', programId: 'prog_old', programOrderIndex: 0, isRestDay: true }),
      tpl({ id: 'wt_training', name: 'Upper', programId: 'prog_old', programOrderIndex: 1 }),
    ]
    fixture.data.templateExercises = [
      te({ id: 'te_training', templateId: 'wt_training', orderIndex: 0 }),
    ]
    fixture.data.programCycleOverrides = []
    const exported = normalizeProgramExport(fixture)
    expect(exported.data.workoutTemplates[0].isRestDay).toBe(true)
    expect(exported.data.templateExercises).toHaveLength(1)

    fixture.data.templateExercises = [
      te({ id: 'te_rest', templateId: 'wt_rest', orderIndex: 0 }),
      te({ id: 'te_training', templateId: 'wt_training', orderIndex: 0 }),
    ]
    expect(() => normalizeProgramExport(fixture)).toThrow(/rest day.*cannot contain exercises/i)
  })

  it('imports a portable program with fresh local ids and library status', () => {
    const exported = normalizeProgramExport(programExportFixture())
    const result = buildImportedProgramRecords(exported, { now: 9000, makeId: idGen() })

    expect(result.program).toMatchObject({
      id: 'prog_1',
      name: 'Program',
      status: 'library',
      source: 'imported',
      currentCycleIndex: 0,
      currentTemplateIndex: 0,
      createdAt: 9000,
      updatedAt: 9000,
    })
    expect(result.workoutTemplates.map((template) => template.id)).toEqual(['wt_2', 'wt_3'])
    expect(result.workoutTemplates.map((template) => template.name)).toEqual(['Upper', 'Lower'])
    expect(result.workoutTemplates.map((template) => template.programId)).toEqual(['prog_1', 'prog_1'])
    expect(result.workoutTemplates.map((template) => template.programOrderIndex)).toEqual([0, 1])
    expect(result.templateExercises.map((exercise) => exercise.id)).toEqual(['te_4', 'te_5'])
    expect(result.templateExercises.map((exercise) => exercise.templateId)).toEqual(['wt_2', 'wt_3'])
    expect(result.programCycleOverrides).toMatchObject([
      {
        id: 'pco_6',
        programId: 'prog_1',
        cycleIndex: 2,
        templateExerciseId: 'te_4',
        targetSets: 4,
        restSeconds: 120,
      },
    ])
  })

  it('rejects empty packs and incomplete training days before import can write', async () => {
    const existing = atomicProgramRecord({ id: 'prog-existing', name: 'Keep me' })
    await atomicDb.programs.put(existing)

    const empty = programExportFixture()
    empty.data.workoutTemplates = []
    empty.data.templateExercises = []
    empty.data.programCycleOverrides = []
    await expect(importProgramJson(JSON.stringify(empty))).rejects.toThrow(/at least one program day/i)

    const incomplete = programExportFixture()
    incomplete.data.templateExercises = incomplete.data.templateExercises.filter(
      (exercise) => exercise.templateId === 'wt_first',
    )
    incomplete.data.programCycleOverrides = []
    await expect(importProgramJson(JSON.stringify(incomplete))).rejects.toThrow(
      /training day.*at least one exercise/i,
    )

    expect(await atomicDb.programs.toArray()).toEqual([existing])
    expect(await atomicDb.workoutTemplates.count()).toBe(0)
    expect(await atomicDb.templateExercises.count()).toBe(0)
    expect(await atomicDb.programCycleOverrides.count()).toBe(0)
    expect(atomicDb.transactionTables).toEqual([])
  })

  it('imports additively across source-id collisions and clears the foreign gym link', async () => {
    const localProgram = atomicProgramRecord({ id: 'prog_old', name: 'Local source' })
    const localTemplate = tpl({
      id: 'wt_first',
      name: 'Local day',
      source: 'manual',
      sourceWorkoutId: null,
      programId: localProgram.id,
      programOrderIndex: 0,
      programRevision: 0,
    })
    const localSlot = te({ id: 'te_first', templateId: localTemplate.id })
    const localOverride = buildProgramCycleOverrideRecord(
      localProgram.id,
      0,
      localSlot.id,
      localSlot,
      { now: 10, makeId: () => 'pco_old' },
    )
    await atomicDb.programs.put(localProgram)
    await atomicDb.workoutTemplates.put(localTemplate)
    await atomicDb.templateExercises.put(localSlot)
    await atomicDb.programCycleOverrides.put(localOverride)
    const before = await programSourceSnapshot()
    const fixture = programExportFixture()
    ;(fixture.data.program as unknown as Record<string, unknown>).gymProfileId =
      'gp_from_another_device'

    const importedId = await importProgramJson(JSON.stringify(fixture))

    expect(importedId).not.toBe(localProgram.id)
    expect(await atomicDb.programs.get(localProgram.id)).toEqual(before.programs[0])
    expect(await atomicDb.workoutTemplates.get(localTemplate.id)).toEqual(before.workoutTemplates[0])
    expect(await atomicDb.templateExercises.get(localSlot.id)).toEqual(before.templateExercises[0])
    expect(await atomicDb.programCycleOverrides.get(localOverride.id)).toEqual(
      before.programCycleOverrides[0],
    )
    expect(await atomicDb.programs.get(importedId)).toMatchObject({
      status: 'library',
      source: 'imported',
      gymProfileId: null,
    })
  })

  it('rejects a generated local-id collision instead of overwriting an existing program', async () => {
    const existing = atomicProgramRecord({ id: 'prog_collision', name: 'Do not overwrite' })
    await atomicDb.programs.put(existing)
    let sequence = 0
    idControl.make = (prefix) => prefix === 'prog' ? existing.id : `${prefix}_fresh_${++sequence}`

    await expect(importProgramJson(JSON.stringify(programExportFixture()))).rejects.toThrow(
      /already exists/i,
    )

    expect(await atomicDb.programs.toArray()).toEqual([existing])
    expect(await atomicDb.workoutTemplates.count()).toBe(0)
    expect(await atomicDb.templateExercises.count()).toBe(0)
    expect(await atomicDb.programCycleOverrides.count()).toBe(0)
  })

  it('rolls back every imported source row after a late pack write failure', async () => {
    const existing = atomicProgramRecord({ id: 'prog-existing', name: 'Keep me' })
    await atomicDb.programs.put(existing)
    const before = await programSourceSnapshot()
    atomicDb.failNext('programCycleOverrides', 'bulkAdd')

    await expect(importProgramJson(JSON.stringify(programExportFixture()))).rejects.toThrow(
      /injected programCycleOverrides\.bulkAdd failure/i,
    )

    expect(await programSourceSnapshot()).toEqual(before)
    expect(atomicTransactionTables()).toEqual([
      'programs',
      'workoutTemplates',
      'templateExercises',
      'programCycleOverrides',
      'customExercises',
    ])
  })

  it('imports custom program slots, cycle replacements, and focus intent as one remapped definition', () => {
    const fixture = programExportFixture()
    const custom = portableCustomExercise()
    fixture.data.customExercises = [custom]
    fixture.data.program.focusExerciseIds = [custom.id]
    fixture.data.templateExercises[0].exerciseId = custom.id
    fixture.data.programCycleOverrides[0].exerciseId = custom.id

    const exported = normalizeProgramExport(fixture)
    const result = buildImportedProgramRecords(exported, { now: 9000, makeId: idGen() })

    expect(result.customExercises).toMatchObject([
      { id: 'custom_2', name: 'Personal Export Press', isCustom: true, source: 'user' },
    ])
    expect(result.program.focusExerciseIds).toEqual(['custom_2'])
    expect(result.templateExercises.some((exercise) => exercise.exerciseId === 'custom_2')).toBe(true)
    expect(result.programCycleOverrides[0]?.exerciseId).toBe('custom_2')
    expect(result.templateExercises.some((exercise) => exercise.exerciseId === custom.id)).toBe(false)
  })

  it.each(portableCustomImportValidationCases)(
    'rejects %s before a portable program import writes anything',
    async (_name, mutate, error) => {
      const fixture = programExportFixture()
      mutate(fixture.data as unknown as Record<string, unknown>)
      const before = await backupSourceSnapshot()

      await expect(importProgramJson(JSON.stringify(fixture))).rejects.toThrow(error)

      expect(await backupSourceSnapshot()).toEqual(before)
      expect(atomicDb.transactionTables).toEqual([])
    },
  )

  it('round-trips program emphasis in portable exports while keeping legacy links fresh', () => {
    const base = programExportFixture()
    const fixture = {
      ...base,
      data: {
        ...base.data,
        program: {
          ...base.data.program,
          focusMuscleTargets: [
            { muscleGroupId: 9, points: 3 },
            { muscleGroupId: 1, points: 4 },
          ],
          deprioritizedMuscleGroupIds: [1, 4, 5, 6, 7, 8],
          focusExerciseIds: ['  bench  ', 'bench', 'squat', 'deadlift', 'press'],
        },
      },
    }
    const exported = normalizeProgramExport(fixture)
    expect(exported.data.program.focusMuscleTargets).toEqual([
      { muscleGroupId: 1, points: 2 },
      { muscleGroupId: 9, points: 3 },
    ])
    expect(exported.data.program.deprioritizedMuscleGroupIds).toEqual([4, 5, 6, 7, 8])
    expect(exported.data.program.focusExerciseIds).toEqual(['bench', 'squat', 'deadlift'])

    const imported = buildImportedProgramRecords(exported, { now: 9000, makeId: idGen() })
    expect(imported.program.focusMuscleTargets).toEqual([
      { muscleGroupId: 1, points: 2 },
      { muscleGroupId: 9, points: 3 },
    ])
    expect(imported.program.deprioritizedMuscleGroupIds).toEqual([4, 5, 6, 7, 8])
    expect(imported.program.focusExerciseIds).toEqual(['bench', 'squat', 'deadlift'])
  })

  it('rejects malformed portable program exports', () => {
    const wrongProgram = programExportFixture()
    wrongProgram.data.workoutTemplates[0].programId = 'other'
    expect(() => normalizeProgramExport(wrongProgram)).toThrow(/different program/i)

    const missingTemplate = programExportFixture()
    missingTemplate.data.templateExercises[0].templateId = 'missing'
    expect(() => normalizeProgramExport(missingTemplate)).toThrow(/missing template/i)

    const wrongKind = { ...programExportFixture(), kind: 'workout_template' }
    expect(() => normalizeProgramExport(wrongKind)).toThrow(/wrong kind/i)

    const wrongVersion = { ...programExportFixture(), version: 99 }
    expect(() => normalizeProgramExport(wrongVersion)).toThrow(/unsupported.*program version/i)

    expect(() => parseProgramExportJson('{nope')).toThrow(/not valid JSON/i)
  })

  it.each([
    ['workoutTemplates', 'workoutTemplates must be an array', (fixture: ReturnType<typeof programExportFixture>) => {
      ;(fixture.data as unknown as Record<string, unknown>).workoutTemplates = null
    }],
    ['templateExercises', 'templateExercises must be an array', (fixture: ReturnType<typeof programExportFixture>) => {
      ;(fixture.data as unknown as Record<string, unknown>).templateExercises = {}
    }],
    ['programCycleOverrides', 'programCycleOverrides must be an array', (fixture: ReturnType<typeof programExportFixture>) => {
      ;(fixture.data as unknown as Record<string, unknown>).programCycleOverrides = {}
    }],
  ])('rejects a non-array %s collection before import', (_label, message, mutate) => {
    const fixture = programExportFixture()
    mutate(fixture)

    expect(() => normalizeProgramExport(fixture)).toThrow(new RegExp(message, 'i'))
  })

  it('rejects program revision and cycle links that do not belong to the exported graph', () => {
    const mismatchedRevision = programExportFixture()
    ;(mismatchedRevision.data.workoutTemplates[0] as unknown as Record<string, unknown>).programRevision = 1
    expect(() => normalizeProgramExport(mismatchedRevision)).toThrow(/different program revision/i)

    const wrongProgram = programExportFixture()
    ;(wrongProgram.data.programCycleOverrides[0] as unknown as Record<string, unknown>).programId = 'other'
    expect(() => normalizeProgramExport(wrongProgram)).toThrow(/different program/i)

    const invalidCycle = programExportFixture()
    ;(invalidCycle.data.programCycleOverrides[0] as unknown as Record<string, unknown>).cycleIndex = 4
    expect(() => normalizeProgramExport(invalidCycle)).toThrow(/invalid cycle/i)

    const missingSlot = programExportFixture()
    ;(missingSlot.data.programCycleOverrides[0] as unknown as Record<string, unknown>).templateExerciseId = 'missing'
    expect(() => normalizeProgramExport(missingSlot)).toThrow(/missing template exercise/i)
  })

  it('rejects a portable program custom reference without its definition', () => {
    const fixture = programExportFixture()
    fixture.data.programCycleOverrides[0].exerciseId = 'custom_missing'

    expect(() => normalizeProgramExport(fixture)).toThrow(/missing custom exercise/i)
  })

  it('rejects a focus-lift custom reference without its definition', () => {
    const fixture = programExportFixture()
    fixture.data.program.focusExerciseIds = ['custom_missing']

    expect(() => normalizeProgramExport(fixture)).toThrow(/missing custom exercise/i)
  })

  it('rejects duplicate portable program source ids before import remapping', () => {
    const duplicateTemplate = programExportFixture()
    duplicateTemplate.data.workoutTemplates.push({ ...duplicateTemplate.data.workoutTemplates[0] })
    expect(() => normalizeProgramExport(duplicateTemplate)).toThrow(/duplicate program template/i)

    const duplicateExercise = programExportFixture()
    duplicateExercise.data.templateExercises.push({ ...duplicateExercise.data.templateExercises[0] })
    expect(() => normalizeProgramExport(duplicateExercise)).toThrow(/duplicate program template exercise/i)

    const duplicateOverride = programExportFixture()
    duplicateOverride.data.programCycleOverrides.push({
      ...duplicateOverride.data.programCycleOverrides[0],
    })
    expect(() => normalizeProgramExport(duplicateOverride)).toThrow(/duplicate program cycle override/i)
  })
})

/*
 * The `latest_logged` weight-adaptation path had no coverage at all, which is how it kept a
 * per-exercise full-table read for so long: the loop called a helper that materialised every
 * `ExerciseSet` and every `WorkoutExercise` once per template slot, so the cost grew with the
 * user's entire logging history. Reading once and mapping is only safe if the selection rules are
 * unchanged, so these pin the behaviour rather than the shape.
 */
describe('adaptTemplateExercisesToLatestLogged', () => {
  const asOf = 1_000
  const workoutExercises = [
    { id: 'we_old', exerciseId: 'bench' },
    { id: 'we_new', exerciseId: 'bench' },
    { id: 'we_future', exerciseId: 'bench' },
    { id: 'we_squat_warmup', exerciseId: 'squat' },
  ]
  const sets = [
    loggedSet({ id: 'a', workoutExerciseId: 'we_old', loggedAt: 100, weightKg: 60 }),
    loggedSet({ id: 'b', workoutExerciseId: 'we_new', loggedAt: 500, weightKg: 80 }),
    loggedSet({ id: 'c', workoutExerciseId: 'we_future', loggedAt: 5_000, weightKg: 999 }),
    loggedSet({ id: 'd', workoutExerciseId: 'we_squat_warmup', loggedAt: 400, weightKg: 40, isWarmup: true }),
  ]

  it('uses the most recent working weight for each slot', () => {
    const adapted = adaptTemplateExercisesToLatestLogged(
      [{ exerciseId: 'bench', targetWeightKg: 50 }],
      sets,
      workoutExercises,
      asOf,
    )
    expect(adapted[0].targetWeightKg).toBe(80)
  })

  it('ignores sets logged after the asOf boundary', () => {
    const adapted = adaptTemplateExercisesToLatestLogged(
      [{ exerciseId: 'bench', targetWeightKg: 50 }],
      sets,
      workoutExercises,
      asOf,
    )
    // 999kg was logged in the future relative to asOf and must not leak into the prescription.
    expect(adapted[0].targetWeightKg).not.toBe(999)
  })

  it('keeps the authored target when a slot has no usable history', () => {
    // squat has only a warm-up set, which is not a working weight.
    const adapted = adaptTemplateExercisesToLatestLogged(
      [{ exerciseId: 'squat', targetWeightKg: 70 }],
      sets,
      workoutExercises,
      asOf,
    )
    expect(adapted[0].targetWeightKg).toBe(70)
  })

  it('adapts every slot in one pass and does not mutate the input', () => {
    const input = [
      { exerciseId: 'bench', targetWeightKg: 50 },
      { exerciseId: 'squat', targetWeightKg: 70 },
    ]
    const adapted = adaptTemplateExercisesToLatestLogged(input, sets, workoutExercises, asOf)
    expect(adapted.map((a) => a.targetWeightKg)).toEqual([80, 70])
    expect(input.map((a) => a.targetWeightKg)).toEqual([50, 70])
  })
})
