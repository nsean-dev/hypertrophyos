import { getExercise } from '../db/content'
import type { ExerciseSet, Workout, WorkoutExercise } from '../types'
import { isWorkoutVisibleAt } from './historyTime'
import { isWorkingSet, volumeMixForSet, type SetSegmentsBySet } from './volume'

export interface ProgramCycleSummary {
  cycleIndex: number
  workoutCount: number
  workingSets: number
  reps: number
  volumeKg: number
}

export interface ProgramCycleComparison {
  latest: ProgramCycleSummary
  previous: ProgramCycleSummary | null
}

function isWorkingRepSet(set: ExerciseSet): set is ExerciseSet & { reps: number } {
  return isWorkingSet(set) && typeof set.reps === 'number' && Number.isFinite(set.reps)
}

/**
 * Compare the latest two program cycles that actually contain logged rep work. The program
 * pointer is intentionally not an input: it advances when a session starts, while logged rows
 * are the authoritative evidence of cycle progress. Workout and set rows are evaluated as of
 * the supplied timestamp so future-dated source rows remain local without changing the card.
 */
export function summarizeProgramCycleComparison(
  programId: string,
  workouts: Workout[],
  workoutExercises: WorkoutExercise[],
  sets: ExerciseSet[],
  bodyweightKg: number,
  asOf = Date.now(),
  segmentsBySet?: SetSegmentsBySet,
): ProgramCycleComparison | null {
  if (!Number.isFinite(asOf) || !Number.isFinite(bodyweightKg) || bodyweightKg < 0) return null

  const programWorkouts = new Map<string, Workout>()
  for (const workout of workouts) {
    if (workout.programId !== programId || workout.programCycleIndex == null) continue
    if (!Number.isInteger(workout.programCycleIndex) || workout.programCycleIndex < 0) continue
    if (!isWorkoutVisibleAt(workout, asOf)) continue
    programWorkouts.set(workout.id, workout)
  }

  const slotById = new Map<string, WorkoutExercise>()
  for (const workoutExercise of workoutExercises) {
    if (programWorkouts.has(workoutExercise.workoutId)) slotById.set(workoutExercise.id, workoutExercise)
  }

  const cycles = new Map<number, { workoutIds: Set<string>; workingSets: number; reps: number; volumeKg: number }>()
  for (const set of sets) {
    if (!Number.isFinite(set.loggedAt) || set.loggedAt > asOf) continue
    if (!isWorkingRepSet(set)) continue
    const slot = slotById.get(set.workoutExerciseId)
    if (!slot || !getExercise(slot.exerciseId)) continue
    const workout = programWorkouts.get(slot.workoutId)
    if (!workout || workout.programCycleIndex == null) continue

    const summary = cycles.get(workout.programCycleIndex) ?? {
      workoutIds: new Set<string>(),
      workingSets: 0,
      reps: 0,
      volumeKg: 0,
    }
    summary.workoutIds.add(workout.id)
    summary.workingSets += 1
    summary.reps += set.reps
    summary.volumeKg += volumeMixForSet(
      set,
      slot.exerciseId,
      bodyweightKg,
      segmentsBySet?.get(set.id) ?? [],
      asOf,
    ).totalKg
    cycles.set(workout.programCycleIndex, summary)
  }

  const cycleIndexes = [...cycles.keys()].sort((a, b) => a - b)
  const latestIndex = cycleIndexes.at(-1)
  if (latestIndex == null) return null
  const previousIndex = cycleIndexes.at(-2)

  function toSummary(cycleIndex: number): ProgramCycleSummary {
    const summary = cycles.get(cycleIndex)!
    return {
      cycleIndex,
      workoutCount: summary.workoutIds.size,
      workingSets: summary.workingSets,
      reps: summary.reps,
      volumeKg: summary.volumeKg,
    }
  }

  return {
    latest: toSummary(latestIndex),
    previous: previousIndex == null ? null : toSummary(previousIndex),
  }
}
