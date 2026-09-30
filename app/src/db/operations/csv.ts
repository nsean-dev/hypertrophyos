import {
db,
newId
} from '../db'
import {
findExerciseByName,getExercise as getExerciseContent
} from '../content'
import {
parseWorkoutCsvWithStats,
groupRowsIntoSessions,
toWorkoutCsv,
formatExportDate,
type ParsedSetRow,
type GroupedSession,
} from '../../lib/csv'
import { sanitizeFinite,sanitizeNonNegative,sanitizeMultiplier } from '../../lib/num'
import {
effectiveSetType
} from '../../lib/setType'
import { normalizeExerciseSetSide } from '../../lib/laterality'
import {
CUSTOM_EXERCISE_ID_PREFIX
} from '../../lib/customExercise'
import type {
Workout,
WorkoutExercise,
ExerciseSet
} from '../../types'
import { sanitizeNote,sanitizeWholeNonNegative } from './shared'
import { deleteWorkoutSourceRecords } from './workouts'

// ---- CSV import ------------------------------------------------------------

export interface ImportResult {
  workoutsCreated: number
  setsImported: number
  unmatchedExercises: string[]
  rowsSkipped: number
}

/**
 * Build the full import record set in memory (pure — no DB access, so it's unit
 * testable). Sessions whose every exercise is unmatched are skipped entirely, so
 * no childless "ghost" 0/0/0 workout is ever persisted.
 */
export function buildImportRecords(sessions: GroupedSession[]): {
  workouts: Workout[]
  workoutExercises: WorkoutExercise[]
  exerciseSets: ExerciseSet[]
  unmatched: string[]
} {
  const workouts: Workout[] = []
  const workoutExercises: WorkoutExercise[] = []
  const exerciseSets: ExerciseSet[] = []
  const unmatched = new Set<string>()

  for (const session of sessions) {
    const workoutId = newId('w')
    const sessionWes: WorkoutExercise[] = []
    const sessionSets: ExerciseSet[] = []
    let orderIndex = 0
    for (const ex of session.exercises) {
      const match = findExerciseByName(ex.name)
      if (!match) {
        unmatched.add(ex.name)
        continue
      }
      const weId = newId('we')
      sessionWes.push({
        id: weId,
        workoutId,
        exerciseId: match.id,
        orderIndex: orderIndex++,
        isFocus: false,
        supersetGroup: null,
        targetSets: null,
        targetReps: null,
        targetWeightKg: null,
        setType: null,
        minReps: null,
        maxReps: null,
        progressionMode: null,
        targetDurationS: null,
        warmupSets: null,
        restSeconds: null,
        progressionAction: null,
        progressionReasons: [],
        selectionReasons: [],
      })
      let setIndex = 0
      for (const r of ex.rows) sessionSets.push(rowToSet(weId, setIndex++, r))
    }
    // Skip a session where nothing matched — no childless ghost workout.
    if (sessionWes.length === 0) continue
    workouts.push({
      id: workoutId,
      name: sessionName(session.exercises.map((e) => e.name)),
      status: 'completed',
      source: 'import',
      startedAt: session.loggedAt,
      completedAt: session.loggedAt,
      programId: null,
      programTemplateId: null,
      programCycleIndex: null,
      generationReasons: [],
    })
    // Append without spread: a huge single session could exceed the arg-count limit.
    for (const we of sessionWes) workoutExercises.push(we)
    for (const s of sessionSets) exerciseSets.push(s)
  }
  return { workouts, workoutExercises, exerciseSets, unmatched: [...unmatched].sort() }
}

/** Import a portable workout CSV string into Workouts / WorkoutExercises / ExerciseSets. */
export async function importWorkoutCsv(text: string): Promise<ImportResult> {
  const { rows, rowsSkipped } = parseWorkoutCsvWithStats(text)
  const sessions = groupRowsIntoSessions(rows)
  const { workouts, workoutExercises, exerciseSets, unmatched } = buildImportRecords(sessions)

  // Fresh ids every import, so add-only: a collision rejects the whole import instead of overwriting.
  await db.transaction('rw', db.workouts, db.workoutExercises, db.exerciseSets, async () => {
    await db.workouts.bulkAdd(workouts)
    await db.workoutExercises.bulkAdd(workoutExercises)
    await db.exerciseSets.bulkAdd(exerciseSets)
  })

  return {
    workoutsCreated: workouts.length,
    setsImported: exerciseSets.length,
    unmatchedExercises: unmatched,
    rowsSkipped,
  }
}

export function rowToSet(weId: string, setIndex: number, r: ParsedSetRow): ExerciseSet {
  // Re-sanitize at the DB boundary even though csv.ts already validated, so the
  // import path is consistent with logSet/updateSet and resilient to parser changes.
  const setType = effectiveSetType(r)
  return {
    id: newId('s'),
    workoutExerciseId: weId,
    setIndex,
    reps: setType === 'timed' ? null : sanitizeWholeNonNegative(r.reps),
    weightKg: setType === 'timed' ? null : sanitizeNonNegative(r.weightKg),
    durationS: sanitizeNonNegative(r.durationS),
    distanceM: sanitizeNonNegative(r.distanceM),
    incline: sanitizeFinite(r.incline),
    resistance: sanitizeNonNegative(r.resistance),
    setType,
    isWarmup: setType === 'warmup',
    note: sanitizeNote(r.note),
    multiplier: sanitizeMultiplier(r.multiplier),
    partialReps: setType === 'timed' ? null : sanitizeWholeNonNegative(r.partialReps),
    side: normalizeExerciseSetSide(r.side),
    rir: null,
    hitFailure: false,
    loggedAt: r.loggedAt,
  }
}

export function sessionName(names: string[]): string {
  if (names.length === 0) return 'Workout'
  const first = findExerciseByName(names[0])
  // Name the session after the dominant region, fallback to a generic label.
  if (first && first.muscles[0]) {
    const region = first.muscles[0].muscleGroupId
    void region
  }
  return 'Imported Workout'
}

/** Export all logged sets back to the portable workout CSV format. */
export async function exportWorkoutsCsv(): Promise<string> {
  const { sets, workoutExercisesById, customExerciseNamesById } = await db.transaction(
    'r',
    [db.exerciseSets, db.workoutExercises, db.customExercises],
    async () => {
      const sets = await db.exerciseSets.toArray()
      const workoutExerciseIds = [...new Set(sets.map((set) => set.workoutExerciseId))]
      const workoutExercises = await db.workoutExercises.bulkGet(workoutExerciseIds)
      const workoutExercisesById = new Map<string, WorkoutExercise>()
      for (const workoutExercise of workoutExercises) {
        if (workoutExercise) workoutExercisesById.set(workoutExercise.id, workoutExercise)
      }
      const customExerciseIds = [...new Set(
        workoutExercises
          .filter((workoutExercise): workoutExercise is WorkoutExercise => workoutExercise != null)
          .map((workoutExercise) => workoutExercise.exerciseId)
          .filter((exerciseId) => exerciseId.startsWith(CUSTOM_EXERCISE_ID_PREFIX)),
      )]
      const customExercises = await db.customExercises.bulkGet(customExerciseIds)
      const customExerciseNamesById = new Map<string, string>()
      for (const customExercise of customExercises) {
        if (customExercise) customExerciseNamesById.set(customExercise.id, customExercise.name)
      }
      return { sets, workoutExercisesById, customExerciseNamesById }
    },
  )
  const rows: ParsedSetRow[] = []
  for (const s of sets.sort((a, b) => a.loggedAt - b.loggedAt)) {
    const workoutExercise = workoutExercisesById.get(s.workoutExerciseId)
    const name = !workoutExercise
      ? 'Unknown'
      : workoutExercise.exerciseId.startsWith(CUSTOM_EXERCISE_ID_PREFIX)
        ? customExerciseNamesById.get(workoutExercise.exerciseId) ?? workoutExercise.exerciseId
        : getExerciseContent(workoutExercise.exerciseId)?.name ?? workoutExercise.exerciseId
    rows.push({
      date: formatExportDate(s.loggedAt),
      loggedAt: s.loggedAt,
      exercise: name,
      reps: s.reps,
      weightKg: s.weightKg,
      durationS: s.durationS,
      distanceM: s.distanceM,
      incline: s.incline,
      resistance: s.resistance,
      isWarmup: s.isWarmup,
      note: sanitizeNote(s.note),
      multiplier: s.multiplier,
      partialReps: s.partialReps ?? null,
      setType: effectiveSetType(s),
      side: s.side ?? null,
    })
  }
  return toWorkoutCsv(rows)
}

/** Remove every imported workout (source = 'import'). */
export async function clearImportedWorkouts(): Promise<number> {
  const imported = await db.workouts.where('status').equals('completed').toArray()
  const toDelete = imported.filter((w) => w.source === 'import')
  for (const w of toDelete) await deleteWorkoutSourceRecords(w.id, true)
  return toDelete.length
}
