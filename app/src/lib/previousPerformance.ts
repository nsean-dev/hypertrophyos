import type { ExerciseSet, Workout, WorkoutExercise } from '../types'
import { isWorkoutVisibleAt } from './historyTime'

export interface PreviousExerciseCandidate {
  workout: Workout
  exerciseId: string
  sets: ExerciseSet[]
}

export interface PreviousExercisePerformance {
  workoutId: string
  workoutName: string
  date: number
  sets: ExerciseSet[]
}

export interface PreviousExerciseSelection {
  currentWorkoutId: string
  currentExerciseId: string
  /** Inclusive source-row and workout timestamp boundary. */
  asOf: number
}

type PreviousExerciseSlot = Pick<WorkoutExercise, 'id' | 'workoutId' | 'exerciseId'>

function sourceOrder(value: number): number {
  return Number.isInteger(value) && value >= 0 ? value : Number.POSITIVE_INFINITY
}

function compareText(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0
}

function compareSets(a: ExerciseSet, b: ExerciseSet): number {
  return a.loggedAt - b.loggedAt ||
    sourceOrder(a.setIndex) - sourceOrder(b.setIndex) ||
    compareText(a.id, b.id)
}

function hasValidWorkoutTimestamps(workout: Pick<Workout, 'startedAt' | 'completedAt'>): boolean {
  return (workout.startedAt == null || Number.isFinite(workout.startedAt)) &&
    (workout.completedAt == null || Number.isFinite(workout.completedAt))
}

function sessionDate(candidate: PreviousExerciseCandidate): number {
  if (candidate.workout.completedAt != null) return candidate.workout.completedAt
  if (candidate.workout.startedAt != null) return candidate.workout.startedAt
  return candidate.sets.reduce((latest, set) => Math.max(latest, set.loggedAt), 0)
}

/** Select the latest completed same-exercise session as of an optional evaluation time. */
/**
 * Group already-fetched rows into candidate sessions for `selectPreviousExercisePerformance`.
 *
 * Pure so the batched hook is testable without a database. It preserves the original exclusions
 * exactly: the slot being viewed, any slot from the workout being viewed, workouts that are not
 * completed or were not fetched, and slots with no logged sets. Set ordering is left to the
 * helper's source ordering (`loggedAt`, valid `setIndex`, then stable row id).
 */
export function buildPreviousExerciseCandidates(
  relatedSlots: readonly PreviousExerciseSlot[],
  workoutsById: ReadonlyMap<string, Workout>,
  setsBySlotId: ReadonlyMap<string, readonly ExerciseSet[]>,
  current: PreviousExerciseSlot,
): PreviousExerciseCandidate[] {
  const byWorkout = new Map<string, PreviousExerciseCandidate>()

  for (const slot of relatedSlots) {
    if (
      slot.id === current.id ||
      slot.workoutId === current.workoutId ||
      slot.exerciseId !== current.exerciseId
    ) continue
    const workout = workoutsById.get(slot.workoutId)
    if (!workout || workout.id !== slot.workoutId || workout.status !== 'completed') continue
    const sets = setsBySlotId.get(slot.id)?.filter((set) => set.workoutExerciseId === slot.id)
    if (!sets || sets.length === 0) continue

    const existing = byWorkout.get(workout.id)
    if (existing) existing.sets.push(...sets)
    else byWorkout.set(workout.id, { workout, exerciseId: slot.exerciseId, sets: [...sets] })
  }

  return [...byWorkout.values()]
    .map((candidate) => ({ ...candidate, sets: candidate.sets.sort(compareSets) }))
    .sort((a, b) => compareText(a.workout.id, b.workout.id))
}

export function selectPreviousExercisePerformance(
  candidates: readonly PreviousExerciseCandidate[],
  selection: PreviousExerciseSelection,
): PreviousExercisePerformance | null {
  if (!Number.isFinite(selection.asOf)) return null

  const eligible = candidates
    .filter((candidate) => (
      candidate.workout.id !== selection.currentWorkoutId &&
      candidate.exerciseId === selection.currentExerciseId &&
      candidate.workout.status === 'completed' &&
      hasValidWorkoutTimestamps(candidate.workout) &&
      isWorkoutVisibleAt(candidate.workout, selection.asOf)
    ))
    .map((candidate) => {
      const sets = candidate.sets
        .filter((set) => Number.isFinite(set.loggedAt) && set.loggedAt <= selection.asOf)
        .sort(compareSets)
      const asOfCandidate = { ...candidate, sets }
      return {
        workoutId: candidate.workout.id,
        workoutName: candidate.workout.name,
        date: sessionDate(asOfCandidate),
        sets,
      }
    })
    .filter((candidate) => candidate.sets.length > 0 && Number.isFinite(candidate.date))
    .sort((a, b) => b.date - a.date || compareText(a.workoutId, b.workoutId))

  return eligible[0] ?? null
}
