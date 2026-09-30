import { beforeEach,describe,expect,it,vi } from 'vitest'

const { atomicDb, idControl } = await vi.hoisted(() => import('./testing/memoryDb'))

vi.mock('../db', async () =>
  (await import('./testing/memoryDb')).mockDbModule(await vi.importActual<typeof import('../db')>('../db')),
)

beforeEach(() => {
  idControl.make = null
})

import {
buildProgramReplacementFromWorkout,
buildReplacedTemplateExercise,applyTemplateExercisePrescription,
applyProgramCycleOverride,
applyProgramCycleOverrides,
buildProgramCycleOverrideRecord,applyProgramTemplateExercisePrescriptionScope,getTemplateExercisesForProgramCycle,moveTemplateExerciseInList,removeProgramTemplateExerciseFromList,removeTemplateExerciseFromList,replaceProgramCycleExercise,updateProgramTemplateExercisePrescription
} from '../operations'
import { EXERCISES } from '../content'
import type {
ProgramCycleOverride
} from '../../types'
import { idGen,we,te,atomicTransactionTables,programSourceSnapshot,loggedSourceSnapshot,seedProgramDayEditorState } from './testing/fixtures'

describe('program cycle override scope boundaries', () => {
  beforeEach(() => {
    atomicDb.reset()
  })

  it('rejects a fresh cycle-override id collision without replacing another cycle\'s override', async () => {
    const { program, slotA2 } = await seedProgramDayEditorState()
    const prior = buildProgramCycleOverrideRecord(
      program.id,
      program.currentCycleIndex - 1,
      slotA2.id,
      { ...slotA2, targetSets: 6 },
      { now: 20, makeId: () => 'pco-collision-prior' },
    )
    await atomicDb.programCycleOverrides.put(prior)
    const overridesBefore = await atomicDb.programCycleOverrides.toArray()
    const programBefore = await atomicDb.programs.get(program.id)
    idControl.make = (prefix) => prefix === 'pco' ? prior.id : `${prefix}_fresh`

    await expect(updateProgramTemplateExercisePrescription(
      program.id,
      slotA2.id,
      { targetSets: 8 },
      'current_cycle',
    )).rejects.toThrow(/already exists/i)

    const replacementExerciseId = EXERCISES.find((exercise) => exercise.id !== slotA2.exerciseId)?.id
    if (!replacementExerciseId) throw new Error('Expected a replacement exercise fixture.')
    await expect(replaceProgramCycleExercise(program.id, slotA2.id, replacementExerciseId)).rejects.toThrow(
      /already exists/i,
    )

    expect(await atomicDb.programCycleOverrides.toArray()).toEqual(overridesBefore)
    expect(await atomicDb.programs.get(program.id)).toEqual(programBefore)
  })

  it('creates and composes only the current-cycle override while preserving adjacent cycles and history', async () => {
    const { program, dayA, slotA2 } = await seedProgramDayEditorState()
    const prior = buildProgramCycleOverrideRecord(
      program.id,
      program.currentCycleIndex - 1,
      slotA2.id,
      { ...slotA2, targetSets: 6 },
      { now: 20, makeId: () => 'pco-scope-prior' },
    )
    const future = buildProgramCycleOverrideRecord(
      program.id,
      program.currentCycleIndex + 1,
      slotA2.id,
      { ...slotA2, targetSets: 7 },
      { now: 40, makeId: () => 'pco-scope-future' },
    )
    await atomicDb.programCycleOverrides.bulkPut([prior, future])
    const sourceBefore = await atomicDb.templateExercises.toArray()
    const historyBefore = await loggedSourceSnapshot()

    await updateProgramTemplateExercisePrescription(
      program.id,
      slotA2.id,
      { targetSets: 8 },
      'current_cycle',
    )
    const created = (await atomicDb.programCycleOverrides.toArray()).find(
      (override) =>
        override.templateExerciseId === slotA2.id &&
        override.cycleIndex === program.currentCycleIndex,
    )
    expect(created).toMatchObject({ targetSets: 8, targetReps: slotA2.targetReps })

    await updateProgramTemplateExercisePrescription(
      program.id,
      slotA2.id,
      { targetReps: 6 },
      'current_cycle',
    )
    const composed = (await atomicDb.programCycleOverrides.toArray()).find(
      (override) =>
        override.templateExerciseId === slotA2.id &&
        override.cycleIndex === program.currentCycleIndex,
    )
    expect(composed).toMatchObject({
      id: created?.id,
      createdAt: created?.createdAt,
      targetSets: 8,
      targetReps: 6,
    })
    expect(await atomicDb.programCycleOverrides.get(prior.id)).toEqual(prior)
    expect(await atomicDb.programCycleOverrides.get(future.id)).toEqual(future)
    expect(await atomicDb.templateExercises.toArray()).toEqual(sourceBefore)
    expect(await loggedSourceSnapshot()).toEqual(historyBefore)

    const priorCycle = await getTemplateExercisesForProgramCycle(
      program.id,
      dayA.id,
      program.currentCycleIndex - 1,
    )
    const currentCycle = await getTemplateExercisesForProgramCycle(
      program.id,
      dayA.id,
      program.currentCycleIndex,
    )
    const futureCycle = await getTemplateExercisesForProgramCycle(
      program.id,
      dayA.id,
      program.currentCycleIndex + 1,
    )
    expect(priorCycle.find((slot) => slot.id === slotA2.id)?.targetSets).toBe(6)
    expect(currentCycle.find((slot) => slot.id === slotA2.id)).toMatchObject({
      targetSets: 8,
      targetReps: 6,
    })
    expect(futureCycle.find((slot) => slot.id === slotA2.id)?.targetSets).toBe(7)
    expect(atomicTransactionTables()).toEqual([
      'programs',
      'workoutTemplates',
      'templateExercises',
      'programCycleOverrides',
    ])
  })

  it('distinguishes null and populated timed schedules when deciding cycle overlays', async () => {
    const { program, slotA2, slotC } = await seedProgramDayEditorState()
    const nullSource = {
      ...slotA2,
      targetSets: 2,
      targetDurationS: 30,
      targetReps: null,
      targetWeightKg: null,
      roundDurationsS: null,
      roundRestSeconds: null,
    }
    const populatedSource = {
      ...slotC,
      targetSets: 2,
      targetDurationS: 30,
      targetReps: null,
      targetWeightKg: null,
      roundDurationsS: [30, 45],
      roundRestSeconds: [15, 20],
    }
    await atomicDb.templateExercises.bulkPut([nullSource, populatedSource])

    await updateProgramTemplateExercisePrescription(
      program.id,
      nullSource.id,
      { roundDurationsS: [30, 45], roundRestSeconds: [15, 20] },
      'current_cycle',
    )
    await updateProgramTemplateExercisePrescription(
      program.id,
      populatedSource.id,
      { roundDurationsS: null, roundRestSeconds: null },
      'current_cycle',
    )

    const overrides = await atomicDb.programCycleOverrides.toArray()
    expect(overrides.find((override) => override.templateExerciseId === nullSource.id)).toMatchObject({
      roundDurationsS: [30, 45],
      roundRestSeconds: [15, 20],
    })
    expect(overrides.find((override) => override.templateExerciseId === populatedSource.id)).toMatchObject({
      roundDurationsS: null,
      roundRestSeconds: null,
    })
  })

  it('compares timed schedules with unequal lengths even when other fields match', async () => {
    const { program, slotA2 } = await seedProgramDayEditorState()
    const source = {
      ...slotA2,
      targetSets: 3,
      targetDurationS: 30,
      targetReps: null,
      targetWeightKg: null,
      roundDurationsS: [30, 45],
      roundRestSeconds: [15, 20],
    }
    await atomicDb.templateExercises.put(source)

    await updateProgramTemplateExercisePrescription(
      program.id,
      source.id,
      { roundDurationsS: [30, 45, 60], roundRestSeconds: [15, 20, 25] },
      'current_cycle',
    )

    const override = (await atomicDb.programCycleOverrides.where('programId').equals(program.id).toArray())
      .find((row) => row.templateExerciseId === source.id)
    expect(override).toMatchObject({
      targetSets: 3,
      roundDurationsS: [30, 45, 60],
      roundRestSeconds: [15, 20, 25],
    })
  })

  it('compares equal-length timed schedules by their elements and removes a redundant overlay', async () => {
    const { program, slotA2 } = await seedProgramDayEditorState()
    const source = {
      ...slotA2,
      targetSets: 2,
      targetDurationS: 30,
      targetReps: null,
      targetWeightKg: null,
      roundDurationsS: [30, 45],
      roundRestSeconds: [15, 20],
    }
    await atomicDb.templateExercises.put(source)

    await updateProgramTemplateExercisePrescription(
      program.id,
      source.id,
      { roundDurationsS: [30, 50], roundRestSeconds: [15, 25] },
      'current_cycle',
    )
    const override = (await atomicDb.programCycleOverrides.where('programId').equals(program.id).toArray())
      .find((row) => row.templateExerciseId === source.id)
    expect(override).toMatchObject({
      roundDurationsS: [30, 50],
      roundRestSeconds: [15, 25],
    })

    await updateProgramTemplateExercisePrescription(
      program.id,
      source.id,
      { roundDurationsS: [30, 45], roundRestSeconds: [15, 20] },
      'current_cycle',
    )
    expect((await atomicDb.programCycleOverrides.where('programId').equals(program.id).toArray())
      .find((row) => row.templateExerciseId === source.id)).toBeUndefined()
  })

  it('deletes only a redundant current-cycle overlay when its prescription resets to the source', async () => {
    const { program, dayA, slotA1, overrideA, overrideB } = await seedProgramDayEditorState()
    const prior = buildProgramCycleOverrideRecord(
      program.id,
      program.currentCycleIndex - 1,
      slotA1.id,
      { ...slotA1, targetSets: 6 },
      { now: 20, makeId: () => 'pco-reset-prior' },
    )
    const future = buildProgramCycleOverrideRecord(
      program.id,
      program.currentCycleIndex + 1,
      slotA1.id,
      { ...slotA1, targetSets: 7 },
      { now: 40, makeId: () => 'pco-reset-future' },
    )
    await atomicDb.programCycleOverrides.bulkPut([prior, future])
    const sourceBefore = await atomicDb.templateExercises.toArray()
    const historyBefore = await loggedSourceSnapshot()

    await updateProgramTemplateExercisePrescription(
      program.id,
      slotA1.id,
      { targetSets: slotA1.targetSets },
      'current_cycle',
    )

    expect(await atomicDb.programCycleOverrides.get(overrideA.id)).toBeUndefined()
    expect(await atomicDb.programCycleOverrides.get(prior.id)).toEqual(prior)
    expect(await atomicDb.programCycleOverrides.get(future.id)).toEqual(future)
    expect(await atomicDb.programCycleOverrides.get(overrideB.id)).toEqual(overrideB)
    expect(await atomicDb.templateExercises.toArray()).toEqual(sourceBefore)
    expect(await loggedSourceSnapshot()).toEqual(historyBefore)
    const effective = await getTemplateExercisesForProgramCycle(
      program.id,
      dayA.id,
      program.currentCycleIndex,
    )
    expect(effective.find((slot) => slot.id === slotA1.id)).toEqual(slotA1)
  })

  it('keeps cycle-only exercise replacements scoped while allowing a return to the source movement', async () => {
    const { program, dayA, slotA1, overrideA } = await seedProgramDayEditorState()
    const replacementExerciseId = EXERCISES.find((exercise) => exercise.id !== slotA1.exerciseId)?.id
    if (!replacementExerciseId) throw new Error('Expected a replacement exercise fixture.')
    const prior = buildProgramCycleOverrideRecord(
      program.id,
      program.currentCycleIndex - 1,
      slotA1.id,
      { ...slotA1, targetSets: 6 },
      { now: 20, makeId: () => 'pco-replace-prior' },
    )
    const future = buildProgramCycleOverrideRecord(
      program.id,
      program.currentCycleIndex + 1,
      slotA1.id,
      { ...slotA1, targetSets: 7 },
      { now: 40, makeId: () => 'pco-replace-future' },
    )
    await atomicDb.programCycleOverrides.bulkPut([prior, future])
    const sourceBefore = await atomicDb.templateExercises.toArray()
    const historyBefore = await loggedSourceSnapshot()

    await replaceProgramCycleExercise(program.id, slotA1.id, replacementExerciseId)
    expect(await atomicDb.programCycleOverrides.get(overrideA.id)).toMatchObject({
      cycleIndex: program.currentCycleIndex,
      exerciseId: replacementExerciseId,
      targetSets: 5,
      targetWeightKg: null,
    })
    expect(await atomicDb.programCycleOverrides.get(prior.id)).toEqual(prior)
    expect(await atomicDb.programCycleOverrides.get(future.id)).toEqual(future)

    await replaceProgramCycleExercise(program.id, slotA1.id, slotA1.exerciseId)
    const returned = await atomicDb.programCycleOverrides.get(overrideA.id)
    expect(returned).toMatchObject({
      exerciseId: null,
      targetSets: 5,
      targetWeightKg: null,
    })
    expect(await atomicDb.templateExercises.toArray()).toEqual(sourceBefore)
    expect(await loggedSourceSnapshot()).toEqual(historyBefore)
    const effective = await getTemplateExercisesForProgramCycle(
      program.id,
      dayA.id,
      program.currentCycleIndex,
    )
    expect(effective.find((slot) => slot.id === slotA1.id)).toMatchObject({
      exerciseId: slotA1.exerciseId,
      targetSets: 5,
      targetWeightKg: null,
    })
  })

  it('applies selected-day and all-matching-slot edits without deleting any cycle overlay', async () => {
    const { program, dayA, slotA1, slotA2, slotC } = await seedProgramDayEditorState()
    const matchingSlot = {
      ...slotC,
      exerciseId: slotA1.exerciseId,
      targetSets: 2,
      targetReps: 6,
    }
    await atomicDb.templateExercises.put(matchingSlot)
    const matchingOverride = buildProgramCycleOverrideRecord(
      program.id,
      program.currentCycleIndex,
      matchingSlot.id,
      { ...matchingSlot, targetSets: 7 },
      { now: 35, makeId: () => 'pco-scope-matching' },
    )
    await atomicDb.programCycleOverrides.put(matchingOverride)
    const overlaysBefore = await atomicDb.programCycleOverrides.toArray()
    const historyBefore = await loggedSourceSnapshot()

    await updateProgramTemplateExercisePrescription(
      program.id,
      slotA1.id,
      { targetSets: 6 },
      'this_day',
    )
    expect(await atomicDb.templateExercises.get(slotA1.id)).toMatchObject({ ...slotA1, targetSets: 6 })
    expect(await atomicDb.templateExercises.get(matchingSlot.id)).toEqual(matchingSlot)
    expect(await atomicDb.programCycleOverrides.toArray()).toEqual(overlaysBefore)

    await updateProgramTemplateExercisePrescription(
      program.id,
      slotA1.id,
      { targetReps: 12 },
      'all_program',
    )
    expect(await atomicDb.templateExercises.get(slotA1.id)).toMatchObject({
      ...slotA1,
      targetSets: 6,
      targetReps: 12,
    })
    expect(await atomicDb.templateExercises.get(matchingSlot.id)).toMatchObject({
      ...matchingSlot,
      targetReps: 12,
    })
    expect(await atomicDb.templateExercises.get(slotA2.id)).toEqual(slotA2)
    expect(await atomicDb.programCycleOverrides.toArray()).toEqual(overlaysBefore)
    expect(await loggedSourceSnapshot()).toEqual(historyBefore)

    const effective = await getTemplateExercisesForProgramCycle(
      program.id,
      dayA.id,
      program.currentCycleIndex,
    )
    expect(effective.find((slot) => slot.id === slotA1.id)).toMatchObject({
      targetSets: 5,
      targetReps: slotA1.targetReps,
    })
    expect(atomicDb.transactionTables.slice(-2)).toEqual([
      ['programs', 'workoutTemplates', 'templateExercises', 'programCycleOverrides'],
      ['programs', 'workoutTemplates', 'templateExercises', 'programCycleOverrides'],
    ])
  })

  it('rejects invalid cycle, day, slot, and duplicate-override inputs without changing source rows', async () => {
    const { program, dayA, slotA1, overrideA } = await seedProgramDayEditorState()
    const beforeInvalid = await programSourceSnapshot()
    const historyBefore = await loggedSourceSnapshot()

    for (const invalidCycle of [-1, 1.5, program.cycleCount, Number.NaN]) {
      await expect(
        getTemplateExercisesForProgramCycle(program.id, dayA.id, invalidCycle),
      ).rejects.toThrow(/program cycle not found/i)
    }
    await expect(
      getTemplateExercisesForProgramCycle(program.id, 'missing-day', 0),
    ).rejects.toThrow(/program day not found/i)
    await expect(
      updateProgramTemplateExercisePrescription(program.id, 'missing-slot', { targetSets: 5 }),
    ).rejects.toThrow(/template exercise not found/i)
    await expect(
      replaceProgramCycleExercise(program.id, 'missing-slot', EXERCISES[1].id),
    ).rejects.toThrow(/template exercise not found/i)
    expect(await programSourceSnapshot()).toEqual(beforeInvalid)
    expect(await loggedSourceSnapshot()).toEqual(historyBefore)

    await atomicDb.programCycleOverrides.put({
      ...overrideA,
      id: 'pco-duplicate-current',
      targetSets: 9,
    })
    const beforeDuplicate = await programSourceSnapshot()
    await expect(
      getTemplateExercisesForProgramCycle(program.id, dayA.id, program.currentCycleIndex),
    ).rejects.toThrow(/duplicate program cycle override/i)
    await expect(
      updateProgramTemplateExercisePrescription(
        program.id,
        slotA1.id,
        { targetSets: 6 },
        'current_cycle',
      ),
    ).rejects.toThrow(/duplicate program cycle override/i)
    const replacementExerciseId = EXERCISES.find((exercise) => exercise.id !== slotA1.exerciseId)?.id
    if (!replacementExerciseId) throw new Error('Expected a replacement exercise fixture.')
    await expect(
      replaceProgramCycleExercise(program.id, slotA1.id, replacementExerciseId),
    ).rejects.toThrow(/duplicate program cycle override/i)
    expect(await programSourceSnapshot()).toEqual(beforeDuplicate)
    expect(await loggedSourceSnapshot()).toEqual(historyBefore)
  })
})

describe('program cycle prescription overlays', () => {
  it('materializes an effective overlay without changing the source slot', () => {
    const source = te({
      id: 'te_cycle',
      targetSets: 3,
      targetReps: 10,
      targetWeightKg: 60,
      minReps: 8,
      maxReps: 12,
      progressionMode: 'reps_first',
      tempoNotes: 'controlled',
      restSeconds: 90,
    })
    const override = buildProgramCycleOverrideRecord(
      'prog_1',
      2,
      source.id,
      { ...source, targetSets: 4, targetReps: 8, targetWeightKg: 65, restSeconds: 120 },
      { now: 9000, makeId: idGen() },
    )

    expect(override).toMatchObject({
      id: 'pco_1',
      programId: 'prog_1',
      cycleIndex: 2,
      templateExerciseId: source.id,
      targetSets: 4,
      targetReps: 8,
      targetWeightKg: 65,
      restSeconds: 120,
      createdAt: 9000,
      updatedAt: 9000,
    })
    const merged = applyProgramCycleOverride(source, override)
    expect(merged).toMatchObject({
      id: source.id,
      templateId: source.templateId,
      exerciseId: source.exerciseId,
      orderIndex: source.orderIndex,
      targetSets: 4,
      targetReps: 8,
      targetWeightKg: 65,
      restSeconds: 120,
    })
    expect(source.targetSets).toBe(3)
    expect(source.targetWeightKg).toBe(60)
  })

  it('materializes a cycle-only exercise replacement without changing slot metadata', () => {
    const source = te({
      id: 'te_cycle_replacement',
      exerciseId: 'bench',
      targetSets: 4,
      targetReps: 8,
      targetWeightKg: 80,
      isFocus: true,
      supersetGroup: 3,
      orderIndex: 2,
    })
    const replacement = {
      ...source,
      exerciseId: 'squat',
      setType: null,
      minReps: null,
      maxReps: null,
      targetWeightKg: null,
      targetDurationS: null,
      roundDurationsS: null,
      roundRestSeconds: null,
      warmupSets: null,
      tempoNotes: null,
    }
    const override = buildProgramCycleOverrideRecord(
      'prog_1',
      0,
      source.id,
      replacement,
      { now: 9000, makeId: idGen(), baseExerciseId: source.exerciseId },
    )

    expect(override.exerciseId).toBe('squat')
    expect(applyProgramCycleOverride(source, override)).toEqual({
      ...source,
      exerciseId: 'squat',
      setType: null,
      minReps: null,
      maxReps: null,
      targetWeightKg: null,
      targetDurationS: null,
      roundDurationsS: null,
      roundRestSeconds: null,
      warmupSets: null,
      tempoNotes: null,
    })
    expect(source.exerciseId).toBe('bench')
    expect(source.orderIndex).toBe(2)
    expect(source.supersetGroup).toBe(3)
  })

  it('merges only matching overlay slots and preserves base order', () => {
    const first = te({ id: 'te_first', orderIndex: 0 })
    const second = te({ id: 'te_second', orderIndex: 1, targetSets: 5 })
    const override: ProgramCycleOverride = {
      ...buildProgramCycleOverrideRecord('prog_1', 0, first.id, { ...first, targetSets: 6 }),
      id: 'pco_first',
    }

    expect(applyProgramCycleOverrides([first, second], [override])).toEqual([
      expect.objectContaining({ id: first.id, targetSets: 6 }),
      second,
    ])
  })

  it('rejects duplicate overlays for one slot instead of depending on array order', () => {
    const source = te({ id: 'te_duplicate_overlay' })
    const first = {
      ...buildProgramCycleOverrideRecord('prog_1', 0, source.id, { ...source, targetSets: 4 }),
      id: 'pco_duplicate_first',
    }
    const second = { ...first, id: 'pco_duplicate_second', targetSets: 5 }

    expect(() => applyProgramCycleOverrides([source], [first, second])).toThrow(
      /duplicate program cycle override/i,
    )
  })

  it('carries cycle-specific warm-up plans and inherits source plans for legacy overlays', () => {
    const source = te({
      warmupSets: [{ reps: 5, weightKg: 40 }],
    })
    const cyclePlan = { ...source, warmupSets: [{ reps: 3, weightKg: 60 }] }
    const override = buildProgramCycleOverrideRecord('prog_1', 0, source.id, cyclePlan)

    expect(override.warmupSets).toEqual([{ reps: 3, weightKg: 60 }])
    expect(applyProgramCycleOverride(source, override).warmupSets).toEqual([
      { reps: 3, weightKg: 60 },
    ])

    const legacyOverride: ProgramCycleOverride = { ...override }
    delete legacyOverride.warmupSets
    expect(applyProgramCycleOverride(source, legacyOverride).warmupSets).toEqual([
      { reps: 5, weightKg: 40 },
    ])

    const legacyTimedOverride: ProgramCycleOverride = {
      ...legacyOverride,
      targetDurationS: 30,
    }
    expect(applyProgramCycleOverride(source, legacyTimedOverride).warmupSets).toBeNull()
  })
})

describe('template exercise editing helpers', () => {
  const rows = () => [
    te({ id: 'te_b', templateId: 'wt_x', orderIndex: 1, exerciseId: EXERCISES[1].id }),
    te({ id: 'te_a', templateId: 'wt_x', orderIndex: 0, exerciseId: EXERCISES[0].id }),
    te({ id: 'te_c', templateId: 'wt_x', orderIndex: 2, exerciseId: EXERCISES[2].id }),
  ]

  it('moves a template exercise and compacts order indexes', () => {
    const moved = moveTemplateExerciseInList(rows(), 'te_c', -1)
    expect(moved.map((item) => item.id)).toEqual(['te_a', 'te_c', 'te_b'])
    expect(moved.map((item) => item.orderIndex)).toEqual([0, 1, 2])
  })

  it('keeps boundary moves valid and compact', () => {
    const moved = moveTemplateExerciseInList(rows(), 'te_a', -1)
    expect(moved.map((item) => item.id)).toEqual(['te_a', 'te_b', 'te_c'])
    expect(moved.map((item) => item.orderIndex)).toEqual([0, 1, 2])
  })

  it('removes a template exercise without allowing empty saved workouts', () => {
    const removed = removeTemplateExerciseFromList(rows(), 'te_b')
    expect(removed.map((item) => item.id)).toEqual(['te_a', 'te_c'])
    expect(removed.map((item) => item.orderIndex)).toEqual([0, 1])
    expect(() => removeTemplateExerciseFromList([te({ id: 'only' })], 'only')).toThrow(/at least one/i)
  })

  it('allows a program day to become empty while compacting its remaining slots', () => {
    const removed = removeProgramTemplateExerciseFromList(rows(), 'te_b')
    expect(removed.map((item) => item.id)).toEqual(['te_a', 'te_c'])
    expect(removed.map((item) => item.orderIndex)).toEqual([0, 1])
    expect(removeProgramTemplateExerciseFromList([te({ id: 'only' })], 'only')).toEqual([])
    expect(() => removeProgramTemplateExerciseFromList(rows(), 'te_missing')).toThrow(/program template exercise/i)
  })

  it('updates only future prescription fields and preserves the rest of the slot', () => {
    const source = te({
      isFocus: true,
      supersetGroup: 2,
      targetDurationS: 30,
      warmupSets: [{ reps: 5, weightKg: 40 }],
    })

    const updated = applyTemplateExercisePrescription(source, {
      targetSets: 5,
      targetReps: null,
      targetWeightKg: 72.5,
      restSeconds: 120,
    })

    expect(updated).toMatchObject({
      id: source.id,
      exerciseId: source.exerciseId,
      orderIndex: source.orderIndex,
      isFocus: true,
      supersetGroup: 2,
      targetSets: 5,
      targetReps: null,
      targetWeightKg: null,
      targetDurationS: 30,
      warmupSets: null,
      restSeconds: 120,
    })
    expect(source.targetSets).toBe(3)
    expect(source.targetReps).toBe(10)
  })

  it('normalizes authored ramps, caps them at four, and clears them for timed slots', () => {
    const source = te({
      targetDurationS: null,
      warmupSets: [{ reps: 3, weightKg: 20 }],
    })

    const authored = applyTemplateExercisePrescription(source, {
      warmupSets: [
        { reps: 4.4, weightKg: -5 },
        { reps: 3, weightKg: 20 },
        { reps: 2, weightKg: 30 },
        { reps: 1, weightKg: null },
        { reps: 1, weightKg: 40 },
      ],
    })

    expect(authored.warmupSets).toEqual([
      { reps: 4, weightKg: null },
      { reps: 3, weightKg: 20 },
      { reps: 2, weightKg: 30 },
      { reps: 1, weightKg: null },
    ])
    expect(source.warmupSets).toEqual([{ reps: 3, weightKg: 20 }])
    expect(applyTemplateExercisePrescription(authored, { targetDurationS: 30 }).warmupSets).toBeNull()
  })

  it('switches a slot between timed and rep-based prescriptions without retaining incompatible fields', () => {
    const source = te({
      targetSets: 3,
      targetReps: 8,
      targetWeightKg: 60,
      setType: 'backoff',
      minReps: 6,
      maxReps: 10,
      progressionMode: 'reps_first',
      tempoNotes: 'controlled eccentric',
      targetRir: 2,
      warmupSets: [{ reps: 5, weightKg: 40 }],
    })

    const timed = applyTemplateExercisePrescription(source, {
      targetDurationS: 30,
      roundDurationsS: [30, 35, 40],
      roundRestSeconds: [10, 15, 20],
      warmupSets: [{ reps: 3, weightKg: 20 }],
    })

    expect(timed).toMatchObject({
      targetSets: 3,
      targetReps: null,
      targetWeightKg: null,
      setType: null,
      minReps: null,
      maxReps: null,
      progressionMode: null,
      tempoNotes: null,
      targetRir: null,
      targetDurationS: 30,
      roundDurationsS: [30, 35, 40],
      roundRestSeconds: [10, 15, 20],
      warmupSets: null,
    })

    const repBased = applyTemplateExercisePrescription(timed, {
      targetDurationS: null,
      targetReps: 10,
      targetWeightKg: 65,
      setType: 'normal',
      minReps: 8,
      maxReps: 12,
      progressionMode: 'weight_first',
      tempoNotes: '2-1-2',
      targetRir: 1,
      warmupSets: [{ reps: 5, weightKg: 40 }],
    })

    expect(repBased).toMatchObject({
      targetReps: 10,
      targetWeightKg: 65,
      setType: 'normal',
      minReps: 8,
      maxReps: 12,
      progressionMode: 'weight_first',
      tempoNotes: '2-1-2',
      targetRir: 1,
      targetDurationS: null,
      roundDurationsS: null,
      roundRestSeconds: null,
      warmupSets: [{ reps: 5, weightKg: 40 }],
    })
    expect(source).toMatchObject({
      targetReps: 8,
      targetWeightKg: 60,
      setType: 'backoff',
      warmupSets: [{ reps: 5, weightKg: 40 }],
    })
  })

  it('clears nullable prescription fields and preserves a no-op patch as a value-equal copy', () => {
    const source = te({
      targetSets: 4,
      targetReps: 8,
      targetWeightKg: 70,
      setType: null,
      minReps: 6,
      maxReps: 10,
      targetRir: 2,
      tempoNotes: null,
      restSeconds: 120,
      roundDurationsS: null,
      roundRestSeconds: null,
      warmupSets: [{ reps: 5, weightKg: 40 }],
    })

    const cleared = applyTemplateExercisePrescription(
      te({ minReps: null, maxReps: null }),
      {
        targetSets: null,
        targetWeightKg: null,
        maxReps: null,
        targetRir: null,
        restSeconds: null,
      },
    )
    expect(cleared).toMatchObject({
      targetSets: null,
      targetWeightKg: null,
      minReps: null,
      maxReps: null,
      targetRir: null,
      restSeconds: null,
    })
    expect(() => applyTemplateExercisePrescription(te({ minReps: 6, maxReps: 10 }), { maxReps: null }))
      .toThrow(/set together/i)

    const unchanged = applyTemplateExercisePrescription(source, {})
    expect(unchanged).toEqual(source)
    expect(unchanged).not.toBe(source)
    expect(unchanged.warmupSets).not.toBe(source.warmupSets)
  })

  it('applies program prescription scope to the selected slot or matching exercise slots', () => {
    const source = [
      te({ id: 'te_a', templateId: 'wt_a', exerciseId: 'bench', targetSets: 3 }),
      te({ id: 'te_b', templateId: 'wt_b', exerciseId: 'bench', targetSets: 4 }),
      te({ id: 'te_c', templateId: 'wt_a', exerciseId: 'squat', targetSets: 6 }),
    ]

    const dayOnly = applyProgramTemplateExercisePrescriptionScope(
      source,
      'te_a',
      { targetSets: 5 },
      'this_day',
    )
    expect(dayOnly.map((slot) => slot.targetSets)).toEqual([5, 4, 6])
    expect(dayOnly[1]).toBe(source[1])
    expect(dayOnly[2]).toBe(source[2])

    const allProgram = applyProgramTemplateExercisePrescriptionScope(
      source,
      'te_a',
      { targetSets: 5 },
      'all_program',
    )
    expect(allProgram.map((slot) => slot.targetSets)).toEqual([5, 5, 6])
    expect(allProgram.map((slot) => slot.id)).toEqual(['te_a', 'te_b', 'te_c'])
    expect(allProgram[0]).not.toBe(source[0])
    expect(allProgram[1]).not.toBe(source[1])
    expect(allProgram[2]).toBe(source[2])
    expect(() =>
      applyProgramTemplateExercisePrescriptionScope(source, 'missing', { targetSets: 5 }),
    ).toThrow(/not found/i)
  })

  it('turns a template slot into fixed timed rounds and clears rep/load advice', () => {
    const source = te({
      targetSets: 3,
      targetReps: 10,
      targetWeightKg: 40,
      targetDurationS: null,
    })

    const updated = applyTemplateExercisePrescription(source, {
      targetSets: 6,
      targetDurationS: 45,
      targetReps: 12,
      targetWeightKg: 50,
    })

    expect(updated).toMatchObject({
      targetSets: 6,
      targetReps: null,
      targetWeightKg: null,
      targetDurationS: 45,
    })
    expect(() => applyTemplateExercisePrescription(source, { targetDurationS: 0 })).toThrow(/positive/i)
  })

  it('applies a bounded target RIR to rep-based slots and clears it for timed slots', () => {
    const source = te({ targetRir: null, targetDurationS: null })

    const updated = applyTemplateExercisePrescription(source, { targetRir: 2.6 })
    expect(updated.targetRir).toBe(3)
    expect(source.targetRir).toBeNull()

    const cleared = applyTemplateExercisePrescription(updated, { targetDurationS: 30 })
    expect(cleared.targetRir).toBeNull()
    expect(() => applyTemplateExercisePrescription(source, { targetRir: Number.NaN })).toThrow(/finite/i)
  })

  it('validates paired rep bounds and clears them for timed slots', () => {
    const source = te({ minReps: null, maxReps: null, targetDurationS: null })

    const updated = applyTemplateExercisePrescription(source, { minReps: 6, maxReps: 10 })
    expect(updated.minReps).toBe(6)
    expect(updated.maxReps).toBe(10)
    expect(source.minReps).toBeNull()
    expect(source.maxReps).toBeNull()

    expect(() => applyTemplateExercisePrescription(source, { minReps: 6 })).toThrow(/set together/i)
    expect(() => applyTemplateExercisePrescription(source, { minReps: 10, maxReps: 6 })).toThrow(/greater than/i)
    expect(() => applyTemplateExercisePrescription(source, { minReps: Number.NaN, maxReps: 10 })).toThrow(/finite/i)

    const timed = applyTemplateExercisePrescription(updated, { targetDurationS: 30 })
    expect(timed.minReps).toBeNull()
    expect(timed.maxReps).toBeNull()
  })

  it('validates and applies a per-slot progression mode', () => {
    const source = te({ progressionMode: null, targetDurationS: null })

    const updated = applyTemplateExercisePrescription(source, { progressionMode: 'weight_first' })
    expect(updated.progressionMode).toBe('weight_first')
    expect(source.progressionMode).toBeNull()

    const cleared = applyTemplateExercisePrescription(updated, { targetDurationS: 30 })
    expect(cleared.progressionMode).toBeNull()
    expect(() =>
      applyTemplateExercisePrescription(source, { progressionMode: 'unknown' as never }),
    ).toThrow(/progressionMode/i)
  })

  it('validates and applies a working-set default, clearing it for timed slots', () => {
    const source = te({ setType: null, targetDurationS: null })

    const updated = applyTemplateExercisePrescription(source, { setType: 'backoff' })
    expect(updated.setType).toBe('backoff')
    expect(source.setType).toBeNull()

    const cleared = applyTemplateExercisePrescription(updated, { targetDurationS: 30 })
    expect(cleared.setType).toBeNull()
    expect(() =>
      applyTemplateExercisePrescription(source, { setType: 'warmup' as never }),
    ).toThrow(/normal, backoff, amrap, drop, myo/i)
  })

  it('also accepts a drop or myo-rep default, seeding the standard/guided logger on a fresh workout', () => {
    const source = te({ setType: null, targetDurationS: null })

    expect(applyTemplateExercisePrescription(source, { setType: 'drop' }).setType).toBe('drop')
    expect(applyTemplateExercisePrescription(source, { setType: 'myo' }).setType).toBe('myo')
  })

  it('trims tempo notes for rep-based slots and clears them for timed slots', () => {
    const source = te({ tempoNotes: null, targetDurationS: null })

    const updated = applyTemplateExercisePrescription(source, { tempoNotes: ' 3-1-1 ' })
    expect(updated.tempoNotes).toBe('3-1-1')
    expect(source.tempoNotes).toBeNull()

    const blank = applyTemplateExercisePrescription(updated, { tempoNotes: '   ' })
    expect(blank.tempoNotes).toBeNull()

    const cleared = applyTemplateExercisePrescription(updated, { targetDurationS: 30 })
    expect(cleared.tempoNotes).toBeNull()
    expect(() =>
      applyTemplateExercisePrescription(source, { tempoNotes: 42 as never }),
    ).toThrow(/tempoNotes/i)
  })

  it('validates and applies one timed schedule value per planned round', () => {
    const source = te({
      targetSets: 3,
      targetReps: null,
      targetWeightKg: null,
      targetDurationS: 45,
    })

    const updated = applyTemplateExercisePrescription(source, {
      roundDurationsS: [30, 45, 60],
      roundRestSeconds: [15, 20, 25],
    })

    expect(updated.roundDurationsS).toEqual([30, 45, 60])
    expect(updated.roundRestSeconds).toEqual([15, 20, 25])
    expect(updated.roundDurationsS).not.toBe(source.roundDurationsS)
    expect(() =>
      applyTemplateExercisePrescription(source, { roundDurationsS: [30, 45] }),
    ).toThrow(/exactly 3/i)
    expect(() =>
      applyTemplateExercisePrescription(source, { roundRestSeconds: [15, -1, 25] }),
    ).toThrow(/non-negative/i)

    const cleared = applyTemplateExercisePrescription(updated, { targetDurationS: null })
    expect(cleared.roundDurationsS).toBeNull()
    expect(cleared.roundRestSeconds).toBeNull()
  })

  it('replaces a template exercise without transferring exercise-specific advice', () => {
    const source = te({
      isFocus: true,
      supersetGroup: 2,
      targetDurationS: 30,
      tempoNotes: 'old cue',
      warmupSets: [{ reps: 5, weightKg: 40 }],
    })

    const updated = buildReplacedTemplateExercise(source, 'replacement')

    expect(updated).toMatchObject({
      id: source.id,
      templateId: source.templateId,
      exerciseId: 'replacement',
      orderIndex: source.orderIndex,
      isFocus: true,
      supersetGroup: 2,
      targetSets: source.targetSets,
      targetReps: source.targetReps,
      targetWeightKg: null,
      targetDurationS: null,
      tempoNotes: null,
      warmupSets: null,
      restSeconds: source.restSeconds,
    })
    expect(source.exerciseId).toBe(EXERCISES[0].id)
    expect(() => buildReplacedTemplateExercise(source, source.exerciseId)).toThrow(/differ/i)
    expect(() => buildReplacedTemplateExercise(source, '  ')).toThrow(/required/i)
  })

  it('builds a program update only when the session replacement still matches its source slot', () => {
    const source = te({
      targetDurationS: 30,
      roundDurationsS: [30, 30, 30],
      roundRestSeconds: [15, 15, 15],
      warmupSets: [{ reps: 5, weightKg: 40 }],
    })

    const updated = buildProgramReplacementFromWorkout(
      source,
      we({ exerciseId: 'replacement' }),
      source.exerciseId,
    )

    expect(updated).toMatchObject({
      id: source.id,
      templateId: source.templateId,
      exerciseId: 'replacement',
      orderIndex: source.orderIndex,
      targetSets: source.targetSets,
      targetReps: source.targetReps,
      targetWeightKg: null,
      targetDurationS: null,
      roundDurationsS: null,
      roundRestSeconds: null,
      warmupSets: null,
    })
    expect(() =>
      buildProgramReplacementFromWorkout(source, we({ exerciseId: source.exerciseId }), source.exerciseId),
    ).toThrow(/replaced/i)
    expect(() =>
      buildProgramReplacementFromWorkout(source, we({ exerciseId: 'replacement' }), 'other'),
    ).toThrow(/match/i)
  })
})
