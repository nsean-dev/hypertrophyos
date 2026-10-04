import {
db,
newId
} from '../db'
import type {
Workout
} from '../../types'
import { validLoggedAt } from './shared'

// ---- Workout lifecycle -----------------------------------------------------

/** Build an already-completed manual workout shell for a local past-session backfill. */
export function buildPastWorkoutRecord(
  name: string,
  completedAt: number,
  id = newId('w'),
): Workout {
  const timestamp = validLoggedAt(completedAt)
  return {
    id,
    name: name.trim() || 'Past Workout',
    status: 'completed',
    source: 'manual',
    startedAt: timestamp,
    completedAt: timestamp,
    programId: null,
    programTemplateId: null,
    programCycleIndex: null,
    generationReasons: [],
  }
}

/** Create a completed workout shell whose exercises and sets can be added through the logger. */
export async function createPastWorkout(name: string, completedAt: number): Promise<string> {
  const workout = buildPastWorkoutRecord(name, completedAt)
  await db.workouts.add(workout)
  return workout.id
}

export async function createWorkout(name: string): Promise<string> {
  const id = newId('w')
  const workout: Workout = {
    id,
    name: name.trim() || 'New Workout',
    status: 'in_progress',
    source: 'manual',
    startedAt: Date.now(),
    completedAt: null,
    programId: null,
    programTemplateId: null,
    programCycleIndex: null,
    generationReasons: [],
  }
  await db.workouts.add(workout)
  return id
}

export async function renameWorkout(workoutId: string, name: string): Promise<void> {
  await db.workouts.update(workoutId, { name: name.trim() || 'Workout' })
}

export async function completeWorkout(workoutId: string): Promise<void> {
  await db.transaction('rw', db.workouts, async () => {
    const workout = await db.workouts.get(workoutId)
    if (!workout) throw new Error('Workout not found.')
    if (workout.status === 'completed') throw new Error('Completed workouts cannot be finished.')
    await db.workouts.update(workoutId, {
      status: 'completed',
      completedAt: Date.now(),
    })
  })
}

export async function pauseWorkout(workoutId: string): Promise<void> {
  await db.transaction('rw', db.workouts, async () => {
    const workout = await db.workouts.get(workoutId)
    if (!workout) throw new Error('Workout not found.')
    if (workout.status === 'completed') throw new Error('Completed workouts cannot be paused.')
    await db.workouts.update(workoutId, {
      status: 'planned',
      completedAt: null,
    })
  })
}

/** Sort paused sessions newest-first without mutating the live query result. */
export function sortPausedWorkouts(workouts: Workout[]): Workout[] {
  return [...workouts].sort(
    (a, b) => (b.startedAt ?? 0) - (a.startedAt ?? 0) || b.id.localeCompare(a.id),
  )
}

/** Build the active record for a paused workout without changing its log or provenance. */
export function resumePausedWorkout(workout: Workout): Workout {
  if (workout.status !== 'planned') throw new Error('Workout is not paused.')
  return {
    ...workout,
    status: 'in_progress',
  }
}

/** Resume a paused workout in place; no child rows or logged sets are created. */
export async function resumeWorkout(workoutId: string): Promise<void> {
  await db.transaction('rw', db.workouts, async () => {
    const workout = await db.workouts.get(workoutId)
    if (!workout) throw new Error('Workout not found.')
    const resumed = resumePausedWorkout(workout)
    await db.workouts.update(workoutId, { status: resumed.status, completedAt: resumed.completedAt })
  })
}

/** Delete every grouped-set child below the supplied workout-exercise ids. */
export async function deleteSegmentsForWorkoutExercises(workoutExerciseIds: readonly string[]): Promise<void> {
  if (workoutExerciseIds.length === 0) return
  const parentSets = await db.exerciseSets
    .where('workoutExerciseId')
    .anyOf([...new Set(workoutExerciseIds)])
    .toArray()
  const parentSetIds = parentSets.map((set) => set.id)
  if (parentSetIds.length > 0) {
    await db.exerciseSetSegments.where('exerciseSetId').anyOf(parentSetIds).delete()
  }
}

export async function deleteWorkoutSourceRecords(workoutId: string, allowCompleted: boolean): Promise<void> {
  await db.transaction('rw', db.workouts, db.workoutExercises, db.exerciseSets, db.exerciseSetSegments, async () => {
    const workout = await db.workouts.get(workoutId)
    if (!workout) throw new Error('Workout not found.')
    if (!allowCompleted && workout.status === 'completed') {
      throw new Error('Completed workouts cannot be discarded.')
    }
    const wes = await db.workoutExercises.where({ workoutId }).toArray()
    const weIds = wes.map((w) => w.id)
    await deleteSegmentsForWorkoutExercises(weIds)
    for (const weId of weIds) {
      await db.exerciseSets.where({ workoutExerciseId: weId }).delete()
    }
    await db.workoutExercises.where({ workoutId }).delete()
    await db.workouts.delete(workoutId)
  })
}

/** Discard an unfinished workout and its child source rows atomically. */
export async function deleteWorkout(workoutId: string): Promise<void> {
  await deleteWorkoutSourceRecords(workoutId, false)
}
