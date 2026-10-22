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
  /** Rows matching a set already in history (e.g. re-importing your own export), not added again. */
  duplicateSetsSkipped: number
}

/**
 * Identity of a logged set for duplicate detection. CSV dates carry whole seconds, so time is
 * compared at second precision; weight is compared to the gram so export rounding cannot split a
 * match. Distance is compared to the millimetre so same-duration cardio sets with different
 * distances stay distinct. Incline, resistance, and multiplier distinguish sets whose load or
 * conditions differ. A unilateral side remains part of the row identity; absent legacy sides
 * normalize to null.
 */
function setIdentity(
  exerciseId: string,
  loggedAt: number,
  reps: number | null,
  weightKg: number | null,
  durationS: number | null,
  distanceM: number | null,
  incline: number | null,
  resistance: number | null,
  multiplier: number,
  setType: string,
  side: ExerciseSet['side'],
): string {
  // Timed rows drop zero-valued rep/load placeholders at the DB boundary.
  const normalizedReps = setType === 'timed' ? null : reps
  const normalizedWeight = setType === 'timed' ? null : weightKg
  const weight = normalizedWeight == null ? '' : Math.round(normalizedWeight * 1000)
  // The portable export writes absent distance as 0, so both mean the same set.
  const distance = Math.round((distanceM ?? 0) * 1000)
  const inclineValue = Math.round((incline ?? 0) * 1000)
  const resistanceValue = Math.round((resistance ?? 0) * 1000)
  const multiplierValue = Math.round((multiplier ?? 1) * 1000)
  return `${exerciseId}|${Math.floor(loggedAt / 1000)}|${normalizedReps ?? ''}|${weight}|${durationS ?? 0}|${distance}|${inclineValue}|${resistanceValue}|${multiplierValue}|${setType}|${normalizeExerciseSetSide(side) ?? ''}`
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
      const match = ex.exerciseId ? getExerciseContent(ex.exerciseId) : findExerciseByName(ex.name)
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
      name: session.name?.trim() || sessionName(session.exercises.map((e) => e.name)),
      status: 'completed',
      source: 'import',
      startedAt: session.loggedAt,
      completedAt: sessionSets.reduce((latest, set) => Math.max(latest, set.loggedAt), session.completedAt ?? session.loggedAt),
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

/** Import already-parsed sessions while preserving external workout boundaries and names. */
export async function importGroupedWorkoutSessions(sessions: GroupedSession[], rowsSkipped: number): Promise<ImportResult> {
  const rows = sessions.flatMap((session) => session.exercises.flatMap((exercise) => exercise.rows))
  // Fresh ids every import, so add-only: a collision rejects the whole import instead of overwriting.
  return db.transaction('rw', db.workouts, db.workoutExercises, db.exerciseSets, async () => {
    // Skip rows already in history, so importing your own export (or the same file twice) does not
    // double-count recovery, targets, and records.
    // Keep multiplicity: one stored row should suppress only one matching CSV row, even when the
    // import contains several legitimate sets with identical values and second-level timestamps.
    const existingSetCounts = new Map<string, number>()
    if (rows.length > 0) {
      let lo = Infinity
      let hi = -Infinity
      for (const r of rows) {
        if (r.loggedAt < lo) lo = r.loggedAt
        if (r.loggedAt > hi) hi = r.loggedAt
      }
      const nearby = await db.exerciseSets.where('loggedAt').between(lo - 1000, hi + 1000, true, true).toArray()
      const weIds = [...new Set(nearby.map((set) => set.workoutExerciseId))]
      const wes = await db.workoutExercises.bulkGet(weIds)
      const exerciseByWe = new Map<string, string>()
      for (const we of wes) if (we) exerciseByWe.set(we.id, we.exerciseId)
      for (const set of nearby) {
        const exerciseId = exerciseByWe.get(set.workoutExerciseId)
        if (!exerciseId) continue
        const identity = setIdentity(exerciseId, set.loggedAt, set.reps, set.weightKg, set.durationS, set.distanceM, set.incline, set.resistance, set.multiplier, effectiveSetType(set), set.side)
        existingSetCounts.set(identity, (existingSetCounts.get(identity) ?? 0) + 1)
      }
    }
    let duplicateSetsSkipped = 0
    const freshRow = (r: ParsedSetRow): boolean => {
      const match = r.exerciseId ? getExerciseContent(r.exerciseId) : findExerciseByName(r.exercise)
      if (!match) return true
      const identity = setIdentity(match.id, r.loggedAt, r.reps, r.weightKg, r.durationS, r.distanceM, r.incline, r.resistance, r.multiplier, effectiveSetType(r), r.side)
      const existingCount = existingSetCounts.get(identity) ?? 0
      if (existingCount === 0) return true
      existingSetCounts.set(identity, existingCount - 1)
      duplicateSetsSkipped++
      return false
    }
    const freshSessions = sessions.map((session) => ({
      ...session,
      exercises: session.exercises
        .map((exercise) => ({ ...exercise, rows: exercise.rows.filter(freshRow) }))
        .filter((exercise) => exercise.rows.length > 0),
    })).filter((session) => session.exercises.length > 0)

    const { workouts, workoutExercises, exerciseSets, unmatched } = buildImportRecords(freshSessions)
    await db.workouts.bulkAdd(workouts)
    await db.workoutExercises.bulkAdd(workoutExercises)
    await db.exerciseSets.bulkAdd(exerciseSets)
    return {
      workoutsCreated: workouts.length,
      setsImported: exerciseSets.length,
      unmatchedExercises: unmatched,
      rowsSkipped,
      duplicateSetsSkipped,
    }
  })
}

/** Import a portable workout CSV string into Workouts / WorkoutExercises / ExerciseSets. */
export async function importWorkoutCsv(text: string): Promise<ImportResult> {
  const { rows, rowsSkipped } = parseWorkoutCsvWithStats(text)
  return importGroupedWorkoutSessions(groupRowsIntoSessions(rows), rowsSkipped)
}

function rowToSet(weId: string, setIndex: number, r: ParsedSetRow): ExerciseSet {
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
    rir: sanitizeNonNegative(r.rir),
    hitFailure: r.hitFailure === true,
    loggedAt: r.loggedAt,
  }
}

// Imported sessions get a fixed name; region-based naming would be a separate product change.
function sessionName(names: string[]): string {
  return names.length === 0 ? 'Workout' : 'Imported Workout'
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
