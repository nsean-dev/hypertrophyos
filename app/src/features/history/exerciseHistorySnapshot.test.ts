// @vitest-environment node

import 'fake-indexeddb/auto'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { WorkoutDB } from '../../db/db'
import type { ExerciseSet, SetSegment, Workout, WorkoutExercise } from '../../types'
import { loadExerciseHistorySnapshot } from './exerciseHistorySnapshot'

const database = new WorkoutDB('exercise-history-snapshot-test')
const NOW = Date.UTC(2026, 8, 27, 12)

function workout(id: string, startedAt: number, completedAt: number): Workout {
  return {
    id,
    name: id,
    source: 'manual',
    status: 'completed',
    startedAt,
    completedAt,
    programId: null,
    programTemplateId: null,
    programCycleIndex: null,
  }
}

function slot(id: string, workoutId: string): WorkoutExercise {
  return {
    id,
    workoutId,
    exerciseId: 'bench',
    orderIndex: 0,
    isFocus: false,
    supersetGroup: null,
    targetSets: 3,
    targetReps: 8,
    targetWeightKg: 80,
    restSeconds: 90,
    progressionAction: null,
    progressionReasons: [],
  }
}

function set(id: string, workoutExerciseId: string, setIndex: number, loggedAt: number): ExerciseSet {
  return {
    id,
    workoutExerciseId,
    setIndex,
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
    loggedAt,
  }
}

function segment(id: string, segmentIndex: number, loggedAt: number): SetSegment {
  return {
    id,
    exerciseSetId: 'set-first',
    segmentIndex,
    reps: 3,
    weightKg: 70,
    partialReps: null,
    rir: null,
    hitFailure: false,
    restSeconds: null,
    loggedAt,
  }
}

describe('exercise history source snapshot', () => {
  beforeEach(async () => {
    await database.delete()
    await database.open()
  })

  afterEach(async () => {
    vi.restoreAllMocks()
    await database.delete()
  })

  it('returns an empty view without querying for a missing exercise', async () => {
    const transaction = vi.spyOn(database, 'transaction')
    expect(await loadExerciseHistorySnapshot(undefined, NOW, database)).toEqual({
      asOf: NOW,
      sessions: [],
      segmentsBySet: new Map(),
      nextBoundary: null,
    })
    expect(transaction).not.toHaveBeenCalled()
  })

  it('bulk-loads one coherent history and advances at set, child-bout, and workout boundaries', async () => {
    await database.workouts.bulkAdd([
      workout('old workout', NOW - 100, NOW - 90),
      workout('future workout', NOW + 20, NOW + 25),
    ])
    await database.workoutExercises.bulkAdd([
      slot('slot-old', 'old workout'),
      slot('slot-future', 'future workout'),
      slot('slot-missing', 'missing workout'),
    ])
    await database.exerciseSets.bulkAdd([
      set('set-first', 'slot-old', 1, NOW - 80),
      set('set-earlier-index', 'slot-old', 0, NOW - 70),
      set('set-future', 'slot-old', 2, NOW + 10),
      set('set-hidden-workout', 'slot-future', 0, NOW - 40),
      set('set-missing-workout', 'slot-missing', 0, NOW - 30),
    ])
    await database.exerciseSetSegments.bulkAdd([
      segment('segment-later-index', 1, NOW + 15),
      segment('segment-first-index', 0, NOW - 60),
    ])

    const slotWhere = vi.spyOn(database.workoutExercises, 'where')
    const setWhere = vi.spyOn(database.exerciseSets, 'where')
    const segmentWhere = vi.spyOn(database.exerciseSetSegments, 'where')
    const workoutBulkGet = vi.spyOn(database.workouts, 'bulkGet')
    const workoutGet = vi.spyOn(database.workouts, 'get')
    const transaction = vi.spyOn(database, 'transaction')

    const first = await loadExerciseHistorySnapshot('bench', NOW, database)
    expect(first.sessions.map((session) => session.workoutName)).toEqual(['Workout', 'old workout'])
    expect(first.sessions[1].sets.map((row) => row.id)).toEqual(['set-earlier-index', 'set-first'])
    expect(first.segmentsBySet.get('set-first')?.map((row) => row.id)).toEqual([
      'segment-first-index',
      'segment-later-index',
    ])
    expect(first.nextBoundary).toBe(NOW + 10)
    expect(transaction).toHaveBeenCalledTimes(1)
    expect(slotWhere).toHaveBeenCalledTimes(1)
    expect(setWhere).toHaveBeenCalledTimes(1)
    expect(segmentWhere).toHaveBeenCalledTimes(1)
    expect(workoutBulkGet).toHaveBeenCalledTimes(1)
    expect(workoutGet).not.toHaveBeenCalled()

    const atSet = await loadExerciseHistorySnapshot('bench', NOW + 10, database)
    expect(atSet.sessions[1].sets.map((row) => row.id)).toContain('set-future')
    expect(atSet.nextBoundary).toBe(NOW + 15)
    expect((await loadExerciseHistorySnapshot('bench', NOW + 15, database)).nextBoundary).toBe(NOW + 20)
    expect((await loadExerciseHistorySnapshot('bench', NOW + 20, database)).nextBoundary).toBe(NOW + 25)
    const atWorkout = await loadExerciseHistorySnapshot('bench', NOW + 25, database)
    expect(atWorkout.sessions.map((session) => session.workoutName)).toContain('future workout')
    expect(atWorkout.nextBoundary).toBeNull()
  })
})
