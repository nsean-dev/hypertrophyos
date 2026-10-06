import { beforeEach,describe,expect,it,vi } from 'vitest'

const { atomicDb, idControl } = await vi.hoisted(() => import('./testing/memoryDb'))

vi.mock('../db', async () =>
  (await import('./testing/memoryDb')).mockDbModule(await vi.importActual<typeof import('../db')>('../db')),
)

beforeEach(() => {
  idControl.make = null
})

import {
addSetSegment,
applyProgramReplacementFromWorkout,buildProgramCycleOverrideRecord,deleteSet,
deleteSetSegment,
deleteWorkout,exportWorkoutsCsv,importWorkoutCsv,listSetSegments,
logSet,
logGroupedSet,removeWorkoutExercise,setSegmentsBySet,replaceWorkoutExercise,updateSet,
updateSetSegment
} from '../operations'
import { EXERCISES } from '../content'
import type {
ExerciseSet,Workout,
WorkoutExercise
} from '../../types'
import { loggedSet,idGen,we,tpl,te,ATOMIC_EXERCISE_ID,atomicWorkoutRecord,atomicProgramRecord,atomicSet,atomicTransactionTables,programSourceSnapshot,loggedSourceSnapshot } from './testing/fixtures'

describe('grouped set child operations', () => {
  beforeEach(async () => {
    atomicDb.reset()
    idControl.make = idGen()
    await atomicDb.workouts.put(atomicWorkoutRecord({ id: 'w_x' }))
    await atomicDb.workoutExercises.put(we({ id: 'we1' }))
  })

  it('logs one parent and ordered child bouts in the same transaction with inherited timestamps', async () => {
    const id = await logGroupedSet('we1', { reps: 10, weightKg: 60, setType: 'drop', side: 'left', multiplier: 2, loggedAt: 5_000 }, [
      { reps: 6, weightKg: 40, partialReps: 2, restSeconds: 0 },
      { reps: 4, weightKg: 50, rir: 0, hitFailure: true, loggedAt: 5_100 },
    ])
    expect(await atomicDb.exerciseSets.toArray()).toEqual([expect.objectContaining({ id, setIndex: 0, side: 'left', multiplier: 2, reps: 10, setType: 'drop' })])
    expect(await listSetSegments(id)).toEqual([
      expect.objectContaining({ exerciseSetId: id, segmentIndex: 0, reps: 6, weightKg: 40, restSeconds: 0, loggedAt: 5_000 }),
      expect.objectContaining({ exerciseSetId: id, segmentIndex: 1, reps: 4, weightKg: 50, hitFailure: true, loggedAt: 5_100 }),
    ])
    expect((await listSetSegments(id)).every((bout) => !('side' in bout) && !('multiplier' in bout))).toBe(true)
    expect(atomicTransactionTables()).toEqual(['workouts', 'workoutExercises', 'exerciseSets', 'exerciseSetSegments'])
  })

  it.each(['ordinary', 'grouped'] as const)(
    'rejects a stale %s set submission after its workout slot is removed',
    async (kind) => {
      await removeWorkoutExercise('we1')

      const log = kind === 'ordinary'
        ? logSet('we1', { reps: 8, weightKg: 60 })
        : logGroupedSet('we1', { reps: 8, weightKg: 60, setType: 'drop' }, [{ reps: 4, weightKg: 40 }])
      await expect(log).rejects.toThrow(/exercise slot.*not found/i)

      expect(await atomicDb.workoutExercises.get('we1')).toBeUndefined()
      expect(await atomicDb.exerciseSets.toArray()).toEqual([])
      expect(await atomicDb.exerciseSetSegments.toArray()).toEqual([])
      expect(atomicTransactionTables()).toEqual(kind === 'ordinary'
        ? ['workouts', 'workoutExercises', 'exerciseSets']
        : ['workouts', 'workoutExercises', 'exerciseSets', 'exerciseSetSegments'])
    },
  )

  it('preserves earlier sets and all-or-nothing writes after a child persistence failure', async () => {
    const first = await logSet('we1', { reps: 8, weightKg: 60 })
    const before = await atomicDb.exerciseSets.toArray()
    atomicDb.failNext('exerciseSetSegments', 'bulkAdd')
    await expect(logGroupedSet('we1', { reps: 8, setType: 'myo' }, [{ reps: 4 }])).rejects.toThrow(/injected/i)
    expect(await atomicDb.exerciseSets.toArray()).toEqual(before)
    expect(await atomicDb.exerciseSetSegments.toArray()).toEqual([])
    expect(await atomicDb.exerciseSets.get(first)).toBeDefined()
  })

  it('rejects a fresh grouped-parent id collision without replacing the existing set', async () => {
    const existing = loggedSet({ id: 's-grouped-collision', workoutExerciseId: 'we1' })
    await atomicDb.exerciseSets.put(existing)
    const before = await atomicDb.exerciseSets.toArray()
    idControl.make = (prefix) => prefix === 's' ? existing.id : `${prefix}_fresh`

    await expect(logGroupedSet('we1', { reps: 8, setType: 'drop' }, [{ reps: 4 }])).rejects.toThrow(
      /already exists/i,
    )

    expect(await atomicDb.exerciseSets.toArray()).toEqual(before)
    expect(await atomicDb.exerciseSetSegments.toArray()).toEqual([])
  })

  it('captures parent and child input before asynchronous work begins', async () => {
    const data: Partial<ExerciseSet> = { reps: 8, setType: 'drop' }
    const bouts = [{ reps: 4, weightKg: 20 }]
    const pending = logGroupedSet('we1', data, bouts)
    data.reps = 99
    bouts[0].reps = 0
    bouts.push({ reps: 2, weightKg: 10 })
    const id = await pending
    expect((await atomicDb.exerciseSets.get(id))?.reps).toBe(8)
    expect(await listSetSegments(id)).toEqual([expect.objectContaining({ reps: 4, weightKg: 20 })])
  })

  it('validates every bout before any source write, including invalid optional values', async () => {
    for (const invalid of [{ reps: 0 }, { reps: 2.5 }, { reps: 3, weightKg: Infinity }, { reps: 3, rir: 11 }, { reps: 3, restSeconds: -1 }, { reps: 3, loggedAt: -1 }]) {
      await expect(logGroupedSet('we1', { reps: 8, setType: 'drop' }, [{ reps: 5 }, invalid])).rejects.toThrow()
      expect(await atomicDb.exerciseSets.count()).toBe(0)
      expect(await atomicDb.exerciseSetSegments.count()).toBe(0)
    }
    for (const invalid of [{ reps: 0, setType: 'drop' as const }, { reps: 8, setType: 'normal' as const }, { reps: 8, setType: 'myo' as const, isWarmup: true }, { reps: 8, setType: 'drop' as const, durationS: 10 }]) {
      await expect(logGroupedSet('we1', invalid, [{ reps: 3 }])).rejects.toThrow()
    }
    await expect(logGroupedSet('we1', { reps: 8, setType: 'myo' }, [])).rejects.toThrow(/at least one/i)
    expect(await atomicDb.exerciseSets.count()).toBe(0)
  })

  it('keeps distinct parent indexes after deletions and across repeated ordinary/grouped calls', async () => {
    const first = await logSet('we1', { reps: 8 })
    await logSet('we1', { reps: 8 })
    await deleteSet(first)
    const grouped = await logGroupedSet('we1', { reps: 8, setType: 'myo' }, [{ reps: 4 }])
    const next = await logGroupedSet('we1', { reps: 8, setType: 'drop' }, [{ reps: 2 }])
    const ordinary = await logSet('we1', { reps: 8 })
    expect((await atomicDb.exerciseSets.toArray()).map((row) => row.setIndex)).toEqual([1, 2, 3, 4])
    expect(new Set([grouped, next, ordinary]).size).toBe(3)
    expect((await listSetSegments(grouped)).map((bout) => bout.reps)).toEqual([4])
    expect((await listSetSegments(next)).map((bout) => bout.reps)).toEqual([2])
    expect(atomicTransactionTables()).toEqual(['workouts', 'workoutExercises', 'exerciseSets'])
  })

  it('creates, updates, orders, batches, and gaplessly deletes child bouts', async () => {
    const parent = loggedSet({ id: 'drop-parent', setType: 'drop', loggedAt: 5_000 })
    await atomicDb.exerciseSets.put(parent)

    const firstId = await addSetSegment(parent.id, {
      reps: 6,
      weightKg: 40,
      partialReps: 1,
      rir: 2,
      restSeconds: 15,
    })
    const secondId = await addSetSegment(parent.id, { reps: 4, weightKg: 30 })
    await updateSetSegment(firstId, {
      reps: 5,
      partialReps: 1,
      hitFailure: true,
      loggedAt: 5_100,
    })

    expect(await listSetSegments(parent.id)).toEqual([
      expect.objectContaining({
        id: firstId,
        segmentIndex: 0,
        reps: 5,
        partialReps: 1,
        hitFailure: true,
        loggedAt: 5_100,
      }),
      expect.objectContaining({ id: secondId, segmentIndex: 1, reps: 4 }),
    ])
    expect((await setSegmentsBySet([parent.id, parent.id])).get(parent.id)?.map((row) => row.id))
      .toEqual([firstId, secondId])

    await deleteSetSegment(firstId)
    expect(await listSetSegments(parent.id)).toEqual([
      expect.objectContaining({ id: secondId, segmentIndex: 0 }),
    ])
  })

  it('preserves children when rejecting an incompatible parent type change', async () => {
    const parent = loggedSet({ id: 'myo-parent', setType: 'myo' })
    await atomicDb.exerciseSets.put(parent)
    const segmentId = await addSetSegment(parent.id, { reps: 4, weightKg: 60 })

    await expect(updateSet(parent.id, { setType: 'normal' })).rejects.toThrow(
      /remove this set's drop\/myo bouts/i,
    )
    await expect(atomicDb.exerciseSets.get(parent.id)).resolves.toEqual(parent)
    await expect(atomicDb.exerciseSetSegments.get(segmentId)).resolves.toEqual(
      expect.objectContaining({ exerciseSetId: parent.id }),
    )
  })

  it('cascade-deletes children with a parent set, workout slot, or workout', async () => {
    const parent = loggedSet({ id: 'drop-parent', setType: 'drop' })
    await atomicDb.exerciseSets.put(parent)
    await addSetSegment(parent.id, { reps: 4, weightKg: 40 })
    await deleteSet(parent.id)
    expect(await atomicDb.exerciseSetSegments.count()).toBe(0)

    const slot = we({ id: 'slot-parent', workoutId: 'workout-parent' })
    const slotSet = loggedSet({
      id: 'slot-set',
      workoutExerciseId: slot.id,
      setType: 'myo',
    })
    await atomicDb.workoutExercises.put(slot)
    await atomicDb.exerciseSets.put(slotSet)
    await addSetSegment(slotSet.id, { reps: 3, weightKg: 60 })
    await removeWorkoutExercise(slot.id)
    expect(await atomicDb.exerciseSetSegments.count()).toBe(0)

    const workout: Workout = {
      id: 'workout-parent',
      name: 'Grouped workout',
      status: 'in_progress',
      source: 'manual',
      startedAt: 1,
      completedAt: null,
      programId: null,
      programTemplateId: null,
      programCycleIndex: null,
    }
    const workoutSlot = we({ id: 'workout-slot', workoutId: workout.id })
    const workoutSet = loggedSet({
      id: 'workout-set',
      workoutExerciseId: workoutSlot.id,
      setType: 'drop',
    })
    await atomicDb.workouts.put(workout)
    await atomicDb.workoutExercises.put(workoutSlot)
    await atomicDb.exerciseSets.put(workoutSet)
    await addSetSegment(workoutSet.id, { reps: 3, weightKg: 40 })
    await deleteWorkout(workout.id)
    expect(await atomicDb.exerciseSetSegments.count()).toBe(0)
  })
})

describe('logged-set validation and source boundaries', () => {
  beforeEach(() => {
    atomicDb.reset()
  })

  async function seedSlot(
    slotPatch: Partial<WorkoutExercise> = {},
  ): Promise<WorkoutExercise> {
    const slot = we({ id: 'we-validation', ...slotPatch })
    await atomicDb.workouts.put(atomicWorkoutRecord({ id: slot.workoutId }))
    await atomicDb.workoutExercises.put(slot)
    return slot
  }

  it('normalizes count fields while preserving zero, decimal load, and note boundaries', async () => {
    const slot = await seedSlot()

    await logSet(slot.id, {
      reps: 8.5,
      weightKg: 82.5,
      partialReps: 2.6,
      rir: 2.6,
      multiplier: 2.5,
      note: '  controlled eccentric  ',
      loggedAt: 1_700_000_000_001,
    })
    await logSet(slot.id, {
      reps: 0,
      weightKg: 0,
      partialReps: 0,
      rir: 0,
      multiplier: 1,
      loggedAt: 1_700_000_000_002,
    })
    await logSet(slot.id, {
      reps: -1,
      weightKg: -5,
      partialReps: -2,
      rir: -1,
      multiplier: 0,
      note: '   ',
      loggedAt: 1_700_000_000_003,
    })

    const rows = (await atomicDb.exerciseSets.toArray()) as unknown as ExerciseSet[]
    expect(rows).toHaveLength(3)
    expect(rows[0]).toMatchObject({
      reps: 9,
      weightKg: 82.5,
      partialReps: 3,
      rir: 3,
      multiplier: 2.5,
      note: 'controlled eccentric',
    })
    expect(rows[1]).toMatchObject({
      reps: 0,
      weightKg: 0,
      partialReps: 0,
      rir: 0,
      multiplier: 1,
      note: null,
    })
    expect(rows[2]).toMatchObject({
      reps: null,
      weightKg: null,
      partialReps: null,
      rir: null,
      multiplier: 1,
      note: null,
    })
  })

  it('keeps note-only edits atomic while trimming long text and clearing blanks', async () => {
    const slot = await seedSlot({ id: 'we-note-edit' })
    const longNote = `First line, quoted "cue".\n${'brace and breathe '.repeat(300)}Last line.`
    const prior = loggedSet({
      id: 'set-note-edit',
      workoutExerciseId: slot.id,
      setIndex: 4,
      reps: 9,
      weightKg: 82.5,
      partialReps: 2,
      rir: 1,
      hitFailure: true,
      note: 'prior cue',
      multiplier: 2,
      loggedAt: 1_700_000_000_123,
    })
    await atomicDb.exerciseSets.put(prior)

    await updateSet(prior.id, { note: `  ${longNote}  ` })
    const saved = await atomicDb.exerciseSets.get(prior.id)
    expect(saved).toEqual({ ...prior, note: longNote })

    atomicDb.failNext('exerciseSets', 'update')
    await expect(updateSet(prior.id, { note: 'must not replace the saved cue' })).rejects.toThrow(
      /injected exerciseSets\.update failure/i,
    )
    expect(await atomicDb.exerciseSets.get(prior.id)).toEqual(saved)

    await updateSet(prior.id, { note: ' \r\n\t ' })
    expect(await atomicDb.exerciseSets.get(prior.id)).toEqual({ ...prior, note: null })
  })

  it('round-trips distinct set notes through CSV without leaking them between exercises', async () => {
    const secondExercise = EXERCISES.find((exercise) => exercise.id !== EXERCISES[0].id)
    if (!secondExercise) throw new Error('Expected a second bundled exercise fixture.')
    const firstSlot = we({ id: 'we-csv-note-a', exerciseId: EXERCISES[0].id, orderIndex: 0 })
    const secondSlot = we({ id: 'we-csv-note-b', exerciseId: secondExercise.id, orderIndex: 1 })
    const multilineNote = 'Top set,\n"bar path" stayed steady'
    const sourceSets = [
      loggedSet({
        id: 'set-csv-note-warmup',
        workoutExerciseId: firstSlot.id,
        setIndex: 0,
        reps: 5,
        weightKg: 40,
        isWarmup: true,
        setType: 'warmup',
        note: '  warm-up cue  ',
        loggedAt: Date.parse('2026-08-20T12:00:00Z'),
      }),
      loggedSet({
        id: 'set-csv-note-working',
        workoutExerciseId: firstSlot.id,
        setIndex: 1,
        note: `  ${multilineNote}  `,
        loggedAt: Date.parse('2026-08-20T12:01:00Z'),
      }),
      loggedSet({
        id: 'set-csv-note-other',
        workoutExerciseId: secondSlot.id,
        setIndex: 0,
        reps: 10,
        weightKg: 50,
        note: '  second exercise only  ',
        loggedAt: Date.parse('2026-08-20T12:02:00Z'),
      }),
    ]
    await atomicDb.workoutExercises.bulkPut([firstSlot, secondSlot])
    await atomicDb.exerciseSets.bulkPut(sourceSets)

    const csv = await exportWorkoutsCsv()
    expect(csv).not.toContain('  warm-up cue  ')
    expect(csv).not.toContain(`  ${multilineNote}  `)
    expect(await atomicDb.exerciseSets.get(sourceSets[0].id)).toEqual(sourceSets[0])

    atomicDb.reset()
    await expect(importWorkoutCsv(csv)).resolves.toMatchObject({ workoutsCreated: 1, setsImported: 3 })
    const slotById = new Map(
      (await atomicDb.workoutExercises.toArray()).map((slot) => [slot.id, slot]),
    )
    const imported = (await atomicDb.exerciseSets.toArray())
      .sort((a, b) => Number(a.loggedAt) - Number(b.loggedAt))
      .map((set) => ({
        exerciseId: slotById.get(String(set.workoutExerciseId))?.exerciseId,
        isWarmup: set.isWarmup,
        note: set.note,
      }))
    expect(imported).toEqual([
      { exerciseId: EXERCISES[0].id, isWarmup: true, note: 'warm-up cue' },
      { exerciseId: EXERCISES[0].id, isWarmup: false, note: multilineNote },
      { exerciseId: secondExercise.id, isWarmup: false, note: 'second exercise only' },
    ])
  })

  it('canonicalizes warm-up, back-off, AMRAP, and timed rows at the write boundary', async () => {
    const slot = await seedSlot()

    const warmupId = await logSet(slot.id, {
      reps: 5,
      weightKg: 40,
      partialReps: 1,
      rir: 4,
      setType: 'warmup',
      isWarmup: false,
    })
    const backoffId = await logSet(slot.id, {
      reps: 10,
      weightKg: 70,
      partialReps: 2,
      rir: 2,
      setType: 'backoff',
    })
    const amrapId = await logSet(slot.id, {
      reps: 15,
      weightKg: 65,
      rir: 0,
      setType: 'amrap',
    })
    const timedId = await logSet(slot.id, {
      durationS: 30,
      reps: 10,
      weightKg: 20,
      partialReps: 2,
      rir: 3,
    })

    await expect(atomicDb.exerciseSets.get(warmupId)).resolves.toMatchObject({
      setType: 'warmup',
      isWarmup: true,
      rir: null,
    })
    await expect(atomicDb.exerciseSets.get(backoffId)).resolves.toMatchObject({
      setType: 'backoff',
      isWarmup: false,
      partialReps: 2,
      rir: 2,
    })
    await expect(atomicDb.exerciseSets.get(amrapId)).resolves.toMatchObject({
      setType: 'amrap',
      isWarmup: false,
      rir: 0,
    })
    await expect(atomicDb.exerciseSets.get(timedId)).resolves.toMatchObject({
      setType: 'timed',
      isWarmup: false,
      reps: null,
      weightKg: null,
      partialReps: null,
      rir: null,
    })
  })

  it('does not create a set when validation or persistence fails, and preserves prior performance', async () => {
    const slot = await seedSlot()
    const prior = loggedSet({
      id: 'prior-validation-set',
      workoutExerciseId: slot.id,
      setIndex: 0,
      reps: 8,
      weightKg: 80,
      note: 'prior performance',
      loggedAt: 1_700_000_000_000,
    })
    await atomicDb.exerciseSets.put(prior)
    const before = await atomicDb.exerciseSets.toArray()

    await expect(logSet(slot.id, { setType: 'cluster' as never, reps: 10 })).rejects.toThrow(
      /setType must be one of/i,
    )
    expect(await atomicDb.exerciseSets.toArray()).toEqual(before)

    atomicDb.failNext('exerciseSets', 'add')
    await expect(logSet(slot.id, { reps: 10, weightKg: 85 })).rejects.toThrow(
      /injected exerciseSets\.add failure/i,
    )
    expect(await atomicDb.exerciseSets.toArray()).toEqual(before)

    atomicDb.failNext('exerciseSets', 'update')
    await expect(updateSet(prior.id, { reps: 12, weightKg: 90 })).rejects.toThrow(
      /injected exerciseSets\.update failure/i,
    )
    await expect(atomicDb.exerciseSets.get(prior.id)).resolves.toEqual(prior)
  })

  it('replaces only an unlogged slot movement while preserving its structural prescription', async () => {
    const replacementId = EXERCISES.find((exercise) => exercise.id !== ATOMIC_EXERCISE_ID)?.id
    if (!replacementId) throw new Error('Expected a second bundled exercise fixture.')
    const workout = atomicWorkoutRecord({ id: 'w-replacement-success' })
    const slot = await seedSlot({
      id: 'we-replacement-success',
      workoutId: workout.id,
      exerciseId: ATOMIC_EXERCISE_ID,
      orderIndex: 4,
      isFocus: true,
      supersetGroup: 3,
      targetSets: 4,
      targetReps: 7,
      targetWeightKg: 82.5,
      setType: 'amrap',
      minReps: 5,
      maxReps: 8,
      progressionMode: 'weight_first',
      tempoNotes: 'old movement cue',
      targetRir: 1,
      targetDurationS: 45,
      roundDurationsS: [30, 40, 45, 50],
      roundRestSeconds: [10, 20, 30, 40],
      warmupSets: [{ reps: 5, weightKg: 40 }],
      restSeconds: 135,
      progressionAction: 'increase_weight',
      progressionReasons: ['Old movement progression.'],
      selectionReasons: ['Old movement selection.'],
    })
    await atomicDb.workouts.put(workout)
    const slotBefore = structuredClone(slot)

    await replaceWorkoutExercise(slot.id, replacementId)

    await expect(atomicDb.workoutExercises.get(slot.id)).resolves.toEqual({
      ...slot,
      exerciseId: replacementId,
      targetWeightKg: null,
      targetDurationS: null,
      roundDurationsS: null,
      roundRestSeconds: null,
      warmupSets: null,
      tempoNotes: null,
      progressionAction: null,
      progressionReasons: [],
      selectionReasons: [],
    })
    expect(slot).toEqual(slotBefore)
    await expect(atomicDb.workouts.get(workout.id)).resolves.toEqual(workout)
    expect(atomicTransactionTables()).toEqual(['workoutExercises', 'exerciseSets'])
  })

  it('rejects unknown, current, and missing-slot replacements without changing source rows', async () => {
    const replacementId = EXERCISES.find((exercise) => exercise.id !== ATOMIC_EXERCISE_ID)?.id
    if (!replacementId) throw new Error('Expected a second bundled exercise fixture.')
    const slot = await seedSlot({
      id: 'we-replacement-invalid',
      exerciseId: ATOMIC_EXERCISE_ID,
    })
    const before = await loggedSourceSnapshot()

    await expect(
      replaceWorkoutExercise(slot.id, `  ${slot.exerciseId}  `),
    ).rejects.toThrow(/must differ/i)
    await expect(
      replaceWorkoutExercise(slot.id, '__missing_replacement__'),
    ).rejects.toThrow(/not found/i)
    await expect(
      replaceWorkoutExercise('we-missing-replacement-slot', replacementId),
    ).rejects.toThrow(/workout exercise was not found/i)

    expect(await loggedSourceSnapshot()).toEqual(before)
  })

  it('rejects replacement after logging and keeps the logged history unchanged', async () => {
    const replacementId = EXERCISES.find((exercise) => exercise.id !== ATOMIC_EXERCISE_ID)?.id
    if (!replacementId) throw new Error('Expected a second bundled exercise fixture.')
    const workout = atomicWorkoutRecord({ id: 'w-replacement-history' })
    const slot = await seedSlot({
      id: 'we-replacement-history',
      workoutId: workout.id,
      exerciseId: ATOMIC_EXERCISE_ID,
    })
    const prior = loggedSet({
      id: 'set-replacement-left',
      workoutExerciseId: slot.id,
      side: 'left',
    })
    await atomicDb.workouts.put(workout)
    await atomicDb.exerciseSets.put(prior)
    const before = await loggedSourceSnapshot()

    await expect(replaceWorkoutExercise(slot.id, replacementId)).rejects.toThrow(
      /after a set has been logged/i,
    )
    expect(await loggedSourceSnapshot()).toEqual(before)
  })

  it('applies an approved future program replacement without rewriting historical logs', async () => {
    const replacementId = EXERCISES.find((exercise) => exercise.id !== ATOMIC_EXERCISE_ID)?.id
    if (!replacementId) throw new Error('Expected a second bundled exercise fixture.')
    const program = atomicProgramRecord({ id: 'prog-replacement-history', revision: 1 })
    const template = tpl({
      id: 'wt-replacement-history',
      programId: program.id,
      programOrderIndex: 0,
      programRevision: program.revision,
    })
    const source = te({
      id: 'te-replacement-history',
      templateId: template.id,
      exerciseId: ATOMIC_EXERCISE_ID,
      orderIndex: 0,
      isFocus: true,
      supersetGroup: 2,
      targetSets: 4,
      targetReps: 6,
      targetWeightKg: 90,
      setType: 'amrap',
      minReps: 4,
      maxReps: 7,
      progressionMode: 'weight_first',
      tempoNotes: 'old program movement cue',
      targetRir: 1,
      warmupSets: [{ reps: 5, weightKg: 45 }],
      restSeconds: 150,
    })
    const otherSource = te({
      id: 'te-replacement-unrelated',
      templateId: template.id,
      exerciseId: replacementId,
      orderIndex: 1,
    })
    const sourceOverride = buildProgramCycleOverrideRecord(
      program.id,
      0,
      source.id,
      { ...source, targetSets: 5 },
      { now: 10, makeId: () => 'pco-replacement-source' },
    )
    const unrelatedOverride = buildProgramCycleOverrideRecord(
      program.id,
      0,
      otherSource.id,
      { ...otherSource, targetSets: 6 },
      { now: 11, makeId: () => 'pco-replacement-unrelated' },
    )
    const currentWorkout = atomicWorkoutRecord({
      id: 'w-replacement-current',
      source: 'program',
      programId: program.id,
      programTemplateId: template.id,
      programCycleIndex: 0,
    })
    const currentSlot = we({
      id: 'we-replacement-current',
      workoutId: currentWorkout.id,
      exerciseId: replacementId,
      orderIndex: 0,
    })
    const historicalWorkout = atomicWorkoutRecord({
      id: 'w-replacement-historical',
      status: 'completed',
      source: 'program',
      programId: program.id,
      programTemplateId: template.id,
      programCycleIndex: 0,
      completedAt: 1_700_000_100_000,
    })
    const historicalSlot = we({
      id: 'we-replacement-historical',
      workoutId: historicalWorkout.id,
      exerciseId: ATOMIC_EXERCISE_ID,
      orderIndex: 0,
    })
    const historicalSet = atomicSet(historicalSlot.id, 1_700_000_000_500)

    await atomicDb.programs.put(program)
    await atomicDb.workoutTemplates.put(template)
    await atomicDb.templateExercises.bulkPut([source, otherSource])
    await atomicDb.programCycleOverrides.bulkPut([sourceOverride, unrelatedOverride])
    await atomicDb.workouts.bulkPut([currentWorkout, historicalWorkout])
    await atomicDb.workoutExercises.bulkPut([currentSlot, historicalSlot])
    await atomicDb.exerciseSets.put(historicalSet)
    const beforeHistory = await loggedSourceSnapshot()

    await applyProgramReplacementFromWorkout(currentSlot.id, ATOMIC_EXERCISE_ID)

    await expect(atomicDb.templateExercises.get(source.id)).resolves.toEqual({
      ...source,
      exerciseId: replacementId,
      targetWeightKg: null,
      targetDurationS: null,
      roundDurationsS: null,
      roundRestSeconds: null,
      warmupSets: null,
      tempoNotes: null,
    })
    await expect(atomicDb.templateExercises.get(otherSource.id)).resolves.toEqual(otherSource)
    expect(await atomicDb.programCycleOverrides.toArray()).toEqual([unrelatedOverride])
    const updatedTemplate = await atomicDb.workoutTemplates.get(template.id)
    const updatedProgram = await atomicDb.programs.get(program.id)
    expect(updatedTemplate?.updatedAt).toBe(updatedProgram?.updatedAt)
    expect(Number(updatedTemplate?.updatedAt)).toBeGreaterThan(template.updatedAt)
    expect(await loggedSourceSnapshot()).toEqual(beforeHistory)
    expect(atomicTransactionTables()).toEqual([
      'workouts',
      'workoutExercises',
      'exerciseSets',
      'programs',
      'workoutTemplates',
      'templateExercises',
      'programCycleOverrides',
    ])
  })

  it('rolls back an approved program replacement when a later source write fails', async () => {
    const replacementId = EXERCISES.find((exercise) => exercise.id !== ATOMIC_EXERCISE_ID)?.id
    if (!replacementId) throw new Error('Expected a second bundled exercise fixture.')
    const program = atomicProgramRecord({ id: 'prog-replacement-rollback' })
    const template = tpl({
      id: 'wt-replacement-rollback',
      programId: program.id,
      programOrderIndex: 0,
      programRevision: program.revision,
    })
    const source = te({
      id: 'te-replacement-rollback',
      templateId: template.id,
      exerciseId: ATOMIC_EXERCISE_ID,
    })
    const override = buildProgramCycleOverrideRecord(
      program.id,
      0,
      source.id,
      { ...source, targetSets: 5 },
      { now: 10, makeId: () => 'pco-replacement-rollback' },
    )
    const workout = atomicWorkoutRecord({
      id: 'w-replacement-rollback',
      source: 'program',
      programId: program.id,
      programTemplateId: template.id,
      programCycleIndex: 0,
    })
    const slot = we({
      id: 'we-replacement-rollback',
      workoutId: workout.id,
      exerciseId: replacementId,
    })
    await atomicDb.programs.put(program)
    await atomicDb.workoutTemplates.put(template)
    await atomicDb.templateExercises.put(source)
    await atomicDb.programCycleOverrides.put(override)
    await atomicDb.workouts.put(workout)
    await atomicDb.workoutExercises.put(slot)
    const sourceBefore = await programSourceSnapshot()
    const workoutBefore = await loggedSourceSnapshot()

    atomicDb.failNext('programs', 'put')
    await expect(
      applyProgramReplacementFromWorkout(slot.id, ATOMIC_EXERCISE_ID),
    ).rejects.toThrow(/injected programs\.put failure/i)

    expect(await programSourceSnapshot()).toEqual(sourceBefore)
    expect(await loggedSourceSnapshot()).toEqual(workoutBefore)
  })

  it('rejects an ambiguous program source match instead of updating an arbitrary slot', async () => {
    const replacementId = EXERCISES.find((exercise) => exercise.id !== ATOMIC_EXERCISE_ID)?.id
    if (!replacementId) throw new Error('Expected a second bundled exercise fixture.')
    const program = atomicProgramRecord({ id: 'prog-replacement-ambiguous' })
    const template = tpl({
      id: 'wt-replacement-ambiguous',
      programId: program.id,
      programOrderIndex: 0,
      programRevision: program.revision,
    })
    const matchingSources = [
      te({
        id: 'te-replacement-ambiguous-a',
        templateId: template.id,
        exerciseId: ATOMIC_EXERCISE_ID,
        orderIndex: 0,
      }),
      te({
        id: 'te-replacement-ambiguous-b',
        templateId: template.id,
        exerciseId: ATOMIC_EXERCISE_ID,
        orderIndex: 0,
      }),
    ]
    const workout = atomicWorkoutRecord({
      id: 'w-replacement-ambiguous',
      source: 'program',
      programId: program.id,
      programTemplateId: template.id,
      programCycleIndex: 0,
    })
    const slot = we({
      id: 'we-replacement-ambiguous',
      workoutId: workout.id,
      exerciseId: replacementId,
      orderIndex: 0,
    })
    await atomicDb.programs.put(program)
    await atomicDb.workoutTemplates.put(template)
    await atomicDb.templateExercises.bulkPut(matchingSources)
    await atomicDb.workouts.put(workout)
    await atomicDb.workoutExercises.put(slot)
    const sourceBefore = await programSourceSnapshot()
    const workoutBefore = await loggedSourceSnapshot()

    await expect(
      applyProgramReplacementFromWorkout(slot.id, ATOMIC_EXERCISE_ID),
    ).rejects.toThrow(/program day no longer matches/i)

    expect(await programSourceSnapshot()).toEqual(sourceBefore)
    expect(await loggedSourceSnapshot()).toEqual(workoutBefore)
  })

  it('rejects every stale or invalid program-replacement state without mutating sources', async () => {
    const replacementId = EXERCISES.find((exercise) => exercise.id !== ATOMIC_EXERCISE_ID)?.id
    if (!replacementId) throw new Error('Expected a second bundled exercise fixture.')

    const expectRejectedWithoutMutation = async (
      operation: () => Promise<unknown>,
      message: RegExp,
    ) => {
      const sourceBefore = await programSourceSnapshot()
      const historyBefore = await loggedSourceSnapshot()
      await expect(operation()).rejects.toThrow(message)
      expect(await programSourceSnapshot()).toEqual(sourceBefore)
      expect(await loggedSourceSnapshot()).toEqual(historyBefore)
    }

    await expectRejectedWithoutMutation(
      () => applyProgramReplacementFromWorkout('we-missing-original', '   '),
      /original exercise is required/i,
    )

    await expectRejectedWithoutMutation(
      () => applyProgramReplacementFromWorkout('we-replacement-missing', ATOMIC_EXERCISE_ID),
      /workout exercise was not found/i,
    )

    atomicDb.reset()
    const currentSlot = await seedSlot({
      id: 'we-replacement-current',
      exerciseId: ATOMIC_EXERCISE_ID,
    })
    await expectRejectedWithoutMutation(
      () => applyProgramReplacementFromWorkout(currentSlot.id, ATOMIC_EXERCISE_ID),
      /has not been replaced/i,
    )

    atomicDb.reset()
    const unknownReplacementSlot = await seedSlot({
      id: 'we-replacement-unknown',
      exerciseId: '__deleted-exercise__',
    })
    await expectRejectedWithoutMutation(
      () => applyProgramReplacementFromWorkout(unknownReplacementSlot.id, ATOMIC_EXERCISE_ID),
      /replacement exercise was not found/i,
    )

    atomicDb.reset()
    const loggedSlot = await seedSlot({
      id: 'we-replacement-logged',
      exerciseId: replacementId,
    })
    await atomicDb.exerciseSets.put(loggedSet({ workoutExerciseId: loggedSlot.id }))
    await expectRejectedWithoutMutation(
      () => applyProgramReplacementFromWorkout(loggedSlot.id, ATOMIC_EXERCISE_ID),
      /after a set has been logged/i,
    )

    atomicDb.reset()
    const manualWorkout = atomicWorkoutRecord({ id: 'w-replacement-manual' })
    const manualSlot = await seedSlot({
      id: 'we-replacement-manual',
      workoutId: manualWorkout.id,
      exerciseId: replacementId,
    })
    await atomicDb.workouts.put(manualWorkout)
    await expectRejectedWithoutMutation(
      () => applyProgramReplacementFromWorkout(manualSlot.id, ATOMIC_EXERCISE_ID),
      /not from a structured program/i,
    )

    atomicDb.reset()
    const missingProgramWorkout = atomicWorkoutRecord({
      id: 'w-replacement-missing-program',
      source: 'program',
      programId: 'prog-replacement-missing',
      programTemplateId: 'wt-replacement-missing-program',
      programCycleIndex: 0,
    })
    const missingProgramSlot = await seedSlot({
      id: 'we-replacement-missing-program',
      workoutId: missingProgramWorkout.id,
      exerciseId: replacementId,
    })
    await atomicDb.workouts.put(missingProgramWorkout)
    await expectRejectedWithoutMutation(
      () => applyProgramReplacementFromWorkout(missingProgramSlot.id, ATOMIC_EXERCISE_ID),
      /program not found/i,
    )

    atomicDb.reset()
    const staleProgram = atomicProgramRecord({ id: 'prog-replacement-stale', revision: 1 })
    const staleTemplate = tpl({
      id: 'wt-replacement-stale',
      programId: staleProgram.id,
      programOrderIndex: 0,
      programRevision: 0,
    })
    const staleWorkout = atomicWorkoutRecord({
      id: 'w-replacement-stale',
      source: 'program',
      programId: staleProgram.id,
      programTemplateId: staleTemplate.id,
      programCycleIndex: 0,
    })
    const staleSlot = await seedSlot({
      id: 'we-replacement-stale',
      workoutId: staleWorkout.id,
      exerciseId: replacementId,
    })
    await atomicDb.programs.put(staleProgram)
    await atomicDb.workoutTemplates.put(staleTemplate)
    await atomicDb.workouts.put(staleWorkout)
    await expectRejectedWithoutMutation(
      () => applyProgramReplacementFromWorkout(staleSlot.id, ATOMIC_EXERCISE_ID),
      /program day does not belong/i,
    )
  })

  it('leaves source overlays and logged history unchanged when a replacement no longer maps to a source slot', async () => {
    const replacementId = EXERCISES.find((exercise) => exercise.id !== ATOMIC_EXERCISE_ID)?.id
    if (!replacementId) throw new Error('Expected a second bundled exercise fixture.')
    const program = atomicProgramRecord({ id: 'prog-replacement-unmapped' })
    const template = tpl({
      id: 'wt-replacement-unmapped',
      programId: program.id,
      programOrderIndex: 0,
      programRevision: program.revision,
    })
    const source = te({
      id: 'te-replacement-unmapped',
      templateId: template.id,
      exerciseId: ATOMIC_EXERCISE_ID,
      orderIndex: 1,
      warmupSets: [{ reps: 5, weightKg: 40 }],
    })
    const overlay = buildProgramCycleOverrideRecord(
      program.id,
      0,
      source.id,
      { ...source, targetSets: 5 },
      { now: 10, makeId: () => 'pco-replacement-unmapped' },
    )
    const workout = atomicWorkoutRecord({
      id: 'w-replacement-unmapped',
      source: 'program',
      programId: program.id,
      programTemplateId: template.id,
      programCycleIndex: 0,
    })
    const currentSlot = we({
      id: 'we-replacement-unmapped',
      workoutId: workout.id,
      exerciseId: replacementId,
      orderIndex: 0,
    })
    const history = atomicWorkoutRecord({
      id: 'w-replacement-unmapped-history',
      status: 'completed',
      source: 'program',
      programId: program.id,
      programTemplateId: template.id,
      programCycleIndex: 0,
      completedAt: 1_700_000_100_000,
    })
    const historySlot = we({
      id: 'we-replacement-unmapped-history',
      workoutId: history.id,
      exerciseId: ATOMIC_EXERCISE_ID,
      orderIndex: 1,
    })
    const historySet = atomicSet(historySlot.id)

    await atomicDb.programs.put(program)
    await atomicDb.workoutTemplates.put(template)
    await atomicDb.templateExercises.put(source)
    await atomicDb.programCycleOverrides.put(overlay)
    await atomicDb.workouts.bulkPut([workout, history])
    await atomicDb.workoutExercises.bulkPut([currentSlot, historySlot])
    await atomicDb.exerciseSets.put(historySet)
    const sourceBefore = await programSourceSnapshot()
    const historyBefore = await loggedSourceSnapshot()

    await expect(
      applyProgramReplacementFromWorkout(currentSlot.id, ATOMIC_EXERCISE_ID),
    ).rejects.toThrow(/program day no longer matches/i)

    expect(await programSourceSnapshot()).toEqual(sourceBefore)
    expect(await loggedSourceSnapshot()).toEqual(historyBefore)
  })

  it('updates a matching source slot without deleting absent overlays or changing history', async () => {
    const replacementId = EXERCISES.find((exercise) => exercise.id !== ATOMIC_EXERCISE_ID)?.id
    if (!replacementId) throw new Error('Expected a second bundled exercise fixture.')
    const program = atomicProgramRecord({ id: 'prog-replacement-no-overlay' })
    const template = tpl({
      id: 'wt-replacement-no-overlay',
      programId: program.id,
      programOrderIndex: 0,
      programRevision: program.revision,
    })
    const source = te({
      id: 'te-replacement-no-overlay',
      templateId: template.id,
      exerciseId: ATOMIC_EXERCISE_ID,
      orderIndex: 0,
      targetSets: 4,
      targetWeightKg: 85,
      warmupSets: [{ reps: 5, weightKg: 40 }],
    })
    const workout = atomicWorkoutRecord({
      id: 'w-replacement-no-overlay',
      source: 'program',
      programId: program.id,
      programTemplateId: template.id,
      programCycleIndex: 0,
    })
    const currentSlot = we({
      id: 'we-replacement-no-overlay',
      workoutId: workout.id,
      exerciseId: replacementId,
      orderIndex: 0,
    })
    const history = atomicWorkoutRecord({
      id: 'w-replacement-no-overlay-history',
      status: 'completed',
      completedAt: 1_700_000_100_000,
    })
    const historySlot = we({
      id: 'we-replacement-no-overlay-history',
      workoutId: history.id,
      exerciseId: ATOMIC_EXERCISE_ID,
    })
    const historySet = atomicSet(historySlot.id)

    await atomicDb.programs.put(program)
    await atomicDb.workoutTemplates.put(template)
    await atomicDb.templateExercises.put(source)
    await atomicDb.workouts.bulkPut([workout, history])
    await atomicDb.workoutExercises.bulkPut([currentSlot, historySlot])
    await atomicDb.exerciseSets.put(historySet)
    const historyBefore = await loggedSourceSnapshot()

    await applyProgramReplacementFromWorkout(currentSlot.id, ATOMIC_EXERCISE_ID)

    expect(await atomicDb.templateExercises.get(source.id)).toMatchObject({
      ...source,
      exerciseId: replacementId,
      targetWeightKg: null,
      targetDurationS: null,
      roundDurationsS: null,
      roundRestSeconds: null,
      warmupSets: null,
      tempoNotes: null,
    })
    expect(await atomicDb.programCycleOverrides.toArray()).toEqual([])
    expect(await loggedSourceSnapshot()).toEqual(historyBefore)
  })
})
