import { beforeEach,describe,expect,it,vi } from 'vitest'

const { atomicDb, idControl, AtomicMemoryCollection } = await vi.hoisted(() => import('./testing/memoryDb'))

vi.mock('../db', async () =>
  (await import('./testing/memoryDb')).mockDbModule(await vi.importActual<typeof import('../db')>('../db')),
)

beforeEach(() => {
  idControl.make = null
})

import {
addExerciseToWorkout,addProgramDayFromTemplate,completeWorkout,createCustomExercise,
createPastWorkout,
createGeneratedWorkout,createStarterProgram,
createWorkoutFromOnDemand,
createWorkoutFromTemplate,
createWorkoutFromTemplateWithOptions,createWorkout,
deleteTemplate,deleteWorkout,exportWorkoutTemplateJson,
generateAndCreateWorkout,importWorkoutCsv,importWorkoutTemplateJson,logSet,moveProgramDay,moveTemplateExercise,removeTemplateExercise,renameTemplate,restoreProgram,
pauseWorkout,saveWorkoutAsTemplate,updateTemplateExercisePrescription
} from '../operations'
import { EXERCISES } from '../content'
import { DEFAULT_PLAN } from '../db'
import { listOnDemandWorkouts } from '../../lib/onDemandWorkouts'
import { listStarterPrograms } from '../../lib/starterPrograms'
import { toWorkoutCsv } from '../../lib/csv'
import * as generatorEngine from '../../engines/generator'
import type {
ExerciseSet,
SetSegment,
Workout,
WorkoutExercise,
WorkoutTemplate,
TemplateExercise,Program
} from '../../types'
import { computeRecovery,RECOVERY_CONFIG } from '../../engines/recovery'
import { computeStrength,STRENGTH_CONFIG } from '../../engines/strength'
import { computeWeeklyTargets,weekBounds } from '../../engines/targets'
import { GENERATOR_CONFIG } from '../../engines/generator'
import { WorkoutRequestBlockedError } from '../../lib/workoutRequestError'
import { loggedSet,we,tpl,te,generatedWorkout,ATOMIC_EXERCISE_ID,atomicWorkoutRecord,atomicProgramRecord,atomicSet,atomicTransactionTables,loggedSourceSnapshot,backupSourceSnapshot,row } from './testing/fixtures'

describe('database mutation atomicity', () => {
  beforeEach(() => {
    atomicDb.reset()
  })

  it('does not leave a workout shell or slots when generated creation fails', async () => {
    atomicDb.failNext('workoutExercises', 'bulkAdd')

    await expect(createGeneratedWorkout(generatedWorkout())).rejects.toThrow(
      /injected workoutExercises\.bulkAdd failure/i,
    )

    expect(await atomicDb.workouts.count()).toBe(0)
    expect(await atomicDb.workoutExercises.count()).toBe(0)
    expect(await atomicDb.exerciseSets.count()).toBe(0)
    expect(atomicTransactionTables()).toEqual(['workouts', 'workoutExercises'])
  })

  it('rejects an empty generator result before opening a workout transaction', async () => {
    await expect(createGeneratedWorkout(generatedWorkout({ exercises: [] }))).rejects.toThrow(
      /no eligible exercises matched.*no workout was created/i,
    )

    expect(await atomicDb.workouts.count()).toBe(0)
    expect(await atomicDb.workoutExercises.count()).toBe(0)
    expect(atomicDb.transactionTables).toEqual([])
  })

  it('explains, without a retryable generic error, when every picked muscle is still recovering', async () => {
    const now = Date.now()
    await atomicDb.workouts.add(atomicWorkoutRecord({ id: 'w-chest', status: 'completed', startedAt: now - 3_600_000, completedAt: now - 60_000 }))
    await atomicDb.workoutExercises.add(we({ id: 'we-chest', workoutId: 'w-chest', exerciseId: 'Barbell_Bench_Press_-_Medium_Grip' }))
    for (let setIndex = 0; setIndex < 16; setIndex += 1) {
      await atomicDb.exerciseSets.add(loggedSet({ id: `chest-${setIndex}`, workoutExerciseId: 'we-chest', setIndex, loggedAt: now - 120_000 }))
    }

    const attempt = generateAndCreateWorkout({ muscleGroupIds: [1] })
    await expect(attempt).rejects.toBeInstanceOf(WorkoutRequestBlockedError)
    await expect(attempt).rejects.toThrow(/^Chest \(\d+%\) is still recovering; picked muscles need 35% recovery/)
    expect(await atomicDb.workouts.where('status').equals('in_progress').count()).toBe(0)
  })

  it('rejects invalid Pick Muscles controls before creating any workout state', async () => {
    const historyRead = vi.spyOn(atomicDb.exerciseSets, 'where').mockImplementation(() => {
      throw new Error('history should not be read for invalid generator options')
    })
    try {
      await expect(generateAndCreateWorkout({ muscleGroupIds: [] })).rejects.toThrow(/at least one muscle/i)
      await expect(generateAndCreateWorkout({ muscleGroupIds: [999] })).rejects.toThrow(/canonical muscle-group ids/i)
      await expect(generateAndCreateWorkout('not-a-split-day' as unknown as Parameters<typeof generateAndCreateWorkout>[0])).rejects.toThrow(
        /unsupported workout split day/i,
      )
      await expect(generateAndCreateWorkout({ day: 'full', muscleGroupIds: [1] })).rejects.toThrow(
        /either a split day or explicit muscles/i,
      )
      await expect(generateAndCreateWorkout({ muscleGroupIds: [1], sessionDurationMin: 9 })).rejects.toThrow(/10 and 180/i)
      await expect(generateAndCreateWorkout({ muscleGroupIds: [1], sessionEquipment: [] })).rejects.toThrow(/at least one equipment/i)
      await expect(generateAndCreateWorkout({
        muscleGroupIds: [1],
        sessionEquipment: 'barbell' as unknown as string[],
      })).rejects.toThrow(/session equipment must be a list/i)
      await expect(generateAndCreateWorkout({
        muscleGroupIds: [1],
        sessionEquipment: [''],
      })).rejects.toThrow(/available equipment labels/i)
      await expect(generateAndCreateWorkout({
        muscleGroupIds: [1],
        sessionEquipment: [42 as unknown as string],
      })).rejects.toThrow(/available equipment labels/i)
      await expect(generateAndCreateWorkout({ muscleGroupIds: [1], sessionEquipment: ['missing machine'] })).rejects.toThrow(/not available/i)
      await expect(generateAndCreateWorkout({
        muscleGroupIds: [1],
        sessionBodyweightOnly: true,
        sessionEquipment: ['barbell'],
      })).rejects.toThrow(/either bodyweight-only mode or specific equipment/i)
    } finally {
      historyRead.mockRestore()
    }

    expect(await atomicDb.workouts.count()).toBe(0)
    expect(await atomicDb.workoutExercises.count()).toBe(0)
    expect(atomicDb.transactionTables).toEqual([])
  })

  it('accepts split-day shorthand and nullish options through the public generator entry point', async () => {
    const splitDayId = await generateAndCreateWorkout('full')
    expect(await atomicDb.workouts.get(splitDayId)).toMatchObject({
      id: splitDayId,
      name: 'Full Body',
      source: 'generated',
    })

    atomicDb.reset()
    const nullOptionsId = await generateAndCreateWorkout(
      null as unknown as Parameters<typeof generateAndCreateWorkout>[0],
    )
    expect(await atomicDb.workouts.get(nullOptionsId)).toMatchObject({
      id: nullOptionsId,
      name: 'Push Day',
      source: 'generated',
    })

    atomicDb.reset()
    const undefinedOptionsId = await generateAndCreateWorkout()
    expect(await atomicDb.workouts.get(undefinedOptionsId)).toMatchObject({
      id: undefinedOptionsId,
      name: 'Push Day',
      source: 'generated',
    })
  })

  it('de-duplicates valid session equipment before creating the generated workout', async () => {
    const workoutId = await generateAndCreateWorkout({
      muscleGroupIds: [1],
      sessionEquipment: ['barbell', 'barbell'],
    })

    const workout = await atomicDb.workouts.get(workoutId) as unknown as Workout
    expect(workout.generationReasons).toContain(
      'Session equipment was limited to barbell for this workout.',
    )
    expect(workout.generationReasons).not.toContain(
      'Session equipment was limited to barbell, barbell for this workout.',
    )
    expect(await atomicDb.workoutExercises.count()).toBeGreaterThan(0)
  })

  it('ignores a missing workout-exercise history row while generating a fresh workout', async () => {
    const orphanSet = loggedSet({
      id: 'orphan-generator-history-set',
      workoutExerciseId: 'missing-generator-history-slot',
      loggedAt: Date.now() - 1_000,
    })
    await atomicDb.exerciseSets.put(orphanSet)

    const workoutId = await generateAndCreateWorkout({ muscleGroupIds: [1] })

    expect(await atomicDb.workouts.get(workoutId)).toMatchObject({
      id: workoutId,
      source: 'generated',
      status: 'in_progress',
    })
    expect(await atomicDb.exerciseSets.get(orphanSet.id)).toEqual(orphanSet)
    expect(await atomicDb.workoutExercises.count()).toBeGreaterThan(0)
  })

  it.each([
    ['weight-only', { reps: null, weightKg: 120 }],
    ['timed row with stale reps and load', { reps: 8, weightKg: 120, durationS: 600 }],
  ] as const)('does not seed generator history from a %s CSV row', async (_kind, setFields) => {
    const exercise = EXERCISES.find((candidate) =>
      candidate.category === 'strength' &&
      candidate.muscles.some((muscle) => muscle.muscleGroupId === 1 && muscle.role === 'primary'),
    )
    if (!exercise) throw new Error('Expected a bundled primary chest strength exercise.')

    const importedAt = Date.parse('2026-09-26T12:00:00.000Z')
    const generateSpy = vi.spyOn(generatorEngine, 'generateWorkout')
    vi.useFakeTimers()
    vi.setSystemTime(importedAt + 60_000)
    try {
      const csv = toWorkoutCsv([row({
        date: '2026-09-26 12:00:00 +0000',
        loggedAt: importedAt,
        exercise: exercise.name,
        ...setFields,
      })])
      await expect(importWorkoutCsv(csv)).resolves.toMatchObject({ setsImported: 1 })

      await generateAndCreateWorkout({ muscleGroupIds: [1] })

      const generatorInput = generateSpy.mock.calls.at(-1)?.[0]
      expect(generatorInput?.lastWeightByExercise.has(exercise.id)).toBe(false)
      expect(generatorInput?.progressionByExercise?.has(exercise.id)).toBe(false)
    } finally {
      generateSpy.mockRestore()
      vi.useRealTimers()
    }
  })

  it('does not pass legacy timed rows with stale reps and load into generator progression', async () => {
    const exercise = EXERCISES.find((candidate) =>
      candidate.category === 'strength' &&
      candidate.muscles.some((muscle) => muscle.muscleGroupId === 1 && muscle.role === 'primary'),
    )
    if (!exercise) throw new Error('Expected a bundled primary chest strength exercise.')

    const now = Date.parse('2026-09-27T12:00:00.000Z')
    await atomicDb.planConfig.put({ ...DEFAULT_PLAN, goal: 'general' })
    const historyWorkoutId = 'w-generator-timed-history'
    const historySlotId = 'we-generator-timed-history'
    await atomicDb.workouts.put(atomicWorkoutRecord({
      id: historyWorkoutId,
      status: 'completed',
      startedAt: now - 3_000,
      completedAt: now - 500,
    }))
    await atomicDb.workoutExercises.put(we({
      id: historySlotId,
      workoutId: historyWorkoutId,
      exerciseId: exercise.id,
      targetSets: 1,
      targetReps: 8,
      targetWeightKg: 80,
    }))
    await atomicDb.exerciseSets.bulkPut([
      loggedSet({
        id: 'generator-history-working',
        workoutExerciseId: historySlotId,
        setIndex: 0,
        reps: 8,
        weightKg: 80,
        loggedAt: now - 2_000,
      }),
      loggedSet({
        id: 'generator-history-timed-legacy',
        workoutExerciseId: historySlotId,
        setIndex: 1,
        reps: 15,
        weightKg: 120,
        durationS: 60,
        setType: 'timed',
        loggedAt: now - 1_000,
      }),
      loggedSet({
        id: 'generator-history-duration-only',
        workoutExerciseId: historySlotId,
        setIndex: 2,
        reps: 15,
        weightKg: 120,
        durationS: 45,
        loggedAt: now - 500,
      }),
    ])

    const generateSpy = vi.spyOn(generatorEngine, 'generateWorkout')
    vi.useFakeTimers()
    vi.setSystemTime(now)
    try {
      await generateAndCreateWorkout({ muscleGroupIds: [1] })

      const history = generateSpy.mock.calls.at(-1)?.[0].progressionByExercise?.get(exercise.id)
      expect(history?.performance).toHaveLength(1)
      expect(history?.performance[0]).toMatchObject({ reps: 8, weightKg: 80 })
      expect(generateSpy.mock.calls.at(-1)?.[0].targetDeficit?.get(1)).toBeCloseTo(10 / 7)
    } finally {
      generateSpy.mockRestore()
      vi.useRealTimers()
    }
  })

  it('fetches history through a longer configured generator variability window', async () => {
    const now = 1_800_000_000_000
    const previousWindowDays = GENERATOR_CONFIG.recentExerciseWindowDays
    const longWindowDays = Math.max(
      RECOVERY_CONFIG.capacityWindowDays,
      STRENGTH_CONFIG.recencyWindowDays,
    ) + 1
    const cutoffSpy = vi.spyOn(AtomicMemoryCollection.prototype, 'aboveOrEqual')
    GENERATOR_CONFIG.recentExerciseWindowDays = longWindowDays
    vi.useFakeTimers()
    vi.setSystemTime(now)
    try {
      await generateAndCreateWorkout({ muscleGroupIds: [1] })

      expect(cutoffSpy).toHaveBeenCalledWith(now - longWindowDays * 86_400_000)
    } finally {
      GENERATOR_CONFIG.recentExerciseWindowDays = previousWindowDays
      vi.useRealTimers()
      cutoffSpy.mockRestore()
    }
  })

  it('applies one-session overrides without rewriting the saved plan', async () => {
    const savedPlan = {
      ...DEFAULT_PLAN,
      sessionDurationMin: 55,
      equipment: ['barbell', 'dumbbell'],
      bodyweightOnly: false,
    }
    await atomicDb.planConfig.put(savedPlan)
    const before = await atomicDb.planConfig.get('singleton')

    const workoutId = await generateAndCreateWorkout({
      muscleGroupIds: [1],
      sessionDurationMin: 30,
      sessionBodyweightOnly: true,
    })

    const workout = await atomicDb.workouts.get(workoutId) as unknown as Workout
    const slots = await atomicDb.workoutExercises.toArray() as unknown as WorkoutExercise[]
    expect(await atomicDb.planConfig.get('singleton')).toEqual(before)
    expect(workout).toMatchObject({
      id: workoutId,
      name: 'Chest Workout',
      source: 'generated',
      status: 'in_progress',
    })
    expect(workout.generationReasons).toEqual(expect.arrayContaining([
      'Session duration was set to 30 minutes for this workout.',
      'Session equipment was limited to bodyweight-only movements for this workout.',
    ]))
    expect(slots.length).toBeGreaterThan(0)
    expect(slots.every((slot) =>
      EXERCISES.find((exercise) => exercise.id === slot.exerciseId)?.equipment === 'body only'
    )).toBe(true)
  })

  it('does not create an activity-only shell when every selected muscle is too fatigued', async () => {
    const now = 1_800_000_000_000
    const chestExercise = EXERCISES.find((exercise) =>
      exercise.category === 'strength' &&
      exercise.muscles.some((muscle) => muscle.muscleGroupId === 1 && muscle.role === 'primary'),
    )
    if (!chestExercise) throw new Error('Expected a bundled primary chest exercise.')
    const historySlot = we({
      id: 'we-fatigued-chest',
      workoutId: 'w-fatigued-history',
      exerciseId: chestExercise.id,
    })
    const historySets = Array.from({ length: 4 }, (_, index) => loggedSet({
      id: `set-fatigued-chest-${index}`,
      workoutExerciseId: historySlot.id,
      setIndex: index,
      reps: 8,
      weightKg: 80,
      loggedAt: now - 1_000,
    }))
    await atomicDb.planConfig.put({ ...DEFAULT_PLAN, cardioEnabled: true })
    await atomicDb.workoutExercises.put(historySlot)
    await atomicDb.exerciseSets.bulkPut(historySets)

    vi.useFakeTimers()
    vi.setSystemTime(now)
    try {
      await expect(generateAndCreateWorkout({ muscleGroupIds: [1] })).rejects.toThrow(
        /^Chest \(\d+%\) is still recovering.*no workout was created/i,
      )
    } finally {
      vi.useRealTimers()
    }

    expect(await atomicDb.workouts.count()).toBe(0)
    expect(await atomicDb.workoutExercises.toArray()).toEqual([historySlot])
    expect(await atomicDb.exerciseSets.toArray()).toEqual(historySets)
  })

  it('starts an on-demand workout without mutating plans, programs, templates, or the catalog', async () => {
    const definition = listOnDemandWorkouts()[0]
    const savedPlan = { ...DEFAULT_PLAN, sessionDurationMin: 65 }
    const program = atomicProgramRecord({ id: 'prog-on-demand', status: 'active' })
    await atomicDb.planConfig.put(savedPlan)
    await atomicDb.programs.put(program)
    const catalogBefore = structuredClone(listOnDemandWorkouts())

    const workoutId = await createWorkoutFromOnDemand(definition.slug)

    const workout = await atomicDb.workouts.get(workoutId) as unknown as Workout
    const slots = await atomicDb.workoutExercises.toArray() as unknown as WorkoutExercise[]
    expect(workout).toMatchObject({ name: definition.name, source: 'template', status: 'in_progress' })
    expect(slots.map((slot) => slot.exerciseId)).toEqual(
      definition.exercises.map((exercise) => exercise.exerciseId),
    )
    expect(await atomicDb.exerciseSets.count()).toBe(0)
    expect(await atomicDb.workoutTemplates.count()).toBe(0)
    expect(await atomicDb.templateExercises.count()).toBe(0)
    expect(await atomicDb.planConfig.get('singleton')).toEqual(savedPlan)
    expect(await atomicDb.programs.get(program.id)).toEqual(program)
    expect(listOnDemandWorkouts()).toEqual(catalogBefore)
  })

  it('rejects unavailable on-demand requests and rolls back failed starts', async () => {
    await expect(createWorkoutFromOnDemand('not-a-real-workout')).rejects.toThrow(/not available/i)
    expect(await atomicDb.workouts.count()).toBe(0)
    expect(atomicDb.transactionTables).toEqual([])

    atomicDb.failNext('workoutExercises', 'bulkAdd')
    await expect(createWorkoutFromOnDemand(listOnDemandWorkouts()[0].slug)).rejects.toThrow(
      /injected workoutExercises\.bulkAdd failure/i,
    )
    expect(await atomicDb.workouts.count()).toBe(0)
    expect(await atomicDb.workoutExercises.count()).toBe(0)
    expect(atomicTransactionTables()).toEqual(['workouts', 'workoutExercises'])
  })

  it('creates repeated starter programs as independent linked plan graphs', async () => {
    const definition = listStarterPrograms()[0]
    const savedPlan = {
      ...DEFAULT_PLAN,
      focusMuscleTargets: [{ muscleGroupId: 1, points: 3 }],
      deprioritizedMuscleGroupIds: [4],
      focusExercisesEnabled: true,
      focusExerciseIds: [EXERCISES[0].id],
    }
    await atomicDb.planConfig.put(savedPlan)

    const firstId = await createStarterProgram(definition.slug)
    const secondId = await createStarterProgram(definition.slug)

    expect(secondId).not.toBe(firstId)
    const programs = await atomicDb.programs.toArray() as unknown as Program[]
    const templates = await atomicDb.workoutTemplates.toArray() as unknown as WorkoutTemplate[]
    const slots = await atomicDb.templateExercises.toArray() as unknown as TemplateExercise[]
    expect(programs).toHaveLength(2)
    // The first starter becomes active; a later one never displaces it.
    expect(programs.find((program) => program.id === firstId)?.status).toBe('active')
    expect(programs.find((program) => program.id === secondId)?.status).toBe('library')
    expect(templates).toHaveLength(definition.days.length * 2)
    expect(slots).toHaveLength(
      definition.days.reduce((total, day) => total + day.exercises.length, 0) * 2,
    )
    for (const program of programs) {
      const ownedTemplates = templates
        .filter((template) => template.programId === program.id)
        .sort((left, right) => (left.programOrderIndex ?? 0) - (right.programOrderIndex ?? 0))
      expect(ownedTemplates.map((template) => template.programOrderIndex)).toEqual(
        definition.days.map((_, index) => index),
      )
      expect(ownedTemplates.every((template) => template.programRevision === program.revision)).toBe(true)
      const ownedTemplateIds = new Set(ownedTemplates.map((template) => template.id))
      expect(slots.filter((slot) => ownedTemplateIds.has(slot.templateId))).toHaveLength(
        definition.days.reduce((total, day) => total + day.exercises.length, 0),
      )
      expect(program).toMatchObject({
        cycleCount: definition.cycleCount,
        workoutsPerWeek: definition.workoutsPerWeek,
        scheduleDays: definition.scheduleDays,
        sessionDurationMin: definition.sessionDurationMin,
        trainingSplit: definition.trainingSplit,
        goal: definition.goal,
        focusMuscleTargets: [{ muscleGroupId: 1, points: 3 }],
        deprioritizedMuscleGroupIds: [4],
        focusExerciseIds: [EXERCISES[0].id],
      })
    }
    expect(await atomicDb.planConfig.get('singleton')).toEqual(savedPlan)
    expect(await atomicDb.workouts.count()).toBe(0)
    expect(await atomicDb.exerciseSets.count()).toBe(0)
  })

  it('rolls back every starter-program source row after a late write failure', async () => {
    const definition = listStarterPrograms()[0]
    atomicDb.failNext('templateExercises', 'bulkAdd')

    await expect(createStarterProgram(definition.slug)).rejects.toThrow(
      /injected templateExercises\.bulkAdd failure/i,
    )

    expect(await atomicDb.programs.count()).toBe(0)
    expect(await atomicDb.workoutTemplates.count()).toBe(0)
    expect(await atomicDb.templateExercises.count()).toBe(0)
    expect(await atomicDb.workouts.count()).toBe(0)
    expect(await atomicDb.exerciseSets.count()).toBe(0)
    expect(atomicTransactionTables()).toEqual(['programs', 'workoutTemplates', 'templateExercises', 'gymProfiles'])
  })

  it('skips CSV rows already in history, so re-importing an export adds nothing', async () => {
    const csv = toWorkoutCsv([row(), row({ date: '2026-06-23 23:02:10 +0000', weightKg: 47.62799999999999 })])
    const first = await importWorkoutCsv(csv)
    expect(first.setsImported).toBeGreaterThan(0)
    expect(first.duplicateSetsSkipped).toBe(0)
    const before = await atomicDb.exerciseSets.toArray()

    const second = await importWorkoutCsv(csv)
    expect(second).toMatchObject({ setsImported: 0, workoutsCreated: 0, duplicateSetsSkipped: first.setsImported })
    expect(await atomicDb.exerciseSets.toArray()).toHaveLength(before.length)
  })

  it('keeps existing source rows when CSV import fails after creating its parent rows', async () => {
    const oldWorkout = atomicWorkoutRecord({ id: 'w-old-import' })
    const oldSlot = we({ id: 'we-old-import', workoutId: oldWorkout.id, exerciseId: ATOMIC_EXERCISE_ID })
    const oldSet = atomicSet(oldSlot.id)
    await atomicDb.workouts.put(oldWorkout)
    await atomicDb.workoutExercises.put(oldSlot)
    await atomicDb.exerciseSets.put(oldSet)
    const before = {
      workouts: await atomicDb.workouts.toArray(),
      workoutExercises: await atomicDb.workoutExercises.toArray(),
      exerciseSets: await atomicDb.exerciseSets.toArray(),
    }

    atomicDb.failNext('workoutExercises', 'bulkAdd')
    await expect(importWorkoutCsv(toWorkoutCsv([row()]))).rejects.toThrow(
      /injected workoutExercises\.bulkAdd failure/i,
    )

    expect(await atomicDb.workouts.toArray()).toEqual(before.workouts)
    expect(await atomicDb.workoutExercises.toArray()).toEqual(before.workoutExercises)
    expect(await atomicDb.exerciseSets.toArray()).toEqual(before.exerciseSets)
    expect(atomicTransactionTables()).toEqual(['workouts', 'workoutExercises', 'exerciseSets'])
  })

  it('rejects a CSV import whose fresh workout id collides, without overwriting the existing log', async () => {
    const existingWorkout = atomicWorkoutRecord({ id: 'w-import-collision', name: 'Keep this workout' })
    const existingSlot = we({ id: 'we-import-keep', workoutId: existingWorkout.id, exerciseId: ATOMIC_EXERCISE_ID })
    const existingSet = atomicSet(existingSlot.id)
    await atomicDb.workouts.put(existingWorkout)
    await atomicDb.workoutExercises.put(existingSlot)
    await atomicDb.exerciseSets.put(existingSet)
    const before = {
      workouts: await atomicDb.workouts.toArray(),
      workoutExercises: await atomicDb.workoutExercises.toArray(),
      exerciseSets: await atomicDb.exerciseSets.toArray(),
    }
    idControl.make = (prefix) => prefix === 'w' ? existingWorkout.id : `${prefix}_fresh`

    await expect(importWorkoutCsv(toWorkoutCsv([row()]))).rejects.toThrow(/already exists/i)

    expect(await atomicDb.workouts.toArray()).toEqual(before.workouts)
    expect(await atomicDb.workoutExercises.toArray()).toEqual(before.workoutExercises)
    expect(await atomicDb.exerciseSets.toArray()).toEqual(before.exerciseSets)
  })

  it('keeps create, log, and finish source rows unchanged when their writes fail', async () => {
    atomicDb.failNext('workouts', 'add')
    await expect(createWorkout('Failed manual workout')).rejects.toThrow(
      /injected workouts\.add failure/i,
    )
    expect(await atomicDb.workouts.count()).toBe(0)

    const workout = atomicWorkoutRecord({ id: 'w-log-finish' })
    const slot = we({ id: 'we-log-finish', workoutId: workout.id, exerciseId: ATOMIC_EXERCISE_ID })
    await atomicDb.workouts.put(workout)
    await atomicDb.workoutExercises.put(slot)

    atomicDb.failNext('exerciseSets', 'add')
    await expect(logSet(slot.id, { reps: 8, weightKg: 60 })).rejects.toThrow(
      /injected exerciseSets\.add failure/i,
    )
    expect(await atomicDb.exerciseSets.toArray()).toEqual([])

    atomicDb.failNext('workouts', 'update')
    await expect(completeWorkout(workout.id)).rejects.toThrow(/injected workouts\.update failure/i)
    expect((await atomicDb.workouts.get(workout.id))?.status).toBe('in_progress')

    await expect(logSet(slot.id, { reps: 8, weightKg: 60 })).resolves.toMatch(/^s_/)
    await completeWorkout(workout.id)
    expect((await atomicDb.workouts.get(workout.id))?.status).toBe('completed')
    expect(await atomicDb.exerciseSets.count()).toBe(1)
  })

  it('rejects fresh manual workout, slot, and set id collisions without overwriting source rows', async () => {
    const existingWorkout = atomicWorkoutRecord({ id: 'w-manual-collision', name: 'Keep this workout' })
    await atomicDb.workouts.put(existingWorkout)
    idControl.make = (prefix) => prefix === 'w' ? existingWorkout.id : `${prefix}_fresh`

    await expect(createWorkout('Colliding workout')).rejects.toThrow(/already exists/i)
    await expect(createPastWorkout('Colliding past workout', existingWorkout.startedAt ?? 1_700_000_000_000)).rejects.toThrow(
      /already exists/i,
    )
    expect(await atomicDb.workouts.toArray()).toEqual([existingWorkout])

    const existingSlot = we({ id: 'we-manual-collision', workoutId: existingWorkout.id })
    await atomicDb.workoutExercises.put(existingSlot)
    idControl.make = (prefix) => prefix === 'we' ? existingSlot.id : `${prefix}_fresh`

    await expect(addExerciseToWorkout(existingWorkout.id, ATOMIC_EXERCISE_ID)).rejects.toThrow(/already exists/i)
    expect(await atomicDb.workoutExercises.toArray()).toEqual([existingSlot])

    const existingSet = atomicSet(existingSlot.id, 1_700_000_000_001)
    await atomicDb.exerciseSets.put({ ...existingSet, id: 's-manual-collision' })
    idControl.make = (prefix) => prefix === 's' ? 's-manual-collision' : `${prefix}_fresh`

    await expect(logSet(existingSlot.id, { reps: 8, weightKg: 60 })).rejects.toThrow(/already exists/i)
    expect(await atomicDb.exerciseSets.toArray()).toEqual([{ ...existingSet, id: 's-manual-collision' }])
  })

  it('rejects a fresh custom-exercise id collision without replacing local content', async () => {
    const existing = { id: 'custom_exercise_collision', name: 'Keep this custom exercise' }
    await atomicDb.customExercises.put(existing)
    idControl.make = (prefix) => prefix === 'custom' ? existing.id : `${prefix}_fresh`

    await expect(createCustomExercise({
      name: 'Fresh collision exercise',
      level: 'intermediate',
      mechanic: 'compound',
      primaryMuscleGroupId: 1,
    })).rejects.toThrow(/already exists/i)

    expect(await atomicDb.customExercises.toArray()).toEqual([existing])
  })

  it('restores a deleted workout, slots, and sets when the final delete fails', async () => {
    const workout = atomicWorkoutRecord({ id: 'w-delete' })
    const firstSlot = we({ id: 'we-delete-a', workoutId: workout.id, exerciseId: ATOMIC_EXERCISE_ID })
    const secondSlot = we({ id: 'we-delete-b', workoutId: workout.id, orderIndex: 1, exerciseId: ATOMIC_EXERCISE_ID })
    const firstSet = { ...atomicSet(firstSlot.id), setType: 'drop' as const }
    const secondSet = atomicSet(secondSlot.id)
    const firstSegment: SetSegment = {
      id: 'segment-delete-a',
      exerciseSetId: firstSet.id,
      segmentIndex: 0,
      reps: 4,
      weightKg: 40,
      partialReps: null,
      rir: 2,
      hitFailure: false,
      restSeconds: 20,
      loggedAt: firstSet.loggedAt + 500,
    }
    await atomicDb.workouts.put(workout)
    await atomicDb.workoutExercises.bulkPut([firstSlot, secondSlot])
    await atomicDb.exerciseSets.bulkPut([firstSet, secondSet])
    await atomicDb.exerciseSetSegments.put(firstSegment)
    const before = {
      workouts: await atomicDb.workouts.toArray(),
      workoutExercises: await atomicDb.workoutExercises.toArray(),
      exerciseSets: await atomicDb.exerciseSets.toArray(),
      exerciseSetSegments: await atomicDb.exerciseSetSegments.toArray(),
    }

    atomicDb.failNext('workouts', 'delete')
    await expect(deleteWorkout(workout.id)).rejects.toThrow(/injected workouts\.delete failure/i)

    await expect(atomicDb.workouts.toArray()).resolves.toEqual(before.workouts)
    await expect(atomicDb.workoutExercises.toArray()).resolves.toEqual(before.workoutExercises)
    await expect(atomicDb.exerciseSets.toArray()).resolves.toEqual(before.exerciseSets)
    await expect(atomicDb.exerciseSetSegments.toArray()).resolves.toEqual(before.exerciseSetSegments)
    expect(atomicTransactionTables()).toEqual([
      'workouts',
      'workoutExercises',
      'exerciseSets',
      'exerciseSetSegments',
    ])

    // The surviving normalized source rows are enough to rebuild derived views; no persisted
    // recovery, strength, target, or volume row is needed to make the failed delete recoverable.
    const now = 1_700_000_000_000
    const sourceSets = (await atomicDb.exerciseSets.toArray()) as unknown as ExerciseSet[]
    const sourceSegments = (await atomicDb.exerciseSetSegments.toArray()) as unknown as SetSegment[]
    const exerciseIdByWe = new Map([
      [firstSlot.id, ATOMIC_EXERCISE_ID],
      [secondSlot.id, ATOMIC_EXERCISE_ID],
    ])
    const workoutIdByWe = new Map([
      [firstSlot.id, firstSlot.workoutId],
      [secondSlot.id, secondSlot.workoutId],
    ])
    const recoveryWithoutSegments = computeRecovery(sourceSets, exerciseIdByWe, {
      now,
      bodyweightKg: 80,
      experience: 'intermediate',
      workoutIdByWe,
    })
    const recovery = computeRecovery(sourceSets, exerciseIdByWe, {
      now,
      bodyweightKg: 80,
      experience: 'intermediate',
      workoutIdByWe,
      segmentsBySet: new Map([[firstSet.id, sourceSegments]]),
    })
    const strength = computeStrength(sourceSets, exerciseIdByWe, {
      now,
      bodyweightKg: 80,
    })
    const { start, end } = weekBounds(now)
    const targets = computeWeeklyTargets(sourceSets, exerciseIdByWe, {
      weekStart: start,
      weekEnd: end,
      goal: 'general',
    })
    expect(recovery.some((state) => state.fatigue > 0)).toBe(true)
    expect(recovery.reduce((sum, state) => sum + state.fatigue, 0)).toBeGreaterThan(
      recoveryWithoutSegments.reduce((sum, state) => sum + state.fatigue, 0),
    )
    expect(strength.perExercise.get(ATOMIC_EXERCISE_ID)).toBeGreaterThan(0)
    expect(targets.muscles.some((muscle) => muscle.completed > 0)).toBe(true)
  })

  it('refuses to discard a completed workout and preserves every source row', async () => {
    const workout = atomicWorkoutRecord({
      id: 'w-completed-discard',
      status: 'completed',
      completedAt: 1_700_000_100_000,
    })
    const slot = we({ id: 'we-completed-discard', workoutId: workout.id, exerciseId: ATOMIC_EXERCISE_ID })
    const set = atomicSet(slot.id)
    await atomicDb.workouts.put(workout)
    await atomicDb.workoutExercises.put(slot)
    await atomicDb.exerciseSets.put(set)
    const before = await loggedSourceSnapshot()

    await expect(deleteWorkout(workout.id)).rejects.toThrow(/completed workouts cannot be discarded/i)
    await expect(completeWorkout(workout.id)).rejects.toThrow(/completed workouts cannot be finished/i)
    await expect(pauseWorkout(workout.id)).rejects.toThrow(/completed workouts cannot be paused/i)

    expect(await loggedSourceSnapshot()).toEqual(before)
    expect(atomicTransactionTables()).toEqual(['workouts'])
  })

  it('does not leave a template without its slots when template save fails', async () => {
    const workout = atomicWorkoutRecord({ id: 'w-template', status: 'completed' })
    const slot = we({ id: 'we-template', workoutId: workout.id, exerciseId: ATOMIC_EXERCISE_ID })
    await atomicDb.workouts.put(workout)
    await atomicDb.workoutExercises.put(slot)
    const sourceBefore = await loggedSourceSnapshot()
    atomicDb.failNext('templateExercises', 'bulkAdd')

    await expect(saveWorkoutAsTemplate(workout.id)).rejects.toThrow(
      /injected templateExercises\.bulkAdd failure/i,
    )

    expect(await atomicDb.workoutTemplates.count()).toBe(0)
    expect(await atomicDb.templateExercises.count()).toBe(0)
    expect(await loggedSourceSnapshot()).toEqual(sourceBefore)
    expect(atomicTransactionTables()).toEqual(['workoutTemplates', 'templateExercises'])
  })

  it('rolls back a failed additive template import without changing an existing saved workout', async () => {
    const existing = tpl({ id: 'wt-existing-import', name: 'Existing saved workout' })
    const existingSlot = te({
      id: 'te-existing-import',
      templateId: existing.id,
      targetReps: 8,
      targetWeightKg: 60,
    })
    await atomicDb.workoutTemplates.put(existing)
    await atomicDb.templateExercises.put(existingSlot)
    const before = await backupSourceSnapshot()
    const importedTemplate = tpl({ id: 'wt-remote-import', name: 'Imported workout' })
    const importedText = JSON.stringify({
      app: 'HypertrophyOS',
      kind: 'workout_template',
      version: 1,
      exportedAt: 2_000,
      data: {
        template: importedTemplate,
        templateExercises: [te({ id: 'te-remote-import', templateId: importedTemplate.id })],
        customExercises: [],
      },
    })
    atomicDb.failNext('templateExercises', 'bulkAdd')

    await expect(importWorkoutTemplateJson(importedText)).rejects.toThrow(
      /injected templateExercises\.bulkAdd failure/i,
    )

    expect(await backupSourceSnapshot()).toEqual(before)
    expect(atomicTransactionTables()).toEqual(['workoutTemplates', 'templateExercises', 'customExercises'])
  })

  it('rejects a generated template id collision instead of overwriting an existing saved workout', async () => {
    const existing = tpl({ id: 'wt-template-collision', name: 'Do not overwrite' })
    const existingSlot = te({ id: 'te-template-collision', templateId: existing.id })
    await atomicDb.workoutTemplates.put(existing)
    await atomicDb.templateExercises.put(existingSlot)
    const before = await backupSourceSnapshot()
    let sequence = 0
    idControl.make = (prefix) => prefix === 'wt' ? existing.id : `${prefix}_fresh_${++sequence}`

    await expect(importWorkoutTemplateJson(JSON.stringify({
      app: 'HypertrophyOS',
      kind: 'workout_template',
      version: 1,
      exportedAt: 2_000,
      data: {
        template: tpl({ id: 'wt-remote-collision', name: 'Imported workout' }),
        templateExercises: [te({ id: 'te-remote-collision', templateId: 'wt-remote-collision' })],
        customExercises: [],
      },
    }))).rejects.toThrow(/already exists/i)

    expect(await backupSourceSnapshot()).toEqual(before)
    expect(atomicTransactionTables()).toEqual(['workoutTemplates', 'templateExercises', 'customExercises'])
  })

  it('rejects a fresh saved-workout id collision instead of overwriting an existing workout', async () => {
    const template = tpl({ id: 'wt-start-collision', name: 'Start collision' })
    const slot = te({ id: 'te-start-collision', templateId: template.id })
    const existing = atomicWorkoutRecord({ id: 'w-start-collision', name: 'Do not overwrite' })
    await atomicDb.workoutTemplates.put(template)
    await atomicDb.templateExercises.put(slot)
    await atomicDb.workouts.put(existing)
    const before = await loggedSourceSnapshot()
    idControl.make = (prefix) => prefix === 'w' ? existing.id : `${prefix}_fresh`

    await expect(createWorkoutFromTemplate(template.id)).rejects.toThrow(/already exists/i)

    expect(await loggedSourceSnapshot()).toEqual(before)
    expect(atomicTransactionTables()).toEqual(['workouts', 'workoutExercises'])
  })

  it('exports canonical timed prescriptions without mutating the saved source rows', async () => {
    const template = tpl({ id: 'wt-export-timed', name: 'Timed export' })
    const slot = te({
      id: 'te-export-timed',
      templateId: template.id,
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
    await atomicDb.workoutTemplates.put(template)
    await atomicDb.templateExercises.put(slot)

    const exported = JSON.parse(await exportWorkoutTemplateJson(template.id)) as {
      data: { templateExercises: TemplateExercise[] }
    }

    expect(exported.data.templateExercises[0]).toMatchObject({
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
    expect(await atomicDb.templateExercises.get(slot.id)).toEqual(slot)
  })

  it('applies saved-workout prescription edits only to future workouts and leaves history immutable', async () => {
    const template = tpl({ id: 'wt-future-only', name: 'Future only' })
    const templateSlot = te({
      id: 'te-future-only',
      templateId: template.id,
      targetReps: 8,
      targetWeightKg: 60,
    })
    const history = atomicWorkoutRecord({
      id: 'w-template-history',
      name: template.name,
      source: 'template',
      status: 'completed',
      completedAt: 1_700_000_100_000,
    })
    const historySlot = we({
      id: 'we-template-history',
      workoutId: history.id,
      exerciseId: templateSlot.exerciseId,
      targetReps: 8,
      targetWeightKg: 60,
    })
    const historySet = atomicSet(historySlot.id)
    await atomicDb.workoutTemplates.put(template)
    await atomicDb.templateExercises.put(templateSlot)
    await atomicDb.workouts.put(history)
    await atomicDb.workoutExercises.put(historySlot)
    await atomicDb.exerciseSets.put(historySet)
    const historyBefore = await loggedSourceSnapshot()

    await updateTemplateExercisePrescription(templateSlot.id, { targetReps: 10, targetWeightKg: 65 })
    const futureWorkoutId = await createWorkoutFromTemplate(template.id)
    const futureSlots = await atomicDb.workoutExercises.where('workoutId').equals(futureWorkoutId).toArray()

    expect(futureSlots).toHaveLength(1)
    expect(futureSlots[0]).toMatchObject({ targetReps: 10, targetWeightKg: 65 })
    expect(await atomicDb.workouts.get(history.id)).toEqual(historyBefore.workouts[0])
    expect(await atomicDb.workoutExercises.get(historySlot.id)).toEqual(historyBefore.workoutExercises[0])
    expect(await atomicDb.exerciseSets.get(historySet.id)).toEqual(historyBefore.exerciseSets[0])
    expect(await atomicDb.templateExercises.get(templateSlot.id)).toMatchObject({
      targetReps: 10,
      targetWeightKg: 65,
    })
  })

  it('continues current-recommendation starts from the latest workout prescription', async () => {
    const now = Date.now()
    const template = tpl({ id: 'wt-progression-repeat', name: 'Progression repeat' })
    const templateSlot = te({
      id: 'te-progression-repeat',
      templateId: template.id,
      targetSets: 3,
      targetReps: 8,
      targetWeightKg: 100,
      minReps: 8,
      maxReps: 15,
    })
    const history = atomicWorkoutRecord({
      id: 'w-progression-repeat-history',
      status: 'completed',
      startedAt: now - 10_000,
      completedAt: now - 5_000,
    })
    const historySlot = we({
      id: 'we-progression-repeat-history',
      workoutId: history.id,
      exerciseId: templateSlot.exerciseId,
      targetSets: 3,
      targetReps: 9,
      targetWeightKg: 100,
      minReps: 8,
      maxReps: 15,
    })
    const historySets = [0, 1, 2].map((setIndex) => loggedSet({
      id: `s-progression-repeat-${setIndex}`,
      workoutExerciseId: historySlot.id,
      setIndex,
      loggedAt: now - 4_000 + setIndex,
      reps: 9,
      weightKg: 100,
    }))
    await atomicDb.workoutTemplates.put(template)
    await atomicDb.templateExercises.put(templateSlot)
    await atomicDb.workouts.put(history)
    await atomicDb.workoutExercises.put(historySlot)
    await atomicDb.exerciseSets.bulkPut(historySets)

    const newWorkoutId = await createWorkoutFromTemplateWithOptions(template.id, {
      weightAdaptation: 'current_recommendation',
    })
    const newSlots = await atomicDb.workoutExercises.where('workoutId').equals(newWorkoutId).toArray()

    expect(newSlots).toHaveLength(1)
    expect(newSlots[0]).toMatchObject({
      targetSets: 3,
      targetReps: 10,
      targetWeightKg: 100,
      progressionAction: 'add_reps',
    })
    expect(await atomicDb.templateExercises.get(templateSlot.id)).toEqual(templateSlot)
    expect(await atomicDb.workoutExercises.get(historySlot.id)).toEqual(historySlot)
    expect(await atomicDb.exerciseSets.bulkGet(historySets.map((set) => set.id))).toEqual(historySets)
  })

  it('rejects standalone template mutators for program-owned days without changing plans or history', async () => {
    const operations: Array<{
      name: string
      invoke: (day: WorkoutTemplate, slots: TemplateExercise[]) => Promise<unknown>
    }> = [
      { name: 'rename', invoke: (day) => renameTemplate(day.id, 'Changed through the wrong surface') },
      { name: 'delete', invoke: (day) => deleteTemplate(day.id) },
      { name: 'move', invoke: (_day, slots) => moveTemplateExercise(slots[0].id, 1) },
      { name: 'remove', invoke: (_day, slots) => removeTemplateExercise(slots[0].id) },
      {
        name: 'prescription update',
        invoke: (_day, slots) => updateTemplateExercisePrescription(slots[0].id, { targetReps: 12 }),
      },
    ]

    for (const operation of operations) {
      atomicDb.reset()
      const program = atomicProgramRecord({ id: `prog-owned-${operation.name}` })
      const day = tpl({
        id: `wt-owned-${operation.name}`,
        programId: program.id,
        programOrderIndex: 0,
        programRevision: 0,
      })
      const slots = [
        te({ id: `te-owned-a-${operation.name}`, templateId: day.id, orderIndex: 0 }),
        te({ id: `te-owned-b-${operation.name}`, templateId: day.id, orderIndex: 1 }),
      ]
      const history = atomicWorkoutRecord({
        id: `w-owned-history-${operation.name}`,
        source: 'program',
        status: 'completed',
        completedAt: 1_700_000_100_000,
        programId: program.id,
        programTemplateId: day.id,
        programCycleIndex: 0,
      })
      const historySlot = we({
        id: `we-owned-history-${operation.name}`,
        workoutId: history.id,
        exerciseId: slots[0].exerciseId,
      })
      const historySet = atomicSet(historySlot.id)
      await atomicDb.programs.put(program)
      await atomicDb.workoutTemplates.put(day)
      await atomicDb.templateExercises.bulkPut(slots)
      await atomicDb.workouts.put(history)
      await atomicDb.workoutExercises.put(historySlot)
      await atomicDb.exerciseSets.put(historySet)
      const before = await backupSourceSnapshot()

      await expect(operation.invoke(day, slots), operation.name).rejects.toThrow(/program editor/i)
      expect(await backupSourceSnapshot(), operation.name).toEqual(before)
    }
  })

  it('rolls back program-day creation and reorder edits at their owning boundaries', async () => {
    const program = atomicProgramRecord({ id: 'prog-add-day' })
    const existingDay = tpl({
      id: 'wt-existing-day',
      programId: program.id,
      programOrderIndex: 0,
      programRevision: 0,
    })
    const sourceDay = tpl({ id: 'wt-source-day' })
    const sourceExercise = te({ id: 'te-source-day', templateId: sourceDay.id, exerciseId: ATOMIC_EXERCISE_ID })
    await atomicDb.programs.put(program)
    await atomicDb.workoutTemplates.bulkPut([existingDay, sourceDay])
    await atomicDb.templateExercises.put(sourceExercise)

    atomicDb.failNext('templateExercises', 'bulkAdd')
    await expect(addProgramDayFromTemplate(program.id, sourceDay.id)).rejects.toThrow(
      /injected templateExercises\.bulkAdd failure/i,
    )
    expect(await atomicDb.programs.toArray()).toEqual([program])
    expect(await atomicDb.workoutTemplates.toArray()).toEqual([existingDay, sourceDay])
    expect(await atomicDb.templateExercises.toArray()).toEqual([sourceExercise])
    expect(atomicTransactionTables()).toEqual(['programs', 'workoutTemplates', 'templateExercises'])

    atomicDb.reset()
    const reorderProgram = atomicProgramRecord({ id: 'prog-reorder' })
    const firstDay = tpl({
      id: 'wt-first-day',
      programId: reorderProgram.id,
      programOrderIndex: 0,
      programRevision: 0,
    })
    const secondDay = tpl({
      id: 'wt-second-day',
      programId: reorderProgram.id,
      programOrderIndex: 1,
      programRevision: 0,
    })
    await atomicDb.programs.put(reorderProgram)
    await atomicDb.workoutTemplates.bulkPut([firstDay, secondDay])
    atomicDb.failNext('programs', 'put')

    await expect(moveProgramDay(reorderProgram.id, secondDay.id, -1)).rejects.toThrow(
      /injected programs\.put failure/i,
    )
    expect(await atomicDb.programs.toArray()).toEqual([reorderProgram])
    expect(await atomicDb.workoutTemplates.toArray()).toEqual([firstDay, secondDay])
    expect(atomicTransactionTables()).toEqual(['programs', 'workoutTemplates'])
  })

  it('keeps an archived program archived when restore fails, then restores it normally', async () => {
    const archived = atomicProgramRecord({ id: 'prog-restore', status: 'archived' })
    await atomicDb.programs.put(archived)
    atomicDb.failNext('programs', 'put')

    await expect(restoreProgram(archived.id)).rejects.toThrow(/injected programs\.put failure/i)
    expect(await atomicDb.programs.get(archived.id)).toEqual(archived)
    expect(atomicTransactionTables()).toEqual(['programs'])

    await restoreProgram(archived.id)
    expect((await atomicDb.programs.get(archived.id))?.status).toBe('library')
  })
})
