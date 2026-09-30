import { beforeEach,describe,expect,it,vi } from 'vitest'

const { atomicDb, idControl } = await vi.hoisted(() => import('./testing/memoryDb'))

vi.mock('../db', async () =>
  (await import('./testing/memoryDb')).mockDbModule(await vi.importActual<typeof import('../db')>('../db')),
)

beforeEach(() => {
  idControl.make = null
})

import {
buildPastWorkoutRecord,groupWorkoutExercises,pauseWorkout,resumePausedWorkout,
resumeWorkout,sortPausedWorkouts,
ungroupWorkoutExercises
} from '../operations'
import { EXERCISES } from '../content'
import type {
Workout
} from '../../types'
import { we,ATOMIC_EXERCISE_ID,atomicWorkoutRecord,atomicSet,atomicTransactionTables } from './testing/fixtures'

describe('paused workout lifecycle', () => {
  beforeEach(() => {
    atomicDb.reset()
  })

  const paused: Workout = {
    id: 'w-paused',
    name: 'Evening session',
    status: 'planned',
    source: 'generated',
    startedAt: 1234,
    completedAt: null,
    programId: 'prog-1',
    programTemplateId: 'wt-1',
    programCycleIndex: 2,
    generationReasons: ['Recovery kept the session eligible.'],
  }

  it('resumes only planned workouts and preserves their source fields', () => {
    expect(resumePausedWorkout(paused)).toEqual({
      ...paused,
      status: 'in_progress',
    })
  })

  it('sorts paused sessions newest-first without mutating the input', () => {
    const older = { ...paused, id: 'w-older', startedAt: 1000 }
    const input = [older, paused]

    expect(sortPausedWorkouts(input).map((workout) => workout.id)).toEqual(['w-paused', 'w-older'])
    expect(input.map((workout) => workout.id)).toEqual(['w-older', 'w-paused'])
  })

  it('rejects an already active or completed workout', () => {
    expect(() => resumePausedWorkout({ ...paused, status: 'in_progress' })).toThrow(/not paused/i)
    expect(() => resumePausedWorkout({ ...paused, status: 'completed' })).toThrow(/not paused/i)
  })

  it('pauses and resumes in place without changing workout children or provenance', async () => {
    const sourceWorkout = atomicWorkoutRecord({
      id: 'w-pause-resume',
      name: paused.name,
      source: paused.source,
      programId: paused.programId,
      programTemplateId: paused.programTemplateId,
      programCycleIndex: paused.programCycleIndex,
      generationReasons: paused.generationReasons,
    })
    const slot = we({ id: 'we-pause-resume', workoutId: sourceWorkout.id, exerciseId: ATOMIC_EXERCISE_ID })
    const set = atomicSet(slot.id)
    await atomicDb.workouts.put(sourceWorkout)
    await atomicDb.workoutExercises.put(slot)
    await atomicDb.exerciseSets.put(set)
    const childrenBefore = {
      workoutExercises: await atomicDb.workoutExercises.toArray(),
      exerciseSets: await atomicDb.exerciseSets.toArray(),
    }

    await pauseWorkout(sourceWorkout.id)
    expect(await atomicDb.workouts.get(sourceWorkout.id)).toEqual({
      ...sourceWorkout,
      status: 'planned',
      completedAt: null,
    })

    await resumeWorkout(sourceWorkout.id)
    expect(await atomicDb.workouts.get(sourceWorkout.id)).toEqual({
      ...sourceWorkout,
      status: 'in_progress',
      completedAt: null,
    })
    expect({
      workoutExercises: await atomicDb.workoutExercises.toArray(),
      exerciseSets: await atomicDb.exerciseSets.toArray(),
    }).toEqual(childrenBefore)
  })

  it('resumes only a still-paused row and rolls back a failed transition', async () => {
    const sourceWorkout = atomicWorkoutRecord({
      id: 'w-resume-atomic',
      status: 'planned',
      completedAt: null,
    })
    await atomicDb.workouts.put(sourceWorkout)
    atomicDb.failNext('workouts', 'update')

    await expect(resumeWorkout(sourceWorkout.id)).rejects.toThrow(
      /injected workouts\.update failure/i,
    )
    expect(await atomicDb.workouts.get(sourceWorkout.id)).toEqual(sourceWorkout)
    expect(atomicTransactionTables()).toEqual(['workouts'])

    await atomicDb.workouts.put({ ...sourceWorkout, status: 'completed', completedAt: 9_000 })
    await expect(resumeWorkout(sourceWorkout.id)).rejects.toThrow(/not paused/i)
    expect(await atomicDb.workouts.get(sourceWorkout.id)).toEqual({
      ...sourceWorkout,
      status: 'completed',
      completedAt: 9_000,
    })
  })
})

describe('active workout superset source boundaries', () => {
  beforeEach(() => {
    atomicDb.reset()
  })

  it('groups and ungroups slots without rewriting their logged source rows', async () => {
    const workout = atomicWorkoutRecord({ id: 'w-superset-boundary' })
    const first = we({ id: 'we-superset-first', workoutId: workout.id, orderIndex: 0, exerciseId: ATOMIC_EXERCISE_ID })
    const second = we({ id: 'we-superset-second', workoutId: workout.id, orderIndex: 1, exerciseId: EXERCISES[1].id })
    const third = we({ id: 'we-superset-third', workoutId: workout.id, orderIndex: 2, exerciseId: EXERCISES[2].id })
    const sets = [atomicSet(first.id), atomicSet(second.id), atomicSet(third.id)]
    await atomicDb.workouts.put(workout)
    await atomicDb.workoutExercises.bulkPut([first, second, third])
    await atomicDb.exerciseSets.bulkPut(sets)

    await groupWorkoutExercises(workout.id, [second.id, third.id])
    expect(await atomicDb.workoutExercises.toArray()).toEqual([
      { ...first, orderIndex: 0 },
      { ...second, orderIndex: 1, supersetGroup: 1 },
      { ...third, orderIndex: 2, supersetGroup: 1 },
    ])
    expect(await atomicDb.exerciseSets.toArray()).toEqual(sets)

    await ungroupWorkoutExercises(workout.id, 1)
    expect(await atomicDb.workoutExercises.toArray()).toEqual([
      { ...first, orderIndex: 0 },
      { ...second, orderIndex: 1, supersetGroup: null },
      { ...third, orderIndex: 2, supersetGroup: null },
    ])
    expect(await atomicDb.exerciseSets.toArray()).toEqual(sets)
  })
})

describe('past workout backfill', () => {
  it('builds a completed manual shell at the selected date', () => {
    expect(buildPastWorkoutRecord('  Saturday Push  ', 1_754_236_800_000, 'w-past')).toEqual({
      id: 'w-past',
      name: 'Saturday Push',
      status: 'completed',
      source: 'manual',
      startedAt: 1_754_236_800_000,
      completedAt: 1_754_236_800_000,
      programId: null,
      programTemplateId: null,
      programCycleIndex: null,
      generationReasons: [],
    })
  })

  it('uses a safe fallback name for an empty backfill name', () => {
    expect(buildPastWorkoutRecord('   ', 1_754_236_800_000, 'w-past').name).toBe('Past Workout')
  })
})
