import { filterSetsAt, isWorkoutVisibleAt } from './historyTime'
import type { Exercise, ExerciseSet, Workout, WorkoutExercise } from '../types'
import { isStapleExercise } from './stapleExercises'

type FrequencyWorkout = Pick<Workout, 'id' | 'status' | 'startedAt' | 'completedAt'>
type FrequencySlot = Pick<WorkoutExercise, 'id' | 'workoutId' | 'exerciseId'>
type FrequencySet = Pick<ExerciseSet, 'workoutExerciseId' | 'isWarmup' | 'setType' | 'reps' | 'durationS' | 'distanceM' | 'loggedAt'>

export type LibrarySort = 'most_completed' | 'alphabetical'

function positive(value: number | null): boolean {
  return value !== null && Number.isFinite(value) && value > 0
}

/** A completed workout contributes at most one use of each exercise, not one use per set. */
export function countCompletedExerciseSessions(
  workouts: readonly FrequencyWorkout[],
  slots: readonly FrequencySlot[],
  sets: readonly FrequencySet[],
  asOf: number,
): Map<string, number> {
  if (!Number.isFinite(asOf)) return new Map()

  const completedIds = new Set(
    workouts
      .filter((workout) => workout.status === 'completed' && isWorkoutVisibleAt(workout, asOf))
      .map((workout) => workout.id),
  )
  const slotById = new Map(slots
    .filter((slot) => completedIds.has(slot.workoutId))
    .map((slot) => [slot.id, slot]))
  const sessionsByExercise = new Map<string, Set<string>>()

  for (const set of filterSetsAt(sets, asOf)) {
    if (set.isWarmup || set.setType === 'warmup') continue
    if (!positive(set.reps) && !positive(set.durationS) && !positive(set.distanceM)) continue
    const slot = slotById.get(set.workoutExerciseId)
    if (!slot) continue
    const sessions = sessionsByExercise.get(slot.exerciseId) ?? new Set<string>()
    sessions.add(slot.workoutId)
    sessionsByExercise.set(slot.exerciseId, sessions)
  }

  return new Map([...sessionsByExercise].map(([exerciseId, sessions]) => [exerciseId, sessions.size]))
}

/** Sort the full filtered pool before the Library's display cap is applied. */
export function sortLibraryExercises<T extends Pick<Exercise, 'id' | 'name'>>(
  exercises: readonly T[],
  counts: ReadonlyMap<string, number>,
  sort: LibrarySort,
): T[] {
  // Among equal counts (every exercise, for a new lifter), widely used staple lifts come first so
  // the default list opens on bench press and squats rather than "3/4 Sit-Up" and foam rolling.
  const staple = (exercise: T) => (isStapleExercise(exercise.id) ? 1 : 0)
  return [...exercises].sort((a, b) =>
    (sort === 'most_completed' ? (counts.get(b.id) ?? 0) - (counts.get(a.id) ?? 0) : 0) ||
    (sort === 'most_completed' ? staple(b) - staple(a) : 0) ||
    a.name.localeCompare(b.name, 'en', { sensitivity: 'base' }) ||
    a.id.localeCompare(b.id),
  )
}
