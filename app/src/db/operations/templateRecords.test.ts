import { beforeEach,describe,expect,it,vi } from 'vitest'

const { idControl } = await vi.hoisted(() => import('./testing/memoryDb'))

vi.mock('../db', async () =>
  (await import('./testing/memoryDb')).mockDbModule(await vi.importActual<typeof import('../db')>('../db')),
)

beforeEach(() => {
  idControl.make = null
})

import {
buildDuplicatedProgramRecords,
buildDuplicatedProgramDayRecords,
buildDuplicatedTemplateRecords,
buildEmptyProgramDayRecord,
buildRestProgramDayRecord,
buildGeneratedProgramRecords,
buildRegeneratedProgramRecords,
buildStarterProgramRecords,buildOnDemandWorkoutRecords,
buildProgramRecord,
buildProgramDayRecordsFromTemplate,
buildProgramTemplateExerciseRecord,buildProgramRecordsFromTemplates,assertProgramCanBeRegenerated,buildTemplateFromWorkout,
buildWorkoutRecordsFromTemplate,moveProgramDayInList,removeProgramDayFromList
} from '../operations'
import { EXERCISES } from '../content'
import { listOnDemandWorkouts } from '../../lib/onDemandWorkouts'
import { listStarterPrograms } from '../../lib/starterPrograms'
import { idGen,we,tpl,te,generatedWorkout } from './testing/fixtures'

describe('buildTemplateFromWorkout', () => {
  it('copies prescription fields, reindexes order, mints fresh ids, links to template', () => {
    const wes = [
      we({
        id: 'a',
        orderIndex: 2,
        isFocus: true,
        supersetGroup: 1,
        targetSets: 4,
        targetReps: 8,
        targetWeightKg: 80,
        minReps: 6,
        maxReps: 10,
        progressionMode: 'weight_first',
        tempoNotes: '3-1-1',
        targetRir: 2,
        targetDurationS: 30,
        warmupSets: [{ reps: 5, weightKg: 40 }],
        restSeconds: 120,
      }),
      we({
        id: 'b',
        orderIndex: 5,
        exerciseId: EXERCISES[1].id,
        setType: 'amrap',
        minReps: 8,
        maxReps: 12,
        progressionMode: 'reps_first',
        tempoNotes: 'controlled eccentric',
      }),
    ]
    const { template, templateExercises } = buildTemplateFromWorkout(
      { name: '  Push Day  ', source: 'from_workout', sourceWorkoutId: 'w_origin', wes },
      { now: 1000, makeId: idGen() },
    )
    expect(template.id).toBe('wt_1')
    expect(template.name).toBe('Push Day') // trimmed
    expect(template.source).toBe('from_workout')
    expect(template.sourceWorkoutId).toBe('w_origin')
    expect(template.programId).toBeNull()
    expect(template.programOrderIndex).toBeNull()
    expect(template.createdAt).toBe(1000)
    expect(template.updatedAt).toBe(1000)

    expect(templateExercises).toHaveLength(2)
    expect(templateExercises.map((t) => t.orderIndex)).toEqual([0, 1]) // contiguous, source-sorted
    expect(templateExercises[0].templateId).toBe('wt_1')
    expect(templateExercises[0].isFocus).toBe(true)
    expect(templateExercises[0].supersetGroup).toBe(1)
    expect(templateExercises[0].targetReps).toBeNull()
    expect(templateExercises[0].targetWeightKg).toBeNull()
    expect(templateExercises[0].minReps).toBeNull()
    expect(templateExercises[0].maxReps).toBeNull()
    expect(templateExercises[0].progressionMode).toBeNull()
    expect(templateExercises[0].tempoNotes).toBeNull()
    expect(templateExercises[0].targetRir).toBeNull()
    expect(templateExercises[0].targetDurationS).toBe(30)
    expect(templateExercises[0].warmupSets).toBeNull()
    expect(templateExercises[0].restSeconds).toBe(120)
    expect(templateExercises[0].id).toBe('te_2') // fresh ids, minted after the template id
    expect(templateExercises[1].id).toBe('te_3')
    expect(templateExercises[1].minReps).toBe(8)
    expect(templateExercises[1].maxReps).toBe(12)
    expect(templateExercises[1].progressionMode).toBe('reps_first')
    expect(templateExercises[1].tempoNotes).toBe('controlled eccentric')
    expect(templateExercises[1].setType).toBe('amrap')
  })

  it('is total on an empty workout (no slots; the DB op rejects the save)', () => {
    const { template, templateExercises } = buildTemplateFromWorkout(
      { name: 'Empty', source: 'from_workout', sourceWorkoutId: 'w', wes: [] },
      { now: 1, makeId: idGen() },
    )
    expect(templateExercises).toHaveLength(0)
    expect(template.name).toBe('Empty')
  })

  it('falls back to a default name when blank', () => {
    const { template } = buildTemplateFromWorkout(
      { name: '   ', source: 'manual', sourceWorkoutId: null, wes: [we()] },
      { now: 1, makeId: idGen() },
    )
    expect(template.name).toBe('Template')
    expect(template.sourceWorkoutId).toBeNull()
  })

  it('treats a non-positive source duration as absent without erasing rep and load advice', () => {
    const { templateExercises } = buildTemplateFromWorkout(
      {
        name: 'Legacy rep workout',
        source: 'from_workout',
        sourceWorkoutId: 'w-legacy-duration',
        wes: [we({ targetDurationS: 0, targetReps: 8, targetWeightKg: 70, targetRir: 2 })],
      },
      { now: 1, makeId: idGen() },
    )

    expect(templateExercises[0]).toMatchObject({
      targetDurationS: null,
      targetReps: 8,
      targetWeightKg: 70,
      targetRir: 2,
    })
  })
})

describe('buildWorkoutRecordsFromTemplate', () => {
  it('creates an in-progress template workout with copied prescription and zero sets', () => {
    const template = tpl({ name: 'Leg Day' })
    const tes = [
      te({
        id: 't1',
        orderIndex: 1,
        targetWeightKg: 100,
        targetDurationS: 30,
        minReps: 4,
        maxReps: 8,
        progressionMode: 'weight_first',
        targetRir: 3,
        tempoNotes: 'pause at chest',
        roundDurationsS: [30, 45],
        roundRestSeconds: [60, 90],
        warmupSets: [{ reps: 5, weightKg: 50 }],
        isFocus: true,
      }),
      te({
        id: 't0',
        orderIndex: 0,
        exerciseId: EXERCISES[2].id,
        setType: 'backoff',
        targetRir: 4,
        minReps: 6,
        maxReps: 10,
        tempoNotes: 'controlled eccentric',
      }),
    ]
    const result = buildWorkoutRecordsFromTemplate(template, tes, { now: 5000, makeId: idGen() })

    expect(result.workout.id).toBe('w_1')
    expect(result.workout.status).toBe('in_progress')
    expect(result.workout.source).toBe('template')
    expect(result.workout.startedAt).toBe(5000)
    expect(result.workout.completedAt).toBeNull()
    expect(result.workout.name).toBe('Leg Day')
    expect(result.workout.programId).toBeNull()
    expect(result.workout.programTemplateId).toBeNull()
    expect(result.workout.programCycleIndex).toBeNull()

    // re-sorted by template orderIndex, then contiguous
    expect(result.workoutExercises.map((w) => w.exerciseId)).toEqual([
      EXERCISES[2].id,
      EXERCISES[0].id,
    ])
    expect(result.workoutExercises.map((w) => w.orderIndex)).toEqual([0, 1])
    expect(result.workoutExercises[0].targetRir).toBe(4)
    expect(result.workoutExercises[0].minReps).toBe(6)
    expect(result.workoutExercises[0].maxReps).toBe(10)
    expect(result.workoutExercises[0].progressionMode).toBeNull()
    expect(result.workoutExercises[0].tempoNotes).toBe('controlled eccentric')
    expect(result.workoutExercises[0].setType).toBe('backoff')
    expect(result.workoutExercises[1].targetDurationS).toBe(30)
    expect(result.workoutExercises[1].targetReps).toBeNull()
    expect(result.workoutExercises[1].targetWeightKg).toBeNull()
    expect(result.workoutExercises[1].targetRir).toBeNull()
    expect(result.workoutExercises[1].minReps).toBeNull()
    expect(result.workoutExercises[1].maxReps).toBeNull()
    expect(result.workoutExercises[1].progressionMode).toBeNull()
    expect(result.workoutExercises[1].tempoNotes).toBeNull()
    expect(result.workoutExercises[1].roundDurationsS).toEqual([30, 45])
    expect(result.workoutExercises[1].roundRestSeconds).toEqual([60, 90])
    expect(result.workoutExercises[1].warmupSets).toBeNull()
    expect(result.workoutExercises.every((w) => w.workoutId === 'w_1')).toBe(true)
    expect(result.workoutExercises.every((w) => w.progressionAction == null)).toBe(true)
    expect(result.workoutExercises.every((w) => w.progressionReasons.length === 0)).toBe(true)
    // A template is a plan, not a log: only workout + slots are produced, never ExerciseSet rows.
    expect(Object.keys(result)).toEqual(['workout', 'workoutExercises'])
  })

  it('rejects an empty template before creating an invalid workout shell', () => {
    expect(() => buildWorkoutRecordsFromTemplate(tpl(), [], { now: 5000, makeId: idGen() })).toThrow(
      /at least one exercise/i,
    )
  })

  it('preserves an unknown/deleted exerciseId verbatim (id is the source of truth)', () => {
    const result = buildWorkoutRecordsFromTemplate(
      tpl(),
      [te({ id: 't', exerciseId: 'Zzz_Deleted_Exercise_9000', orderIndex: 0 })],
      { now: 1, makeId: idGen() },
    )
    expect(result.workoutExercises).toHaveLength(1)
    expect(result.workoutExercises[0].exerciseId).toBe('Zzz_Deleted_Exercise_9000')
  })

  it('stamps program provenance when instantiating a program day', () => {
    const result = buildWorkoutRecordsFromTemplate(
      tpl({ id: 'wt_day', name: 'Upper', programId: 'prog_1', programOrderIndex: 0 }),
      [te({ id: 'te_day', templateId: 'wt_day', orderIndex: 0 })],
      {
        now: 6000,
        makeId: idGen(),
        source: 'program',
        programId: 'prog_1',
        programTemplateId: 'wt_day',
        programCycleIndex: 2,
      },
    )

    expect(result.workout).toMatchObject({
      source: 'program',
      programId: 'prog_1',
      programTemplateId: 'wt_day',
      programCycleIndex: 2,
    })
    expect(result.workoutExercises).toHaveLength(1)
  })

  it('never instantiates an explicit rest slot as a workout', () => {
    expect(() => buildWorkoutRecordsFromTemplate(tpl({ isRestDay: true }), [])).toThrow(
      /rest days do not create workouts/i,
    )
  })

  it('copies a current progression recommendation into the workout slot without changing the template', () => {
    const source = te({ id: 'te_progression', targetSets: 3, targetReps: 10, targetWeightKg: 60 })
    const recommendation = {
      targetSets: 3,
      targetReps: 11,
      targetWeightKg: 62.5,
      action: 'add_reps' as const,
      reasons: ['All working sets met the current target, so reps increase inside the range.'],
    }

    const result = buildWorkoutRecordsFromTemplate(tpl(), [source], {
      now: 6000,
      makeId: idGen(),
      progressionByTemplateExerciseId: new Map([[source.id, recommendation]]),
    })

    expect(result.workoutExercises[0]).toMatchObject({
      targetSets: 3,
      targetReps: 11,
      targetWeightKg: 62.5,
      progressionAction: 'add_reps',
      progressionReasons: recommendation.reasons,
    })
    expect(source).toMatchObject({ targetSets: 3, targetReps: 10, targetWeightKg: 60 })
  })
})

describe('buildOnDemandWorkoutRecords', () => {
  it('creates an ordinary template-sourced session with ordered prescriptions and no sets', () => {
    const definition = listOnDemandWorkouts()[0]
    const result = buildOnDemandWorkoutRecords(definition, { now: 7000, makeId: idGen() })

    expect(result.workout).toMatchObject({
      id: 'w_1',
      name: definition.name,
      source: 'template',
      status: 'in_progress',
      startedAt: 7000,
      programId: null,
      programTemplateId: null,
      programCycleIndex: null,
    })
    expect(result.workoutExercises).toHaveLength(definition.exercises.length)
    expect(result.workoutExercises.map((exercise) => exercise.orderIndex)).toEqual(
      definition.exercises.map((_, index) => index),
    )
    expect(result.workoutExercises.map((exercise) => exercise.exerciseId)).toEqual(
      definition.exercises.map((exercise) => exercise.exerciseId),
    )
    expect(result.workoutExercises[0].isFocus).toBe(true)
    expect(result.workoutExercises[0].targetSets).toBe(definition.exercises[0].targetSets)
    expect(result.workoutExercises[0].targetReps).toBe(definition.exercises[0].targetReps)
    expect(result.workoutExercises[0].targetDurationS).toBeNull()
    expect(result.workoutExercises[0].restSeconds).toBe(definition.exercises[0].restSeconds)
    expect(Object.keys(result)).toEqual(['workout', 'workoutExercises'])
  })

  it('carries a timed activity preset into the existing activity logger contract', () => {
    const definition = listOnDemandWorkouts().find((workout) => workout.slug === 'steady-cardio-starter')
    if (!definition) throw new Error('Expected the authored cardio preset.')

    const result = buildOnDemandWorkoutRecords(definition, { now: 7500, makeId: idGen() })

    expect(result.workoutExercises[0]).toMatchObject({
      targetSets: 1,
      targetReps: null,
      targetWeightKg: null,
      targetDurationS: 300,
      restSeconds: 30,
    })
    expect(result.workoutExercises.every((exercise) => exercise.targetDurationS === 300)).toBe(true)
  })
})

describe('buildStarterProgramRecords', () => {
  it('materializes editable program days with fresh links and no workout or log rows', () => {
    const definition = listStarterPrograms()[0]
    const result = buildStarterProgramRecords(
      definition,
      {
        gymProfileId: 'gp_home',
        deloadMode: 'last_cycle',
        focusExerciseIds: ['bench', 'squat', 'deadlift', 'press'],
      },
      { now: 8000, makeId: idGen() },
    )

    expect(result.program).toMatchObject({
      id: 'prog_1',
      name: definition.name,
      status: 'library',
      source: 'manual',
      workoutsPerWeek: definition.workoutsPerWeek,
      scheduleDays: definition.scheduleDays,
      gymProfileId: 'gp_home',
      deloadMode: 'last_cycle',
      focusExerciseIds: ['bench', 'squat', 'deadlift'],
      createdAt: 8000,
      updatedAt: 8000,
    })
    expect(result.workoutTemplates).toHaveLength(definition.days.length)
    expect(result.workoutTemplates.map((template) => template.programOrderIndex)).toEqual(
      definition.days.map((_, index) => index),
    )
    expect(result.workoutTemplates.every((template) => template.programId === 'prog_1')).toBe(true)
    expect(result.templateExercises).toHaveLength(
      definition.days.reduce((count, day) => count + day.exercises.length, 0),
    )
    expect(result.templateExercises.every((exercise) => exercise.targetWeightKg === null)).toBe(true)
    expect(Object.keys(result)).toEqual(['program', 'workoutTemplates', 'templateExercises'])
  })
})

describe('buildDuplicatedTemplateRecords', () => {
  it('mints a standalone copy with fresh ids, compact order, and reset provenance', () => {
    const source = tpl({
      id: 'wt_source',
      name: '  Upper Day  ',
      source: 'from_workout',
      sourceWorkoutId: 'w_source',
      programId: 'prog_source',
      programOrderIndex: 2,
      createdAt: 100,
      updatedAt: 200,
    })
    const sourceExercises = [
      te({
        id: 'te_late',
        templateId: 'wt_source',
        orderIndex: 4,
        exerciseId: EXERCISES[1].id,
        targetDurationS: 30,
        roundDurationsS: [30, 45, 60],
        roundRestSeconds: [15, 20, 25],
      }),
      te({ id: 'te_early', templateId: 'wt_source', orderIndex: 1, targetWeightKg: 70 }),
    ]

    const { template, templateExercises } = buildDuplicatedTemplateRecords(source, sourceExercises, {
      now: 9000,
      makeId: idGen(),
    })

    expect(template).toMatchObject({
      id: 'wt_1',
      name: 'Upper Day Copy',
      source: 'manual',
      sourceWorkoutId: null,
      programId: null,
      programOrderIndex: null,
      createdAt: 9000,
      updatedAt: 9000,
    })
    expect(templateExercises.map((item) => item.id)).toEqual(['te_2', 'te_3'])
    expect(templateExercises.map((item) => item.templateId)).toEqual(['wt_1', 'wt_1'])
    expect(templateExercises.map((item) => item.orderIndex)).toEqual([0, 1])
    expect(templateExercises.map((item) => item.exerciseId)).toEqual([
      EXERCISES[0].id,
      EXERCISES[1].id,
    ])
    expect(templateExercises[0].targetWeightKg).toBe(70)
    expect(templateExercises[1].targetReps).toBeNull()
    expect(templateExercises[1].targetWeightKg).toBeNull()
    expect(templateExercises[1].roundDurationsS).toEqual([30, 45, 60])
    expect(templateExercises[1].roundRestSeconds).toEqual([15, 20, 25])
  })
})

describe('buildDuplicatedProgramRecords', () => {
  function sourceProgram() {
    return buildProgramRecord(
      {
        name: '  Hypertrophy Block  ',
        notes: '  copy me  ',
        status: 'active',
        source: 'generated',
        cycleCount: 3,
        currentCycleIndex: 2,
        currentTemplateIndex: 1,
        workoutsPerWeek: 2,
        scheduleDays: [1, 4],
        sessionDurationMin: 50,
        trainingSplit: 'upper_lower',
        goal: 'build_muscle',
      },
      { now: 1000, makeId: idGen() },
    )
  }

  it('mints an independent library copy with fresh program, template, and slot ids', () => {
    const source = sourceProgram()
    source.id = 'prog_source'
    const sourceTemplates = [
      tpl({ id: 'wt_lower', name: 'Lower', programId: 'prog_source', programOrderIndex: 1 }),
      tpl({ id: 'wt_upper', name: 'Upper', programId: 'prog_source', programOrderIndex: 0 }),
    ]
    const sourceExercises = [
      te({ id: 'te_lower', templateId: 'wt_lower', orderIndex: 0, exerciseId: EXERCISES[1].id }),
      te({ id: 'te_upper', templateId: 'wt_upper', orderIndex: 0, exerciseId: EXERCISES[0].id }),
    ]

    const result = buildDuplicatedProgramRecords(source, sourceTemplates, sourceExercises, {
      now: 9000,
      makeId: idGen(),
    })

    expect(result.program).toMatchObject({
      id: 'prog_1',
      name: 'Hypertrophy Block Copy',
      notes: 'copy me',
      status: 'library',
      source: 'manual',
      currentCycleIndex: 0,
      currentTemplateIndex: 0,
      createdAt: 9000,
      updatedAt: 9000,
    })
    expect(result.workoutTemplates.map((template) => template.id)).toEqual(['wt_2', 'wt_3'])
    expect(result.workoutTemplates.map((template) => template.name)).toEqual(['Upper', 'Lower'])
    expect(result.workoutTemplates.map((template) => template.programId)).toEqual(['prog_1', 'prog_1'])
    expect(result.workoutTemplates.map((template) => template.programOrderIndex)).toEqual([0, 1])
    expect(result.workoutTemplates.every((template) => template.source === 'manual')).toBe(true)
    expect(result.workoutTemplates.every((template) => template.sourceWorkoutId == null)).toBe(true)
    expect(result.templateExercises.map((exercise) => exercise.id)).toEqual(['te_4', 'te_5'])
    expect(result.templateExercises.map((exercise) => exercise.templateId)).toEqual(['wt_2', 'wt_3'])
  })

  it('rejects a source slot that is not attached to a copied program day', () => {
    const source = sourceProgram()
    source.id = 'prog_source'
    expect(() =>
      buildDuplicatedProgramRecords(
        source,
        [tpl({ id: 'wt_day', programId: 'prog_source', programOrderIndex: 0 })],
        [te({ id: 'te_orphan', templateId: 'wt_missing' })],
      ),
    ).toThrow(/missing template/i)
  })
})

describe('buildProgramRecordsFromTemplates', () => {
  const input = {
    name: '  Four Week Split  ',
    notes: '  base block  ',
    cycleCount: 4,
    currentTemplateIndex: 99,
    workoutsPerWeek: 2,
    scheduleDays: [1, 4],
    sessionDurationMin: 50,
    trainingSplit: 'upper_lower' as const,
    goal: 'build_muscle' as const,
    gymProfileId: null,
    deloadMode: 'none' as const,
  }

  it('creates a program from standalone saved workouts with fresh day and slot ids', () => {
    const result = buildProgramRecordsFromTemplates(
      input,
      [
        tpl({ id: 'wt_upper', name: 'Upper', source: 'from_workout', sourceWorkoutId: 'w_old' }),
        tpl({ id: 'wt_lower', name: 'Lower' }),
      ],
      [
        te({ id: 'te_lower', templateId: 'wt_lower', orderIndex: 0, exerciseId: EXERCISES[2].id }),
        te({ id: 'te_upper_late', templateId: 'wt_upper', orderIndex: 4, exerciseId: EXERCISES[1].id }),
        te({ id: 'te_upper_early', templateId: 'wt_upper', orderIndex: 1, exerciseId: EXERCISES[0].id }),
      ],
      { now: 7000, makeId: idGen() },
    )

    expect(result.program).toMatchObject({
      id: 'prog_1',
      name: 'Four Week Split',
      notes: 'base block',
      status: 'library',
      source: 'manual',
      currentCycleIndex: 0,
      currentTemplateIndex: 1,
      createdAt: 7000,
      updatedAt: 7000,
    })
    expect(result.workoutTemplates.map((template) => template.id)).toEqual(['wt_2', 'wt_3'])
    expect(result.workoutTemplates.map((template) => template.name)).toEqual(['Upper', 'Lower'])
    expect(result.workoutTemplates.map((template) => template.programId)).toEqual(['prog_1', 'prog_1'])
    expect(result.workoutTemplates.map((template) => template.programOrderIndex)).toEqual([0, 1])
    expect(result.workoutTemplates.every((template) => template.source === 'manual')).toBe(true)
    expect(result.workoutTemplates.every((template) => template.sourceWorkoutId == null)).toBe(true)
    expect(result.templateExercises.map((exercise) => exercise.id)).toEqual(['te_4', 'te_5', 'te_6'])
    expect(result.templateExercises.map((exercise) => exercise.templateId)).toEqual(['wt_2', 'wt_2', 'wt_3'])
    expect(result.templateExercises.map((exercise) => exercise.exerciseId)).toEqual([
      EXERCISES[0].id,
      EXERCISES[1].id,
      EXERCISES[2].id,
    ])
    expect(result.templateExercises.map((exercise) => exercise.orderIndex)).toEqual([0, 1, 0])
  })

  it('rejects program-owned templates and empty source days', () => {
    expect(() =>
      buildProgramRecordsFromTemplates(
        input,
        [tpl({ id: 'wt_program', programId: 'prog_old', programOrderIndex: 0 })],
        [te({ templateId: 'wt_program' })],
      ),
    ).toThrow(/standalone/i)

    expect(() =>
      buildProgramRecordsFromTemplates(input, [tpl({ id: 'wt_empty' })], []),
    ).toThrow(/at least one exercise/i)
  })

  it('rejects empty, duplicate, and orphan source graphs with outcome-specific errors', () => {
    expect(() => buildProgramRecordsFromTemplates(input, [], [])).toThrow(/choose at least one saved workout/i)

    expect(() =>
      buildProgramRecordsFromTemplates(
        input,
        [tpl({ id: 'wt_duplicate' }), tpl({ id: 'wt_duplicate' })],
        [],
      ),
    ).toThrow(/days must be unique/i)

    expect(() =>
      buildProgramRecordsFromTemplates(
        input,
        [tpl({ id: 'wt_source' })],
        [te({ id: 'te_orphan-source', templateId: 'wt_missing' })],
      ),
    ).toThrow(/points to a missing template/i)

    expect(() =>
      buildProgramRecordsFromTemplates(
        input,
        [tpl({ id: 'wt_blank', name: '   ' })],
        [],
      ),
    ).toThrow(/program day "day" needs at least one exercise/i)
  })

  it('copies blank names and clears warm-ups for a timed source slot', () => {
    const sourceTemplate = tpl({
      id: 'wt_timed_blank',
      name: '   ',
      source: 'from_workout',
      sourceWorkoutId: 'w_timed_source',
    })
    const sourceExercise = te({
      id: 'te_timed_source',
      templateId: sourceTemplate.id,
      targetSets: 2,
      targetReps: null,
      targetWeightKg: null,
      targetDurationS: 30,
      roundDurationsS: [30, 45],
      roundRestSeconds: [10, 20],
      warmupSets: [{ reps: 5, weightKg: 20 }],
    })

    const result = buildProgramRecordsFromTemplates(
      input,
      [sourceTemplate],
      [sourceExercise],
      { now: 8000, makeId: idGen() },
    )

    expect(result.workoutTemplates[0]).toMatchObject({
      name: 'Day 1',
      source: 'manual',
      sourceWorkoutId: null,
      programId: result.program.id,
    })
    expect(result.templateExercises[0]).toMatchObject({
      targetDurationS: 30,
      targetReps: null,
      targetWeightKg: null,
      roundDurationsS: [30, 45],
      roundRestSeconds: [10, 20],
      warmupSets: null,
    })
    expect(sourceTemplate.name).toBe('   ')
    expect(sourceExercise.warmupSets).toEqual([{ reps: 5, weightKg: 20 }])
  })
})

describe('buildGeneratedProgramRecords', () => {
  const input = {
    name: '  Generated Block  ',
    notes: '  from current setup  ',
    cycleCount: 6,
    workoutsPerWeek: 2,
    scheduleDays: [1, 4],
    sessionDurationMin: 45,
    trainingSplit: 'upper_lower' as const,
    goal: 'build_muscle' as const,
    focusMuscleTargets: [{ muscleGroupId: 9, points: 3 }],
    deprioritizedMuscleGroupIds: [1, 2],
    gymProfileId: null,
    deloadMode: 'none' as const,
  }

  it('copies generated days into fresh program-owned templates and slots', () => {
    const result = buildGeneratedProgramRecords(
      input,
      [
        generatedWorkout({ name: 'Upper Body', notes: ['A recovery note.'] }),
        generatedWorkout({
          name: 'Lower Body',
          exercises: [
            {
              ...generatedWorkout().exercises[0],
              exerciseId: EXERCISES[1].id,
              isFocus: false,
              targetDurationS: 30,
              warmupSets: [{ reps: 5, weightKg: 20 }],
            },
          ],
        }),
      ],
      { now: 8000, makeId: idGen() },
    )

    expect(result.program).toMatchObject({
      id: 'prog_1',
      name: 'Generated Block',
      notes: 'from current setup',
      status: 'library',
      source: 'generated',
      currentCycleIndex: 0,
      currentTemplateIndex: 0,
      focusMuscleTargets: [{ muscleGroupId: 9, points: 3 }],
      deprioritizedMuscleGroupIds: [1, 2],
      createdAt: 8000,
      updatedAt: 8000,
    })
    expect(result.workoutTemplates.map((template) => template.id)).toEqual(['wt_2', 'wt_3'])
    expect(result.workoutTemplates.map((template) => template.name)).toEqual(['Upper Body', 'Lower Body'])
    expect(result.workoutTemplates.map((template) => template.source)).toEqual(['generated', 'generated'])
    expect(result.workoutTemplates.map((template) => template.programOrderIndex)).toEqual([0, 1])
    expect(result.workoutTemplates.map((template) => template.notes)).toEqual(['A recovery note.', null])
    expect(result.templateExercises.map((exercise) => exercise.id)).toEqual(['te_4', 'te_5'])
    expect(result.templateExercises.map((exercise) => exercise.templateId)).toEqual(['wt_2', 'wt_3'])
    expect(result.templateExercises.map((exercise) => exercise.exerciseId)).toEqual([
      EXERCISES[0].id,
      EXERCISES[1].id,
    ])
    expect(result.templateExercises[1]).toMatchObject({
      targetDurationS: 30,
      warmupSets: null,
    })
  })

  it('rejects an empty generated day before source records can be persisted', () => {
    expect(() => buildGeneratedProgramRecords(input, [generatedWorkout({ exercises: [] })])).toThrow(
      /no eligible exercises/i,
    )
  })

  it('rebuilds an existing generated program with the same program identity and reset pointer', () => {
    const source = buildProgramRecord(
      {
        ...input,
        name: 'Existing block',
        status: 'active',
        source: 'generated',
        currentCycleIndex: 2,
        currentTemplateIndex: 1,
        focusExerciseIds: ['bench', 'squat'],
      },
      { now: 1000, makeId: idGen() },
    )
    const result = buildRegeneratedProgramRecords(
      source,
      [generatedWorkout({ name: 'Regenerated day' })],
      { now: 9000, makeId: idGen() },
    )

    expect(result.program).toMatchObject({
      id: source.id,
      name: 'Existing block',
      status: 'active',
      source: 'generated',
      currentCycleIndex: 0,
      currentTemplateIndex: 0,
      focusExerciseIds: ['bench', 'squat'],
      createdAt: source.createdAt,
      updatedAt: 9000,
    })
    expect(result.workoutTemplates).toMatchObject([
      { id: 'wt_1', programId: source.id, source: 'generated', programOrderIndex: 0 },
    ])
    expect(result.templateExercises).toMatchObject([
      { id: 'te_2', templateId: 'wt_1', exerciseId: EXERCISES[0].id },
    ])
  })
})

describe('assertProgramCanBeRegenerated', () => {
  it('rejects only program states that cannot be regenerated', () => {
    expect(() => assertProgramCanBeRegenerated({ source: 'manual', status: 'library' })).toThrow(
      /only generated/i,
    )
    expect(() => assertProgramCanBeRegenerated({ source: 'generated', status: 'archived' })).toThrow(
      /restore/i,
    )
    expect(() => assertProgramCanBeRegenerated({ source: 'generated', status: 'completed' })).toThrow(
      /restart or duplicate/i,
    )
  })

  it('allows history and current-cycle edits so the operation can create a new revision', () => {
    expect(() => assertProgramCanBeRegenerated({ source: 'generated', status: 'library' })).not.toThrow()
  })
})

describe('program day editing helpers', () => {
  const days = () => [
    tpl({ id: 'wt_b', programId: 'prog_x', programOrderIndex: 1 }),
    tpl({ id: 'wt_a', programId: 'prog_x', programOrderIndex: 0 }),
    tpl({ id: 'wt_c', programId: 'prog_x', programOrderIndex: 2 }),
  ]

  it('moves a program day and compacts order indexes', () => {
    const moved = moveProgramDayInList(days(), 'wt_c', -1)
    expect(moved.map((item) => item.id)).toEqual(['wt_a', 'wt_c', 'wt_b'])
    expect(moved.map((item) => item.programOrderIndex)).toEqual([0, 1, 2])
  })

  it('keeps boundary moves valid and compact', () => {
    const moved = moveProgramDayInList(days(), 'wt_a', -1)
    expect(moved.map((item) => item.id)).toEqual(['wt_a', 'wt_b', 'wt_c'])
    expect(moved.map((item) => item.programOrderIndex)).toEqual([0, 1, 2])
  })

  it('rejects a missing program day', () => {
    expect(() => moveProgramDayInList(days(), 'wt_missing', 1)).toThrow(/program day/i)
  })

  it('duplicates a day after the source day with fresh slot ids', () => {
    const result = buildDuplicatedProgramDayRecords(
      days(),
      [
        te({ id: 'te_late', templateId: 'wt_b', orderIndex: 2, exerciseId: EXERCISES[1].id }),
        te({ id: 'te_early', templateId: 'wt_b', orderIndex: 0, exerciseId: EXERCISES[0].id }),
      ],
      'wt_b',
      { now: 8000, makeId: idGen() },
    )

    expect(result.duplicatedTemplateId).toBe('wt_1')
    expect(result.workoutTemplates.map((item) => item.id)).toEqual(['wt_a', 'wt_b', 'wt_1', 'wt_c'])
    expect(result.workoutTemplates.map((item) => item.programOrderIndex)).toEqual([0, 1, 2, 3])
    expect(result.workoutTemplates[2]).toMatchObject({
      id: 'wt_1',
      name: 'My Template Copy',
      source: 'manual',
      sourceWorkoutId: null,
      programId: 'prog_x',
      createdAt: 8000,
      updatedAt: 8000,
    })
    expect(result.templateExercises.map((item) => item.id)).toEqual(['te_2', 'te_3'])
    expect(result.templateExercises.map((item) => item.templateId)).toEqual(['wt_1', 'wt_1'])
    expect(result.templateExercises.map((item) => item.exerciseId)).toEqual([
      EXERCISES[0].id,
      EXERCISES[1].id,
    ])
    expect(result.templateExercises.map((item) => item.orderIndex)).toEqual([0, 1])
  })

  it('adds a standalone saved workout as a fresh program day', () => {
    const result = buildProgramDayRecordsFromTemplate(
      tpl({ id: 'wt_saved', name: 'Saved Upper', source: 'from_workout', sourceWorkoutId: 'w_old' }),
      [
        te({ id: 'te_late', templateId: 'wt_saved', orderIndex: 2, exerciseId: EXERCISES[1].id }),
        te({ id: 'te_early', templateId: 'wt_saved', orderIndex: 0, exerciseId: EXERCISES[0].id }),
      ],
      'prog_x',
      3,
      { now: 6000, makeId: idGen() },
    )

    expect(result.workoutTemplate).toMatchObject({
      id: 'wt_1',
      name: 'Saved Upper',
      source: 'manual',
      sourceWorkoutId: null,
      programId: 'prog_x',
      programOrderIndex: 3,
      createdAt: 6000,
      updatedAt: 6000,
    })
    expect(result.templateExercises.map((item) => item.id)).toEqual(['te_2', 'te_3'])
    expect(result.templateExercises.map((item) => item.templateId)).toEqual(['wt_1', 'wt_1'])
    expect(result.templateExercises.map((item) => item.exerciseId)).toEqual([
      EXERCISES[0].id,
      EXERCISES[1].id,
    ])
    expect(result.templateExercises.map((item) => item.orderIndex)).toEqual([0, 1])
  })

  it('does not add program-owned or empty saved workouts as days', () => {
    expect(() =>
      buildProgramDayRecordsFromTemplate(
        tpl({ id: 'wt_program', programId: 'prog_old', programOrderIndex: 0 }),
        [te({ templateId: 'wt_program' })],
        'prog_x',
        0,
      ),
    ).toThrow(/standalone/i)

    expect(() =>
      buildProgramDayRecordsFromTemplate(tpl({ id: 'wt_empty' }), [], 'prog_x', 0),
    ).toThrow(/at least one exercise/i)
  })

  it('removes a program day and compacts order indexes', () => {
    const removed = removeProgramDayFromList(days(), 'wt_b')
    expect(removed.map((item) => item.id)).toEqual(['wt_a', 'wt_c'])
    expect(removed.map((item) => item.programOrderIndex)).toEqual([0, 1])
  })

  it('does not remove the final program day', () => {
    expect(() => removeProgramDayFromList([tpl({ id: 'only', programId: 'prog_x' })], 'only')).toThrow(/at least one/i)
  })
})

describe('build-from-scratch program helpers', () => {
  it('builds an ordered empty manual day with a fallback name', () => {
    const day = buildEmptyProgramDayRecord(' prog_x ', '  ', 2, { now: 5000, makeId: idGen() })

    expect(day).toMatchObject({
      id: 'wt_1',
      name: 'Day 3',
      source: 'manual',
      sourceWorkoutId: null,
      programId: 'prog_x',
      programOrderIndex: 2,
      createdAt: 5000,
      updatedAt: 5000,
    })
  })

  it('builds an explicit rest slot with no exercise rows', () => {
    const day = buildRestProgramDayRecord(' prog_x ', '  ', 2, { now: 5000, makeId: idGen() })

    expect(day).toMatchObject({
      id: 'wt_1',
      name: 'Rest day',
      programId: 'prog_x',
      programOrderIndex: 2,
      isRestDay: true,
      createdAt: 5000,
      updatedAt: 5000,
    })
  })

  it('builds a standard manual slot with fresh linkage and starter prescription', () => {
    const slot = buildProgramTemplateExerciseRecord(
      ' wt_x ',
      ` ${EXERCISES[1].id} `,
      1,
      105,
      { makeId: idGen() },
    )

    expect(slot).toMatchObject({
      id: 'te_1',
      templateId: 'wt_x',
      exerciseId: EXERCISES[1].id,
      orderIndex: 1,
      isFocus: false,
      targetSets: 3,
      targetReps: 10,
      targetWeightKg: null,
      restSeconds: 105,
    })
    expect(slot.setType).toBeNull()
    expect(slot.targetDurationS).toBeNull()
  })

  it('requires ids for scratch authoring records', () => {
    expect(() => buildEmptyProgramDayRecord(' ', 'Day', 0)).toThrow(/program id/i)
    expect(() => buildProgramTemplateExerciseRecord('wt_x', ' ', 0, 90)).toThrow(/exercise id/i)
  })
})
