import { db, type WorkoutDB } from '../../db/db'
import { filterSetsAt, isWorkoutVisibleAt } from '../../lib/historyTime'
import type { ExerciseSet, SetSegment } from '../../types'

export interface ExerciseHistorySession {
  date: number
  workoutName: string
  targetSets: number | null
  targetReps: number | null
  targetWeightKg: number | null
  sets: ExerciseSet[]
}

export interface ExerciseHistorySnapshot {
  asOf: number
  sessions: ExerciseHistorySession[]
  segmentsBySet: Map<string, SetSegment[]>
  nextBoundary: number | null
}

/** One read-only source snapshot for a lift's history, including future visibility boundaries. */
export async function loadExerciseHistorySnapshot(
  exerciseId: string | undefined,
  asOf: number,
  database: WorkoutDB = db,
): Promise<ExerciseHistorySnapshot> {
  const empty = (): ExerciseHistorySnapshot => ({
    asOf,
    sessions: [],
    segmentsBySet: new Map(),
    nextBoundary: null,
  })
  if (!exerciseId || !Number.isFinite(asOf)) return empty()

  return database.transaction(
    'r',
    database.workouts,
    database.workoutExercises,
    database.exerciseSets,
    database.exerciseSetSegments,
    async () => {
      const slots = await database.workoutExercises.where('exerciseId').equals(exerciseId).toArray()
      if (slots.length === 0) return empty()

      const workoutIds = [...new Set(slots.map((slot) => slot.workoutId))]
      const [workoutRows, allSets] = await Promise.all([
        database.workouts.bulkGet(workoutIds),
        database.exerciseSets.where('workoutExerciseId').anyOf(slots.map((slot) => slot.id)).toArray(),
      ])
      const allSegments = allSets.length > 0
        ? await database.exerciseSetSegments.where('exerciseSetId').anyOf(allSets.map((set) => set.id)).toArray()
        : []
      const workoutsById = new Map(workoutIds.map((id, index) => [id, workoutRows[index]]))

      let nextBoundary = Number.POSITIVE_INFINITY
      const includeFutureBoundary = (value: number | null | undefined) => {
        if (value != null && Number.isFinite(value) && value > asOf) {
          nextBoundary = Math.min(nextBoundary, value)
        }
      }
      for (const workout of workoutRows) {
        includeFutureBoundary(workout?.startedAt)
        includeFutureBoundary(workout?.completedAt)
      }
      for (const set of allSets) includeFutureBoundary(set.loggedAt)
      for (const segment of allSegments) includeFutureBoundary(segment.loggedAt)

      const setsBySlot = new Map<string, ExerciseSet[]>()
      for (const set of filterSetsAt(allSets, asOf)) {
        const bucket = setsBySlot.get(set.workoutExerciseId)
        if (bucket) bucket.push(set)
        else setsBySlot.set(set.workoutExerciseId, [set])
      }
      const segmentsBySet = new Map<string, SetSegment[]>()
      for (const segment of allSegments) {
        const bucket = segmentsBySet.get(segment.exerciseSetId)
        if (bucket) bucket.push(segment)
        else segmentsBySet.set(segment.exerciseSetId, [segment])
      }
      for (const bucket of segmentsBySet.values()) {
        bucket.sort((a, b) => a.segmentIndex - b.segmentIndex || a.id.localeCompare(b.id))
      }

      const sessions: ExerciseHistorySession[] = []
      for (const slot of slots) {
        const sets = setsBySlot.get(slot.id)
        if (!sets?.length) continue
        const workout = workoutsById.get(slot.workoutId)
        if (workout && !isWorkoutVisibleAt(workout, asOf)) continue
        sets.sort((a, b) => a.setIndex - b.setIndex || a.loggedAt - b.loggedAt || a.id.localeCompare(b.id))
        sessions.push({
          date: workout?.completedAt ?? workout?.startedAt ?? sets[0].loggedAt,
          workoutName: workout?.name ?? 'Workout',
          targetSets: slot.targetSets,
          targetReps: slot.targetReps,
          targetWeightKg: slot.targetWeightKg,
          sets,
        })
      }
      sessions.sort((a, b) => b.date - a.date)
      return {
        asOf,
        sessions,
        segmentsBySet,
        nextBoundary: Number.isFinite(nextBoundary) ? nextBoundary : null,
      }
    },
  )
}
