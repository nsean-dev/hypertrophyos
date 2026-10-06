import {
db,
newId,
getSettings
} from '../db'
import {
getExercise as getExerciseContent
} from '../content'
import { sanitizeMultiplier } from '../../lib/num'
import {
canonicalSetType,
effectiveSetType
} from '../../lib/setType'
import {
GroupedSetValidationError,
isGroupedSetType,validateGroupedBout
} from '../../lib/groupedSet'
import {
buildGroupedWorkoutExercises,
buildUngroupedWorkoutExercises,
} from '../../lib/workoutSections'
import type {
WorkoutExercise,
ExerciseSet,
SetSegment
} from '../../types'
import { getExerciseFeedback } from './exerciseFeedback'
import { sanitizeSetFields,validLoggedAt,withoutUndefinedFields } from './shared'
import { buildProgramReplacementFromWorkout } from './templatePrescriptions'
import { isCurrentProgramTemplate } from './templateRecords'
import { deleteSegmentsForWorkoutExercises } from './workouts'

// ---- Exercise slots --------------------------------------------------------

export async function addExerciseToWorkout(
  workoutId: string,
  exerciseId: string,
): Promise<string> {
  const [settings, feedback] = await Promise.all([
    getSettings(),
    getExerciseFeedback(exerciseId),
  ])
  const id = newId('we')
  await db.transaction('rw', db.workouts, db.workoutExercises, async () => {
    if (!(await db.workouts.get(workoutId))) throw new Error('Workout not found.')
    const existing = await db.workoutExercises.where({ workoutId }).toArray()
    const orderIndex = existing.reduce((max, row) => Math.max(max, row.orderIndex), -1) + 1
    const we: WorkoutExercise = {
      id,
      workoutId,
      exerciseId,
      orderIndex,
      isFocus: false,
      supersetGroup: null,
      targetSets: 3,
      targetReps: 10,
      targetWeightKg: null,
      setType: null,
      minReps: null,
      maxReps: null,
      progressionMode: null,
      targetRir: null,
      targetDurationS: null,
      roundDurationsS: null,
      roundRestSeconds: null,
      warmupSets: null,
      restSeconds: feedback?.restSeconds ?? settings.defaultRestSeconds,
      progressionAction: null,
      progressionReasons: [],
      selectionReasons: [],
    }
    await db.workoutExercises.add(we)
  })
  return id
}

/** Build a replacement slot without transferring exercise-specific load advice. */
export function buildReplacedWorkoutExercise(
  workoutExercise: WorkoutExercise,
  replacementExerciseId: string,
): WorkoutExercise {
  const cleanExerciseId = replacementExerciseId.trim()
  if (!cleanExerciseId) throw new Error('Replacement exercise is required.')
  if (cleanExerciseId === workoutExercise.exerciseId) {
    throw new Error('Replacement exercise must differ from the current exercise.')
  }
  return {
    ...workoutExercise,
    exerciseId: cleanExerciseId,
    targetWeightKg: null,
    targetDurationS: null,
    roundDurationsS: null,
    roundRestSeconds: null,
    warmupSets: null,
    tempoNotes: null,
    progressionAction: null,
    progressionReasons: [],
    selectionReasons: [],
  }
}

/** Replace an unlogged slot while preserving the workout's planned position. */
export async function replaceWorkoutExercise(
  workoutExerciseId: string,
  replacementExerciseId: string,
): Promise<void> {
  const replacement = getExerciseContent(replacementExerciseId.trim())
  if (!replacement) throw new Error('Replacement exercise was not found.')

  await db.transaction('rw', db.workoutExercises, db.exerciseSets, async () => {
    const workoutExercise = await db.workoutExercises.get(workoutExerciseId)
    if (!workoutExercise) throw new Error('Workout exercise was not found.')
    const loggedSets = await db.exerciseSets.where({ workoutExerciseId }).count()
    if (loggedSets > 0) {
      throw new Error('Cannot replace an exercise after a set has been logged.')
    }
    await db.workoutExercises.put(
      buildReplacedWorkoutExercise(workoutExercise, replacement.id),
    )
  })
}

/** Apply a session replacement to the owning program only after an explicit user choice. */
export async function applyProgramReplacementFromWorkout(
  workoutExerciseId: string,
  originalExerciseId: string,
): Promise<void> {
  const cleanOriginalExerciseId = originalExerciseId.trim()
  if (!cleanOriginalExerciseId) throw new Error('Original exercise is required.')

  await db.transaction(
    'rw',
    [
      db.workouts,
      db.workoutExercises,
      db.exerciseSets,
      db.programs,
      db.workoutTemplates,
      db.templateExercises,
      db.programCycleOverrides,
    ],
    async () => {
      const workoutExercise = await db.workoutExercises.get(workoutExerciseId)
      if (!workoutExercise) throw new Error('Workout exercise was not found.')
      if (workoutExercise.exerciseId === cleanOriginalExerciseId) {
        throw new Error('The session slot has not been replaced.')
      }
      if (!getExerciseContent(workoutExercise.exerciseId)) {
        throw new Error('Replacement exercise was not found.')
      }

      const loggedSets = await db.exerciseSets.where({ workoutExerciseId }).count()
      if (loggedSets > 0) {
        throw new Error('Cannot update a program after a set has been logged.')
      }

      const workout = await db.workouts.get(workoutExercise.workoutId)
      if (
        !workout ||
        workout.source !== 'program' ||
        workout.programId == null ||
        workout.programTemplateId == null
      ) {
        throw new Error('Workout exercise is not from a structured program.')
      }

      const program = await db.programs.get(workout.programId)
      if (!program) throw new Error('Program not found.')
      const template = await db.workoutTemplates.get(workout.programTemplateId)
      if (!template || !isCurrentProgramTemplate(program, template)) {
        throw new Error('Program day does not belong to this program.')
      }

      const sourceMatches = (await db.templateExercises.where({ templateId: template.id }).toArray()).filter(
        (row) => row.orderIndex === workoutExercise.orderIndex && row.exerciseId === cleanOriginalExerciseId,
      )
      if (sourceMatches.length !== 1) {
        throw new Error('Program day no longer matches this session slot.')
      }
      const [source] = sourceMatches

      const updated = buildProgramReplacementFromWorkout(
        source,
        workoutExercise,
        cleanOriginalExerciseId,
      )
      const now = Date.now()
      const overrides = await db.programCycleOverrides
        .where('programId')
        .equals(program.id)
        .filter((override) => override.templateExerciseId === source.id)
        .toArray()
      await db.templateExercises.put(updated)
      if (overrides.length > 0) {
        await db.programCycleOverrides.bulkDelete(overrides.map((override) => override.id))
      }
      await db.workoutTemplates.put({ ...template, updatedAt: now })
      await db.programs.put({ ...program, updatedAt: now })
    },
  )
}

export async function removeWorkoutExercise(workoutExerciseId: string): Promise<void> {
  await db.transaction('rw', db.workoutExercises, db.exerciseSets, db.exerciseSetSegments, async () => {
    await deleteSegmentsForWorkoutExercises([workoutExerciseId])
    await db.exerciseSets.where({ workoutExerciseId }).delete()
    await db.workoutExercises.delete(workoutExerciseId)
  })
}

/** Group two or more slots from the same workout without touching their logged sets. */
export async function groupWorkoutExercises(
  workoutId: string,
  workoutExerciseIds: readonly string[],
): Promise<number> {
  const selectedIds = new Set(workoutExerciseIds)
  if (selectedIds.size < 2) throw new Error('A superset needs at least two exercises.')

  return db.transaction('rw', db.workoutExercises, async () => {
    const rows = await db.workoutExercises.where({ workoutId }).sortBy('orderIndex')
    const rowIds = new Set(rows.map((row) => row.id))
    if ([...selectedIds].some((id) => !rowIds.has(id))) {
      throw new Error('Every selected exercise must belong to the workout.')
    }
    const nextGroup = rows.reduce(
      (max, row) => Math.max(max, row.supersetGroup ?? 0),
      0,
    ) + 1
    const next = buildGroupedWorkoutExercises(rows, selectedIds, nextGroup)
    await db.workoutExercises.bulkPut(next)
    return nextGroup
  })
}

/** Remove one superset label from a workout while preserving every set record. */
export async function ungroupWorkoutExercises(
  workoutId: string,
  supersetGroup: number,
): Promise<void> {
  await db.transaction('rw', db.workoutExercises, async () => {
    const rows = await db.workoutExercises.where({ workoutId }).sortBy('orderIndex')
    if (!rows.some((row) => row.supersetGroup === supersetGroup)) {
      throw new Error('Superset group was not found in the workout.')
    }
    await db.workoutExercises.bulkPut(buildUngroupedWorkoutExercises(rows, supersetGroup))
  })
}

// ---- Set logging -----------------------------------------------------------

function buildLoggedSet(
  workoutExerciseId: string,
  data: Partial<ExerciseSet>,
  id: string,
  setIndex: number,
  defaultLoggedAt: number | null,
): ExerciseSet {
  const clean = sanitizeSetFields(data)
  const setType = canonicalSetType({
    setType: clean.setType,
    isWarmup: clean.isWarmup,
    durationS: clean.durationS,
  })
  if ((setType === 'drop' || setType === 'myo') && (clean.durationS ?? 0) > 0) {
    throw new Error('Drop and myo sets cannot be timed.')
  }
  const set: ExerciseSet = {
    id,
    workoutExerciseId,
    setIndex,
    reps: setType === 'timed' ? null : clean.reps ?? null,
    weightKg: setType === 'timed' ? null : clean.weightKg ?? null,
    durationS: clean.durationS ?? null,
    distanceM: clean.distanceM ?? null,
    incline: clean.incline ?? null,
    resistance: clean.resistance ?? null,
    setType,
    side: clean.side ?? null,
    isWarmup: setType === 'warmup',
    note: clean.note ?? null,
    multiplier: sanitizeMultiplier(data.multiplier),
    partialReps: setType === 'timed' ? null : clean.partialReps ?? null,
    rir: setType === 'warmup' || setType === 'timed' ? null : clean.rir ?? null,
    hitFailure: clean.hitFailure ?? false,
    loggedAt: validLoggedAt(data.loggedAt === undefined ? defaultLoggedAt : data.loggedAt),
  }
  return set
}

async function nextSetIndex(workoutExerciseId: string): Promise<number> {
  const rows = await db.exerciseSets.where({ workoutExerciseId }).toArray()
  return rows.reduce((next, row) => Math.max(next, row.setIndex + 1), 0)
}

async function workoutLoggingDate(workoutExerciseId: string): Promise<number | null> {
  const slot = await db.workoutExercises.get(workoutExerciseId)
  if (!slot) throw new Error('Exercise slot not found.')
  const workout = await db.workouts.get(slot.workoutId)
  if (!workout) throw new Error('Workout not found.')
  return workout.status === 'completed' ? workout.completedAt : null
}

export async function logSet(
  workoutExerciseId: string,
  data: Partial<ExerciseSet>,
): Promise<string> {
  return db.transaction('rw', db.workouts, db.workoutExercises, db.exerciseSets, async () => {
    const loggedAt = await workoutLoggingDate(workoutExerciseId)
    const set = buildLoggedSet(workoutExerciseId, data, newId('s'), await nextSetIndex(workoutExerciseId), loggedAt)
    await db.exerciseSets.add(set)
    return set.id
  })
}

/** Commit one logical set and every follow-on bout together, including index allocation. */
export async function logGroupedSet(
  workoutExerciseId: string,
  data: Partial<ExerciseSet>,
  bouts: readonly SetSegmentInput[],
): Promise<string> {
  // Capture the authored group before the transaction yields to another caller/UI update.
  const parentData = { ...data }
  const childBouts = bouts.map((bout) => ({ ...bout }))
  if (!isGroupedSetType(parentData.setType) || parentData.isWarmup === true || (parentData.durationS ?? 0) !== 0) {
    throw new GroupedSetValidationError('Grouped entry requires a non-warm-up, non-timed drop or myo set.')
  }
  validateGroupedBout(parentData, 'Parent set')
  if (childBouts.length === 0) throw new GroupedSetValidationError('Add at least one follow-on bout before logging this group.')
  childBouts.forEach((bout, index) => validateGroupedBout(bout, `Bout ${index + 1}`))
  return db.transaction('rw', db.workouts, db.workoutExercises, db.exerciseSets, db.exerciseSetSegments, async () => {
    const loggedAt = await workoutLoggingDate(workoutExerciseId)
    const parent = buildLoggedSet(workoutExerciseId, parentData, newId('s'), await nextSetIndex(workoutExerciseId), loggedAt)
    const segments = childBouts.map((bout, index) => buildSetSegmentRecord(parent, index, newId('seg'), bout))
    await db.exerciseSets.add(parent)
    await db.exerciseSetSegments.bulkAdd(segments)
    return parent.id
  })
}

export async function updateSet(
  setId: string,
  patch: Partial<ExerciseSet>,
): Promise<void> {
  await db.transaction('rw', db.exerciseSets, db.exerciseSetSegments, async () => {
    const current = await db.exerciseSets.get(setId)
    if (!current) throw new Error('Set not found.')
    const authoredPatch = withoutUndefinedFields(patch)
    const clean = sanitizeSetFields(authoredPatch)
    if ('loggedAt' in authoredPatch) clean.loggedAt = validLoggedAt(authoredPatch.loggedAt)
    const merged = { ...current, ...clean }
    const setType = canonicalSetType(merged)
    if (isGroupedSetType(setType)) {
      if ('hitFailure' in authoredPatch && typeof authoredPatch.hitFailure !== 'boolean') {
        throw new GroupedSetValidationError('Parent set failure status must be a boolean.')
      }
      validateGroupedBout({
        reps: 'reps' in authoredPatch ? authoredPatch.reps : current.reps,
        weightKg: 'weightKg' in authoredPatch ? authoredPatch.weightKg : current.weightKg,
        partialReps: 'partialReps' in authoredPatch ? authoredPatch.partialReps : current.partialReps,
        rir: 'rir' in authoredPatch ? authoredPatch.rir : current.rir,
        hitFailure: 'hitFailure' in authoredPatch ? authoredPatch.hitFailure : current.hitFailure,
      }, 'Parent set')
    }
    if ((setType === 'drop' || setType === 'myo') && (merged.durationS ?? 0) > 0) {
      throw new Error('Drop and myo sets cannot be timed.')
    }
    const childCount = await db.exerciseSetSegments.where({ exerciseSetId: setId }).count()
    if (childCount > 0 && setType !== 'drop' && setType !== 'myo') {
      throw new GroupedSetValidationError('Remove this set\'s drop/myo bouts before changing its type.')
    }
    const touchesTypeSemantics =
      'setType' in clean || 'isWarmup' in clean || 'durationS' in clean
    await db.exerciseSets.update(
      setId,
      touchesTypeSemantics ? sanitizeSetFields({ ...clean, setType }) : clean,
    )
  })
}

export async function deleteSet(setId: string): Promise<void> {
  await db.transaction('rw', db.exerciseSets, db.exerciseSetSegments, async () => {
    await db.exerciseSetSegments.where({ exerciseSetId: setId }).delete()
    await db.exerciseSets.delete(setId)
  })
}

// ---- Grouped set child bouts -----------------------------------------------

export type SetSegmentInput = Pick<SetSegment, 'reps'> & Partial<
  Pick<
    SetSegment,
    'weightKg' | 'partialReps' | 'rir' | 'hitFailure' | 'restSeconds' | 'loggedAt'
  >
>

export type SetSegmentPatch = Partial<
  Pick<
    SetSegment,
    'reps' | 'weightKg' | 'partialReps' | 'rir' | 'hitFailure' | 'restSeconds' | 'loggedAt'
  >
>

export function positiveSegmentReps(value: number | null | undefined, label = 'Segment reps'): number {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value <= 0) {
    throw new Error(`${label} must be a positive whole number.`)
  }
  return value
}

export function segmentLoggedAt(
  value: number | null | undefined,
  fallback: number,
  label = 'Segment loggedAt',
): number {
  if (value == null) return fallback
  if (!Number.isFinite(value) || value <= 0) {
    throw new Error(`${label} must be a positive timestamp.`)
  }
  return value
}

function assertSegmentParent(parent: ExerciseSet): void {
  const setType = effectiveSetType(parent)
  if (parent.isWarmup || setType === 'warmup') {
    throw new Error('A warm-up set cannot have drop/myo bouts.')
  }
  if (setType !== 'drop' && setType !== 'myo') {
    throw new Error('Grouped bouts require a drop or myo parent set.')
  }
  if ((parent.durationS ?? 0) > 0) throw new Error('A timed set cannot have drop/myo bouts.')
}

/** Pure constructor shared by live logging and backup-contract tests. */
export function buildSetSegmentRecord(
  parent: ExerciseSet,
  existingCount: number,
  id: string,
  data: SetSegmentInput,
): SetSegment {
  assertSegmentParent(parent)
  validateGroupedBout(data, 'Follow-on bout')
  return {
    id,
    exerciseSetId: parent.id,
    segmentIndex: Math.max(0, Math.floor(Number.isFinite(existingCount) ? existingCount : 0)),
    reps: positiveSegmentReps(data.reps),
    weightKg: data.weightKg ?? null,
    partialReps: data.partialReps ?? null,
    rir: data.rir ?? null,
    hitFailure: data.hitFailure ?? false,
    restSeconds: data.restSeconds ?? null,
    loggedAt: segmentLoggedAt(data.loggedAt, parent.loggedAt),
  }
}

/** Return only rows whose sibling index must change to restore a stable, gap-free order. */
export function renumberSetSegments(segments: readonly SetSegment[]): SetSegment[] {
  const ordered = [...segments].sort(
    (left, right) => left.segmentIndex - right.segmentIndex || left.id.localeCompare(right.id),
  )
  const changed: SetSegment[] = []
  ordered.forEach((segment, segmentIndex) => {
    if (segment.segmentIndex !== segmentIndex) changed.push({ ...segment, segmentIndex })
  })
  return changed
}

export async function listSetSegments(setId: string): Promise<SetSegment[]> {
  const rows = await db.exerciseSetSegments.where({ exerciseSetId: setId }).toArray()
  return rows.sort(
    (left, right) => left.segmentIndex - right.segmentIndex || left.id.localeCompare(right.id),
  )
}

/** Batch-load ordered child bouts for derived volume/recovery consumers. */
export async function setSegmentsBySet(
  setIds: readonly string[],
): Promise<Map<string, SetSegment[]>> {
  const grouped = new Map<string, SetSegment[]>()
  const uniqueIds = [...new Set(setIds)]
  if (uniqueIds.length === 0) return grouped
  const rows = await db.exerciseSetSegments.where('exerciseSetId').anyOf(uniqueIds).toArray()
  for (const row of rows) {
    const bucket = grouped.get(row.exerciseSetId)
    if (bucket) bucket.push(row)
    else grouped.set(row.exerciseSetId, [row])
  }
  for (const bucket of grouped.values()) {
    bucket.sort(
      (left, right) => left.segmentIndex - right.segmentIndex || left.id.localeCompare(right.id),
    )
  }
  return grouped
}

export async function addSetSegment(setId: string, data: SetSegmentInput): Promise<string> {
  return db.transaction('rw', db.exerciseSets, db.exerciseSetSegments, async () => {
    const parent = await db.exerciseSets.get(setId)
    if (!parent) throw new Error('Set not found.')
    const existingCount = await db.exerciseSetSegments.where({ exerciseSetId: setId }).count()
    const segment = buildSetSegmentRecord(parent, existingCount, newId('seg'), data)
    await db.exerciseSetSegments.add(segment)
    return segment.id
  })
}

export async function updateSetSegment(segmentId: string, patch: SetSegmentPatch): Promise<void> {
  await db.transaction('rw', db.exerciseSets, db.exerciseSetSegments, async () => {
    const segment = await db.exerciseSetSegments.get(segmentId)
    if (!segment) throw new Error('Set segment not found.')
    const parent = await db.exerciseSets.get(segment.exerciseSetId)
    if (!parent) throw new Error('Set segment points to a missing parent set.')
    assertSegmentParent(parent)
    const authoredPatch = withoutUndefinedFields(patch)
    if ('hitFailure' in authoredPatch && typeof authoredPatch.hitFailure !== 'boolean') {
      throw new Error('Follow-on bout failure status must be a boolean.')
    }
    validateGroupedBout({
      reps: 'reps' in authoredPatch ? authoredPatch.reps : segment.reps,
      weightKg: 'weightKg' in authoredPatch ? authoredPatch.weightKg : segment.weightKg,
      partialReps: 'partialReps' in authoredPatch ? authoredPatch.partialReps : segment.partialReps,
      rir: 'rir' in authoredPatch ? authoredPatch.rir : segment.rir,
      hitFailure: 'hitFailure' in authoredPatch ? authoredPatch.hitFailure : segment.hitFailure,
      restSeconds: 'restSeconds' in authoredPatch ? authoredPatch.restSeconds : segment.restSeconds,
    }, 'Follow-on bout')
    const clean: SetSegmentPatch = {}
    if ('reps' in authoredPatch) clean.reps = positiveSegmentReps(authoredPatch.reps)
    if ('weightKg' in authoredPatch) clean.weightKg = authoredPatch.weightKg ?? null
    if ('partialReps' in authoredPatch) clean.partialReps = authoredPatch.partialReps ?? null
    if ('rir' in authoredPatch) clean.rir = authoredPatch.rir ?? null
    if ('hitFailure' in authoredPatch) clean.hitFailure = authoredPatch.hitFailure
    if ('restSeconds' in authoredPatch) clean.restSeconds = authoredPatch.restSeconds ?? null
    if ('loggedAt' in authoredPatch) clean.loggedAt = segmentLoggedAt(authoredPatch.loggedAt, parent.loggedAt)
    await db.exerciseSetSegments.update(segmentId, clean)
  })
}

export async function deleteSetSegment(segmentId: string): Promise<void> {
  await db.transaction('rw', db.exerciseSetSegments, async () => {
    const segment = await db.exerciseSetSegments.get(segmentId)
    if (!segment) return
    await db.exerciseSetSegments.delete(segmentId)
    const siblings = await db.exerciseSetSegments
      .where({ exerciseSetId: segment.exerciseSetId })
      .toArray()
    const changed = renumberSetSegments(siblings)
    if (changed.length > 0) await db.exerciseSetSegments.bulkPut(changed)
  })
}
