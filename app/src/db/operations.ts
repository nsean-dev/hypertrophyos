// Mutations and queries over the user-data tables.
import {
  db,
  newId,
  getSettings,
  getPlanConfig,
  DEFAULT_SETTINGS,
  DEFAULT_PLAN,
  MAX_FOCUS_EXERCISES,
} from './db'
import {
  EQUIPMENT,
  findExerciseByName,
  findBundledExerciseByName,
  normalizeExerciseName,
  getExercise as getExerciseContent,
  hydrateCustomExercises,
  removeCustomExercise as removeCustomExerciseContent,
  upsertCustomExercise,
} from './content'
import { muscleGroupById } from '../lib/muscleMap'
import {
  parseWorkoutCsvWithStats,
  groupRowsIntoSessions,
  toWorkoutCsv,
  formatExportDate,
  type ParsedSetRow,
  type GroupedSession,
} from '../lib/csv'
import { clamp, sanitizeFinite, sanitizeNonNegative, sanitizeMultiplier } from '../lib/num'
import {
  canonicalSetType,
  effectiveSetType,
  normalizeSetType,
} from '../lib/setType'
import { normalizeLimitationTags } from '../lib/limitations'
import { normalizeMachineStationProfiles } from '../lib/machineStations'
import { customExerciseHasReferences } from '../lib/customExerciseReferences'
import { normalizeBodyweightLoadFraction } from '../lib/bodyweightLoad'
import { normalizeExerciseSetSide, EXERCISE_SET_SIDES } from '../lib/laterality'
import { filterRowsAt, filterTimestampedAt } from '../lib/historyTime'
import { effectiveRepCredit } from '../lib/reps'
import {
  buildCustomExerciseRecord,
  CUSTOM_EXERCISE_CATEGORIES,
  CUSTOM_EXERCISE_ID_PREFIX,
  CUSTOM_EXERCISE_LATERALITIES,
  CUSTOM_EXERCISE_TRACKING_METRICS,
  type CustomExerciseInput,
} from '../lib/customExercise'
import { computeRecovery, RECOVERY_CONFIG } from '../engines/recovery'
import { computeStrength, STRENGTH_CONFIG } from '../engines/strength'
import { computeWeeklyTargets, weekBounds, targetDeficitMultipliers } from '../engines/targets'
import {
  GroupedSetValidationError,
  isGroupedSetType,
  normalizePlannedSetType,
  validateGroupedBout,
} from '../lib/groupedSet'
import {
  GENERATOR_CONFIG,
  generateWorkout,
  applyGeneratorSessionOverrides,
  generatorSessionOverrideReasons,
  loadingConstraintsForExercise,
  splitDaysForTrainingSplit,
  recentExerciseIdsFromHistory,
  type GeneratedWorkout,
  type GeneratorSessionOverrides,
  type GeneratorInput,
  type GeneratorProgressionHistory,
  type SplitDay,
} from '../engines/generator'
import {
  recommendProgression,
  type ProgressionRecommendation,
  type ProgressionSetPerformance,
} from '../engines/progression'
import { applyProgramDeload } from '../engines/programDeload'
import {
  resolveOnDemandWorkout,
  type ResolvedOnDemandWorkout,
} from '../lib/onDemandWorkouts'
import {
  resolveStarterProgram,
  type ResolvedStarterProgram,
} from '../lib/starterPrograms'
import {
  applyProgramEmphasisToPlan,
  normalizeProgramEmphasis,
} from '../lib/programEmphasis'
import {
  buildGroupedWorkoutExercises,
  buildUngroupedWorkoutExercises,
} from '../lib/workoutSections'
import type {
  Workout,
  WorkoutExercise,
  ExerciseSet,
  SetSegment,
  BodyMetric,
  ProgressPhoto,
  ProgressPhotoPose,
  GymProfile,
  GymEquipment,
  Settings,
  PlanConfig,
  PlanMuscleFocus,
  Units,
  Experience,
  TrainingSplit,
  Goal,
  FitnessDiscipline,
  Variability,
  WorkoutTemplate,
  TemplateExercise,
  ProgramCycleOverride,
  TemplateSource,
  Program,
  ProgramStatus,
  ProgramSource,
  ProgramDeloadMode,
  ExerciseFeedback,
  ExerciseFeedbackRecommendation,
  Exercise,
  WarmupSetPrescription,
  ProgressionMode,
  MachineStationProfile,
} from '../types'

const BACKUP_APP = 'HypertrophyOS'
const BACKUP_VERSION = 9
// Restore accepts every shipped backup version; export always writes the current one. v1 files
// predate workout templates; v1/v2 files predate gym profiles; v1/v2/v3 files predate progress
// photos; v1-v4 files predate exercise feedback; v1-v5 files predate custom exercises; v1-v6
// files predate generator explanations; v1-v7 files predate cycle-only exercise replacements;
// v1-v8 files predate normalized drop/myo child bouts. Missing table arrays default to empty only
// before the version that introduced them; after introduction, the key is required.
const ACCEPTED_BACKUP_VERSIONS = [1, 2, 3, 4, 5, 6, 7, 8, 9] as const
const BACKUP_TABLE_INTRODUCED_IN_VERSION = {
  workoutTemplates: 2,
  templateExercises: 2,
  gymProfiles: 3,
  gymEquipment: 3,
  progressPhotos: 4,
  programs: 4,
  programCycleOverrides: 4,
  exerciseFeedback: 5,
  customExercises: 6,
  exerciseSetSegments: 9,
} as const
const TEMPLATE_EXPORT_KIND = 'workout_template'
const TEMPLATE_EXPORT_VERSION = 1
const PROGRAM_EXPORT_KIND = 'program'
const PROGRAM_EXPORT_VERSION = 1

export interface HypertrophyOSBackup {
  app: typeof BACKUP_APP
  version: typeof BACKUP_VERSION
  exportedAt: number
  data: {
    settings: Settings
    planConfig: PlanConfig
    workouts: Workout[]
    workoutExercises: WorkoutExercise[]
    exerciseSets: ExerciseSet[]
    exerciseSetSegments: SetSegment[]
    bodyMetrics: BodyMetric[]
    progressPhotos: ProgressPhoto[]
    gymProfiles: GymProfile[]
    gymEquipment: GymEquipment[]
    programs: Program[]
    workoutTemplates: WorkoutTemplate[]
    templateExercises: TemplateExercise[]
    programCycleOverrides: ProgramCycleOverride[]
    exerciseFeedback: ExerciseFeedback[]
    customExercises: Exercise[]
  }
}

export interface BackupRestoreResult {
  workoutsRestored: number
  workoutExercisesRestored: number
  setsRestored: number
  setSegmentsRestored: number
  bodyMetricsRestored: number
  progressPhotosRestored: number
  gymProfilesRestored: number
  gymEquipmentRestored: number
  programsRestored: number
  templatesRestored: number
  templateExercisesRestored: number
  programCycleOverridesRestored: number
  exerciseFeedbackRestored: number
  customExercisesRestored: number
}

export interface HypertrophyOSWorkoutTemplateExport {
  app: typeof BACKUP_APP
  kind: typeof TEMPLATE_EXPORT_KIND
  version: typeof TEMPLATE_EXPORT_VERSION
  exportedAt: number
  data: {
    template: WorkoutTemplate
    templateExercises: TemplateExercise[]
    customExercises?: Exercise[]
  }
}

export interface HypertrophyOSProgramExport {
  app: typeof BACKUP_APP
  kind: typeof PROGRAM_EXPORT_KIND
  version: typeof PROGRAM_EXPORT_VERSION
  exportedAt: number
  data: {
    program: Program
    workoutTemplates: WorkoutTemplate[]
    templateExercises: TemplateExercise[]
    programCycleOverrides?: ProgramCycleOverride[]
    customExercises?: Exercise[]
  }
}

const TEMPLATE_SOURCE_VALUES: TemplateSource[] = ['manual', 'from_workout', 'generated']
const PROGRAM_STATUS_VALUES: ProgramStatus[] = ['active', 'library', 'completed', 'archived']
const PROGRAM_SOURCE_VALUES: ProgramSource[] = ['manual', 'generated', 'imported']
const PROGRAM_DELOAD_VALUES: ProgramDeloadMode[] = ['none', 'first_cycle', 'last_cycle']
const EXERCISE_FEEDBACK_RECOMMENDATION_VALUES: ExerciseFeedbackRecommendation[] = [
  'more',
  'less',
  'exclude',
]

function copyRoundSchedule(values: number[] | null | undefined): number[] | null {
  return values == null ? null : [...values]
}

function copyWarmupPrescriptions(
  values: WarmupSetPrescription[] | null | undefined,
): WarmupSetPrescription[] | null {
  return values == null ? null : values.map((value) => ({ ...value }))
}

/** Normalize the numeric fields of a set patch so NaN/Infinity/negatives never persist. */
function sanitizeSetFields(p: Partial<ExerciseSet>): Partial<ExerciseSet> {
  const out: Partial<ExerciseSet> = { ...p }
  if ('reps' in out) out.reps = sanitizeWholeNonNegative(out.reps)
  if ('weightKg' in out) out.weightKg = sanitizeNonNegative(out.weightKg)
  if ('durationS' in out) out.durationS = sanitizeNonNegative(out.durationS)
  if ('distanceM' in out) out.distanceM = sanitizeNonNegative(out.distanceM)
  if ('resistance' in out) out.resistance = sanitizeNonNegative(out.resistance)
  if ('incline' in out) out.incline = sanitizeFinite(out.incline)
  if ('multiplier' in out) out.multiplier = sanitizeMultiplier(out.multiplier)
  if ('partialReps' in out) out.partialReps = sanitizeWholeNonNegative(out.partialReps)
  if ('side' in out) out.side = normalizeExerciseSetSide(out.side)
  if ('rir' in out) out.rir = sanitizeWholeRange(out.rir, 10)
  if ('hitFailure' in out) out.hitFailure = out.hitFailure === true
  if ('note' in out) out.note = sanitizeNote(out.note)
  if ('isWarmup' in out) out.isWarmup = out.isWarmup === true
  if ('setType' in out) {
    const setType = normalizeSetType(out.setType)
    out.setType = setType
    if (setType != null) {
      out.isWarmup = setType === 'warmup'
      if (setType === 'warmup' || setType === 'timed') out.rir = null
      if (setType === 'timed') {
        out.reps = null
        out.weightKg = null
        out.partialReps = null
      }
    }
  }
  return out
}

function withoutUndefinedFields<T extends object>(patch: T): Partial<T> {
  return Object.fromEntries(
    Object.entries(patch).filter(([, value]) => value !== undefined),
  ) as Partial<T>
}

/** A logged-at timestamp must be a positive epoch-ms; 0/negative/NaN fall back to now. */
function validLoggedAt(v: number | null | undefined): number {
  const t = sanitizeNonNegative(v)
  return t != null && t > 0 ? t : Date.now()
}

function sanitizeRange(v: number | null | undefined, max: number): number | null {
  const n = sanitizeNonNegative(v)
  return n == null ? null : clamp(n, 0, max)
}

function sanitizeWholeNonNegative(v: number | null | undefined): number | null {
  const n = sanitizeNonNegative(v)
  return n == null ? null : Math.round(n)
}

function sanitizeWholeRange(v: number | null | undefined, max: number): number | null {
  const n = sanitizeWholeNonNegative(v)
  return n == null ? null : clamp(n, 0, max)
}

function sanitizeTargetRir(v: number | null | undefined): number | null {
  return sanitizeWholeRange(v, 10)
}

function sanitizeNote(v: string | null | undefined): string | null {
  return typeof v === 'string' ? v.trim() || null : null
}

type TimedPrescriptionFields = Pick<
  TemplateExercise,
  | 'targetReps'
  | 'targetWeightKg'
  | 'setType'
  | 'minReps'
  | 'maxReps'
  | 'progressionMode'
  | 'tempoNotes'
  | 'targetRir'
  | 'targetDurationS'
  | 'roundDurationsS'
  | 'roundRestSeconds'
  | 'warmupSets'
>

/**
 * Keep the shared template/workout prescription shape internally coherent. Only a positive finite
 * duration is timed; timed slots keep round count/rest metadata but cannot also carry rep, load,
 * progression, effort, tempo, or warm-up advice.
 */
function canonicalTimedPrescriptionFields(source: TimedPrescriptionFields): TimedPrescriptionFields {
  const targetDurationS =
    typeof source.targetDurationS === 'number' &&
    Number.isFinite(source.targetDurationS) &&
    source.targetDurationS > 0
      ? source.targetDurationS
      : null
  const isTimed = targetDurationS != null
  return {
    targetReps: isTimed ? null : source.targetReps ?? null,
    targetWeightKg: isTimed ? null : source.targetWeightKg ?? null,
    setType: isTimed ? null : source.setType ?? null,
    minReps: isTimed ? null : source.minReps ?? null,
    maxReps: isTimed ? null : source.maxReps ?? null,
    progressionMode: isTimed ? null : source.progressionMode ?? null,
    tempoNotes: isTimed ? null : sanitizeNote(source.tempoNotes),
    targetRir: isTimed ? null : source.targetRir ?? null,
    targetDurationS,
    roundDurationsS: isTimed ? copyRoundSchedule(source.roundDurationsS) : null,
    roundRestSeconds: isTimed ? copyRoundSchedule(source.roundRestSeconds) : null,
    warmupSets: isTimed ? null : copyWarmupPrescriptions(source.warmupSets),
  }
}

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
async function deleteSegmentsForWorkoutExercises(workoutExerciseIds: readonly string[]): Promise<void> {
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

async function deleteWorkoutSourceRecords(workoutId: string, allowCompleted: boolean): Promise<void> {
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

// ---- Custom exercise library ---------------------------------------------

export async function listCustomExercises(): Promise<Exercise[]> {
  return db.customExercises.orderBy('name').toArray()
}

/** Reject canonical names and aliases that would resolve to another exercise. */
export function assertCustomExerciseNamesAvailable(exercise: Exercise, existingId?: string): void {
  for (const name of [exercise.name, ...(exercise.aliases ?? [])]) {
    const match = findExerciseByName(name)
    if (!match || match.id === existingId) continue
    if (name === exercise.name) throw new Error('An exercise with this name already exists.')
    throw new Error(`Alternate name "${name}" already matches another exercise.`)
  }
}

/** Include persisted custom rows so validation remains correct before another tab hydrates its cache. */
function assertPersistedCustomExerciseNamesAvailable(
  exercise: Exercise,
  existingId: string | undefined,
  persistedExercises: readonly Exercise[],
): void {
  assertCustomExerciseNamesAvailable(exercise, existingId)

  const occupied = new Map<string, Exercise>()
  const addKeys = (name: string, owner: Exercise) => {
    const exact = name.trim().toLowerCase()
    if (exact) occupied.set(exact, owner)
    const normalized = normalizeExerciseName(name)
    if (normalized) occupied.set(normalized, owner)
  }
  for (const persisted of persistedExercises) {
    if (persisted.id === existingId) continue
    addKeys(persisted.name, persisted)
    for (const alias of persisted.aliases ?? []) addKeys(alias, persisted)
  }

  for (const name of [exercise.name, ...(exercise.aliases ?? [])]) {
    const exact = name.trim().toLowerCase()
    const normalized = normalizeExerciseName(name)
    if (!occupied.has(exact) && (!normalized || !occupied.has(normalized))) continue
    if (name === exercise.name) throw new Error('An exercise with this name already exists.')
    throw new Error(`Alternate name "${name}" already matches another exercise.`)
  }
}

/** Validate a portable pack against persisted rows and against every earlier row in the same pack. */
function assertPersistedCustomExerciseBatchNamesAvailable(
  exercises: readonly Exercise[],
  persistedExercises: readonly Exercise[],
): void {
  const seen = [...persistedExercises]
  for (const exercise of exercises) {
    assertPersistedCustomExerciseNamesAvailable(exercise, undefined, seen)
    seen.push(exercise)
  }
}

export async function createCustomExercise(input: CustomExerciseInput): Promise<string> {
  const id = newId('custom')
  const exercise = buildCustomExerciseRecord(input, id)
  await db.transaction('rw', db.customExercises, async () => {
    const persistedExercises = await db.customExercises.toArray()
    assertPersistedCustomExerciseNamesAvailable(exercise, undefined, persistedExercises)
    await db.customExercises.add(exercise)
  })
  upsertCustomExercise(exercise)
  return id
}

export async function updateCustomExercise(id: string, input: CustomExerciseInput): Promise<void> {
  const exercise = buildCustomExerciseRecord(input, id)
  await db.transaction('rw', db.customExercises, async () => {
    const existing = await db.customExercises.get(id)
    if (!existing) throw new Error('Custom exercise not found.')
    const persistedExercises = await db.customExercises.toArray()
    assertPersistedCustomExerciseNamesAvailable(exercise, id, persistedExercises)
    await db.customExercises.put(exercise)
  })
  upsertCustomExercise(exercise)
}

export async function deleteCustomExercise(id: string): Promise<void> {
  await db.transaction(
    'rw',
    [
      db.customExercises,
      db.exerciseFeedback,
      db.workoutExercises,
      db.templateExercises,
      db.programCycleOverrides,
      db.planConfig,
      db.gymProfiles,
      db.programs,
    ],
    async () => {
      const existing = await db.customExercises.get(id)
      if (!existing) throw new Error('Custom exercise not found.')
      const [workoutUseCount, templateExercises, programCycleOverrides, planConfig, gymProfiles, programs] = await Promise.all([
        db.workoutExercises.where('exerciseId').equals(id).count(),
        db.templateExercises.toArray(),
        db.programCycleOverrides.toArray(),
        db.planConfig.get('singleton'),
        db.gymProfiles.toArray(),
        db.programs.toArray(),
      ])
      if (customExerciseHasReferences(id, {
        workoutUseCount,
        templateExercises,
        programCycleOverrides,
        planConfig,
        gymProfiles,
        programs,
      })) {
        throw new Error('This custom exercise is still referenced by a workout, program, plan setting, or machine station and cannot be deleted.')
      }
      await db.customExercises.delete(id)
      await db.exerciseFeedback.delete(exerciseFeedbackId(id))
    },
  )
  removeCustomExerciseContent(id)
}

// ---- Generated workouts (Phase 2) ------------------------------------------

/** Persist a generator output as an in-progress workout the logging flow understands. */
export async function createGeneratedWorkout(gen: GeneratedWorkout): Promise<string> {
  if (!Array.isArray(gen.exercises) || gen.exercises.length === 0) {
    throw new Error('No eligible exercises matched this workout request. No workout was created.')
  }
  const workoutId = newId('w')
  const workout: Workout = {
    id: workoutId,
    name: gen.name,
    status: 'in_progress',
    source: 'generated',
    startedAt: Date.now(),
    completedAt: null,
    programId: null,
    programTemplateId: null,
    programCycleIndex: null,
    generationReasons: gen.generationReasons,
  }
  const wes: WorkoutExercise[] = gen.exercises.map((e, i) => ({
    id: newId('we'),
    workoutId,
    exerciseId: e.exerciseId,
    orderIndex: i,
    isFocus: e.isFocus,
    supersetGroup: e.supersetGroup,
    targetSets: e.targetSets,
    targetReps: e.targetReps,
    targetWeightKg: e.targetWeightKg,
    setType: null,
    minReps: null,
    maxReps: null,
    progressionMode: null,
    tempoNotes: null,
    targetRir: null,
    targetDurationS: e.targetDurationS ?? null,
    roundDurationsS: null,
    roundRestSeconds: null,
    warmupSets: e.targetDurationS == null ? copyWarmupPrescriptions(e.warmupSets) : null,
    restSeconds: e.restSeconds,
    progressionAction: e.progressionAction ?? null,
    progressionReasons: e.progressionReasons ?? [],
    selectionReasons: e.selectionReasons ?? [],
  }))
  await db.transaction('rw', db.workouts, db.workoutExercises, async () => {
    await db.workouts.add(workout)
    await db.workoutExercises.bulkAdd(wes)
  })
  return workoutId
}

/**
 * Gather inputs (plan, recovery, recent history) and run the generator, persisting
 * the result. A string argument preserves the existing split-day Swap entry point;
 * an options object can also bypass the split with a canonical Pick Muscles selection.
 * Returns the new workout id.
 */
export interface GenerateWorkoutOptions extends GeneratorSessionOverrides {
  day?: SplitDay
  muscleGroupIds?: number[]
}

const SPLIT_DAY_VALUES = new Set<SplitDay>(['push', 'pull', 'legs', 'upper', 'lower', 'full'])

/** Validate transient generator controls before reading history or opening a write path. */
function normalizeGenerateWorkoutOptions(
  optionsOrDay?: SplitDay | GenerateWorkoutOptions,
): GenerateWorkoutOptions {
  const source: GenerateWorkoutOptions =
    typeof optionsOrDay === 'string' ? { day: optionsOrDay } : { ...(optionsOrDay ?? {}) }
  const normalized: GenerateWorkoutOptions = {}

  if (source.day !== undefined) {
    if (!SPLIT_DAY_VALUES.has(source.day)) throw new Error('Unsupported workout split day.')
    normalized.day = source.day
  }

  if (source.muscleGroupIds !== undefined) {
    if (!Array.isArray(source.muscleGroupIds) || source.muscleGroupIds.length === 0) {
      throw new Error('Choose at least one muscle for a Pick Muscles workout.')
    }
    if (source.muscleGroupIds.some((id) => !Number.isInteger(id) || muscleGroupById(id) == null)) {
      throw new Error('Pick Muscles requests must use canonical muscle-group ids.')
    }
    normalized.muscleGroupIds = [...new Set(source.muscleGroupIds)].sort((left, right) => left - right)
  }

  if (normalized.day !== undefined && normalized.muscleGroupIds !== undefined) {
    throw new Error('Choose either a split day or explicit muscles, not both.')
  }

  if (source.sessionDurationMin !== undefined) {
    if (
      typeof source.sessionDurationMin !== 'number' ||
      !Number.isFinite(source.sessionDurationMin) ||
      source.sessionDurationMin < 10 ||
      source.sessionDurationMin > 180
    ) {
      throw new Error('Workout duration must be between 10 and 180 minutes.')
    }
    normalized.sessionDurationMin = Math.round(source.sessionDurationMin)
  }

  if (
    source.sessionBodyweightOnly !== undefined &&
    typeof source.sessionBodyweightOnly !== 'boolean'
  ) {
    throw new Error('Bodyweight-only mode must be true or false.')
  }
  if (source.sessionBodyweightOnly !== undefined) {
    normalized.sessionBodyweightOnly = source.sessionBodyweightOnly
  }

  if (source.sessionEquipment !== undefined) {
    if (!Array.isArray(source.sessionEquipment)) {
      throw new Error('Session equipment must be a list of available equipment.')
    }
    if (source.sessionBodyweightOnly === true) {
      throw new Error('Choose either bodyweight-only mode or specific equipment, not both.')
    }
    const available = new Set(EQUIPMENT)
    const equipment: string[] = []
    for (const value of source.sessionEquipment) {
      if (typeof value !== 'string' || value.trim() === '') {
        throw new Error('Session equipment must use available equipment labels.')
      }
      const label = value.trim()
      if (!available.has(label)) {
        throw new Error(`Session equipment is not available: ${label}.`)
      }
      if (!equipment.includes(label)) equipment.push(label)
    }
    if (equipment.length === 0) {
      throw new Error('Choose at least one equipment type or use the saved plan settings.')
    }
    equipment.sort()
    normalized.sessionEquipment = equipment
    normalized.sessionBodyweightOnly = false
  }

  return normalized
}

type CurrentGeneratorInput = Omit<GeneratorInput, 'day' | 'muscleGroupIds'>
type CurrentGeneratorPlanResolver = (sourcePlan: PlanConfig) => PlanConfig | Promise<PlanConfig>

/** Gather the current source-of-truth inputs shared by one generated session or program block. */
async function getCurrentGeneratorInput(
  resolvePlan: CurrentGeneratorPlanResolver = (sourcePlan) => sourcePlan,
): Promise<CurrentGeneratorInput> {
  const now = Date.now()
  const historyDays = Math.max(
    RECOVERY_CONFIG.capacityWindowDays,
    STRENGTH_CONFIG.recencyWindowDays,
    GENERATOR_CONFIG.recentExerciseWindowDays,
  )
  const cut = now - historyDays * 86_400_000
  // The generator derives recovery, strength, targets, and progression from related source rows.
  // Read every input from one IndexedDB snapshot so a cross-tab set edit or slot deletion cannot
  // pair old sets with new/missing WorkoutExercise or SetSegment rows.
  const { sourcePlan, settings, sets, wes, segmentsBySet } = await db.transaction(
    'r',
    [
      db.planConfig,
      db.settings,
      db.exerciseSets,
      db.workoutExercises,
      db.exerciseSetSegments,
    ],
    async () => {
      const [sourcePlan, settings] = await Promise.all([
        getPlanConfig({ createIfMissing: false }),
        getSettings({ createIfMissing: false }),
      ])
      const sets = (await db.exerciseSets.where('loggedAt').aboveOrEqual(cut).toArray())
        .filter((set) => set.loggedAt <= now)
      const weIds = [...new Set(sets.map((set) => set.workoutExerciseId))]
      const [wes, segmentsBySet] = await Promise.all([
        db.workoutExercises.bulkGet(weIds),
        setSegmentsBySet(sets.map((set) => set.id)),
      ])
      return { sourcePlan, settings, sets, wes, segmentsBySet }
    },
  )
  // Feedback is an independent preference table. Keep its read outside the history snapshot so
  // an in-flight generation can still observe feedback edits and regeneration conflict checks can
  // run their committed edit before the feedback query.
  const feedbackRows = await db.exerciseFeedback.toArray()
  // Resolve program-specific goal and gym intent after the source snapshot. One-off sessions use
  // the plan read above unchanged.
  const plan = await resolvePlan(sourcePlan)
  const exerciseFeedbackById = new Map(feedbackRows.map((feedback) => [feedback.exerciseId, feedback]))
  const exerciseIdByWe = new Map<string, string>()
  const workoutIdByWe = new Map<string, string>()
  for (const we of wes) {
    if (!we) continue
    exerciseIdByWe.set(we.id, we.exerciseId)
    workoutIdByWe.set(we.id, we.workoutId)
  }

  const recovery = computeRecovery(sets, exerciseIdByWe, {
    now,
    bodyweightKg: settings.bodyweightKg,
    experience: plan.experience,
    workoutIdByWe,
    segmentsBySet,
  })
  const est1RMByExercise = computeStrength(sets, exerciseIdByWe, {
    now,
    bodyweightKg: settings.bodyweightKg,
  }).perExercise

  // Weekly-target deficit so the generator boosts muscles behind for the week.
  const { start, end } = weekBounds(now)
  const { muscles } = computeWeeklyTargets(sets, exerciseIdByWe, {
    weekStart: start,
    weekEnd: end,
    goal: plan.goal,
  })
  const targetDeficit = targetDeficitMultipliers(muscles)

  // Last working weight per exercise (legacy fallback), detailed progression source,
  // and recently-used exercise ids (variability).
  const lastWeightByExercise = new Map<string, number>()
  const lastAtByExercise = new Map<string, number>()
  const progressionByExercise = new Map<string, GeneratorProgressionHistory>()
  const progressionAtByExercise = new Map<string, number>()
  const setsByWorkoutExercise = new Map<string, ExerciseSet[]>()
  const recentExerciseIds = recentExerciseIdsFromHistory(sets, exerciseIdByWe, now)
  for (const s of sets) {
    const existingSets = setsByWorkoutExercise.get(s.workoutExerciseId)
    if (existingSets) existingSets.push(s)
    else setsByWorkoutExercise.set(s.workoutExerciseId, [s])

    if (
      effectiveRepCredit(s) <= 0 ||
      s.weightKg == null || !Number.isFinite(s.weightKg) || s.weightKg <= 0
    ) continue
    const exId = exerciseIdByWe.get(s.workoutExerciseId)
    if (!exId) continue
    if (s.loggedAt > (lastAtByExercise.get(exId) ?? -1)) {
      lastAtByExercise.set(exId, s.loggedAt)
      lastWeightByExercise.set(exId, s.weightKg)
    }
  }
  const repRange = GENERATOR_CONFIG.repRanges[plan.goal]
  for (const we of wes) {
    if (!we) continue
    const sessionSets = setsByWorkoutExercise.get(we.id) ?? []
    const workingSets = sessionSets.filter((s) => effectiveRepCredit(s) > 0)
    if (workingSets.length === 0) continue
    const latestAt = workingSets.reduce((max, s) => Math.max(max, s.loggedAt), 0)
    if (latestAt <= (progressionAtByExercise.get(we.exerciseId) ?? -1)) continue
    const topWeightKg = workingSets.reduce((max, s) => Math.max(max, s.weightKg ?? 0), 0)
    progressionAtByExercise.set(we.exerciseId, latestAt)
    progressionByExercise.set(we.exerciseId, {
      prescription: {
        sets: we.targetSets ?? Math.max(1, workingSets.length),
        reps: we.targetReps ?? repRange[0],
        weightKg: we.targetWeightKg ?? (topWeightKg > 0 ? topWeightKg : null),
        repRange,
      },
      performance: sessionSets.filter((set) => set.isWarmup || effectiveRepCredit(set) > 0),
      mode: plan.goal === 'strength' ? 'weight_first' : 'reps_first',
    })
  }

  return {
    plan,
    recovery,
    bodyweightKg: settings.bodyweightKg,
    lastWeightByExercise,
    progressionByExercise,
    est1RMByExercise,
    recentExerciseIds,
    exerciseFeedbackById,
    targetDeficit,
  }
}

export async function generateAndCreateWorkout(
  optionsOrDay?: SplitDay | GenerateWorkoutOptions,
): Promise<string> {
  const options = normalizeGenerateWorkoutOptions(optionsOrDay)
  const currentInput = await getCurrentGeneratorInput()
  const sessionPlan = applyGeneratorSessionOverrides(currentInput.plan, options)
  const gen = generateWorkout({
    ...currentInput,
    plan: sessionPlan,
    day: options.day,
    muscleGroupIds: options.muscleGroupIds,
  })
  const sessionReasons = generatorSessionOverrideReasons(options)
  if (options.muscleGroupIds !== undefined) {
    const selectedMuscles = new Set(options.muscleGroupIds)
    const hasSelectedMuscleExercise = gen.exercises.some((slot) =>
      getExerciseContent(slot.exerciseId)?.muscles.some(
        (muscle) => muscle.role === 'primary' && selectedMuscles.has(muscle.muscleGroupId),
      ) === true,
    )
    if (!hasSelectedMuscleExercise) {
      throw new Error('No eligible exercises matched the selected muscles. No workout was created.')
    }
  }
  return createGeneratedWorkout({
    ...gen,
    generationReasons: [...new Set([...gen.generationReasons, ...sessionReasons])],
  })
}

// ---- Exercise feedback ----------------------------------------------------

export type ExerciseFeedbackInput = Partial<
  Pick<ExerciseFeedback, 'rating' | 'recommendation' | 'restSeconds'>
>

function exerciseFeedbackId(exerciseId: string): string {
  return `feedback:${exerciseId}`
}

function sanitizeExerciseFeedbackRating(value: unknown): number | null {
  if (value == null) return null
  const n = typeof value === 'number' ? sanitizeNonNegative(value) : null
  return n == null || n < 1 ? null : clamp(Math.round(n), 1, 5)
}

function sanitizeExerciseFeedbackRecommendation(
  value: unknown,
): ExerciseFeedbackRecommendation | null {
  return typeof value === 'string' &&
    EXERCISE_FEEDBACK_RECOMMENDATION_VALUES.includes(value as ExerciseFeedbackRecommendation)
    ? (value as ExerciseFeedbackRecommendation)
    : null
}

function sanitizeExerciseFeedbackRestSeconds(value: unknown): number | null {
  if (value == null) return null
  const seconds = typeof value === 'number' ? sanitizeNonNegative(value) : null
  return seconds == null ? null : clamp(Math.round(seconds), 0, 3600)
}

export function normalizeExerciseFeedbackPatch(
  patch: ExerciseFeedbackInput,
): ExerciseFeedbackInput {
  return {
    rating: sanitizeExerciseFeedbackRating(patch.rating),
    recommendation: sanitizeExerciseFeedbackRecommendation(patch.recommendation),
    restSeconds: sanitizeExerciseFeedbackRestSeconds(patch.restSeconds),
  }
}

interface ExerciseFeedbackBuildOptions {
  id?: string
  createdAt?: number
  now?: number
}

export function buildExerciseFeedbackRecord(
  exerciseId: string,
  data: ExerciseFeedbackInput,
  options: ExerciseFeedbackBuildOptions = {},
): ExerciseFeedback {
  const cleanExerciseId = exerciseId.trim()
  if (!cleanExerciseId) throw new Error('Exercise id is required.')
  const now = validLoggedAt(options.now ?? Date.now())
  return {
    id: options.id ?? exerciseFeedbackId(cleanExerciseId),
    exerciseId: cleanExerciseId,
    rating: sanitizeExerciseFeedbackRating(data.rating),
    recommendation: sanitizeExerciseFeedbackRecommendation(data.recommendation),
    restSeconds: sanitizeExerciseFeedbackRestSeconds(data.restSeconds),
    createdAt: validLoggedAt(options.createdAt ?? now),
    updatedAt: now,
  }
}

export async function getExerciseFeedback(
  exerciseId: string,
): Promise<ExerciseFeedback | undefined> {
  const cleanExerciseId = exerciseId.trim()
  if (!cleanExerciseId) return undefined
  return db.exerciseFeedback.get(exerciseFeedbackId(cleanExerciseId))
}

export async function listExerciseFeedback(): Promise<ExerciseFeedback[]> {
  return db.exerciseFeedback.orderBy('updatedAt').reverse().toArray()
}

export async function saveExerciseFeedback(
  exerciseId: string,
  patch: ExerciseFeedbackInput,
): Promise<ExerciseFeedback | null> {
  const cleanExerciseId = exerciseId.trim()
  if (!cleanExerciseId) throw new Error('Exercise id is required.')
  const id = exerciseFeedbackId(cleanExerciseId)
  return db.transaction('rw', db.exerciseFeedback, async () => {
    const current = await db.exerciseFeedback.get(id)
    const record = buildExerciseFeedbackRecord(
      cleanExerciseId,
      {
        rating: Object.prototype.hasOwnProperty.call(patch, 'rating')
          ? patch.rating
          : current?.rating,
        recommendation: Object.prototype.hasOwnProperty.call(patch, 'recommendation')
          ? patch.recommendation
          : current?.recommendation,
        restSeconds: Object.prototype.hasOwnProperty.call(patch, 'restSeconds')
          ? patch.restSeconds
          : current?.restSeconds,
      },
      { id, createdAt: current?.createdAt },
    )
    if (record.rating == null && record.recommendation == null && record.restSeconds == null) {
      await db.exerciseFeedback.delete(id)
      return null
    }
    await db.exerciseFeedback.put(record)
    return record
  })
}

export async function clearExerciseFeedback(exerciseId: string): Promise<void> {
  const cleanExerciseId = exerciseId.trim()
  if (cleanExerciseId) await db.exerciseFeedback.delete(exerciseFeedbackId(cleanExerciseId))
}

// ---- Workout templates (saved workouts, Phase 4) ---------------------------

interface BuilderOptions {
  now?: number
  makeId?: (prefix: string) => string
  programRevision?: number
  baseExerciseId?: string
}

function copyExerciseRecord(exercise: Exercise, id = exercise.id): Exercise {
  return {
    ...exercise,
    id,
    instructions: [...exercise.instructions],
    images: [...exercise.images],
    muscles: exercise.muscles.map((muscle) => ({ ...muscle })),
    ...(exercise.aliases ? { aliases: [...exercise.aliases] } : {}),
  }
}

function buildImportedCustomExerciseRecords(
  sourceExercises: readonly Exercise[] | undefined,
  makeId: (prefix: string) => string,
): { customExercises: Exercise[]; customExerciseIdBySource: Map<string, string> } {
  const customExerciseIdBySource = new Map<string, string>()
  const customExercises = (sourceExercises ?? []).map((exercise) => {
    if (customExerciseIdBySource.has(exercise.id)) {
      throw new Error(`Portable export has duplicate custom exercise ${exercise.id}.`)
    }
    const id = makeId('custom')
    customExerciseIdBySource.set(exercise.id, id)
    return copyExerciseRecord(exercise, id)
  })
  return { customExercises, customExerciseIdBySource }
}

function remapImportedExerciseId(
  exerciseId: string,
  customExerciseIdBySource: ReadonlyMap<string, string>,
): string {
  const remapped = customExerciseIdBySource.get(exerciseId)
  if (remapped) return remapped
  if (exerciseId.startsWith(CUSTOM_EXERCISE_ID_PREFIX)) {
    throw new Error(`Portable export references missing custom exercise ${exerciseId}.`)
  }
  return exerciseId
}

const DEFAULT_PROGRAM_REVISION = 0

/** Normalize the additive program source revision; legacy rows are revision zero. */
export function normalizeProgramRevision(value: number | null | undefined): number {
  return typeof value === 'number' && Number.isFinite(value)
    ? Math.max(DEFAULT_PROGRAM_REVISION, Math.round(value))
    : DEFAULT_PROGRAM_REVISION
}

export function programRevisionOf(program: Pick<Program, 'revision'>): number {
  return normalizeProgramRevision(program.revision)
}

function templateProgramRevision(template: Pick<WorkoutTemplate, 'programRevision'>): number {
  return normalizeProgramRevision(template.programRevision)
}

function isCurrentProgramTemplate(
  program: Pick<Program, 'id' | 'revision'>,
  template: Pick<WorkoutTemplate, 'programId' | 'programRevision'>,
): boolean {
  return (
    template.programId === program.id &&
    templateProgramRevision(template) === programRevisionOf(program)
  )
}

/** Copy a workout-exercise prescription into a fresh template slot (pure). */
function templateExerciseFromWorkoutExercise(
  templateId: string,
  we: WorkoutExercise,
  orderIndex: number,
  id: string,
): TemplateExercise {
  const prescription = canonicalTimedPrescriptionFields(we)
  return {
    id,
    templateId,
    exerciseId: we.exerciseId,
    orderIndex,
    isFocus: we.isFocus,
    supersetGroup: we.supersetGroup,
    targetSets: we.targetSets,
    ...prescription,
    restSeconds: we.restSeconds,
  }
}

/**
 * Build a template + its slots from a workout's exercises (pure — no DB). Re-indexes orderIndex
 * contiguously and mints fresh ids. Total on empty input (returns no slots); the DB op rejects an
 * empty save. now/makeId are injectable for deterministic tests (mirrors buildBodyMetricRecord).
 */
export function buildTemplateFromWorkout(
  input: {
    name: string
    source: TemplateSource
    sourceWorkoutId: string | null
    wes: WorkoutExercise[]
  },
  { now = Date.now(), makeId = newId }: BuilderOptions = {},
): { template: WorkoutTemplate; templateExercises: TemplateExercise[] } {
  const templateId = makeId('wt')
  const template: WorkoutTemplate = {
    id: templateId,
    name: input.name.trim() || 'Template',
    notes: null,
    source: input.source,
    sourceWorkoutId: input.sourceWorkoutId,
    programId: null,
    programOrderIndex: null,
    programRevision: null,
    isRestDay: false,
    createdAt: now,
    updatedAt: now,
  }
  const ordered = [...input.wes].sort((a, b) => a.orderIndex - b.orderIndex)
  const templateExercises = ordered.map((we, i) =>
    templateExerciseFromWorkoutExercise(templateId, we, i, makeId('te')),
  )
  return { template, templateExercises }
}

/**
 * Build an in-progress workout + its slots from a template (pure — no DB). Creates ZERO ExerciseSet
 * rows: a template is a plan, not a log, so the logged set stays the single source of truth. An
 * unknown/deleted exerciseId is preserved verbatim (the id is the source of truth; the UI falls back
 * to the raw id).
 */
export function buildWorkoutRecordsFromTemplate(
  template: WorkoutTemplate,
  templateExercises: TemplateExercise[],
  options: BuilderOptions & {
    source?: Extract<Workout['source'], 'template' | 'program'>
    programId?: string | null
    programTemplateId?: string | null
    programCycleIndex?: number | null
    progressionByTemplateExerciseId?: ReadonlyMap<string, ProgressionRecommendation>
  } = {},
): { workout: Workout; workoutExercises: WorkoutExercise[] } {
  if (template.isRestDay === true) {
    throw new Error('Rest days do not create workouts.')
  }
  const ordered = [...templateExercises].sort((a, b) => a.orderIndex - b.orderIndex)
  if (ordered.length === 0) {
    throw new Error('A workout template needs at least one exercise.')
  }
  const {
    now = Date.now(),
    makeId = newId,
    source = 'template',
    programId = null,
    programTemplateId = null,
    programCycleIndex = null,
  } = options
  const workoutId = makeId('w')
  const workout: Workout = {
    id: workoutId,
    name: template.name.trim() || 'Workout',
    status: 'in_progress',
    source,
    startedAt: now,
    completedAt: null,
    programId,
    programTemplateId,
    programCycleIndex,
    generationReasons: [],
  }
  const workoutExercises: WorkoutExercise[] = ordered.map((te, i) => {
    const sourcePrescription = canonicalTimedPrescriptionFields(te)
    const recommendation = sourcePrescription.targetDurationS == null
      ? options.progressionByTemplateExerciseId?.get(te.id)
      : undefined
    const prescription = canonicalTimedPrescriptionFields({
      ...sourcePrescription,
      targetReps: recommendation?.targetReps ?? sourcePrescription.targetReps,
      targetWeightKg: recommendation?.targetWeightKg ?? sourcePrescription.targetWeightKg,
    })
    return {
      id: makeId('we'),
      workoutId,
      exerciseId: te.exerciseId,
      orderIndex: i,
      isFocus: te.isFocus,
      supersetGroup: te.supersetGroup,
      targetSets: recommendation?.targetSets ?? te.targetSets,
      ...prescription,
      restSeconds: te.restSeconds,
      progressionAction: recommendation?.action ?? null,
      progressionReasons: recommendation?.reasons ?? [],
      selectionReasons: [],
    }
  })
  return { workout, workoutExercises }
}

/** Build a catalog workout without persisting a synthetic template or any logged sets. */
export function buildOnDemandWorkoutRecords(
  definition: ResolvedOnDemandWorkout,
  { now = Date.now(), makeId = newId }: BuilderOptions = {},
): { workout: Workout; workoutExercises: WorkoutExercise[] } {
  const template: WorkoutTemplate = {
    id: `on-demand:${definition.slug}`,
    name: definition.name,
    notes: definition.description,
    source: 'generated',
    sourceWorkoutId: null,
    programId: null,
    programOrderIndex: null,
    programRevision: null,
    isRestDay: false,
    createdAt: now,
    updatedAt: now,
  }
  const templateExercises: TemplateExercise[] = definition.exercises.map((exercise, index) => ({
    id: `on-demand:${definition.slug}:${index}`,
    templateId: template.id,
    exerciseId: exercise.exerciseId,
    orderIndex: index,
    isFocus: index === 0,
    supersetGroup: null,
    targetSets: exercise.targetSets,
    targetReps: exercise.targetReps,
    targetWeightKg: null,
    setType: null,
    minReps: null,
    maxReps: null,
    progressionMode: null,
    targetRir: null,
    targetDurationS: exercise.targetDurationS ?? null,
    roundDurationsS: null,
    roundRestSeconds: null,
    warmupSets: null,
    restSeconds: exercise.restSeconds,
  }))
  return buildWorkoutRecordsFromTemplate(template, templateExercises, { now, makeId })
}

/**
 * Build a local standalone template from a portable template export (pure - no DB). Import always
 * mints fresh ids so the file cannot overwrite an existing local saved workout. Provenance/program
 * links point at the exporting device, so they intentionally reset on import.
 */
export function buildImportedTemplateRecords(
  exported: HypertrophyOSWorkoutTemplateExport,
  { now = Date.now(), makeId = newId }: BuilderOptions = {},
): { template: WorkoutTemplate; templateExercises: TemplateExercise[]; customExercises: Exercise[] } {
  const templateId = makeId('wt')
  const { customExercises, customExerciseIdBySource } = buildImportedCustomExerciseRecords(
    exported.data.customExercises,
    makeId,
  )
  const template: WorkoutTemplate = {
    ...exported.data.template,
    id: templateId,
    name: exported.data.template.name.trim() || 'Template',
    source: 'manual',
    sourceWorkoutId: null,
    programId: null,
    programOrderIndex: null,
    programRevision: null,
    isRestDay: false,
    createdAt: now,
    updatedAt: now,
  }
  const ordered = [...exported.data.templateExercises].sort(
    (a, b) => a.orderIndex - b.orderIndex || a.id.localeCompare(b.id),
  )
  const templateExercises = ordered.map((te, i) => ({
    ...te,
    id: makeId('te'),
    templateId,
    orderIndex: i,
    exerciseId: remapImportedExerciseId(te.exerciseId, customExerciseIdBySource),
    roundDurationsS: copyRoundSchedule(te.roundDurationsS),
    roundRestSeconds: copyRoundSchedule(te.roundRestSeconds),
    warmupSets: te.targetDurationS == null ? copyWarmupPrescriptions(te.warmupSets) : null,
  }))
  return { template, templateExercises, customExercises }
}

export function buildImportedProgramRecords(
  exported: HypertrophyOSProgramExport,
  { now = Date.now(), makeId = newId }: BuilderOptions = {},
): {
  program: Program
  workoutTemplates: WorkoutTemplate[]
  templateExercises: TemplateExercise[]
  programCycleOverrides: ProgramCycleOverride[]
  customExercises: Exercise[]
} {
  const programId = makeId('prog')
  const { customExercises, customExerciseIdBySource } = buildImportedCustomExerciseRecords(
    exported.data.customExercises,
    makeId,
  )
  const program: Program = {
    ...exported.data.program,
    id: programId,
    name: exported.data.program.name.trim() || 'Program',
    notes: sanitizeNote(exported.data.program.notes),
    status: 'library',
    source: 'imported',
    revision: DEFAULT_PROGRAM_REVISION,
    currentCycleIndex: 0,
    currentTemplateIndex: 0,
    focusExerciseIds: normalizeProgramFocusExerciseIds(exported.data.program.focusExerciseIds)
      .map((exerciseId) => remapImportedExerciseId(exerciseId, customExerciseIdBySource)),
    // Gym profiles are device-local and are not carried by a portable program pack. Keeping the
    // exporting device's id would create an orphan (or attach to an unrelated local profile).
    gymProfileId: null,
    createdAt: now,
    updatedAt: now,
  }
  const orderedTemplates = [...exported.data.workoutTemplates].sort(
    (a, b) =>
      (a.programOrderIndex ?? 0) - (b.programOrderIndex ?? 0) ||
      a.id.localeCompare(b.id),
  )
  const templateIdBySource = new Map<string, string>()
  const templateOrderBySource = new Map<string, number>()
  const workoutTemplates = orderedTemplates.map((template, index) => {
    const templateId = makeId('wt')
    templateIdBySource.set(template.id, templateId)
    templateOrderBySource.set(template.id, index)
    return {
      ...template,
      id: templateId,
      source: 'manual' as TemplateSource,
      sourceWorkoutId: null,
      programId,
      programOrderIndex: index,
      programRevision: programRevisionOf(program),
      isRestDay: template.isRestDay === true,
      createdAt: now,
      updatedAt: now,
    }
  })
  const orderByTemplate = new Map<string, number>()
  const templateExerciseIdBySource = new Map<string, string>()
  const orderedExercises = [...exported.data.templateExercises].sort(
    (a, b) =>
      (templateOrderBySource.get(a.templateId) ?? 0) - (templateOrderBySource.get(b.templateId) ?? 0) ||
      a.orderIndex - b.orderIndex ||
      a.id.localeCompare(b.id),
  )
  const templateExercises = orderedExercises.map((exercise) => {
    const templateId = templateIdBySource.get(exercise.templateId)
    if (!templateId) throw new Error(`Program exercise ${exercise.id} points to a missing template.`)
    const orderIndex = orderByTemplate.get(templateId) ?? 0
    orderByTemplate.set(templateId, orderIndex + 1)
    const id = makeId('te')
    templateExerciseIdBySource.set(exercise.id, id)
    return {
      ...exercise,
      id,
      templateId,
      orderIndex,
      exerciseId: remapImportedExerciseId(exercise.exerciseId, customExerciseIdBySource),
      roundDurationsS: copyRoundSchedule(exercise.roundDurationsS),
      roundRestSeconds: copyRoundSchedule(exercise.roundRestSeconds),
      warmupSets: exercise.targetDurationS == null ? copyWarmupPrescriptions(exercise.warmupSets) : null,
    }
  })
  const programCycleOverrides = (exported.data.programCycleOverrides ?? []).map((override) => {
    const templateExerciseId = templateExerciseIdBySource.get(override.templateExerciseId)
    if (!templateExerciseId) {
      throw new Error(`Program cycle override ${override.id} points to a missing template exercise.`)
    }
    return {
      ...override,
      id: makeId('pco'),
      programId,
      templateExerciseId,
      exerciseId: override.exerciseId == null
        ? null
        : remapImportedExerciseId(override.exerciseId, customExerciseIdBySource),
      roundDurationsS: copyRoundSchedule(override.roundDurationsS),
      roundRestSeconds: copyRoundSchedule(override.roundRestSeconds),
      ...(Object.prototype.hasOwnProperty.call(override, 'warmupSets')
        ? {
          warmupSets: override.targetDurationS == null
            ? copyWarmupPrescriptions(override.warmupSets)
            : null,
        }
        : {}),
      createdAt: now,
      updatedAt: now,
    }
  })
  return { program, workoutTemplates, templateExercises, programCycleOverrides, customExercises }
}

export function buildDuplicatedProgramRecords(
  source: Program,
  sourceTemplates: WorkoutTemplate[],
  sourceExercises: TemplateExercise[],
  { now = Date.now(), makeId = newId }: BuilderOptions = {},
  sourceOverrides: ProgramCycleOverride[] = [],
): {
  program: Program
  workoutTemplates: WorkoutTemplate[]
  templateExercises: TemplateExercise[]
  programCycleOverrides: ProgramCycleOverride[]
} {
  const programId = makeId('prog')
  const program: Program = {
    ...source,
    id: programId,
    name: `${source.name.trim() || 'Program'} Copy`,
    notes: sanitizeNote(source.notes),
    status: 'library',
    source: 'manual',
    revision: DEFAULT_PROGRAM_REVISION,
    currentCycleIndex: 0,
    currentTemplateIndex: 0,
    focusExerciseIds: normalizeProgramFocusExerciseIds(source.focusExerciseIds),
    createdAt: now,
    updatedAt: now,
  }
  const orderedTemplates = [...sourceTemplates].sort(
    (a, b) =>
      (a.programOrderIndex ?? 0) - (b.programOrderIndex ?? 0) ||
      a.id.localeCompare(b.id),
  )
  const templateIdBySource = new Map<string, string>()
  const templateOrderBySource = new Map<string, number>()
  const workoutTemplates = orderedTemplates.map((template, index) => {
    const templateId = makeId('wt')
    templateIdBySource.set(template.id, templateId)
    templateOrderBySource.set(template.id, index)
    return {
      ...template,
      id: templateId,
      source: 'manual' as TemplateSource,
      sourceWorkoutId: null,
      programId,
      programOrderIndex: index,
      programRevision: programRevisionOf(program),
      createdAt: now,
      updatedAt: now,
    }
  })
  const orderByTemplate = new Map<string, number>()
  const templateExerciseIdBySource = new Map<string, string>()
  const orderedExercises = [...sourceExercises].sort(
    (a, b) =>
      (templateOrderBySource.get(a.templateId) ?? 0) - (templateOrderBySource.get(b.templateId) ?? 0) ||
      a.orderIndex - b.orderIndex ||
      a.id.localeCompare(b.id),
  )
  const templateExercises = orderedExercises.map((exercise) => {
    const templateId = templateIdBySource.get(exercise.templateId)
    if (!templateId) throw new Error(`Program exercise ${exercise.id} points to a missing template.`)
    const orderIndex = orderByTemplate.get(templateId) ?? 0
    orderByTemplate.set(templateId, orderIndex + 1)
    const id = makeId('te')
    templateExerciseIdBySource.set(exercise.id, id)
    return {
      ...exercise,
      id,
      templateId,
      orderIndex,
      roundDurationsS: copyRoundSchedule(exercise.roundDurationsS),
      roundRestSeconds: copyRoundSchedule(exercise.roundRestSeconds),
      warmupSets: exercise.targetDurationS == null ? copyWarmupPrescriptions(exercise.warmupSets) : null,
    }
  })
  const programCycleOverrides = sourceOverrides.map((override) => {
    const templateExerciseId = templateExerciseIdBySource.get(override.templateExerciseId)
    if (!templateExerciseId) {
      throw new Error(`Program cycle override ${override.id} points to a missing template exercise.`)
    }
    return {
      ...override,
      id: makeId('pco'),
      programId: programId,
      templateExerciseId,
      roundDurationsS: copyRoundSchedule(override.roundDurationsS),
      roundRestSeconds: copyRoundSchedule(override.roundRestSeconds),
      ...(Object.prototype.hasOwnProperty.call(override, 'warmupSets')
        ? {
          warmupSets: override.targetDurationS == null
            ? copyWarmupPrescriptions(override.warmupSets)
            : null,
        }
        : {}),
      createdAt: now,
      updatedAt: now,
    }
  })
  return { program, workoutTemplates, templateExercises, programCycleOverrides }
}

export function buildProgramRecordsFromTemplates(
  input: ProgramInput,
  sourceTemplates: WorkoutTemplate[],
  sourceExercises: TemplateExercise[],
  { now = Date.now(), makeId = newId }: BuilderOptions = {},
): { program: Program; workoutTemplates: WorkoutTemplate[]; templateExercises: TemplateExercise[] } {
  if (sourceTemplates.length === 0) throw new Error('Choose at least one saved workout.')
  const sourceTemplateIds = new Set<string>()
  for (const template of sourceTemplates) {
    if (sourceTemplateIds.has(template.id)) throw new Error('Program days must be unique.')
    if (template.programId != null) {
      throw new Error('Only standalone saved workouts can be added to a new program.')
    }
    sourceTemplateIds.add(template.id)
  }

  const program = buildProgramRecord(input, { now, makeId })
  program.currentTemplateIndex = clamp(Math.round(program.currentTemplateIndex), 0, sourceTemplates.length - 1)

  const templateIdBySource = new Map<string, string>()
  const workoutTemplates = sourceTemplates.map((template, index) => {
    const templateId = makeId('wt')
    templateIdBySource.set(template.id, templateId)
    return {
      ...template,
      id: templateId,
      name: template.name.trim() || `Day ${index + 1}`,
      source: 'manual' as TemplateSource,
      sourceWorkoutId: null,
      programId: program.id,
      programOrderIndex: index,
      programRevision: programRevisionOf(program),
      isRestDay: false,
      createdAt: now,
      updatedAt: now,
    }
  })

  const exercisesByTemplate = new Map<string, TemplateExercise[]>()
  for (const exercise of sourceExercises) {
    if (!sourceTemplateIds.has(exercise.templateId)) {
      throw new Error(`Program exercise ${exercise.id} points to a missing template.`)
    }
    const existing = exercisesByTemplate.get(exercise.templateId)
    if (existing) existing.push(exercise)
    else exercisesByTemplate.set(exercise.templateId, [exercise])
  }

  const templateExercises: TemplateExercise[] = []
  for (const sourceTemplate of sourceTemplates) {
    const templateId = templateIdBySource.get(sourceTemplate.id)
    if (!templateId) throw new Error(`Program template ${sourceTemplate.id} was not copied.`)
    const ordered = orderedTemplateExercises(exercisesByTemplate.get(sourceTemplate.id) ?? [])
    if (ordered.length === 0) {
      throw new Error(`Program day "${sourceTemplate.name.trim() || 'Day'}" needs at least one exercise.`)
    }
    for (const [orderIndex, exercise] of ordered.entries()) {
      templateExercises.push({
        ...exercise,
        id: makeId('te'),
        templateId,
        orderIndex,
        roundDurationsS: copyRoundSchedule(exercise.roundDurationsS),
        warmupSets: exercise.targetDurationS == null ? copyWarmupPrescriptions(exercise.warmupSets) : null,
        roundRestSeconds: copyRoundSchedule(exercise.roundRestSeconds),
      })
    }
  }

  return { program, workoutTemplates, templateExercises }
}

function assertGeneratedProgramDays(generatedWorkouts: GeneratedWorkout[]): void {
  if (generatedWorkouts.length === 0) throw new Error('Generate at least one program day.')
  for (const [index, generated] of generatedWorkouts.entries()) {
    if (generated.exercises.length === 0) {
      throw new Error(`Generated program day ${index + 1} has no eligible exercises.`)
    }
  }
}

function buildGeneratedProgramDayRecords(
  program: Program,
  generatedWorkouts: GeneratedWorkout[],
  { now = Date.now(), makeId = newId }: BuilderOptions = {},
): { workoutTemplates: WorkoutTemplate[]; templateExercises: TemplateExercise[] } {
  assertGeneratedProgramDays(generatedWorkouts)

  const workoutTemplates = generatedWorkouts.map((generated, index) => {
    const notes = generated.notes.length > 0 ? generated.notes.join(' ') : null
    return {
      id: makeId('wt'),
      name: generated.name.trim() || `Day ${index + 1}`,
      notes,
      source: 'generated' as TemplateSource,
      sourceWorkoutId: null,
      programId: program.id,
      programOrderIndex: index,
      programRevision: programRevisionOf(program),
      isRestDay: false,
      createdAt: now,
      updatedAt: now,
    }
  })
  const templateExercises = generatedWorkouts.flatMap((generated, templateIndex) => {
    const templateId = workoutTemplates[templateIndex].id
    return generated.exercises.map((exercise, orderIndex) => ({
      id: makeId('te'),
      templateId,
      exerciseId: exercise.exerciseId,
      orderIndex,
      isFocus: exercise.isFocus,
      supersetGroup: exercise.supersetGroup,
      targetSets: exercise.targetSets,
      targetReps: exercise.targetReps,
      targetWeightKg: exercise.targetWeightKg,
      setType: null,
      minReps: null,
      maxReps: null,
      progressionMode: null,
      targetRir: null,
      targetDurationS: exercise.targetDurationS ?? null,
      roundDurationsS: null,
      roundRestSeconds: null,
      warmupSets: exercise.targetDurationS == null ? copyWarmupPrescriptions(exercise.warmupSets) : null,
      restSeconds: exercise.restSeconds,
    }))
  })

  return { workoutTemplates, templateExercises }
}

/** Convert a generated weekly block into program source records without creating a workout/log. */
export function buildGeneratedProgramRecords(
  input: ProgramInput,
  generatedWorkouts: GeneratedWorkout[],
  { now = Date.now(), makeId = newId }: BuilderOptions = {},
): { program: Program; workoutTemplates: WorkoutTemplate[]; templateExercises: TemplateExercise[] } {
  const program = buildProgramRecord(
    {
      ...input,
      status: 'library',
      source: 'generated',
      currentCycleIndex: 0,
      currentTemplateIndex: 0,
    },
    { now, makeId },
  )
  return { program, ...buildGeneratedProgramDayRecords(program, generatedWorkouts, { now, makeId }) }
}

export function assertProgramCanBeRegenerated(
  program: Pick<Program, 'source' | 'status'>,
): void {
  if (program.source !== 'generated') {
    throw new Error('Only generated programs can be regenerated.')
  }
  if (program.status === 'archived') {
    throw new Error('Restore the generated program before regenerating it.')
  }
  if (program.status === 'completed') {
    throw new Error('Restart or duplicate the completed program before regenerating it.')
  }
}

/** Rebuild a generated program source block while preserving its program identity and history. */
export function buildRegeneratedProgramRecords(
  source: Program,
  generatedWorkouts: GeneratedWorkout[],
  {
    now = Date.now(),
    makeId = newId,
    programRevision = programRevisionOf(source),
  }: BuilderOptions = {},
): { program: Program; workoutTemplates: WorkoutTemplate[]; templateExercises: TemplateExercise[] } {
  if (source.source !== 'generated') throw new Error('Only generated programs can be regenerated.')
  const emphasis = normalizeProgramEmphasis({
    focusMuscleTargets: source.focusMuscleTargets,
    deprioritizedMuscleGroupIds: source.deprioritizedMuscleGroupIds,
  })
  const program: Program = {
    ...source,
    source: 'generated',
    revision: normalizeProgramRevision(programRevision),
    currentCycleIndex: 0,
    currentTemplateIndex: 0,
    focusMuscleTargets: emphasis.focusMuscleTargets,
    deprioritizedMuscleGroupIds: emphasis.deprioritizedMuscleGroupIds,
    focusExerciseIds: normalizeProgramFocusExerciseIds(source.focusExerciseIds),
    updatedAt: now,
  }
  return {
    program,
    ...buildGeneratedProgramDayRecords(program, generatedWorkouts, {
      now,
      makeId,
      programRevision: program.revision,
    }),
  }
}

export function buildStarterProgramRecords(
  definition: ResolvedStarterProgram,
  {
    gymProfileId = null,
    deloadMode = 'none',
    focusMuscleTargets,
    deprioritizedMuscleGroupIds,
    focusExerciseIds,
  }: {
    gymProfileId?: string | null
    deloadMode?: ProgramDeloadMode
    focusMuscleTargets?: PlanMuscleFocus[] | null
    deprioritizedMuscleGroupIds?: number[] | null
    focusExerciseIds?: string[] | null
  } = {},
  { now = Date.now(), makeId = newId }: BuilderOptions = {},
): { program: Program; workoutTemplates: WorkoutTemplate[]; templateExercises: TemplateExercise[] } {
  if (definition.days.length === 0) throw new Error('Starter program has no workout days.')
  if (definition.days.some((day) => day.exercises.length === 0)) {
    throw new Error('Starter program days must have at least one exercise.')
  }

  const program = buildProgramRecord(
    {
      name: definition.name,
      notes: definition.description,
      status: 'library',
      source: 'manual',
      cycleCount: definition.cycleCount,
      currentCycleIndex: 0,
      currentTemplateIndex: 0,
      workoutsPerWeek: definition.workoutsPerWeek,
      scheduleDays: [...definition.scheduleDays],
      sessionDurationMin: definition.sessionDurationMin,
      trainingSplit: definition.trainingSplit,
      goal: definition.goal,
      focusMuscleTargets,
      deprioritizedMuscleGroupIds,
      focusExerciseIds,
      gymProfileId,
      deloadMode,
    },
    { now, makeId },
  )

  const workoutTemplates = definition.days.map((day, programOrderIndex) => ({
    id: makeId('wt'),
    name: day.name.trim() || `Day ${programOrderIndex + 1}`,
    notes: null,
    source: 'manual' as TemplateSource,
    sourceWorkoutId: null,
    programId: program.id,
    programOrderIndex,
    programRevision: programRevisionOf(program),
    isRestDay: false,
    createdAt: now,
    updatedAt: now,
  }))

  const templateExercises = definition.days.flatMap((day, dayIndex) => {
    const templateId = workoutTemplates[dayIndex].id
    return day.exercises.map((exercise, orderIndex) => ({
      id: makeId('te'),
      templateId,
      exerciseId: exercise.exerciseId,
      orderIndex,
      isFocus: orderIndex === 0,
      supersetGroup: null,
      targetSets: exercise.targetSets,
      targetReps: exercise.targetReps,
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
      restSeconds: exercise.restSeconds,
    }))
  })

  return { program, workoutTemplates, templateExercises }
}

export function buildDuplicatedTemplateRecords(
  source: WorkoutTemplate,
  sourceExercises: TemplateExercise[],
  { now = Date.now(), makeId = newId }: BuilderOptions = {},
): { template: WorkoutTemplate; templateExercises: TemplateExercise[] } {
  const templateId = makeId('wt')
  const template: WorkoutTemplate = {
    ...source,
    id: templateId,
    name: `${source.name.trim() || 'Template'} Copy`,
    source: 'manual',
    sourceWorkoutId: null,
    programId: null,
    programOrderIndex: null,
    programRevision: null,
    isRestDay: false,
    createdAt: now,
    updatedAt: now,
  }
  const ordered = [...sourceExercises].sort(
    (a, b) => a.orderIndex - b.orderIndex || a.id.localeCompare(b.id),
  )
  const templateExercises = ordered.map((te, i) => ({
    ...te,
    ...canonicalTimedPrescriptionFields(te),
    id: makeId('te'),
    templateId,
    orderIndex: i,
  }))
  return { template, templateExercises }
}

function orderedTemplateExercises(sourceExercises: TemplateExercise[]): TemplateExercise[] {
  return [...sourceExercises].sort((a, b) => a.orderIndex - b.orderIndex || a.id.localeCompare(b.id))
}

function compactTemplateExerciseOrder(sourceExercises: TemplateExercise[]): TemplateExercise[] {
  return sourceExercises.map((te, i) => ({ ...te, orderIndex: i }))
}

export function moveTemplateExerciseInList(
  sourceExercises: TemplateExercise[],
  templateExerciseId: string,
  direction: -1 | 1,
): TemplateExercise[] {
  const ordered = orderedTemplateExercises(sourceExercises)
  const index = ordered.findIndex((te) => te.id === templateExerciseId)
  if (index < 0) throw new Error('Template exercise not found.')
  const nextIndex = index + direction
  if (nextIndex < 0 || nextIndex >= ordered.length) return compactTemplateExerciseOrder(ordered)
  const next = [...ordered]
  const moving = next[index]
  next[index] = next[nextIndex]
  next[nextIndex] = moving
  return compactTemplateExerciseOrder(next)
}

export function removeTemplateExerciseFromList(
  sourceExercises: TemplateExercise[],
  templateExerciseId: string,
): TemplateExercise[] {
  const ordered = orderedTemplateExercises(sourceExercises)
  if (ordered.length <= 1) throw new Error('A saved workout needs at least one exercise.')
  if (!ordered.some((te) => te.id === templateExerciseId)) throw new Error('Template exercise not found.')
  return compactTemplateExerciseOrder(ordered.filter((te) => te.id !== templateExerciseId))
}

/** Remove a program slot and compact its day; program authoring may temporarily leave a day empty. */
export function removeProgramTemplateExerciseFromList(
  sourceExercises: TemplateExercise[],
  templateExerciseId: string,
): TemplateExercise[] {
  const ordered = orderedTemplateExercises(sourceExercises)
  if (!ordered.some((te) => te.id === templateExerciseId)) {
    throw new Error('Program template exercise not found.')
  }
  return compactTemplateExerciseOrder(ordered.filter((te) => te.id !== templateExerciseId))
}

export interface TemplateExercisePrescriptionPatch {
  targetSets?: number | null
  targetReps?: number | null
  targetWeightKg?: number | null
  setType?: Exclude<TemplateExercise['setType'], 'warmup' | 'timed'> | null
  minReps?: number | null
  maxReps?: number | null
  progressionMode?: ProgressionMode | null
  tempoNotes?: string | null
  targetRir?: number | null
  targetDurationS?: number | null
  roundDurationsS?: number[] | null
  roundRestSeconds?: number[] | null
  warmupSets?: WarmupSetPrescription[] | null
  restSeconds?: number | null
}

export type ProgramPrescriptionScope = 'this_day' | 'all_program' | 'current_cycle'

function normalizeTemplatePrescriptionWhole(
  value: number | null,
  label: string,
  minimum: number,
): number | null {
  if (value == null) return null
  if (!Number.isFinite(value)) throw new Error(`${label} must be finite.`)
  return Math.max(minimum, Math.round(value))
}

function normalizeTemplatePrescriptionWeight(value: number | null): number | null {
  if (value == null) return null
  if (!Number.isFinite(value)) throw new Error('targetWeightKg must be finite.')
  return Math.max(0, value)
}

function normalizeTemplateSetType(
  value: TemplateExercisePrescriptionPatch['setType'],
): TemplateExercise['setType'] {
  return normalizePlannedSetType(value)
}

function normalizeTemplateProgressionMode(value: ProgressionMode | null | undefined): ProgressionMode | null {
  if (value == null) return null
  if (value !== 'reps_first' && value !== 'weight_first') {
    throw new Error('progressionMode must be reps_first or weight_first.')
  }
  return value
}

function normalizeTemplateTempoNotes(value: string | null | undefined): string | null {
  if (value == null) return null
  if (typeof value !== 'string') throw new Error('tempoNotes must be a string or null.')
  return sanitizeNote(value)
}

function normalizeTemplateRepBound(value: number | null | undefined, label: string): number | null {
  if (value == null) return null
  if (!Number.isFinite(value)) throw new Error(`${label} must be finite.`)
  return Math.max(1, Math.round(value))
}

function normalizeTemplateRepRange(
  minReps: number | null | undefined,
  maxReps: number | null | undefined,
): { minReps: number | null; maxReps: number | null } {
  const min = normalizeTemplateRepBound(minReps, 'minReps')
  const max = normalizeTemplateRepBound(maxReps, 'maxReps')
  if ((min == null) !== (max == null)) {
    throw new Error('minReps and maxReps must be set together.')
  }
  if (min != null && max != null && max < min) {
    throw new Error('maxReps must be greater than or equal to minReps.')
  }
  return { minReps: min, maxReps: max }
}

function normalizeTemplatePrescriptionRir(value: number | null): number | null {
  if (value == null) return null
  if (!Number.isFinite(value)) throw new Error('targetRir must be finite.')
  return clamp(Math.round(value), 0, 10)
}

function normalizeTemplatePrescriptionDuration(value: number | null): number | null {
  if (value == null) return null
  if (!Number.isFinite(value) || value <= 0) {
    throw new Error('targetDurationS must be a positive finite number.')
  }
  return Math.max(1, Math.round(value))
}

function normalizeTemplateRoundSchedule(
  values: number[] | null | undefined,
  label: string,
  targetDurationS: number | null | undefined,
  targetSets: number | null | undefined,
  minimum: number,
): number[] | null {
  if (values == null || values.length === 0) return null
  if (targetDurationS == null || !Number.isFinite(targetDurationS) || targetDurationS <= 0) {
    throw new Error(`${label} requires a positive timed duration.`)
  }
  const roundCount = targetSets == null ? null : Math.round(targetSets)
  if (roundCount == null || roundCount < 1 || values.length !== roundCount) {
    throw new Error(`${label} must contain exactly ${roundCount ?? 'the target set count'} values.`)
  }
  return values.map((value, index) => {
    if (typeof value !== 'number' || !Number.isFinite(value) || value < minimum) {
      const requirement = minimum === 0 ? 'a non-negative' : 'a positive'
      throw new Error(`${label}[${index}] must be ${requirement} finite number.`)
    }
    return Math.max(minimum, Math.round(value))
  })
}

function clearIncompatibleTemplateRoundSchedules(next: TemplateExercise): void {
  const roundCount = next.targetSets == null ? null : Math.round(next.targetSets)
  if (next.targetDurationS != null) {
    next.targetReps = null
    next.targetWeightKg = null
    next.setType = null
    next.progressionMode = null
    next.tempoNotes = null
    next.targetRir = null
    next.minReps = null
    next.maxReps = null
    next.warmupSets = null
  }
  if (next.targetDurationS == null || roundCount == null || roundCount < 1) {
    next.roundDurationsS = null
    next.roundRestSeconds = null
    return
  }
  if (next.roundDurationsS != null && next.roundDurationsS.length !== roundCount) {
    next.roundDurationsS = null
  }
  if (next.roundRestSeconds != null && next.roundRestSeconds.length !== roundCount) {
    next.roundRestSeconds = null
  }
}

type ProgramCycleOverrideFields = Pick<
  ProgramCycleOverride,
  | 'exerciseId'
  | 'targetSets'
  | 'targetReps'
  | 'targetWeightKg'
  | 'setType'
  | 'minReps'
  | 'maxReps'
  | 'progressionMode'
  | 'tempoNotes'
  | 'targetRir'
  | 'targetDurationS'
  | 'roundDurationsS'
  | 'roundRestSeconds'
  | 'warmupSets'
  | 'restSeconds'
>

function programCycleOverrideFieldsFromTemplate(
  source: TemplateExercise,
  baseExerciseId = source.exerciseId,
): ProgramCycleOverrideFields {
  return {
    exerciseId: source.exerciseId === baseExerciseId ? null : source.exerciseId,
    targetSets: source.targetSets ?? null,
    targetReps: source.targetReps ?? null,
    targetWeightKg: source.targetWeightKg ?? null,
    setType: source.setType ?? null,
    minReps: source.minReps ?? null,
    maxReps: source.maxReps ?? null,
    progressionMode: source.progressionMode ?? null,
    tempoNotes: source.tempoNotes ?? null,
    targetRir: source.targetRir ?? null,
    targetDurationS: source.targetDurationS ?? null,
    roundDurationsS: copyRoundSchedule(source.roundDurationsS),
    roundRestSeconds: copyRoundSchedule(source.roundRestSeconds),
    warmupSets: source.targetDurationS == null ? copyWarmupPrescriptions(source.warmupSets) : null,
    restSeconds: source.restSeconds ?? null,
  }
}

function sameNumberArray(left: number[] | null, right: number[] | null): boolean {
  return left === right || (
    left != null &&
    right != null &&
    left.length === right.length &&
    left.every((value, index) => value === right[index])
  )
}

function sameWarmupPrescriptions(
  left: WarmupSetPrescription[] | null | undefined,
  right: WarmupSetPrescription[] | null | undefined,
): boolean {
  return left === right || (
    left != null &&
    right != null &&
    left.length === right.length &&
    left.every((value, index) =>
      value.reps === right[index]?.reps &&
      value.weightKg === right[index]?.weightKg
    )
  )
}

function sameProgramCycleOverrideFields(
  left: ProgramCycleOverrideFields,
  right: ProgramCycleOverrideFields,
): boolean {
  return (
    left.exerciseId === right.exerciseId &&
    left.targetSets === right.targetSets &&
    left.targetReps === right.targetReps &&
    left.targetWeightKg === right.targetWeightKg &&
    left.setType === right.setType &&
    left.minReps === right.minReps &&
    left.maxReps === right.maxReps &&
    left.progressionMode === right.progressionMode &&
    left.tempoNotes === right.tempoNotes &&
    left.targetRir === right.targetRir &&
    left.targetDurationS === right.targetDurationS &&
    sameNumberArray(left.roundDurationsS, right.roundDurationsS) &&
    sameNumberArray(left.roundRestSeconds, right.roundRestSeconds) &&
    sameWarmupPrescriptions(left.warmupSets, right.warmupSets) &&
    left.restSeconds === right.restSeconds
  )
}

/** Apply one cycle overlay without changing the source template or its identity fields. */
export function applyProgramCycleOverride(
  source: TemplateExercise,
  override: ProgramCycleOverride,
): TemplateExercise {
  return {
    ...source,
    exerciseId: override.exerciseId ?? source.exerciseId,
    targetSets: override.targetSets,
    targetReps: override.targetReps,
    targetWeightKg: override.targetWeightKg,
    setType: override.setType,
    minReps: override.minReps,
    maxReps: override.maxReps,
    progressionMode: override.progressionMode,
    tempoNotes: override.tempoNotes,
    targetRir: override.targetRir,
    targetDurationS: override.targetDurationS,
    roundDurationsS: copyRoundSchedule(override.roundDurationsS),
    roundRestSeconds: copyRoundSchedule(override.roundRestSeconds),
    warmupSets:
      override.targetDurationS == null
        ? 'warmupSets' in override && override.warmupSets !== undefined
          ? copyWarmupPrescriptions(override.warmupSets)
          : copyWarmupPrescriptions(source.warmupSets)
        : null,
    restSeconds: override.restSeconds,
  }
}

function indexProgramCycleOverrides(
  overrides: ProgramCycleOverride[],
): Map<string, ProgramCycleOverride> {
  const overrideByTemplateExerciseId = new Map<string, ProgramCycleOverride>()
  for (const override of overrides) {
    if (overrideByTemplateExerciseId.has(override.templateExerciseId)) {
      throw new Error(
        `Duplicate program cycle override for template exercise ${override.templateExerciseId}.`,
      )
    }
    overrideByTemplateExerciseId.set(override.templateExerciseId, override)
  }
  return overrideByTemplateExerciseId
}

/** Merge all valid overlays for a cycle while preserving base template order and metadata. */
export function applyProgramCycleOverrides(
  sourceExercises: TemplateExercise[],
  overrides: ProgramCycleOverride[],
): TemplateExercise[] {
  const overrideByTemplateExerciseId = indexProgramCycleOverrides(overrides)
  return sourceExercises.map((source) => {
    const override = overrideByTemplateExerciseId.get(source.id)
    return override ? applyProgramCycleOverride(source, override) : source
  })
}

/** Materialize a normalized cycle overlay from an effective template prescription. */
export function buildProgramCycleOverrideRecord(
  programId: string,
  cycleIndex: number,
  templateExerciseId: string,
  source: TemplateExercise,
  { now = Date.now(), makeId = newId, baseExerciseId = source.exerciseId }: BuilderOptions = {},
): ProgramCycleOverride {
  return {
    id: makeId('pco'),
    programId,
    cycleIndex: Math.max(0, Math.round(cycleIndex)),
    templateExerciseId,
    ...programCycleOverrideFieldsFromTemplate(source, baseExerciseId),
    createdAt: now,
    updatedAt: now,
  }
}

/** Apply only editable future-session prescription fields without mutating the template slot. */
export function applyTemplateExercisePrescription(
  source: TemplateExercise,
  patch: TemplateExercisePrescriptionPatch,
): TemplateExercise {
  const sourceRepRange = normalizeTemplateRepRange(source.minReps, source.maxReps)
  const sourcePrescription = canonicalTimedPrescriptionFields(source)
  const next = {
    ...source,
    ...sourcePrescription,
    minReps: sourceRepRange.minReps,
    maxReps: sourceRepRange.maxReps,
    roundDurationsS: copyRoundSchedule(source.roundDurationsS),
    roundRestSeconds: copyRoundSchedule(source.roundRestSeconds),
    warmupSets: copyWarmupPrescriptions(source.warmupSets),
  }
  if ('targetSets' in patch) {
    next.targetSets = normalizeTemplatePrescriptionWhole(patch.targetSets ?? null, 'targetSets', 1)
  }
  if ('targetReps' in patch) {
    next.targetReps = normalizeTemplatePrescriptionWhole(patch.targetReps ?? null, 'targetReps', 1)
  }
  if ('targetWeightKg' in patch) {
    next.targetWeightKg = normalizeTemplatePrescriptionWeight(patch.targetWeightKg ?? null)
  }
  if ('setType' in patch) {
    next.setType = normalizeTemplateSetType(patch.setType)
  }
  if ('minReps' in patch || 'maxReps' in patch) {
    const repRange = normalizeTemplateRepRange(
      'minReps' in patch ? patch.minReps : next.minReps,
      'maxReps' in patch ? patch.maxReps : next.maxReps,
    )
    next.minReps = repRange.minReps
    next.maxReps = repRange.maxReps
  }
  if ('progressionMode' in patch) {
    next.progressionMode = normalizeTemplateProgressionMode(patch.progressionMode)
  }
  if ('tempoNotes' in patch) {
    next.tempoNotes = normalizeTemplateTempoNotes(patch.tempoNotes)
  }
  if ('targetRir' in patch) {
    next.targetRir = normalizeTemplatePrescriptionRir(patch.targetRir ?? null)
  }
  if ('targetDurationS' in patch) {
    next.targetDurationS = normalizeTemplatePrescriptionDuration(patch.targetDurationS ?? null)
    if (next.targetDurationS != null) {
      next.targetReps = null
      next.targetWeightKg = null
    }
  }
  if ('roundDurationsS' in patch) {
    next.roundDurationsS = normalizeTemplateRoundSchedule(
      patch.roundDurationsS,
      'roundDurationsS',
      next.targetDurationS,
      next.targetSets,
      1,
    )
  }
  if ('roundRestSeconds' in patch) {
    next.roundRestSeconds = normalizeTemplateRoundSchedule(
      patch.roundRestSeconds,
      'roundRestSeconds',
      next.targetDurationS,
      next.targetSets,
      0,
    )
  }
  if ('warmupSets' in patch) {
    next.warmupSets = normalizeWarmupPrescriptions(
      patch.warmupSets,
      'warmupSets',
    )
  }
  if ('restSeconds' in patch) {
    next.restSeconds = normalizeTemplatePrescriptionWhole(patch.restSeconds ?? null, 'restSeconds', 0)
  }
  clearIncompatibleTemplateRoundSchedules(next)
  return next
}

/** Apply a future prescription to the selected program slot or every matching program slot. */
export function applyProgramTemplateExercisePrescriptionScope(
  sourceExercises: TemplateExercise[],
  selectedTemplateExerciseId: string,
  patch: TemplateExercisePrescriptionPatch,
  scope: ProgramPrescriptionScope = 'this_day',
): TemplateExercise[] {
  if (scope !== 'this_day' && scope !== 'all_program') {
    throw new Error('Unknown program prescription scope.')
  }
  const selected = sourceExercises.find((templateExercise) => templateExercise.id === selectedTemplateExerciseId)
  if (!selected) throw new Error('Template exercise not found.')
  return sourceExercises.map((templateExercise) => {
    const isTarget =
      scope === 'all_program'
        ? templateExercise.exerciseId === selected.exerciseId
        : templateExercise.id === selectedTemplateExerciseId
    return isTarget ? applyTemplateExercisePrescription(templateExercise, patch) : templateExercise
  })
}

/** Build a template replacement without transferring exercise-specific load advice. */
export function buildReplacedTemplateExercise(
  source: TemplateExercise,
  replacementExerciseId: string,
): TemplateExercise {
  const cleanExerciseId = replacementExerciseId.trim()
  if (!cleanExerciseId) throw new Error('Replacement exercise is required.')
  if (cleanExerciseId === source.exerciseId) {
    throw new Error('Replacement exercise must differ from the current exercise.')
  }
  return {
    ...source,
    exerciseId: cleanExerciseId,
    targetWeightKg: null,
    targetDurationS: null,
    roundDurationsS: null,
    roundRestSeconds: null,
    warmupSets: null,
    tempoNotes: null,
  }
}

/** Build a future program update from a replacement already chosen in an unlogged session slot. */
export function buildProgramReplacementFromWorkout(
  source: TemplateExercise,
  workoutExercise: Pick<WorkoutExercise, 'exerciseId'>,
  originalExerciseId: string,
): TemplateExercise {
  const cleanOriginalExerciseId = originalExerciseId.trim()
  if (!cleanOriginalExerciseId) throw new Error('Original exercise is required.')
  if (source.exerciseId !== cleanOriginalExerciseId) {
    throw new Error('Program day no longer matches this session slot.')
  }
  if (workoutExercise.exerciseId === cleanOriginalExerciseId) {
    throw new Error('The session slot has not been replaced.')
  }
  return buildReplacedTemplateExercise(source, workoutExercise.exerciseId)
}

export interface TemplateSummary {
  template: WorkoutTemplate
  exerciseCount: number
}

/** Templates with their exercise counts, newest first (one templates read + one grouped count). */
export async function listTemplateSummaries(): Promise<TemplateSummary[]> {
  const templates = (await db.workoutTemplates.orderBy('updatedAt').reverse().toArray()).filter(
    (template) => template.programId == null,
  )
  if (templates.length === 0) return []
  const tes = await db.templateExercises.toArray()
  const counts = new Map<string, number>()
  for (const te of tes) counts.set(te.templateId, (counts.get(te.templateId) ?? 0) + 1)
  return templates.map((template) => ({ template, exerciseCount: counts.get(template.id) ?? 0 }))
}

export async function getTemplateExercises(templateId: string): Promise<TemplateExercise[]> {
  return db.templateExercises.where('templateId').equals(templateId).sortBy('orderIndex')
}

/** Read a workout source block as one parent/child snapshot before saving it as a template. */
async function readWorkoutTemplateSource(workoutId: string): Promise<{
  workout: Workout
  workoutExercises: WorkoutExercise[]
}> {
  return db.transaction('r', db.workouts, db.workoutExercises, async () => {
    const workout = await db.workouts.get(workoutId)
    if (!workout) throw new Error('Workout not found.')
    const workoutExercises = await db.workoutExercises
      .where('workoutId')
      .equals(workoutId)
      .sortBy('orderIndex')
    if (workoutExercises.length === 0) throw new Error('Add at least one exercise before saving a template.')
    return { workout, workoutExercises }
  })
}

/** Read a saved-workout parent and its ordered slots as one parent/child snapshot. */
async function readTemplateSource(templateId: string): Promise<{
  template: WorkoutTemplate
  templateExercises: TemplateExercise[]
}> {
  return db.transaction('r', db.workoutTemplates, db.templateExercises, async () => {
    const template = await db.workoutTemplates.get(templateId)
    if (!template) throw new Error('Template not found.')
    const templateExercises = await getTemplateExercises(templateId)
    return { template, templateExercises }
  })
}

/** Read a program day with the effective overlay for one zero-based cycle. */
export async function getTemplateExercisesForProgramCycle(
  programId: string,
  templateId: string,
  cycleIndex: number,
): Promise<TemplateExercise[]> {
  const program = await db.programs.get(programId)
  if (!program) throw new Error('Program not found.')
  const template = await db.workoutTemplates.get(templateId)
  if (!template || !isCurrentProgramTemplate(program, template)) {
    throw new Error('Program day not found.')
  }
  const cycleCount = clamp(Math.round(program.cycleCount), 1, 52)
  if (!Number.isInteger(cycleIndex) || cycleIndex < 0 || cycleIndex >= cycleCount) {
    throw new Error('Program cycle not found.')
  }
  const sourceExercises = await getTemplateExercises(templateId)
  const currentExerciseIds = new Set(sourceExercises.map((exercise) => exercise.id))
  const overrides = (await db.programCycleOverrides
    .where('programId')
    .equals(programId)
    .filter((override) => override.cycleIndex === cycleIndex)
    .toArray())
    .filter((override) => currentExerciseIds.has(override.templateExerciseId))
  return applyProgramCycleOverrides(sourceExercises, overrides)
}

/** Save a workout (active or past) as a reusable template. Throws on a missing or empty workout. */
export async function saveWorkoutAsTemplate(workoutId: string, name?: string): Promise<string> {
  const { workout, workoutExercises: wes } = await readWorkoutTemplateSource(workoutId)
  const { template, templateExercises } = buildTemplateFromWorkout({
    name: name ?? workout.name,
    source: 'from_workout',
    sourceWorkoutId: workout.id,
    wes,
  })
  await db.transaction('rw', db.workoutTemplates, db.templateExercises, async () => {
    await db.workoutTemplates.add(template)
    await db.templateExercises.bulkAdd(templateExercises)
  })
  return template.id
}

/** Instantiate a fresh in-progress workout from a saved template. Returns the new workout id. */
export async function createWorkoutFromTemplate(templateId: string): Promise<string> {
  const { template, templateExercises: tes } = await readTemplateSource(templateId)
  const { workout, workoutExercises } = buildWorkoutRecordsFromTemplate(template, tes)
  await db.transaction('rw', db.workouts, db.workoutExercises, async () => {
    await db.workouts.add(workout)
    if (workoutExercises.length > 0) await db.workoutExercises.bulkAdd(workoutExercises)
  })
  return workout.id
}

/** Instantiate one bundled on-demand workout as a normal in-progress session. */
export async function createWorkoutFromOnDemand(slug: string): Promise<string> {
  const definition = resolveOnDemandWorkout(slug)
  if (!definition) throw new Error('On-demand workout is not available.')
  const { workout, workoutExercises } = buildOnDemandWorkoutRecords(definition)
  await db.transaction('rw', db.workouts, db.workoutExercises, async () => {
    await db.workouts.add(workout)
    await db.workoutExercises.bulkAdd(workoutExercises)
  })
  return workout.id
}

/** Get the most recent non‑warmup logged weight (kg) for an exercise. */
/**
 * Apply each template slot's most recent logged working weight, reading the logging tables once.
 *
 * Pure so the wiring is testable: the DB path supplies the two tables, and the selection rules
 * (warm-up exclusion, the `asOf` boundary) stay in `latestLoggedWeightAt`. A slot with no usable
 * history keeps its authored target rather than being blanked.
 */
export function adaptTemplateExercisesToLatestLogged<T extends { exerciseId: string; targetWeightKg: number | null }>(
  templateExercises: readonly T[],
  sets: readonly ExerciseSet[],
  workoutExercises: readonly Pick<WorkoutExercise, 'id' | 'exerciseId'>[],
  asOf: number,
): T[] {
  return templateExercises.map((te) => {
    const latestWeight = latestLoggedWeightAt(sets, workoutExercises, te.exerciseId, asOf)
    return { ...te, targetWeightKg: latestWeight !== null ? latestWeight : te.targetWeightKg }
  })
}
export function latestLoggedWeightAt(
  sets: readonly ExerciseSet[],
  workoutExercises: readonly Pick<WorkoutExercise, 'id' | 'exerciseId'>[],
  exerciseId: string,
  asOf: number,
): number | null {
  const exerciseIdByWe = new Map(workoutExercises.map((workoutExercise) => [workoutExercise.id, workoutExercise.exerciseId]))
  let latestWeight: number | null = null
  let latestTime = 0

  for (const set of filterRowsAt(sets, asOf)) {
    if (set.isWarmup || set.weightKg == null || set.weightKg <= 0) continue

    const exId = exerciseIdByWe.get(set.workoutExerciseId)
    if (exId === exerciseId && set.loggedAt && set.loggedAt > latestTime) {
      latestWeight = set.weightKg
      latestTime = set.loggedAt
    }
  }

  return latestWeight
}


/**
 * Find the most recent logged exercise session for each requested exercise. A session is kept only
 * when it contains at least one usable working set, but warm-ups and effort fields are preserved so
 * the pure progression engine can apply its normal filtering and RIR/failure rules.
 */
type ProgressionHistoryWorkoutExercise = Pick<WorkoutExercise, 'id' | 'exerciseId'> &
  Partial<Pick<WorkoutExercise, 'targetSets' | 'targetReps' | 'targetWeightKg'>>

export interface ProgressionHistorySession {
  /** The prescription recorded on the selected workout exercise, where older rows may omit fields. */
  prescription: Partial<Pick<WorkoutExercise, 'targetSets' | 'targetReps' | 'targetWeightKg'>>
  performance: ProgressionSetPerformance[]
}

export function latestProgressionSessionByExerciseAt(
  workoutExercises: readonly ProgressionHistoryWorkoutExercise[],
  sets: readonly ExerciseSet[],
  exerciseIds: ReadonlySet<string>,
  asOf: number,
): Map<string, ProgressionHistorySession> {
  if (exerciseIds.size === 0) return new Map()

  const exerciseByWorkoutExercise = new Map(
    workoutExercises
      .filter((workoutExercise) => exerciseIds.has(workoutExercise.exerciseId))
      .map((workoutExercise) => [workoutExercise.id, workoutExercise]),
  )
  const setsByWorkoutExercise = new Map<string, ExerciseSet[]>()
  for (const set of filterRowsAt(sets, asOf)) {
    if (!exerciseByWorkoutExercise.has(set.workoutExerciseId)) continue
    const existing = setsByWorkoutExercise.get(set.workoutExerciseId)
    if (existing) existing.push(set)
    else setsByWorkoutExercise.set(set.workoutExerciseId, [set])
  }

  const latestByExercise = new Map<
    string,
    { workoutExercise: ProgressionHistoryWorkoutExercise; latestAt: number; sets: ExerciseSet[] }
  >()
  for (const [workoutExerciseId, sessionSets] of setsByWorkoutExercise) {
    const workoutExercise = exerciseByWorkoutExercise.get(workoutExerciseId)
    if (!workoutExercise) continue
    const exerciseId = workoutExercise.exerciseId
    if (!exerciseId) continue
    const workingSets = sessionSets.filter((set) => effectiveRepCredit(set) > 0)
    if (workingSets.length === 0) continue
    const latestAt = workingSets.reduce((latest, set) => Math.max(latest, set.loggedAt), 0)
    const current = latestByExercise.get(exerciseId)
    if (
      current &&
      (latestAt < current.latestAt ||
        (latestAt === current.latestAt && workoutExerciseId.localeCompare(current.workoutExercise.id) <= 0))
    ) {
      continue
    }
    latestByExercise.set(exerciseId, { workoutExercise, latestAt, sets: sessionSets })
  }

  return new Map(
    [...latestByExercise.entries()].map(([exerciseId, session]) => [
      exerciseId,
      {
        prescription: {
          targetSets: session.workoutExercise.targetSets ?? null,
          targetReps: session.workoutExercise.targetReps ?? null,
          targetWeightKg: session.workoutExercise.targetWeightKg ?? null,
        },
        performance: [...session.sets]
          .filter((set) => set.isWarmup || effectiveRepCredit(set) > 0)
          .sort((a, b) => a.setIndex - b.setIndex || a.loggedAt - b.loggedAt)
          .map((set) => ({
            reps: set.reps,
            weightKg: set.weightKg,
            isWarmup: set.isWarmup,
            rir: set.rir,
            hitFailure: set.hitFailure,
          })),
      },
    ]),
  )
}

/** Read logged performance and its workout-slot prescriptions from one database snapshot. */
async function readProgressionHistorySnapshot(): Promise<{
  workoutExercises: WorkoutExercise[]
  sets: ExerciseSet[]
}> {
  return db.transaction('r', db.workoutExercises, db.exerciseSets, async () => {
    const [workoutExercises, sets] = await Promise.all([
      db.workoutExercises.toArray(),
      db.exerciseSets.toArray(),
    ])
    return { workoutExercises, sets }
  })
}

async function getLatestProgressionSessionByExercise(
  exerciseIds: ReadonlySet<string>,
  asOf = Date.now(),
): Promise<Map<string, ProgressionHistorySession>> {
  if (exerciseIds.size === 0) return new Map()

  const { workoutExercises, sets } = await readProgressionHistorySnapshot()
  return latestProgressionSessionByExerciseAt(workoutExercises, sets, exerciseIds, asOf)
}

function highestLoggedWeight(performance: ProgressionSetPerformance[]): number | null {
  const highest = performance.reduce(
    (max, set) =>
      !set.isWarmup &&
      typeof set.reps === 'number' &&
      Number.isFinite(set.reps) &&
      set.reps > 0 &&
      typeof set.weightKg === 'number' &&
      Number.isFinite(set.weightKg) &&
      set.weightKg > max
        ? set.weightKg
        : max,
    0,
  )
  return highest > 0 ? highest : null
}

function repRangeForTemplateExercise(
  templateExercise: TemplateExercise,
  plan: PlanConfig,
): readonly [number, number] {
  const min = templateExercise.minReps
  const max = templateExercise.maxReps
  if (
    typeof min === 'number' &&
    Number.isInteger(min) &&
    min >= 1 &&
    typeof max === 'number' &&
    Number.isInteger(max) &&
    max >= min
  ) {
    return [min, max]
  }
  return GENERATOR_CONFIG.repRanges[plan.goal]
}

/**
 * Build explainable recommendations from the latest workout prescription and performance.
 * Current-cycle program overrides are passed by slot id so their effective targets seed progression.
 */
export function recommendTemplateProgression(
  templateExercises: TemplateExercise[],
  plan: PlanConfig,
  sessionByExercise: ReadonlyMap<string, ProgressionHistorySession>,
  currentPrescriptionTemplateExerciseIds: ReadonlySet<string> = new Set(),
): Map<string, ProgressionRecommendation> {
  const defaultMode = plan.goal === 'strength' ? ('weight_first' as const) : ('reps_first' as const)
  const recommendations = new Map<string, ProgressionRecommendation>()

  for (const templateExercise of templateExercises) {
    // Duration-based activity slots use the activity logger, not rep/weight progression.
    if (templateExercise.targetDurationS != null) continue
    const session = sessionByExercise.get(templateExercise.exerciseId)
    if (!session) continue
    const { performance } = session
    const workingSetCount = performance.filter(
      (set) => !set.isWarmup && set.reps != null && Number.isFinite(set.reps) && set.reps > 0,
    ).length
    if (workingSetCount === 0) continue

    const exercise = getExerciseContent(templateExercise.exerciseId)
    const repRange = repRangeForTemplateExercise(templateExercise, plan)
    const mode = templateExercise.progressionMode ?? defaultMode
    const useCurrentPrescription = currentPrescriptionTemplateExerciseIds.has(templateExercise.id)
    recommendations.set(
      templateExercise.id,
      recommendProgression({
        prescription: {
          // Set count and progression rules belong to the currently effective template/overlay.
          // In particular, a prior scheduled deload must not permanently lower future set counts.
          sets: templateExercise.targetSets ?? workingSetCount,
          reps: (useCurrentPrescription ? null : session.prescription.targetReps) ??
            templateExercise.targetReps ?? repRange[0],
          weightKg: (useCurrentPrescription ? null : session.prescription.targetWeightKg) ??
            templateExercise.targetWeightKg ?? highestLoggedWeight(performance),
          repRange,
        },
        performance,
        mode,
        loading: exercise
          ? loadingConstraintsForExercise(plan, exercise)
          : { incrementKg: plan.loadingIncrementKg },
      }),
    )
  }

  return recommendations
}

/** Adapt a fresh template workout to the latest progression recommendation without mutating the template. */
export function adaptTemplateExercisesWithProgression(
  templateExercises: TemplateExercise[],
  plan: PlanConfig,
  sessionByExercise: ReadonlyMap<string, ProgressionHistorySession>,
): TemplateExercise[] {
  const recommendations = recommendTemplateProgression(templateExercises, plan, sessionByExercise)
  return templateExercises.map((templateExercise) => {
    const recommendation = recommendations.get(templateExercise.id)
    if (!recommendation) return templateExercise
    return {
      ...templateExercise,
      targetSets: recommendation.targetSets,
      targetReps: recommendation.targetReps,
      targetWeightKg: recommendation.targetWeightKg,
    }
  })
}

export interface TemplateStartOptions {
  /** Whether to regenerate the workout with current recovery/equipment */
  regenerate?: boolean
  /** Weight adaptation mode: 'original_template' | 'latest_logged' | 'current_recommendation' */
  weightAdaptation?: 'original_template' | 'latest_logged' | 'current_recommendation'
}

/**
 * Create workout from template with advanced options for regeneration and weight adaptation.
 * Returns the new workout id.
 */
export async function createWorkoutFromTemplateWithOptions(
  templateId: string,
  options: TemplateStartOptions = {}
): Promise<string> {
  const { template, templateExercises: tes } = await readTemplateSource(templateId)

  // Regeneration intentionally leaves the saved template untouched and delegates to the same
  // recovery/equipment-aware generator used by the primary Generate Workout action. It takes
  // precedence over weight adaptation because the generator chooses a fresh exercise prescription.
  if (options.regenerate) return generateAndCreateWorkout()

  const asOf = Date.now()
  
  // Apply weight adaptation if requested
  let adaptedExercises = tes
  let progressionByTemplateExerciseId: ReadonlyMap<string, ProgressionRecommendation> | undefined
  if (options.weightAdaptation && options.weightAdaptation !== 'original_template') {
    if (options.weightAdaptation === 'latest_logged') {
      /*
       * Read both logging tables once in a single snapshot for the whole template, not once per
       * exercise.
       *
       * This loop previously called a per-exercise helper that materialised all of `exerciseSets`
       * and all of `workoutExercises` on every call, costing N x (entire logging history) reads for
       * an N-exercise template. That grows with every workout the user logs, so starting a saved
       * workout with `latest_logged` got slower the longer someone used the app - worst exactly
       * for the committed users with the most history.
       *
       * The `current_recommendation` branch below already reads once and resolves per exercise;
       * this now matches it, reusing the same pure `latestLoggedWeightAt` helper so the selection
       * rules (warm-up exclusion, the `asOf` boundary) stay identical.
       */
      const { sets: allSets, workoutExercises: allWorkoutExercises } =
        await readProgressionHistorySnapshot()
      adaptedExercises = adaptTemplateExercisesToLatestLogged(tes, allSets, allWorkoutExercises, asOf)
    }
    if (options.weightAdaptation === 'current_recommendation') {
      const plan = await getPlanConfig()
      const sessionByExercise = await getLatestProgressionSessionByExercise(
        new Set(tes.map((te) => te.exerciseId)),
        asOf,
      )
      progressionByTemplateExerciseId = recommendTemplateProgression(tes, plan, sessionByExercise)
    }
  }
  
  const { workout, workoutExercises } = buildWorkoutRecordsFromTemplate(template, adaptedExercises, {
    progressionByTemplateExerciseId,
  })
  await db.transaction('rw', db.workouts, db.workoutExercises, async () => {
    await db.workouts.add(workout)
    if (workoutExercises.length > 0) await db.workoutExercises.bulkAdd(workoutExercises)
  })
  return workout.id
}

function requireStandaloneTemplate(
  template: WorkoutTemplate | undefined,
  missingMessage = 'Saved workout not found.',
): WorkoutTemplate {
  if (!template) throw new Error(missingMessage)
  if (template.programId != null) {
    throw new Error('Program-owned templates must be edited through the program editor.')
  }
  return template
}

export async function renameTemplate(templateId: string, name: string): Promise<void> {
  await db.transaction('rw', db.workoutTemplates, async () => {
    const template = requireStandaloneTemplate(await db.workoutTemplates.get(templateId))
    await db.workoutTemplates.put({
      ...template,
      name: name.trim() || 'Template',
      updatedAt: Date.now(),
    })
  })
}

export async function deleteTemplate(templateId: string): Promise<void> {
  await db.transaction('rw', db.workoutTemplates, db.templateExercises, async () => {
    requireStandaloneTemplate(await db.workoutTemplates.get(templateId))
    await db.templateExercises.where({ templateId }).delete()
    await db.workoutTemplates.delete(templateId)
  })
}

export async function duplicateTemplate(templateId: string): Promise<string> {
  const { template: source, templateExercises: sourceExercises } = await readTemplateSource(templateId)
  const { template, templateExercises } = buildDuplicatedTemplateRecords(source, sourceExercises)
  await db.transaction('rw', db.workoutTemplates, db.templateExercises, async () => {
    await db.workoutTemplates.add(template)
    if (templateExercises.length > 0) await db.templateExercises.bulkAdd(templateExercises)
  })
  return template.id
}

export async function moveTemplateExercise(templateExerciseId: string, direction: -1 | 1): Promise<void> {
  await db.transaction('rw', db.workoutTemplates, db.templateExercises, async () => {
    const row = await db.templateExercises.get(templateExerciseId)
    if (!row) throw new Error('Template exercise not found.')
    const template = requireStandaloneTemplate(await db.workoutTemplates.get(row.templateId))
    const next = moveTemplateExerciseInList(
      await getTemplateExercises(row.templateId),
      templateExerciseId,
      direction,
    )
    await db.templateExercises.bulkPut(next)
    await db.workoutTemplates.put({ ...template, updatedAt: Date.now() })
  })
}

/** Reorder a program-owned exercise slot without changing its identity, overlays, or history. */
export async function moveProgramTemplateExercise(
  programId: string,
  templateExerciseId: string,
  direction: -1 | 1,
): Promise<void> {
  await db.transaction('rw', db.programs, db.workoutTemplates, db.templateExercises, async () => {
    const program = await db.programs.get(programId)
    if (!program) throw new Error('Program not found.')
    const row = await db.templateExercises.get(templateExerciseId)
    if (!row) throw new Error('Program template exercise not found.')
    const template = await db.workoutTemplates.get(row.templateId)
    if (!template || !isCurrentProgramTemplate(program, template)) {
      throw new Error('Program template exercise not found.')
    }
    const next = moveTemplateExerciseInList(
      await getTemplateExercises(row.templateId),
      templateExerciseId,
      direction,
    )
    const now = Date.now()
    await db.templateExercises.bulkPut(next)
    await db.workoutTemplates.put({ ...template, updatedAt: now })
    await db.programs.put({ ...program, updatedAt: now })
  })
}

export async function removeTemplateExercise(templateExerciseId: string): Promise<void> {
  await db.transaction('rw', db.workoutTemplates, db.templateExercises, db.programCycleOverrides, async () => {
    const row = await db.templateExercises.get(templateExerciseId)
    if (!row) throw new Error('Template exercise not found.')
    const template = requireStandaloneTemplate(await db.workoutTemplates.get(row.templateId))
    const next = removeTemplateExerciseFromList(
      await getTemplateExercises(row.templateId),
      templateExerciseId,
    )
    const overrides = await db.programCycleOverrides
      .toCollection()
      .filter((override) => override.templateExerciseId === templateExerciseId)
      .toArray()
    if (overrides.length > 0) {
      await db.programCycleOverrides.bulkDelete(overrides.map((override) => override.id))
    }
    await db.templateExercises.delete(templateExerciseId)
    if (next.length > 0) await db.templateExercises.bulkPut(next)
    await db.workoutTemplates.put({ ...template, updatedAt: Date.now() })
  })
}

/** Remove a program-owned exercise slot, its cycle overlays, and no historical workout rows. */
export async function removeProgramTemplateExercise(
  programId: string,
  templateExerciseId: string,
): Promise<void> {
  await db.transaction(
    'rw',
    db.programs,
    db.workoutTemplates,
    db.templateExercises,
    db.programCycleOverrides,
    async () => {
      const program = await db.programs.get(programId)
      if (!program) throw new Error('Program not found.')
      const row = await db.templateExercises.get(templateExerciseId)
      if (!row) throw new Error('Program template exercise not found.')
      const template = await db.workoutTemplates.get(row.templateId)
      if (!template || !isCurrentProgramTemplate(program, template)) {
        throw new Error('Program template exercise not found.')
      }
      const next = removeProgramTemplateExerciseFromList(
        await getTemplateExercises(row.templateId),
        templateExerciseId,
      )
      const overrides = await db.programCycleOverrides
        .where('programId')
        .equals(program.id)
        .filter((override) => override.templateExerciseId === templateExerciseId)
        .toArray()
      const now = Date.now()
      await db.templateExercises.delete(templateExerciseId)
      if (next.length > 0) await db.templateExercises.bulkPut(next)
      if (overrides.length > 0) {
        await db.programCycleOverrides.bulkDelete(overrides.map((override) => override.id))
      }
      await db.workoutTemplates.put({ ...template, updatedAt: now })
      await db.programs.put({ ...program, updatedAt: now })
    },
  )
}

/** Update a saved slot's future-session targets without rewriting any workout or logged set. */
export async function updateTemplateExercisePrescription(
  templateExerciseId: string,
  patch: TemplateExercisePrescriptionPatch,
): Promise<void> {
  await db.transaction('rw', db.workoutTemplates, db.templateExercises, async () => {
    const row = await db.templateExercises.get(templateExerciseId)
    if (!row) throw new Error('Template exercise not found.')
    const template = requireStandaloneTemplate(await db.workoutTemplates.get(row.templateId))
    const updated = applyTemplateExercisePrescription(row, patch)
    const now = Date.now()
    await db.templateExercises.put(updated)
    await db.workoutTemplates.put({ ...template, updatedAt: now })
  })
}

/** Update a program-day slot's future-session targets without rewriting workouts or logged sets. */
export async function updateProgramTemplateExercisePrescription(
  programId: string,
  templateExerciseId: string,
  patch: TemplateExercisePrescriptionPatch,
  scope: ProgramPrescriptionScope = 'this_day',
): Promise<void> {
  if (scope !== 'this_day' && scope !== 'all_program' && scope !== 'current_cycle') {
    throw new Error('Unknown program prescription scope.')
  }
  await db.transaction(
    'rw',
    db.programs,
    db.workoutTemplates,
    db.templateExercises,
    db.programCycleOverrides,
    async () => {
    const program = await db.programs.get(programId)
    if (!program) throw new Error('Program not found.')
    const row = await db.templateExercises.get(templateExerciseId)
    if (!row) throw new Error('Template exercise not found.')
    const template = await db.workoutTemplates.get(row.templateId)
    if (!template) throw new Error('Program day not found.')
    if (!isCurrentProgramTemplate(program, template)) {
      throw new Error('Template exercise does not belong to this program.')
    }
    const now = Date.now()
    if (scope === 'current_cycle') {
      const cycleCount = clamp(Math.round(program.cycleCount), 1, 52)
      const cycleIndex = clamp(Math.round(program.currentCycleIndex), 0, cycleCount - 1)
      const existingOverrides = await db.programCycleOverrides
        .where('programId')
        .equals(program.id)
        .filter(
          (override) =>
            override.cycleIndex === cycleIndex &&
            override.templateExerciseId === templateExerciseId,
        )
        .toArray()
      const existing = indexProgramCycleOverrides(existingOverrides).get(templateExerciseId)
      const effective = existing ? applyProgramCycleOverride(row, existing) : row
      const updated = applyTemplateExercisePrescription(effective, patch)
      if (sameProgramCycleOverrideFields(
        programCycleOverrideFieldsFromTemplate(row, row.exerciseId),
        programCycleOverrideFieldsFromTemplate(updated, row.exerciseId),
      )) {
        if (existing) await db.programCycleOverrides.delete(existing.id)
      } else {
        const next = buildProgramCycleOverrideRecord(
          program.id,
          cycleIndex,
          templateExerciseId,
          updated,
          { now, baseExerciseId: row.exerciseId },
        )
        if (existing) {
          await db.programCycleOverrides.put({ ...next, id: existing.id, createdAt: existing.createdAt })
        } else {
          await db.programCycleOverrides.add(next)
        }
      }
    } else if (scope === 'this_day') {
      const updated = applyProgramTemplateExercisePrescriptionScope(
        [row],
        templateExerciseId,
        patch,
        scope,
      )[0]
      if (!updated) throw new Error('Template exercise not found.')
      await db.templateExercises.put(updated)
      await db.workoutTemplates.put({ ...template, updatedAt: now })
    } else {
      const programTemplates = await listCurrentProgramTemplates(program)
      const templateIds = programTemplates.map((programTemplate) => programTemplate.id)
      const sourceExercises = await db.templateExercises.where('templateId').anyOf(templateIds).toArray()
      const updatedExercises = applyProgramTemplateExercisePrescriptionScope(
        sourceExercises,
        templateExerciseId,
        patch,
        scope,
      )
      const changedExercises = updatedExercises.filter(
        (updatedExercise, index) => updatedExercise !== sourceExercises[index],
      )
      await db.templateExercises.bulkPut(changedExercises)
      const touchedTemplateIds = new Set(changedExercises.map((exercise) => exercise.templateId))
      const touchedTemplates = programTemplates
        .filter((programTemplate) => touchedTemplateIds.has(programTemplate.id))
        .map((programTemplate) => ({ ...programTemplate, updatedAt: now }))
      await db.workoutTemplates.bulkPut(touchedTemplates)
    }
    await db.programs.put({ ...program, updatedAt: now })
    },
  )
}

/** Replace a program-day slot for future sessions without rewriting workouts or logged sets. */
export async function replaceProgramTemplateExercise(
  programId: string,
  templateExerciseId: string,
  replacementExerciseId: string,
): Promise<void> {
  const cleanExerciseId = replacementExerciseId.trim()
  if (!cleanExerciseId) throw new Error('Replacement exercise is required.')
  const replacement = getExerciseContent(cleanExerciseId)
  if (!replacement) throw new Error('Replacement exercise was not found.')

  await db.transaction(
    'rw',
    db.programs,
    db.workoutTemplates,
    db.templateExercises,
    db.programCycleOverrides,
    async () => {
    const program = await db.programs.get(programId)
    if (!program) throw new Error('Program not found.')
    const row = await db.templateExercises.get(templateExerciseId)
    if (!row) throw new Error('Template exercise not found.')
    const template = await db.workoutTemplates.get(row.templateId)
    if (!template) throw new Error('Program day not found.')
    if (!isCurrentProgramTemplate(program, template)) {
      throw new Error('Template exercise does not belong to this program.')
    }
    const updated = buildReplacedTemplateExercise(row, replacement.id)
    const now = Date.now()
    const overrides = await db.programCycleOverrides
      .where('programId')
      .equals(program.id)
      .filter((override) => override.templateExerciseId === templateExerciseId)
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

/** Replace a program slot only for the program's current cycle. */
export async function replaceProgramCycleExercise(
  programId: string,
  templateExerciseId: string,
  replacementExerciseId: string,
): Promise<void> {
  const cleanExerciseId = replacementExerciseId.trim()
  if (!cleanExerciseId) throw new Error('Replacement exercise is required.')
  const replacement = getExerciseContent(cleanExerciseId)
  if (!replacement) throw new Error('Replacement exercise was not found.')

  await db.transaction(
    'rw',
    db.programs,
    db.workoutTemplates,
    db.templateExercises,
    db.programCycleOverrides,
    async () => {
      const program = await db.programs.get(programId)
      if (!program) throw new Error('Program not found.')
      const row = await db.templateExercises.get(templateExerciseId)
      if (!row) throw new Error('Template exercise not found.')
      const template = await db.workoutTemplates.get(row.templateId)
      if (!template || !isCurrentProgramTemplate(program, template)) {
        throw new Error('Template exercise does not belong to this program.')
      }
      const cycleCount = clamp(Math.round(program.cycleCount), 1, 52)
      const cycleIndex = clamp(Math.round(program.currentCycleIndex), 0, cycleCount - 1)
      const existingOverrides = await db.programCycleOverrides
        .where('programId')
        .equals(program.id)
        .filter(
          (override) =>
            override.cycleIndex === cycleIndex &&
            override.templateExerciseId === templateExerciseId,
        )
        .toArray()
      const existing = indexProgramCycleOverrides(existingOverrides).get(templateExerciseId)
      const effective = existing ? applyProgramCycleOverride(row, existing) : row
      if (replacement.id === effective.exerciseId) {
        throw new Error('Replacement exercise must differ from the current cycle exercise.')
      }
      const updated = buildReplacedTemplateExercise(effective, replacement.id)
      const now = Date.now()
      if (sameProgramCycleOverrideFields(
        programCycleOverrideFieldsFromTemplate(row, row.exerciseId),
        programCycleOverrideFieldsFromTemplate(updated, row.exerciseId),
      )) {
        if (existing) await db.programCycleOverrides.delete(existing.id)
      } else {
        const next = buildProgramCycleOverrideRecord(
          program.id,
          cycleIndex,
          templateExerciseId,
          updated,
          { now, baseExerciseId: row.exerciseId },
        )
        if (existing) {
          await db.programCycleOverrides.put({ ...next, id: existing.id, createdAt: existing.createdAt })
        } else {
          await db.programCycleOverrides.add(next)
        }
      }
      await db.programs.put({ ...program, updatedAt: now })
    },
  )
}

/** Replace a saved slot while preserving its structural prescription fields and local history. */
export async function replaceTemplateExercise(
  templateExerciseId: string,
  replacementExerciseId: string,
): Promise<void> {
  const cleanExerciseId = replacementExerciseId.trim()
  if (!cleanExerciseId) throw new Error('Replacement exercise is required.')
  const replacement = getExerciseContent(cleanExerciseId)
  if (!replacement) throw new Error('Replacement exercise was not found.')

  await db.transaction('rw', db.workoutTemplates, db.templateExercises, async () => {
    const row = await db.templateExercises.get(templateExerciseId)
    if (!row) throw new Error('Template exercise not found.')
    const template = requireStandaloneTemplate(await db.workoutTemplates.get(row.templateId))
    const updated = buildReplacedTemplateExercise(row, replacement.id)
    await db.templateExercises.put(updated)
    await db.workoutTemplates.put({ ...template, updatedAt: Date.now() })
  })
}

async function collectPortableCustomExercises(
  exerciseIds: readonly (string | null | undefined)[],
  label: string,
): Promise<Exercise[]> {
  const customIds = new Set(
    exerciseIds.filter(
      (exerciseId): exerciseId is string =>
        typeof exerciseId === 'string' && exerciseId.startsWith(CUSTOM_EXERCISE_ID_PREFIX),
    ),
  )
  if (customIds.size === 0) return []
  const rows = await db.customExercises.toArray()
  const byId = new Map(rows.map((exercise) => [exercise.id, exercise]))
  const customExercises = [...customIds].map((exerciseId) => {
    const exercise = byId.get(exerciseId)
    if (!exercise) throw new Error(`${label} references missing custom exercise ${exerciseId}.`)
    return copyExerciseRecord(exercise)
  })
  customExercises.sort((a, b) => a.name.localeCompare(b.name) || a.id.localeCompare(b.id))
  ensurePortableCustomExerciseDefinitions(customExercises)
  return customExercises
}

export async function exportWorkoutTemplateJson(templateId: string): Promise<string> {
  const data = await db.transaction(
    'r',
    [db.workoutTemplates, db.templateExercises, db.customExercises],
    async () => {
      const template = await db.workoutTemplates.get(templateId)
      if (!template) throw new Error('Template not found.')
      const templateExercises = (await getTemplateExercises(templateId))
        .map((exercise) => ({ ...exercise, ...canonicalTimedPrescriptionFields(exercise) }))
        .sort((a, b) => a.orderIndex - b.orderIndex || a.id.localeCompare(b.id))
      const customExercises = await collectPortableCustomExercises(
        templateExercises.map((exercise) => exercise.exerciseId),
        `Template ${templateId}`,
      )
      return { template: { ...template, isRestDay: false }, templateExercises, customExercises }
    },
  )
  const exported: HypertrophyOSWorkoutTemplateExport = {
    app: BACKUP_APP,
    kind: TEMPLATE_EXPORT_KIND,
    version: TEMPLATE_EXPORT_VERSION,
    exportedAt: Date.now(),
    data,
  }
  return `${JSON.stringify(exported, null, 2)}\n`
}

export async function importWorkoutTemplateJson(text: string): Promise<string> {
  const exported = parseWorkoutTemplateExportJson(text)
  const { template, templateExercises, customExercises } = buildImportedTemplateRecords(exported)
  await db.transaction('rw', db.workoutTemplates, db.templateExercises, db.customExercises, async () => {
    assertPersistedCustomExerciseBatchNamesAvailable(customExercises, await db.customExercises.toArray())
    await db.workoutTemplates.add(template)
    if (templateExercises.length > 0) await db.templateExercises.bulkAdd(templateExercises)
    if (customExercises.length > 0) await db.customExercises.bulkAdd(customExercises)
  })
  for (const exercise of customExercises) upsertCustomExercise(exercise)
  return template.id
}

export async function exportProgramJson(programId: string): Promise<string> {
  const data = await db.transaction(
    'r',
    [db.programs, db.workoutTemplates, db.templateExercises, db.programCycleOverrides, db.customExercises],
    async () => {
      const program = await db.programs.get(programId)
      if (!program) throw new Error('Program not found.')
      const normalizedProgram = withNormalizedProgramEmphasis(program)
      const workoutTemplates = (await listCurrentProgramTemplates(program)).map((template) => ({
        ...template,
        programRevision: programRevisionOf(program),
        isRestDay: template.isRestDay === true,
      }))
      const templateIds = new Set(workoutTemplates.map((template) => template.id))
      const templateExercises = (await db.templateExercises.toArray())
        .filter((exercise) => templateIds.has(exercise.templateId))
        .sort(
          (a, b) =>
            a.templateId.localeCompare(b.templateId) ||
            a.orderIndex - b.orderIndex ||
            a.id.localeCompare(b.id),
        )
      const currentExerciseIds = new Set(templateExercises.map((exercise) => exercise.id))
      const programCycleOverrides = (await db.programCycleOverrides.where('programId').equals(programId).toArray())
        .filter((override) => currentExerciseIds.has(override.templateExerciseId))
        .sort(
          (a, b) =>
            a.cycleIndex - b.cycleIndex ||
            a.templateExerciseId.localeCompare(b.templateExerciseId) ||
            a.id.localeCompare(b.id),
        )
      const customExercises = await collectPortableCustomExercises(
        [
          ...(normalizedProgram.focusExerciseIds ?? []),
          ...templateExercises.map((exercise) => exercise.exerciseId),
          ...programCycleOverrides.map((override) => override.exerciseId),
        ],
        `Program ${programId}`,
      )
      return { program: normalizedProgram, workoutTemplates, templateExercises, programCycleOverrides, customExercises }
    },
  )
  const exported: HypertrophyOSProgramExport = {
    app: BACKUP_APP,
    kind: PROGRAM_EXPORT_KIND,
    version: PROGRAM_EXPORT_VERSION,
    exportedAt: Date.now(),
    data,
  }
  return `${JSON.stringify(exported, null, 2)}\n`
}

export async function importProgramJson(text: string): Promise<string> {
  const exported = parseProgramExportJson(text)
  const { program, workoutTemplates, templateExercises, programCycleOverrides, customExercises } =
    buildImportedProgramRecords(exported)
  await db.transaction(
    'rw',
    db.programs,
    db.workoutTemplates,
    db.templateExercises,
    db.programCycleOverrides,
    db.customExercises,
    async () => {
      assertPersistedCustomExerciseBatchNamesAvailable(customExercises, await db.customExercises.toArray())
      // Portable import is additive. `add`/`bulkAdd` turn even an extraordinarily unlikely local id
      // collision into a transactional rejection instead of overwriting user-owned source rows.
      await db.programs.add(program)
      if (workoutTemplates.length > 0) await db.workoutTemplates.bulkAdd(workoutTemplates)
      if (templateExercises.length > 0) await db.templateExercises.bulkAdd(templateExercises)
      if (programCycleOverrides.length > 0) await db.programCycleOverrides.bulkAdd(programCycleOverrides)
      if (customExercises.length > 0) await db.customExercises.bulkAdd(customExercises)
    },
  )
  for (const exercise of customExercises) upsertCustomExercise(exercise)
  return program.id
}

/** Read the complete current program source block before building an independent copy. */
async function readProgramDuplicationSource(programId: string): Promise<{
  source: Program
  sourceTemplates: WorkoutTemplate[]
  sourceExercises: TemplateExercise[]
  sourceOverrides: ProgramCycleOverride[]
}> {
  return db.transaction(
    'r',
    db.programs,
    db.workoutTemplates,
    db.templateExercises,
    db.programCycleOverrides,
    async () => {
      const source = await db.programs.get(programId)
      if (!source) throw new Error('Program not found.')
      const sourceTemplates = await listCurrentProgramTemplates(source)
      const templateIds = new Set(sourceTemplates.map((template) => template.id))
      const sourceExercises = (await db.templateExercises.toArray()).filter((exercise) =>
        templateIds.has(exercise.templateId),
      )
      const sourceExerciseIds = new Set(sourceExercises.map((exercise) => exercise.id))
      const sourceOverrides = (await db.programCycleOverrides.where('programId').equals(programId).toArray())
        .filter((override) => sourceExerciseIds.has(override.templateExerciseId))
      return { source, sourceTemplates, sourceExercises, sourceOverrides }
    },
  )
}

export async function duplicateProgram(programId: string): Promise<string> {
  const { source, sourceTemplates, sourceExercises, sourceOverrides } =
    await readProgramDuplicationSource(programId)
  const built = buildDuplicatedProgramRecords(
    source,
    sourceTemplates,
    sourceExercises,
    undefined,
    sourceOverrides,
  )
  await db.transaction(
    'rw',
    db.programs,
    db.workoutTemplates,
    db.templateExercises,
    db.programCycleOverrides,
    async () => {
    await db.programs.add(built.program)
    if (built.workoutTemplates.length > 0) await db.workoutTemplates.bulkAdd(built.workoutTemplates)
    if (built.templateExercises.length > 0) await db.templateExercises.bulkAdd(built.templateExercises)
    if (built.programCycleOverrides.length > 0) {
      await db.programCycleOverrides.bulkAdd(built.programCycleOverrides)
    }
    },
  )
  return built.program.id
}

// ---- Structured programs ---------------------------------------------------

export interface ProgramInput {
  name: string
  notes?: string | null
  status?: ProgramStatus
  source?: ProgramSource
  cycleCount: number
  currentCycleIndex?: number
  currentTemplateIndex?: number
  workoutsPerWeek: number
  scheduleDays: number[]
  sessionDurationMin: number
  trainingSplit: TrainingSplit
  goal: Goal
  focusMuscleTargets?: PlanMuscleFocus[] | null
  deprioritizedMuscleGroupIds?: number[] | null
  focusExerciseIds?: string[] | null
  gymProfileId?: string | null
  deloadMode?: ProgramDeloadMode
}

export interface GeneratedProgramInput {
  name: string
  cycleCount: number
  deloadMode?: ProgramDeloadMode
  workoutsPerWeek?: number
  scheduleDays?: number[] | null
  sessionDurationMin?: number
  trainingSplit?: TrainingSplit
  goal?: Goal
  gymProfileId?: string | null
  focusMuscleTargets?: PlanMuscleFocus[] | null
  deprioritizedMuscleGroupIds?: number[] | null
  focusExerciseIds?: string[] | null
}

export interface ProgramFromTemplatesInput extends ProgramInput {
  templateIds: string[]
}

export interface ProgramSummary {
  program: Program
  dayCount: number
}

export interface ProgramDaySummary {
  template: WorkoutTemplate
  exerciseCount: number
}

type ProgramGenerationPlanInput = Pick<
  GeneratedProgramInput,
  | 'workoutsPerWeek'
  | 'scheduleDays'
  | 'sessionDurationMin'
  | 'trainingSplit'
  | 'goal'
  | 'gymProfileId'
  | 'focusMuscleTargets'
  | 'deprioritizedMuscleGroupIds'
  | 'focusExerciseIds'
>

/** Build the copied plan used for one generated program; never mutates the saved My Plan. */
export function buildProgramGenerationPlan(
  sourcePlan: PlanConfig,
  input: ProgramGenerationPlanInput,
): PlanConfig {
  const trainingSplit = input.trainingSplit ?? sourcePlan.trainingSplit
  if (!SPLIT_VALUES.includes(trainingSplit)) throw new Error('Invalid program training split.')
  const goal = input.goal ?? sourcePlan.goal
  if (!GOAL_VALUES.includes(goal)) throw new Error('Invalid program goal.')
  const focusExerciseIds =
    input.focusExerciseIds === undefined
      ? normalizeProgramFocusExerciseIds(sourcePlan.focusExerciseIds)
      : normalizeProgramFocusExerciseIds(input.focusExerciseIds)
  const configuredPlan: PlanConfig = {
    ...sourcePlan,
    workoutsPerWeek: clamp(Math.round(input.workoutsPerWeek ?? sourcePlan.workoutsPerWeek), 1, 14),
    scheduleDays:
      input.scheduleDays == null
        ? [...sourcePlan.scheduleDays]
        : uniqueWholeNumbers(input.scheduleDays, 0, 6, 7, sourcePlan.scheduleDays),
    sessionDurationMin: clamp(
      Math.round(input.sessionDurationMin ?? sourcePlan.sessionDurationMin),
      10,
      180,
    ),
    trainingSplit,
    goal,
    activeGymProfileId:
      input.gymProfileId === undefined ? sourcePlan.activeGymProfileId : input.gymProfileId,
    focusExercisesEnabled:
      input.focusExerciseIds === undefined ? sourcePlan.focusExercisesEnabled : focusExerciseIds.length > 0,
    focusExerciseIds,
  }
  const emphasis = normalizeProgramEmphasis({
    focusMuscleTargets: input.focusMuscleTargets ?? configuredPlan.focusMuscleTargets,
    deprioritizedMuscleGroupIds:
      input.deprioritizedMuscleGroupIds ?? configuredPlan.deprioritizedMuscleGroupIds,
  })
  return applyProgramEmphasisToPlan(configuredPlan, emphasis)
}

type GymProfilePlanPatch = Pick<
  PlanConfig,
  | 'activeGymProfileId'
  | 'bodyweightOnly'
  | 'equipment'
  | 'loadingIncrementKg'
  | 'availableWeightsKg'
  | 'dumbbellWeightsKg'
  | 'kettlebellWeightsKg'
  | 'cableWeightsKg'
  | 'machineWeightsKg'
  | 'bandResistanceKg'
  | 'machineStationProfiles'
  | 'barWeightKg'
  | 'availablePlatesKg'
>

function gymProfilePlanPatch(
  profile: GymProfile,
  equipmentRows: readonly GymEquipment[],
): GymProfilePlanPatch {
  const bodyweightOnly = profile.bodyweightOnly === true
  return {
    activeGymProfileId: profile.id,
    bodyweightOnly,
    equipment: bodyweightOnly
      ? []
      : sanitizeEquipmentList(equipmentRows.map((row) => row.equipment)),
    loadingIncrementKg: sanitizeLoadingIncrement(profile.loadingIncrementKg),
    availableWeightsKg: sanitizeWeightList(profile.availableWeightsKg),
    dumbbellWeightsKg: sanitizeWeightList(profile.dumbbellWeightsKg),
    kettlebellWeightsKg: sanitizeWeightList(profile.kettlebellWeightsKg),
    cableWeightsKg: sanitizeWeightList(profile.cableWeightsKg),
    machineWeightsKg: sanitizeWeightList(profile.machineWeightsKg),
    bandResistanceKg: sanitizeWeightList(profile.bandResistanceKg),
    machineStationProfiles: normalizeMachineStationProfiles(profile.machineStationProfiles),
    barWeightKg: sanitizeBarWeight(profile.barWeightKg),
    availablePlatesKg: sanitizePlateList(profile.availablePlatesKg),
  }
}

async function resolveProgramGenerationPlan(
  sourcePlan: PlanConfig,
  input: ProgramGenerationPlanInput,
): Promise<PlanConfig> {
  const generationPlan = buildProgramGenerationPlan(sourcePlan, input)
  // Undefined inherits the already-applied live plan snapshot; null deliberately keeps those live
  // inline equipment fields without naming a profile. A stored/selected id must resolve to its own
  // source rows so changing My Plan cannot silently change the program's gym intent.
  if (input.gymProfileId == null) return generationPlan

  const { profile, equipmentRows } = await db.transaction(
    'r',
    db.gymProfiles,
    db.gymEquipment,
    async () => {
      const profile = await db.gymProfiles.get(input.gymProfileId as string)
      if (!profile) throw new Error(`Gym profile ${input.gymProfileId} was not found.`)
      const equipmentRows = await db.gymEquipment
        .where('gymProfileId')
        .equals(profile.id)
        .sortBy('equipment')
      return { profile, equipmentRows }
    },
  )
  return { ...generationPlan, ...gymProfilePlanPatch(profile, equipmentRows) }
}

export function normalizeProgramFocusExerciseIds(values: string[] | null | undefined): string[] {
  return uniqueStringIds(values ?? null, MAX_FOCUS_EXERCISES, [])
}

function withNormalizedProgramEmphasis(program: Program): Program {
  return {
    ...program,
    revision: programRevisionOf(program),
    focusExerciseIds: normalizeProgramFocusExerciseIds(program.focusExerciseIds),
    ...normalizeProgramEmphasis({
      focusMuscleTargets: program.focusMuscleTargets,
      deprioritizedMuscleGroupIds: program.deprioritizedMuscleGroupIds,
    }),
  }
}

function orderedProgramTemplates(sourceTemplates: WorkoutTemplate[]): WorkoutTemplate[] {
  return [...sourceTemplates].sort(
    (a, b) =>
      (a.programOrderIndex ?? 0) - (b.programOrderIndex ?? 0) ||
      a.id.localeCompare(b.id),
  )
}

/** Read only the current source-plan block; older revisions remain historical provenance. */
async function listCurrentProgramTemplates(program: Program): Promise<WorkoutTemplate[]> {
  const templates = await db.workoutTemplates.where('programId').equals(program.id).toArray()
  return orderedProgramTemplates(templates.filter((template) => isCurrentProgramTemplate(program, template)))
}

async function listCurrentProgramTemplateExercises(program: Program): Promise<TemplateExercise[]> {
  const templateIds = new Set((await listCurrentProgramTemplates(program)).map((template) => template.id))
  return (await db.templateExercises.toArray()).filter((exercise) => templateIds.has(exercise.templateId))
}

async function listCurrentProgramCycleOverrides(program: Program): Promise<ProgramCycleOverride[]> {
  const currentExerciseIds = new Set(
    (await listCurrentProgramTemplateExercises(program)).map((exercise) => exercise.id),
  )
  return (await db.programCycleOverrides.where('programId').equals(program.id).toArray()).filter(
    (override) => currentExerciseIds.has(override.templateExerciseId),
  )
}

function compactProgramTemplateOrder(sourceTemplates: WorkoutTemplate[]): WorkoutTemplate[] {
  return sourceTemplates.map((template, index) => ({ ...template, programOrderIndex: index }))
}

export function moveProgramDayInList(
  sourceTemplates: WorkoutTemplate[],
  templateId: string,
  direction: -1 | 1,
): WorkoutTemplate[] {
  const ordered = orderedProgramTemplates(sourceTemplates)
  const index = ordered.findIndex((template) => template.id === templateId)
  if (index < 0) throw new Error('Program day not found.')
  const nextIndex = index + direction
  if (nextIndex < 0 || nextIndex >= ordered.length) return compactProgramTemplateOrder(ordered)
  const next = [...ordered]
  const moving = next[index]
  next[index] = next[nextIndex]
  next[nextIndex] = moving
  return compactProgramTemplateOrder(next)
}

export function buildDuplicatedProgramDayRecords(
  sourceTemplates: WorkoutTemplate[],
  sourceExercises: TemplateExercise[],
  templateId: string,
  { now = Date.now(), makeId = newId }: BuilderOptions = {},
): { duplicatedTemplateId: string; workoutTemplates: WorkoutTemplate[]; templateExercises: TemplateExercise[] } {
  const ordered = orderedProgramTemplates(sourceTemplates)
  const index = ordered.findIndex((template) => template.id === templateId)
  if (index < 0) throw new Error('Program day not found.')
  const source = ordered[index]
  if (source.programId == null) throw new Error('Program day is not attached to a program.')
  const duplicatedTemplateId = makeId('wt')
  const duplicate: WorkoutTemplate = {
    ...source,
    id: duplicatedTemplateId,
    name: `${source.name.trim() || 'Day'} Copy`,
    source: 'manual',
    sourceWorkoutId: null,
    programOrderIndex: index + 1,
    programRevision: templateProgramRevision(source),
    isRestDay: source.isRestDay === true,
    createdAt: now,
    updatedAt: now,
  }
  const workoutTemplates = compactProgramTemplateOrder([
    ...ordered.slice(0, index + 1),
    duplicate,
    ...ordered.slice(index + 1),
  ]).map((template) => ({ ...template, updatedAt: now }))
  const templateExercises = orderedTemplateExercises(
    sourceExercises.filter((exercise) => exercise.templateId === templateId),
  ).map((exercise, orderIndex) => ({
    ...exercise,
    id: makeId('te'),
    templateId: duplicatedTemplateId,
    orderIndex,
  }))
  return { duplicatedTemplateId, workoutTemplates, templateExercises }
}

export function buildProgramDayRecordsFromTemplate(
  source: WorkoutTemplate,
  sourceExercises: TemplateExercise[],
  programId: string,
  programOrderIndex: number,
  { now = Date.now(), makeId = newId, programRevision = DEFAULT_PROGRAM_REVISION }: BuilderOptions = {},
): { workoutTemplate: WorkoutTemplate; templateExercises: TemplateExercise[] } {
  if (source.programId != null) {
    throw new Error('Only standalone saved workouts can be added to a program.')
  }
  const ordered = orderedTemplateExercises(sourceExercises)
  if (ordered.length === 0) throw new Error('A program day needs at least one exercise.')
  if (ordered.some((exercise) => exercise.templateId !== source.id)) {
    throw new Error('Program day exercise points to a different saved workout.')
  }
  const templateId = makeId('wt')
  const workoutTemplate: WorkoutTemplate = {
    ...source,
    id: templateId,
    name: source.name.trim() || 'Day',
    source: 'manual',
    sourceWorkoutId: null,
    programId,
    programOrderIndex: Math.max(0, Math.round(programOrderIndex)),
    programRevision: normalizeProgramRevision(programRevision),
    isRestDay: false,
    createdAt: now,
    updatedAt: now,
  }
  const templateExercises = ordered.map((exercise, orderIndex) => ({
    ...exercise,
    id: makeId('te'),
    templateId,
    orderIndex,
  }))
  return { workoutTemplate, templateExercises }
}

/** Build an empty manual program day for the in-progress authoring flow (pure — no DB). */
export function buildEmptyProgramDayRecord(
  programId: string,
  name: string,
  programOrderIndex: number,
  { now = Date.now(), makeId = newId, programRevision = DEFAULT_PROGRAM_REVISION }: BuilderOptions = {},
): WorkoutTemplate {
  const cleanProgramId = programId.trim()
  if (!cleanProgramId) throw new Error('Program id is required.')
  const safeOrderIndex = Number.isFinite(programOrderIndex)
    ? Math.max(0, Math.round(programOrderIndex))
    : 0
  return {
    id: makeId('wt'),
    name: name.trim() || `Day ${safeOrderIndex + 1}`,
    notes: null,
    source: 'manual',
    sourceWorkoutId: null,
    programId: cleanProgramId,
    programOrderIndex: safeOrderIndex,
    programRevision: normalizeProgramRevision(programRevision),
    isRestDay: false,
    createdAt: now,
    updatedAt: now,
  }
}

/** Build an explicit rest slot for the in-progress program authoring flow (pure — no slots). */
export function buildRestProgramDayRecord(
  programId: string,
  name: string,
  programOrderIndex: number,
  { now = Date.now(), makeId = newId, programRevision = DEFAULT_PROGRAM_REVISION }: BuilderOptions = {},
): WorkoutTemplate {
  const cleanProgramId = programId.trim()
  if (!cleanProgramId) throw new Error('Program id is required.')
  const safeOrderIndex = Number.isFinite(programOrderIndex)
    ? Math.max(0, Math.round(programOrderIndex))
    : 0
  return {
    id: makeId('wt'),
    name: name.trim() || 'Rest day',
    notes: null,
    source: 'manual',
    sourceWorkoutId: null,
    programId: cleanProgramId,
    programOrderIndex: safeOrderIndex,
    programRevision: normalizeProgramRevision(programRevision),
    isRestDay: true,
    createdAt: now,
    updatedAt: now,
  }
}

/** Build a standard manual program slot for the in-progress authoring flow (pure — no DB). */
export function buildProgramTemplateExerciseRecord(
  templateId: string,
  exerciseId: string,
  orderIndex: number,
  restSeconds: number,
  options: Pick<BuilderOptions, 'makeId'> = {},
): TemplateExercise {
  const makeId = options.makeId ?? newId
  const cleanTemplateId = templateId.trim()
  if (!cleanTemplateId) throw new Error('Template id is required.')
  const cleanExerciseId = exerciseId.trim()
  if (!cleanExerciseId) throw new Error('Exercise id is required.')
  const safeOrderIndex = Number.isFinite(orderIndex) ? Math.max(0, Math.round(orderIndex)) : 0
  return {
    id: makeId('te'),
    templateId: cleanTemplateId,
    exerciseId: cleanExerciseId,
    orderIndex: safeOrderIndex,
    isFocus: false,
    supersetGroup: null,
    targetSets: 3,
    targetReps: 10,
    targetWeightKg: null,
    setType: null,
    minReps: null,
    maxReps: null,
    progressionMode: null,
    tempoNotes: null,
    targetRir: null,
    targetDurationS: null,
    roundDurationsS: null,
    roundRestSeconds: null,
    warmupSets: null,
    restSeconds: sanitizeWholeNonNegative(restSeconds) ?? DEFAULT_SETTINGS.defaultRestSeconds,
  }
}

export function removeProgramDayFromList(
  sourceTemplates: WorkoutTemplate[],
  templateId: string,
): WorkoutTemplate[] {
  const ordered = orderedProgramTemplates(sourceTemplates)
  if (ordered.length <= 1) throw new Error('A program needs at least one day.')
  if (!ordered.some((template) => template.id === templateId)) throw new Error('Program day not found.')
  return compactProgramTemplateOrder(ordered.filter((template) => template.id !== templateId))
}

/** Copy the surviving current days into a fresh revision without changing retained source rows. */
export function buildProgramDayRevisionRecords(
  source: Program,
  survivingTemplates: WorkoutTemplate[],
  sourceExercises: TemplateExercise[],
  sourceOverrides: ProgramCycleOverride[],
  { now = Date.now(), makeId = newId }: BuilderOptions = {},
): {
  program: Program
  workoutTemplates: WorkoutTemplate[]
  templateExercises: TemplateExercise[]
  programCycleOverrides: ProgramCycleOverride[]
} {
  const program = { ...structuredClone(source), revision: programRevisionOf(source) + 1, updatedAt: now }
  const templateIdBySource = new Map<string, string>()
  const workoutTemplates = orderedProgramTemplates(survivingTemplates).map((template, index) => {
    const id = makeId('wt')
    templateIdBySource.set(template.id, id)
    return {
      ...structuredClone(template),
      id,
      programOrderIndex: index,
      programRevision: program.revision,
      createdAt: now,
      updatedAt: now,
    }
  })
  const exerciseIdBySource = new Map<string, string>()
  const templateExercises = sourceExercises
    .filter((exercise) => templateIdBySource.has(exercise.templateId))
    .map((exercise) => {
      const id = makeId('te')
      exerciseIdBySource.set(exercise.id, id)
      return {
        ...structuredClone(exercise),
        id,
        templateId: templateIdBySource.get(exercise.templateId)!,
      }
    })
  const programCycleOverrides = sourceOverrides
    .filter((override) => exerciseIdBySource.has(override.templateExerciseId))
    .map((override) => ({
      ...structuredClone(override),
      id: makeId('pco'),
      templateExerciseId: exerciseIdBySource.get(override.templateExerciseId)!,
      createdAt: now,
      updatedAt: now,
    }))
  return { program, workoutTemplates, templateExercises, programCycleOverrides }
}

export function advanceProgramPointer(
  program: Program,
  dayCount: number,
): Pick<Program, 'currentCycleIndex' | 'currentTemplateIndex' | 'status'> {
  const safeDayCount = Math.floor(dayCount)
  if (safeDayCount < 1) throw new Error('Program has no workout days.')

  const cycleCount = clamp(Math.round(program.cycleCount), 1, 52)
  const currentCycleIndex = clamp(Math.round(program.currentCycleIndex), 0, cycleCount - 1)
  const currentTemplateIndex = clamp(Math.round(program.currentTemplateIndex), 0, safeDayCount - 1)
  const nextTemplateIndex = currentTemplateIndex + 1

  if (nextTemplateIndex < safeDayCount) {
    return {
      currentCycleIndex,
      currentTemplateIndex: nextTemplateIndex,
      status: program.status,
    }
  }
  if (currentCycleIndex + 1 < cycleCount) {
    return {
      currentCycleIndex: currentCycleIndex + 1,
      currentTemplateIndex: 0,
      status: program.status,
    }
  }
  return {
    currentCycleIndex,
    currentTemplateIndex,
    status: 'completed',
  }
}

export function buildProgramRecord(
  input: ProgramInput,
  { now = Date.now(), makeId = newId }: BuilderOptions = {},
): Program {
  const cycleCount = clamp(Math.round(input.cycleCount), 1, 52)
  const emphasis = normalizeProgramEmphasis({
    focusMuscleTargets: input.focusMuscleTargets,
    deprioritizedMuscleGroupIds: input.deprioritizedMuscleGroupIds,
  })
  return {
    id: makeId('prog'),
    name: input.name.trim() || 'Program',
    notes: sanitizeNote(input.notes),
    status: input.status ?? 'library',
    source: input.source ?? 'manual',
    revision: DEFAULT_PROGRAM_REVISION,
    cycleCount,
    currentCycleIndex: clamp(Math.round(input.currentCycleIndex ?? 0), 0, cycleCount - 1),
    currentTemplateIndex: Math.max(0, Math.round(input.currentTemplateIndex ?? 0)),
    workoutsPerWeek: clamp(Math.round(input.workoutsPerWeek), 1, 14),
    scheduleDays: uniqueWholeNumbers(input.scheduleDays, 0, 6, 7, DEFAULT_PLAN.scheduleDays),
    sessionDurationMin: clamp(Math.round(input.sessionDurationMin), 10, 180),
    trainingSplit: input.trainingSplit,
    goal: input.goal,
    focusMuscleTargets: emphasis.focusMuscleTargets,
    deprioritizedMuscleGroupIds: emphasis.deprioritizedMuscleGroupIds,
    focusExerciseIds: normalizeProgramFocusExerciseIds(input.focusExerciseIds),
    gymProfileId: sanitizeNote(input.gymProfileId),
    deloadMode: input.deloadMode ?? 'none',
    createdAt: now,
    updatedAt: now,
  }
}

export interface ProgramSettingsPatch {
  cycleCount?: number
  workoutsPerWeek?: number
  scheduleDays?: number[] | null
  sessionDurationMin?: number
  trainingSplit?: TrainingSplit
  goal?: Goal
  focusMuscleTargets?: PlanMuscleFocus[] | null
  deprioritizedMuscleGroupIds?: number[] | null
  focusExerciseIds?: string[] | null
}

/** Normalize editable program cadence and goal fields without changing its templates or history. */
export function applyProgramSettingsPatch(
  source: Program,
  patch: ProgramSettingsPatch,
): Program {
  const cycleCount = clamp(
    Math.round(patch.cycleCount ?? source.cycleCount),
    1,
    52,
  )
  const workoutsPerWeek = clamp(
    Math.round(patch.workoutsPerWeek ?? source.workoutsPerWeek),
    1,
    14,
  )
  const sessionDurationMin = clamp(
    Math.round(patch.sessionDurationMin ?? source.sessionDurationMin),
    10,
    180,
  )
  const fallbackScheduleDays =
    source.scheduleDays.length > 0 ? source.scheduleDays : DEFAULT_PLAN.scheduleDays
  const scheduleDays =
    'scheduleDays' in patch
      ? uniqueWholeNumbers(patch.scheduleDays ?? null, 0, 6, 7, fallbackScheduleDays)
      : [...fallbackScheduleDays]
  const trainingSplit = patch.trainingSplit ?? source.trainingSplit
  if (!SPLIT_VALUES.includes(trainingSplit)) throw new Error('Invalid program training split.')
  const goal = patch.goal ?? source.goal
  if (!GOAL_VALUES.includes(goal)) throw new Error('Invalid program goal.')
  const emphasis = normalizeProgramEmphasis({
    focusMuscleTargets:
      'focusMuscleTargets' in patch ? patch.focusMuscleTargets : source.focusMuscleTargets,
    deprioritizedMuscleGroupIds:
      'deprioritizedMuscleGroupIds' in patch
        ? patch.deprioritizedMuscleGroupIds
        : source.deprioritizedMuscleGroupIds,
  })
  return {
    ...source,
    cycleCount,
    currentCycleIndex: clamp(Math.round(source.currentCycleIndex), 0, cycleCount - 1),
    workoutsPerWeek,
    scheduleDays,
    sessionDurationMin,
    trainingSplit,
    goal,
    focusExerciseIds:
      'focusExerciseIds' in patch
        ? normalizeProgramFocusExerciseIds(patch.focusExerciseIds)
        : normalizeProgramFocusExerciseIds(source.focusExerciseIds),
    ...emphasis,
  }
}

export function assertProgramCanBeActivated(program: Pick<Program, 'status'>): void {
  if (program.status === 'archived') throw new Error('Restore the program before activating it.')
  if (program.status === 'completed') {
    throw new Error('Duplicate the completed program before activating it again.')
  }
}


/** Create an empty manual library program for the build-from-scratch authoring flow. */
export async function createProgramFromScratch(input: ProgramInput): Promise<string> {
  const program = buildProgramRecord({
    ...input,
    status: 'library',
    source: 'manual',
    currentCycleIndex: 0,
    currentTemplateIndex: 0,
  })
  await db.programs.add(program)
  return program.id
}

/** Generate and persist a weekly program block from the current plan snapshot. */
export async function createGeneratedProgram(input: GeneratedProgramInput): Promise<string> {
  const generatorInput = await getCurrentGeneratorInput((sourcePlan) =>
    resolveProgramGenerationPlan(sourcePlan, input),
  )
  const generationPlan = generatorInput.plan
  const generatedWorkouts = splitDaysForTrainingSplit(generationPlan.trainingSplit, generationPlan.workoutsPerWeek)
    .map((day) => generateWorkout({ ...generatorInput, plan: generationPlan, day }))
  const { program, workoutTemplates, templateExercises } = buildGeneratedProgramRecords(
    {
      name: input.name,
      notes: 'Generated from the current plan, recovery, and training history.',
      status: 'library',
      source: 'generated',
      cycleCount: input.cycleCount,
      currentCycleIndex: 0,
      currentTemplateIndex: 0,
      workoutsPerWeek: generationPlan.workoutsPerWeek,
      scheduleDays: generationPlan.scheduleDays,
      sessionDurationMin: generationPlan.sessionDurationMin,
      trainingSplit: generationPlan.trainingSplit,
      goal: generationPlan.goal,
      focusMuscleTargets: generationPlan.focusMuscleTargets,
      deprioritizedMuscleGroupIds: generationPlan.deprioritizedMuscleGroupIds,
      focusExerciseIds: generationPlan.focusExerciseIds,
      gymProfileId: generationPlan.activeGymProfileId,
      deloadMode: input.deloadMode ?? 'none',
    },
    generatedWorkouts,
  )
  await db.transaction('rw', db.programs, db.workoutTemplates, db.templateExercises, async () => {
    await db.programs.add(program)
    await db.workoutTemplates.bulkAdd(workoutTemplates)
    await db.templateExercises.bulkAdd(templateExercises)
  })
  return program.id
}

/** Caller supplies a transaction over all five regeneration source tables. */
async function readProgramRegenerationSource(programId: string) {
  const program = await db.programs.get(programId)
  if (!program) throw new Error('Program not found.')
  const templates = await listCurrentProgramTemplates(program)
  const templateIds = new Set(templates.map((template) => template.id))
  const slots = (await db.templateExercises.toArray())
    .filter((slot) => templateIds.has(slot.templateId))
    .sort((a, b) => a.id.localeCompare(b.id))
  const slotIds = new Set(slots.map((slot) => slot.id))
  const overrides = (await db.programCycleOverrides.where('programId').equals(programId).toArray())
    .filter((override) => slotIds.has(override.templateExerciseId))
    .sort((a, b) => a.id.localeCompare(b.id))
  const hasWorkouts = (await db.workouts.toArray()).some((workout) => workout.programId === programId)
  // Source records contain JSON data. Sort object keys recursively so an equivalent restore/save
  // cannot cause a false conflict; keep array order (schedule, warm-ups, etc.) meaningful.
  const signature = JSON.stringify({ program, templates, slots, overrides, hasWorkouts }, (_key, value) =>
    value && typeof value === 'object' && !Array.isArray(value)
      ? Object.fromEntries(Object.keys(value).sort().map((key) => [key, value[key]]))
      : value,
  )
  return { program, templates, requiresNewRevision: hasWorkouts || overrides.length > 0, signature }
}

/** Regenerate a generated program from its stored intent without rewriting any workout history. */
export async function regenerateGeneratedProgram(programId: string): Promise<void> {
  const cleanProgramId = programId.trim()
  if (!cleanProgramId) throw new Error('Program id is required.')

  const initial = await db.transaction(
    'r', db.programs, db.workouts, db.workoutTemplates, db.templateExercises, db.programCycleOverrides,
    () => readProgramRegenerationSource(cleanProgramId),
  )
  const initialProgram = initial.program
  assertProgramCanBeRegenerated(initialProgram)
  const nextRevision = programRevisionOf(initialProgram) + (initial.requiresNewRevision ? 1 : 0)

  // Program intent is a snapshot. Optional fields on legacy rows mean "no stored intent", not
  // "inherit the current My Plan" during an explicit regeneration. Normalize once here so the
  // shared generation-plan builder can keep its creation-time fallback semantics unchanged.
  const storedEmphasis = normalizeProgramEmphasis({
    focusMuscleTargets: initialProgram.focusMuscleTargets,
    deprioritizedMuscleGroupIds: initialProgram.deprioritizedMuscleGroupIds,
  })
  const storedGenerationIntent: ProgramGenerationPlanInput = {
    workoutsPerWeek: initialProgram.workoutsPerWeek,
    scheduleDays: initialProgram.scheduleDays,
    sessionDurationMin: initialProgram.sessionDurationMin,
    trainingSplit: initialProgram.trainingSplit,
    goal: initialProgram.goal,
    gymProfileId: initialProgram.gymProfileId,
    focusMuscleTargets: storedEmphasis.focusMuscleTargets,
    deprioritizedMuscleGroupIds: storedEmphasis.deprioritizedMuscleGroupIds,
    focusExerciseIds: normalizeProgramFocusExerciseIds(initialProgram.focusExerciseIds),
  }
  const generatorInput = await getCurrentGeneratorInput((sourcePlan) =>
    resolveProgramGenerationPlan(sourcePlan, storedGenerationIntent),
  )
  const generationPlan = generatorInput.plan
  const generatedWorkouts = splitDaysForTrainingSplit(
    generationPlan.trainingSplit,
    generationPlan.workoutsPerWeek,
  ).map((day) => generateWorkout({ ...generatorInput, plan: generationPlan, day }))
  const built = buildRegeneratedProgramRecords(initialProgram, generatedWorkouts, {
    now: Date.now(),
    programRevision: nextRevision,
  })

  await db.transaction(
    'rw',
    db.programs,
    db.workouts,
    db.workoutTemplates,
    db.templateExercises,
    db.programCycleOverrides,
    async () => {
      const current = await readProgramRegenerationSource(cleanProgramId)
      if (current.signature !== initial.signature) {
        throw new Error('Program changed while it was being regenerated. Reload and try again.')
      }
      assertProgramCanBeRegenerated(current.program)

      if (!current.requiresNewRevision) {
        for (const template of current.templates) {
          await db.templateExercises.where({ templateId: template.id }).delete()
        }
        if (current.templates.length > 0) {
          await db.workoutTemplates.bulkDelete(current.templates.map((template) => template.id))
        }
      }
      await db.workoutTemplates.bulkAdd(built.workoutTemplates)
      await db.templateExercises.bulkAdd(built.templateExercises)
      await db.programs.put(built.program)
    },
  )
}

/** Materialize a bundled starter program as an ordinary editable local program. */
export async function createStarterProgram(
  slug: string,
  deloadMode: ProgramDeloadMode = 'none',
  emphasis: Pick<
    ProgramInput,
    'focusMuscleTargets' | 'deprioritizedMuscleGroupIds' | 'focusExerciseIds'
  > = {},
): Promise<string> {
  const definition = resolveStarterProgram(slug)
  if (!definition) throw new Error('Starter program is unavailable.')
  const plan = await getPlanConfig()
  const { program, workoutTemplates, templateExercises } = buildStarterProgramRecords(
    definition,
    {
      gymProfileId: plan.activeGymProfileId,
      deloadMode,
      focusMuscleTargets: emphasis.focusMuscleTargets ?? plan.focusMuscleTargets,
      deprioritizedMuscleGroupIds:
        emphasis.deprioritizedMuscleGroupIds ?? plan.deprioritizedMuscleGroupIds,
      focusExerciseIds:
        emphasis.focusExerciseIds ?? (plan.focusExercisesEnabled ? plan.focusExerciseIds : []),
    },
  )
  await db.transaction('rw', db.programs, db.workoutTemplates, db.templateExercises, async () => {
    await db.programs.add(program)
    await db.workoutTemplates.bulkAdd(workoutTemplates)
    await db.templateExercises.bulkAdd(templateExercises)
  })
  return program.id
}

/** Read selected standalone template parents and slots as one source snapshot. */
async function readProgramTemplateSources(templateIds: readonly string[]): Promise<{
  sourceTemplates: WorkoutTemplate[]
  sourceExercises: TemplateExercise[]
}> {
  return db.transaction('r', db.workoutTemplates, db.templateExercises, async () => {
    const sourceRows = await db.workoutTemplates.bulkGet([...templateIds])
    const sourceTemplates = templateIds.map((templateId, index) => {
      const template = sourceRows[index]
      if (!template) throw new Error(`Saved workout ${templateId} was not found.`)
      return template
    })
    const templateIdSet = new Set(templateIds)
    const sourceExercises = (await db.templateExercises.toArray()).filter((exercise) =>
      templateIdSet.has(exercise.templateId),
    )
    return { sourceTemplates, sourceExercises }
  })
}

export async function createProgramFromTemplates(input: ProgramFromTemplatesInput): Promise<string> {
  const templateIds = [...new Set(input.templateIds.map((id) => id.trim()).filter(Boolean))]
  if (templateIds.length === 0) throw new Error('Choose at least one saved workout.')

  const { sourceTemplates, sourceExercises } = await readProgramTemplateSources(templateIds)
  const { program, workoutTemplates, templateExercises } = buildProgramRecordsFromTemplates(
    input,
    sourceTemplates,
    sourceExercises,
  )
  await db.transaction('rw', db.programs, db.workoutTemplates, db.templateExercises, async () => {
    await db.programs.add(program)
    await db.workoutTemplates.bulkAdd(workoutTemplates)
    await db.templateExercises.bulkAdd(templateExercises)
  })
  return program.id
}

export async function listProgramSummaries(): Promise<ProgramSummary[]> {
  const programs = await db.programs.orderBy('updatedAt').reverse().toArray()
  if (programs.length === 0) return []
  const templates = await db.workoutTemplates.toArray()
  const counts = new Map<string, number>()
  for (const template of templates) {
    const programId = template.programId
    if (programId == null) continue
    const program = programs.find((candidate) => candidate.id === programId)
    if (!program || !isCurrentProgramTemplate(program, template)) continue
    counts.set(programId, (counts.get(programId) ?? 0) + 1)
  }
  return programs.map((program) => ({
    program: withNormalizedProgramEmphasis(program),
    dayCount: counts.get(program.id) ?? 0,
  }))
}

export async function listProgramDaySummaries(programId: string): Promise<ProgramDaySummary[]> {
  const program = await db.programs.get(programId)
  if (!program) throw new Error('Program not found.')
  const templates = await listCurrentProgramTemplates(program)
  if (templates.length === 0) return []
  const templateIds = new Set(templates.map((template) => template.id))
  const counts = new Map<string, number>()
  for (const exercise of await db.templateExercises.toArray()) {
    if (templateIds.has(exercise.templateId)) {
      counts.set(exercise.templateId, (counts.get(exercise.templateId) ?? 0) + 1)
    }
  }
  return templates.map((template) => ({ template, exerciseCount: counts.get(template.id) ?? 0 }))
}

export async function renameProgram(programId: string, name: string): Promise<void> {
  await db.transaction('rw', db.programs, async () => {
    const program = await db.programs.get(programId)
    if (!program) throw new Error('Program not found.')
    await db.programs.put({
      ...program,
      name: name.trim() || 'Program',
      updatedAt: Date.now(),
    })
  })
}

export async function updateProgramSettings(
  programId: string,
  patch: ProgramSettingsPatch,
): Promise<void> {
  await db.transaction(
    'rw',
    db.programs,
    db.workoutTemplates,
    db.templateExercises,
    db.programCycleOverrides,
    async () => {
    const program = await db.programs.get(programId)
    if (!program) throw new Error('Program not found.')
    const now = Date.now()
    const updated = applyProgramSettingsPatch(program, patch)
    if (updated.cycleCount < program.cycleCount) {
      const currentTemplates = await listCurrentProgramTemplates(program)
      const currentTemplateIds = new Set(currentTemplates.map((template) => template.id))
      const currentExerciseIds = new Set(
        (await db.templateExercises.toArray())
          .filter((exercise) => currentTemplateIds.has(exercise.templateId))
          .map((exercise) => exercise.id),
      )
      const stale = await db.programCycleOverrides
        .where('programId')
        .equals(program.id)
        .filter(
          (override) =>
            currentExerciseIds.has(override.templateExerciseId) &&
            override.cycleIndex >= updated.cycleCount,
        )
        .toArray()
      if (stale.length > 0) {
        await db.programCycleOverrides.bulkDelete(stale.map((override) => override.id))
      }
    }
    await db.programs.put({ ...updated, updatedAt: now })
    },
  )
}

export async function setProgramDeloadMode(
  programId: string,
  deloadMode: ProgramDeloadMode,
): Promise<void> {
  if (!PROGRAM_DELOAD_VALUES.includes(deloadMode)) throw new Error('Invalid program deload mode.')
  await db.transaction('rw', db.programs, async () => {
    const program = await db.programs.get(programId)
    if (!program) throw new Error('Program not found.')
    await db.programs.put({ ...program, deloadMode, updatedAt: Date.now() })
  })
}

export async function setActiveProgram(programId: string): Promise<void> {
  await db.transaction('rw', db.programs, db.workoutTemplates, async () => {
    const target = await db.programs.get(programId)
    if (!target) throw new Error('Program not found.')
    assertProgramCanBeActivated(target)
    const dayCount = (await listCurrentProgramTemplates(target)).length
    if (dayCount < 1) throw new Error('Program has no workout days.')
    const now = Date.now()
    const activePrograms = await db.programs.where('status').equals('active').toArray()
    const demoted = activePrograms
      .filter((program) => program.id !== programId)
      .map((program) => ({ ...program, status: 'library' as ProgramStatus, updatedAt: now }))
    if (demoted.length > 0) await db.programs.bulkPut(demoted)
    await db.programs.put({ ...target, status: 'active', updatedAt: now })
  })
}

/** Restart a completed program from its first cycle/day without touching its history. */
export async function restartCompletedProgram(programId: string): Promise<void> {
  await db.transaction('rw', db.programs, db.workoutTemplates, async () => {
    const target = await db.programs.get(programId)
    if (!target) throw new Error('Program not found.')
    if (target.status !== 'completed') {
      throw new Error('Only completed programs can be restarted.')
    }
    const dayCount = (await listCurrentProgramTemplates(target)).length
    if (dayCount < 1) throw new Error('Program has no workout days.')

    const now = Date.now()
    const activePrograms = await db.programs.where('status').equals('active').toArray()
    const demoted = activePrograms.map((program) => ({
      ...program,
      status: 'library' as ProgramStatus,
      updatedAt: now,
    }))
    if (demoted.length > 0) await db.programs.bulkPut(demoted)
    await db.programs.put({
      ...target,
      status: 'active',
      currentCycleIndex: 0,
      currentTemplateIndex: 0,
      updatedAt: now,
    })
  })
}

export async function archiveProgram(programId: string): Promise<void> {
  await db.transaction('rw', db.programs, async () => {
    const program = await db.programs.get(programId)
    if (!program) throw new Error('Program not found.')
    await db.programs.put({ ...program, status: 'archived', updatedAt: Date.now() })
  })
}

export async function restoreProgram(programId: string): Promise<void> {
  await db.transaction('rw', db.programs, async () => {
    const program = await db.programs.get(programId)
    if (!program) throw new Error('Program not found.')
    if (program.status !== 'archived') throw new Error('Only archived programs can be restored.')
    await db.programs.put({ ...program, status: 'library', updatedAt: Date.now() })
  })
}

export async function renameProgramDay(
  programId: string,
  templateId: string,
  name: string,
): Promise<void> {
  await db.transaction('rw', db.programs, db.workoutTemplates, async () => {
    const program = await db.programs.get(programId)
    if (!program) throw new Error('Program not found.')
    const template = await db.workoutTemplates.get(templateId)
    if (!template || !isCurrentProgramTemplate(program, template)) {
      throw new Error('Program day not found.')
    }
    const now = Date.now()
    await db.workoutTemplates.put({
      ...template,
      name: name.trim() || 'Day',
      updatedAt: now,
    })
    await db.programs.put({ ...program, updatedAt: now })
  })
}

export async function moveProgramDay(
  programId: string,
  templateId: string,
  direction: -1 | 1,
): Promise<void> {
  await db.transaction('rw', db.programs, db.workoutTemplates, async () => {
    const program = await db.programs.get(programId)
    if (!program) throw new Error('Program not found.')
    const sourceTemplates = await listCurrentProgramTemplates(program)
    const currentTemplateId =
      sourceTemplates[clamp(Math.round(program.currentTemplateIndex), 0, sourceTemplates.length - 1)]
        ?.id ?? null
    const next = moveProgramDayInList(sourceTemplates, templateId, direction)
    const now = Date.now()
    const currentTemplateIndex =
      currentTemplateId == null
        ? program.currentTemplateIndex
        : Math.max(0, next.findIndex((template) => template.id === currentTemplateId))
    if (next.length > 0) {
      await db.workoutTemplates.bulkPut(next.map((template) => ({ ...template, updatedAt: now })))
    }
    await db.programs.put({ ...program, currentTemplateIndex, updatedAt: now })
  })
}

export async function duplicateProgramDay(programId: string, templateId: string): Promise<string> {
  let duplicatedTemplateId = ''
  await db.transaction(
    'rw',
    db.programs,
    db.workoutTemplates,
    db.templateExercises,
    db.programCycleOverrides,
    async () => {
    const program = await db.programs.get(programId)
    if (!program) throw new Error('Program not found.')
    const sourceTemplates = await listCurrentProgramTemplates(program)
    const currentTemplateId =
      sourceTemplates[clamp(Math.round(program.currentTemplateIndex), 0, sourceTemplates.length - 1)]
        ?.id ?? null
    const now = Date.now()
    const allTemplateExercises = await db.templateExercises.toArray()
    const sourceExercises = orderedTemplateExercises(
      allTemplateExercises.filter((exercise) => exercise.templateId === templateId),
    )
    const built = buildDuplicatedProgramDayRecords(
      sourceTemplates,
      allTemplateExercises,
      templateId,
      { now, programRevision: programRevisionOf(program) },
    )
    const sourceExerciseIds = new Set(sourceExercises.map((exercise) => exercise.id))
    const sourceOverrides = await db.programCycleOverrides
      .where('programId')
      .equals(program.id)
      .filter((override) => sourceExerciseIds.has(override.templateExerciseId))
      .toArray()
    const duplicatedOverrides = sourceOverrides.map((override) => {
      const sourceIndex = sourceExercises.findIndex(
        (exercise) => exercise.id === override.templateExerciseId,
      )
      const duplicatedExercise = built.templateExercises[sourceIndex]
      if (!duplicatedExercise) {
        throw new Error(`Program cycle override ${override.id} points to a missing duplicated slot.`)
      }
      return {
        ...override,
        id: newId('pco'),
        programId: program.id,
        templateExerciseId: duplicatedExercise.id,
        roundDurationsS: copyRoundSchedule(override.roundDurationsS),
        roundRestSeconds: copyRoundSchedule(override.roundRestSeconds),
        ...(Object.prototype.hasOwnProperty.call(override, 'warmupSets')
          ? {
            warmupSets: override.targetDurationS == null
              ? copyWarmupPrescriptions(override.warmupSets)
              : null,
          }
          : {}),
        createdAt: now,
        updatedAt: now,
      }
    })
    const currentTemplateIndex =
      currentTemplateId == null
        ? program.currentTemplateIndex
        : Math.max(0, built.workoutTemplates.findIndex((template) => template.id === currentTemplateId))
    const sourceTemplateIds = new Set(sourceTemplates.map((template) => template.id))
    const updatedTemplates = built.workoutTemplates.filter((template) => sourceTemplateIds.has(template.id))
    const duplicatedTemplates = built.workoutTemplates.filter((template) => !sourceTemplateIds.has(template.id))
    if (updatedTemplates.length > 0) await db.workoutTemplates.bulkPut(updatedTemplates)
    if (duplicatedTemplates.length > 0) await db.workoutTemplates.bulkAdd(duplicatedTemplates)
    if (built.templateExercises.length > 0) await db.templateExercises.bulkAdd(built.templateExercises)
    if (duplicatedOverrides.length > 0) await db.programCycleOverrides.bulkAdd(duplicatedOverrides)
    await db.programs.put({ ...program, currentTemplateIndex, updatedAt: now })
    duplicatedTemplateId = built.duplicatedTemplateId
    },
  )
  return duplicatedTemplateId
}

export async function addProgramDayFromTemplate(programId: string, templateId: string): Promise<string> {
  let addedTemplateId = ''
  await db.transaction('rw', db.programs, db.workoutTemplates, db.templateExercises, async () => {
    const program = await db.programs.get(programId)
    if (!program) throw new Error('Program not found.')
    const source = await db.workoutTemplates.get(templateId)
    if (!source) throw new Error('Saved workout not found.')
    const programTemplates = await listCurrentProgramTemplates(program)
    const programOrderIndex = programTemplates.length
    const now = Date.now()
    const built = buildProgramDayRecordsFromTemplate(
      source,
      await getTemplateExercises(templateId),
      programId,
      programOrderIndex,
      { now, programRevision: programRevisionOf(program) },
    )
    await db.workoutTemplates.add(built.workoutTemplate)
    await db.templateExercises.bulkAdd(built.templateExercises)
    await db.programs.put({ ...program, updatedAt: now })
    addedTemplateId = built.workoutTemplate.id
  })
  return addedTemplateId
}

/** Append an empty manual day to an existing program for build-from-scratch authoring. */
export async function addProgramDay(programId: string, name: string): Promise<string> {
  const cleanProgramId = programId.trim()
  if (!cleanProgramId) throw new Error('Program id is required.')
  let addedTemplateId = ''
  await db.transaction('rw', db.programs, db.workoutTemplates, async () => {
    const program = await db.programs.get(cleanProgramId)
    if (!program) throw new Error('Program not found.')
    const existing = await listCurrentProgramTemplates(program)
    const now = Date.now()
    const template = buildEmptyProgramDayRecord(program.id, name, existing.length, {
      now,
      programRevision: programRevisionOf(program),
    })
    await db.workoutTemplates.add(template)
    await db.programs.put({ ...program, updatedAt: now })
    addedTemplateId = template.id
  })
  return addedTemplateId
}

/** Append an explicit rest slot to an existing program; it never creates exercise rows. */
export async function addProgramRestDay(programId: string, name: string): Promise<string> {
  const cleanProgramId = programId.trim()
  if (!cleanProgramId) throw new Error('Program id is required.')
  let addedTemplateId = ''
  await db.transaction('rw', db.programs, db.workoutTemplates, async () => {
    const program = await db.programs.get(cleanProgramId)
    if (!program) throw new Error('Program not found.')
    const existing = await listCurrentProgramTemplates(program)
    const now = Date.now()
    const template = buildRestProgramDayRecord(program.id, name, existing.length, {
      now,
      programRevision: programRevisionOf(program),
    })
    await db.workoutTemplates.add(template)
    await db.programs.put({ ...program, updatedAt: now })
    addedTemplateId = template.id
  })
  return addedTemplateId
}

/** Toggle an empty program day between an explicit rest slot and a training slot. */
export async function setProgramDayRestStatus(
  programId: string,
  templateId: string,
  isRestDay: boolean,
): Promise<void> {
  await db.transaction(
    'rw',
    db.programs,
    db.workoutTemplates,
    db.templateExercises,
    db.programCycleOverrides,
    async () => {
      const program = await db.programs.get(programId)
      if (!program) throw new Error('Program not found.')
      const template = await db.workoutTemplates.get(templateId)
      if (!template || !isCurrentProgramTemplate(program, template)) {
        throw new Error('Program day not found.')
      }
      const existing = await db.templateExercises.where('templateId').equals(template.id).toArray()
      if (isRestDay && existing.length > 0) {
        throw new Error('Remove the exercises before marking this day as a rest day.')
      }
      const now = Date.now()
      if (isRestDay) {
        const exerciseIds = new Set(existing.map((exercise) => exercise.id))
        const staleOverrides = await db.programCycleOverrides
          .where('programId')
          .equals(program.id)
          .filter((override) => exerciseIds.has(override.templateExerciseId))
          .toArray()
        if (staleOverrides.length > 0) {
          await db.programCycleOverrides.bulkDelete(staleOverrides.map((override) => override.id))
        }
      }
      await db.workoutTemplates.put({ ...template, isRestDay, updatedAt: now })
      await db.programs.put({ ...program, updatedAt: now })
    },
  )
}

/** Append a known exercise slot to a program-owned day with the standard starter prescription. */
export async function addProgramTemplateExercise(
  programId: string,
  templateId: string,
  exerciseId: string,
): Promise<string> {
  const cleanProgramId = programId.trim()
  const cleanTemplateId = templateId.trim()
  const cleanExerciseId = exerciseId.trim()
  if (!cleanProgramId) throw new Error('Program id is required.')
  if (!cleanTemplateId) throw new Error('Template id is required.')
  const exercise = getExerciseContent(cleanExerciseId)
  if (!exercise) throw new Error('Exercise was not found.')

  let addedExerciseId = ''
  await db.transaction(
    'rw',
    db.settings,
    db.programs,
    db.workoutTemplates,
    db.templateExercises,
    async () => {
      const program = await db.programs.get(cleanProgramId)
      if (!program) throw new Error('Program not found.')
      const template = await db.workoutTemplates.get(cleanTemplateId)
      if (!template || !isCurrentProgramTemplate(program, template)) {
        throw new Error('Program day not found.')
      }
      if (template.isRestDay === true) {
        throw new Error('Mark this program day as a training day before adding exercises.')
      }
      const existing = await db.templateExercises.where('templateId').equals(template.id).toArray()
      const now = Date.now()
      const settings = await getSettings()
      const templateExercise = buildProgramTemplateExerciseRecord(
        template.id,
        exercise.id,
        existing.length,
        settings.defaultRestSeconds,
      )
      await db.templateExercises.add(templateExercise)
      await db.workoutTemplates.put({ ...template, updatedAt: now })
      await db.programs.put({ ...program, updatedAt: now })
      addedExerciseId = templateExercise.id
    },
  )
  return addedExerciseId
}

export async function deleteProgramDay(programId: string, templateId: string): Promise<void> {
  await db.transaction(
    'rw',
    db.programs,
    db.workouts,
    db.workoutTemplates,
    db.templateExercises,
    db.programCycleOverrides,
    async () => {
    const program = await db.programs.get(programId)
    if (!program) throw new Error('Program not found.')
    const sourceTemplates = await listCurrentProgramTemplates(program)
    const sourceIndex = sourceTemplates.findIndex((template) => template.id === templateId)
    if (sourceIndex < 0) throw new Error('Program day not found.')
    const currentTemplateId =
      sourceTemplates[clamp(Math.round(program.currentTemplateIndex), 0, sourceTemplates.length - 1)]
        ?.id ?? null
    const next = removeProgramDayFromList(sourceTemplates, templateId)
    const now = Date.now()
    const currentTemplateIndex =
      currentTemplateId === templateId
        ? Math.min(sourceIndex, next.length - 1)
        : Math.max(0, next.findIndex((template) => template.id === currentTemplateId))
    // Include unfinished/unlogged workouts: their source links must also remain restorable.
    const hasHistory = await db.workouts.filter((workout) => workout.programTemplateId === templateId).count() > 0
    if (hasHistory) {
      const built = buildProgramDayRevisionRecords(
        { ...program, currentTemplateIndex },
        next,
        await listCurrentProgramTemplateExercises(program),
        await listCurrentProgramCycleOverrides(program),
        { now },
      )
      // Add-only writes make an id collision fail atomically rather than overwrite retained history.
      await db.workoutTemplates.bulkAdd(built.workoutTemplates)
      await db.templateExercises.bulkAdd(built.templateExercises)
      await db.programCycleOverrides.bulkAdd(built.programCycleOverrides)
      await db.programs.put(built.program)
      return
    }
    const removedExerciseIds = new Set(
      (await db.templateExercises.where('templateId').equals(templateId).toArray()).map(
        (exercise) => exercise.id,
      ),
    )
    const overrides = await db.programCycleOverrides
      .where('programId')
      .equals(program.id)
      .filter((override) => removedExerciseIds.has(override.templateExerciseId))
      .toArray()
    await db.templateExercises.where({ templateId }).delete()
    if (overrides.length > 0) {
      await db.programCycleOverrides.bulkDelete(overrides.map((override) => override.id))
    }
    await db.workoutTemplates.delete(templateId)
    if (next.length > 0) await db.workoutTemplates.bulkPut(next.map((template) => ({ ...template, updatedAt: now })))
    await db.programs.put({ ...program, currentTemplateIndex, updatedAt: now })
    },
  )
}

export async function createWorkoutFromProgramNextDay(programId: string): Promise<string> {
  let workoutId = ''
  await db.transaction(
    'rw',
    [
      db.planConfig,
      db.programs,
      db.workoutTemplates,
      db.templateExercises,
      db.programCycleOverrides,
      db.workouts,
      db.workoutExercises,
      db.exerciseSets,
    ],
    async () => {
      const program = await db.programs.get(programId)
      if (!program) throw new Error('Program not found.')
      if (program.status !== 'active') throw new Error('Program must be active to start its next workout.')

      const templates = await listCurrentProgramTemplates(program)
      if (templates.length === 0) throw new Error('Program has no workout days.')

      const cycleCount = clamp(Math.round(program.cycleCount), 1, 52)
      const dayIndex = clamp(Math.round(program.currentTemplateIndex), 0, templates.length - 1)
      const cycleIndex = clamp(Math.round(program.currentCycleIndex), 0, cycleCount - 1)
      const template = templates[dayIndex]
      if (template.isRestDay === true) {
        throw new Error('Current program day is a rest day. Skip it before starting a workout.')
      }
      const sourceTemplateExercises = await getTemplateExercises(template.id)
      const currentExerciseIds = new Set(sourceTemplateExercises.map((exercise) => exercise.id))
      const cycleOverrides = await db.programCycleOverrides
        .where('programId')
        .equals(program.id)
        .filter((override) => override.cycleIndex === cycleIndex)
        .toArray()
        .then((overrides) => overrides.filter((override) => currentExerciseIds.has(override.templateExerciseId)))
      const templateExercises = applyProgramCycleOverrides(sourceTemplateExercises, cycleOverrides)
      if (templateExercises.length === 0) throw new Error('Program day has no exercises.')

      const plan = await getPlanConfig()
      const progressionPlan = { ...plan, goal: program.goal }
      const asOf = Date.now()
      const sessionByExercise = await getLatestProgressionSessionByExercise(
        new Set(templateExercises.map((templateExercise) => templateExercise.exerciseId)),
        asOf,
      )
      const recommendations = recommendTemplateProgression(
        templateExercises,
        progressionPlan,
        sessionByExercise,
        new Set(cycleOverrides.map((override) => override.templateExerciseId)),
      )
      const loadingByTemplateExerciseId = new Map(
        templateExercises.map((templateExercise) => {
          const exercise = getExerciseContent(templateExercise.exerciseId)
          return [
            templateExercise.id,
            exercise
              ? loadingConstraintsForExercise(progressionPlan, exercise)
              : { incrementKg: plan.loadingIncrementKg },
          ] as const
        }),
      )
      const progressionByTemplateExerciseId = applyProgramDeload(
        templateExercises,
        recommendations,
        loadingByTemplateExerciseId,
        {
          mode: program.deloadMode ?? 'none',
          cycleIndex,
          cycleCount,
        },
      )

      const { workout, workoutExercises } = buildWorkoutRecordsFromTemplate(
        template,
        templateExercises,
        {
          source: 'program',
          programId,
          programTemplateId: template.id,
          programCycleIndex: cycleIndex,
          progressionByTemplateExerciseId,
        },
      )
      const pointer = advanceProgramPointer(program, templates.length)

      await db.workouts.add(workout)
      if (workoutExercises.length > 0) await db.workoutExercises.bulkAdd(workoutExercises)
      await db.programs.put({ ...program, ...pointer, updatedAt: Date.now() })
      workoutId = workout.id
    },
  )
  return workoutId
}

/** Advance an active program over its current explicit rest slot without creating a workout. */
export async function skipProgramRestDay(programId: string): Promise<void> {
  await db.transaction('rw', db.programs, db.workoutTemplates, async () => {
    const program = await db.programs.get(programId)
    if (!program) throw new Error('Program not found.')
    if (program.status !== 'active') throw new Error('Program must be active to skip its rest day.')
    const templates = await listCurrentProgramTemplates(program)
    if (templates.length === 0) throw new Error('Program has no workout days.')
    const dayIndex = clamp(Math.round(program.currentTemplateIndex), 0, templates.length - 1)
    if (templates[dayIndex]?.isRestDay !== true) {
      throw new Error('Current program day is not a rest day.')
    }
    const pointer = advanceProgramPointer(program, templates.length)
    await db.programs.put({ ...program, ...pointer, updatedAt: Date.now() })
  })
}

export async function deleteProgram(programId: string): Promise<void> {
  await db.transaction(
    'rw',
    db.programs,
    db.workouts,
    db.workoutTemplates,
    db.templateExercises,
    db.programCycleOverrides,
    async () => {
    const program = await db.programs.get(programId)
    if (!program) throw new Error('Program not found.')
    const workouts = await db.workouts.toArray()
    const templates = await db.workoutTemplates.where('programId').equals(programId).toArray()
    const templateIds = templates.map((template) => template.id)
    const templateIdSet = new Set(templateIds)
    if (
      workouts.some(
        (workout) =>
          workout.programId === programId ||
          (workout.programTemplateId != null && templateIdSet.has(workout.programTemplateId)),
      )
    ) {
      throw new Error('Cannot delete a program with workout history. Archive it instead.')
    }
    for (const templateId of templateIds) {
      await db.templateExercises.where({ templateId }).delete()
    }
    await db.workoutTemplates.where('programId').equals(programId).delete()
    await db.programCycleOverrides.where('programId').equals(programId).delete()
    await db.programs.delete(programId)
    },
  )
}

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
  await db.transaction('rw', db.workoutExercises, async () => {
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
    loggedAt: validLoggedAt(data.loggedAt),
  }
  return set
}

async function nextSetIndex(workoutExerciseId: string): Promise<number> {
  const rows = await db.exerciseSets.where({ workoutExerciseId }).toArray()
  return rows.reduce((next, row) => Math.max(next, row.setIndex + 1), 0)
}

async function requireWorkoutExercise(workoutExerciseId: string): Promise<void> {
  if (!(await db.workoutExercises.get(workoutExerciseId))) {
    throw new Error('Exercise slot not found.')
  }
}

export async function logSet(
  workoutExerciseId: string,
  data: Partial<ExerciseSet>,
): Promise<string> {
  return db.transaction('rw', db.workoutExercises, db.exerciseSets, async () => {
    await requireWorkoutExercise(workoutExerciseId)
    const set = buildLoggedSet(workoutExerciseId, data, newId('s'), await nextSetIndex(workoutExerciseId))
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
  return db.transaction('rw', db.workoutExercises, db.exerciseSets, db.exerciseSetSegments, async () => {
    await requireWorkoutExercise(workoutExerciseId)
    const parent = buildLoggedSet(workoutExerciseId, parentData, newId('s'), await nextSetIndex(workoutExerciseId))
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

function positiveSegmentReps(value: number | null | undefined, label = 'Segment reps'): number {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value <= 0) {
    throw new Error(`${label} must be a positive whole number.`)
  }
  return value
}

function segmentLoggedAt(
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

// ---- Body composition ------------------------------------------------------

export type BodyMetricInput = Partial<Omit<BodyMetric, 'id'>>

export function normalizeBodyMetricPatch(patch: BodyMetricInput): BodyMetricInput {
  const out: BodyMetricInput = {}
  if ('loggedAt' in patch) out.loggedAt = validLoggedAt(patch.loggedAt)
  if ('bodyweightKg' in patch) out.bodyweightKg = sanitizeRange(patch.bodyweightKg, 1000)
  if ('bodyFatPct' in patch) out.bodyFatPct = sanitizeRange(patch.bodyFatPct, 100)
  if ('chestCm' in patch) out.chestCm = sanitizeRange(patch.chestCm, 1000)
  if ('waistCm' in patch) out.waistCm = sanitizeRange(patch.waistCm, 1000)
  if ('hipsCm' in patch) out.hipsCm = sanitizeRange(patch.hipsCm, 1000)
  if ('armCm' in patch) out.armCm = sanitizeRange(patch.armCm, 1000)
  if ('thighCm' in patch) out.thighCm = sanitizeRange(patch.thighCm, 1000)
  if ('note' in patch) out.note = sanitizeNote(patch.note)
  return out
}

export function buildBodyMetricRecord(
  data: BodyMetricInput,
  id = newId('bm'),
  now = Date.now(),
): BodyMetric {
  const clean = normalizeBodyMetricPatch({ ...data, loggedAt: data.loggedAt ?? now })
  return {
    id,
    loggedAt: clean.loggedAt ?? now,
    bodyweightKg: clean.bodyweightKg ?? null,
    bodyFatPct: clean.bodyFatPct ?? null,
    chestCm: clean.chestCm ?? null,
    waistCm: clean.waistCm ?? null,
    hipsCm: clean.hipsCm ?? null,
    armCm: clean.armCm ?? null,
    thighCm: clean.thighCm ?? null,
    note: clean.note ?? null,
  }
}

export function latestBodyweightMetricAt(
  metrics: readonly BodyMetric[],
  asOf: number,
): BodyMetric | undefined {
  return filterRowsAt(metrics, asOf).find((metric) => metric.bodyweightKg != null && metric.bodyweightKg > 0)
}

async function syncBodyweightSettingFromLatestMetric(): Promise<void> {
  const metrics = await db.bodyMetrics
    .orderBy('loggedAt')
    .reverse()
    .toArray()
  const latest = latestBodyweightMetricAt(metrics, Date.now())
  if (latest?.bodyweightKg != null) {
    const current = await getSettings({ createIfMissing: false })
    await db.settings.put({ ...current, bodyweightKg: latest.bodyweightKg, id: 'singleton' })
  }
}

export async function createBodyMetric(data: BodyMetricInput): Promise<string> {
  const metric = buildBodyMetricRecord(data)
  await db.transaction('rw', db.bodyMetrics, db.settings, async () => {
    await db.bodyMetrics.add(metric)
    await syncBodyweightSettingFromLatestMetric()
  })
  return metric.id
}

export async function updateBodyMetric(id: string, patch: BodyMetricInput): Promise<void> {
  await db.transaction('rw', db.bodyMetrics, db.settings, async () => {
    await db.bodyMetrics.update(id, normalizeBodyMetricPatch(patch))
    await syncBodyweightSettingFromLatestMetric()
  })
}

export async function deleteBodyMetric(id: string): Promise<void> {
  await db.transaction('rw', db.bodyMetrics, db.settings, async () => {
    await db.bodyMetrics.delete(id)
    await syncBodyweightSettingFromLatestMetric()
  })
}

export async function listBodyMetrics(asOf = Date.now()): Promise<BodyMetric[]> {
  const metrics = await db.bodyMetrics.orderBy('loggedAt').reverse().toArray()
  return filterRowsAt(metrics, asOf)
}

export async function latestBodyMetric(asOf = Date.now()): Promise<BodyMetric | undefined> {
  return (await listBodyMetrics(asOf))[0]
}

// ---- Progress photos -------------------------------------------------------

const PROGRESS_PHOTO_POSES: readonly ProgressPhotoPose[] = ['front', 'side', 'back', 'other']
/** Decimal bytes; this is also the browser-file boundary enforced by the Body view. */
export const MAX_PROGRESS_PHOTO_FILE_BYTES = 6_000_000
const MAX_PROGRESS_PHOTO_DATA_URL_LENGTH =
  'data:image/jpeg;base64,'.length + Math.ceil(MAX_PROGRESS_PHOTO_FILE_BYTES / 3) * 4
const PROGRESS_PHOTO_DATA_URL_PREFIX_RE = /^data:image\/(?:jpeg|png|webp|gif);base64,/i

export type ProgressPhotoInput = Pick<ProgressPhoto, 'imageDataUrl'> &
  Partial<Omit<ProgressPhoto, 'id' | 'imageDataUrl' | 'createdAt'>>

function sanitizeProgressPhotoPose(value: unknown): ProgressPhotoPose {
  return typeof value === 'string' && (PROGRESS_PHOTO_POSES as readonly string[]).includes(value)
    ? (value as ProgressPhotoPose)
    : 'other'
}

function sanitizeProgressPhotoDataUrl(value: unknown): string {
  if (typeof value !== 'string') throw new Error('Progress photo image data is required.')
  const dataUrl = value.trim()
  if (dataUrl.length > MAX_PROGRESS_PHOTO_DATA_URL_LENGTH) {
    throw new Error('Progress photo image data is too large.')
  }
  if (!PROGRESS_PHOTO_DATA_URL_PREFIX_RE.test(dataUrl)) {
    throw new Error('Progress photo must be a PNG, JPEG, WebP, or GIF image.')
  }
  const payload = dataUrl.slice(dataUrl.indexOf(',') + 1)
  const paddingBytes = payload.endsWith('==') ? 2 : payload.endsWith('=') ? 1 : 0
  const content = payload.slice(0, payload.length - paddingBytes)
  const validPadding = paddingBytes === 0 || content.length % 4 === 4 - paddingBytes
  if (
    content.length === 0 ||
    !/^[A-Za-z0-9+/]+$/.test(content) ||
    payload.length % 4 !== 0 ||
    !validPadding
  ) {
    throw new Error('Progress photo must be a PNG, JPEG, WebP, or GIF image.')
  }
  const decodedBytes = (payload.length / 4) * 3 - paddingBytes
  if (decodedBytes > MAX_PROGRESS_PHOTO_FILE_BYTES) {
    throw new Error('Progress photo image data is too large.')
  }
  return dataUrl
}

export function buildProgressPhotoRecord(
  data: ProgressPhotoInput,
  id = newId('pp'),
  now = Date.now(),
): ProgressPhoto {
  return {
    id,
    takenAt: validLoggedAt(data.takenAt ?? now),
    pose: sanitizeProgressPhotoPose(data.pose),
    imageDataUrl: sanitizeProgressPhotoDataUrl(data.imageDataUrl),
    note: sanitizeNote(data.note),
    createdAt: validLoggedAt(now),
  }
}

export async function createProgressPhoto(data: ProgressPhotoInput): Promise<string> {
  const photo = buildProgressPhotoRecord(data)
  await db.progressPhotos.add(photo)
  return photo.id
}

export async function deleteProgressPhoto(id: string): Promise<void> {
  await db.progressPhotos.delete(id)
}

export function filterProgressPhotosAt(photos: readonly ProgressPhoto[], asOf: number): ProgressPhoto[] {
  return filterTimestampedAt(photos, (photo) => photo.takenAt, asOf)
}

export async function listProgressPhotos(asOf = Date.now()): Promise<ProgressPhoto[]> {
  const photos = await db.progressPhotos.orderBy('takenAt').reverse().toArray()
  return filterProgressPhotosAt(photos, asOf)
}

// ---- Gym profiles ----------------------------------------------------------

export interface GymProfileInput {
  name: string
  bodyweightOnly: boolean
  equipment: string[]
  loadingIncrementKg: number
  availableWeightsKg: number[]
  dumbbellWeightsKg: number[]
  kettlebellWeightsKg: number[]
  cableWeightsKg: number[]
  machineWeightsKg: number[]
  bandResistanceKg?: number[]
  machineStationProfiles?: MachineStationProfile[]
  barWeightKg: number
  availablePlatesKg: number[]
}

export interface GymProfileSummary {
  profile: GymProfile
  equipment: string[]
}

function roundKgValue(value: number): number {
  return Math.round(value * 1000) / 1000
}

function sanitizeWeightList(values: unknown): number[] {
  if (!Array.isArray(values)) return []
  const seen = new Set<number>()
  for (const item of values) {
    const n = typeof item === 'number' && Number.isFinite(item) ? item : null
    if (n == null || n <= 0 || n > 1000) continue
    seen.add(roundKgValue(n))
  }
  return [...seen].sort((a, b) => a - b)
}

function sanitizeLoadingIncrement(value: unknown): number {
  const n = typeof value === 'number' && Number.isFinite(value) ? value : DEFAULT_PLAN.loadingIncrementKg
  return clamp(roundKgValue(n), 0.25, 50)
}

function sanitizeBarWeight(value: unknown): number {
  const n = typeof value === 'number' && Number.isFinite(value) ? value : DEFAULT_PLAN.barWeightKg
  return clamp(roundKgValue(n), 1, 100)
}

function sanitizePlateList(values: unknown): number[] {
  if (!Array.isArray(values)) return DEFAULT_PLAN.availablePlatesKg
  const seen = new Set<number>()
  for (const item of values) {
    const n = typeof item === 'number' && Number.isFinite(item) ? item : null
    if (n == null || n <= 0 || n > 100) continue
    seen.add(roundKgValue(n))
  }
  const out = [...seen].sort((a, b) => b - a)
  return out.length > 0 ? out : DEFAULT_PLAN.availablePlatesKg
}

function sanitizeEquipmentList(values: unknown): string[] {
  if (!Array.isArray(values)) return []
  return [...new Set(values.map((item) => String(item).trim()).filter(Boolean))].sort()
}

export function buildGymProfileRecords(
  input: GymProfileInput,
  { now = Date.now(), makeId = newId }: BuilderOptions = {},
): { profile: GymProfile; equipment: GymEquipment[] } {
  const profileId = makeId('gp')
  const bodyweightOnly = input.bodyweightOnly === true
  const profile: GymProfile = {
    id: profileId,
    name: input.name.trim() || 'Gym Profile',
    bodyweightOnly,
    loadingIncrementKg: sanitizeLoadingIncrement(input.loadingIncrementKg),
    availableWeightsKg: sanitizeWeightList(input.availableWeightsKg),
    dumbbellWeightsKg: sanitizeWeightList(input.dumbbellWeightsKg),
    kettlebellWeightsKg: sanitizeWeightList(input.kettlebellWeightsKg),
    cableWeightsKg: sanitizeWeightList(input.cableWeightsKg),
    machineWeightsKg: sanitizeWeightList(input.machineWeightsKg),
    bandResistanceKg: sanitizeWeightList(input.bandResistanceKg),
    machineStationProfiles: normalizeMachineStationProfiles(input.machineStationProfiles),
    barWeightKg: sanitizeBarWeight(input.barWeightKg),
    availablePlatesKg: sanitizePlateList(input.availablePlatesKg),
    createdAt: now,
    updatedAt: now,
  }
  const equipment = (bodyweightOnly ? [] : sanitizeEquipmentList(input.equipment)).map((item) => ({
    id: makeId('ge'),
    gymProfileId: profileId,
    equipment: item,
  }))
  return { profile, equipment }
}

export async function listGymProfileSummaries(): Promise<GymProfileSummary[]> {
  return db.transaction('r', db.gymProfiles, db.gymEquipment, async () => {
    const profiles = await db.gymProfiles.orderBy('updatedAt').reverse().toArray()
    if (profiles.length === 0) return []
    const equipmentRows = await db.gymEquipment.toArray()
    const byProfile = new Map<string, string[]>()
    for (const row of equipmentRows) {
      const list = byProfile.get(row.gymProfileId)
      if (list) list.push(row.equipment)
      else byProfile.set(row.gymProfileId, [row.equipment])
    }
    return profiles.map((profile) => ({
      profile: {
        ...profile,
        bandResistanceKg: profile.bandResistanceKg ?? [],
        machineStationProfiles: normalizeMachineStationProfiles(profile.machineStationProfiles),
      },
      equipment: (byProfile.get(profile.id) ?? []).sort(),
    }))
  })
}

export async function savePlanAsGymProfile(name: string): Promise<string> {
  return db.transaction('rw', db.gymProfiles, db.gymEquipment, db.planConfig, async () => {
    const plan = await getPlanConfig()
    const { profile, equipment } = buildGymProfileRecords({
      name,
      bodyweightOnly: plan.bodyweightOnly,
      equipment: plan.equipment,
      loadingIncrementKg: plan.loadingIncrementKg,
      availableWeightsKg: plan.availableWeightsKg,
      dumbbellWeightsKg: plan.dumbbellWeightsKg,
      kettlebellWeightsKg: plan.kettlebellWeightsKg,
      cableWeightsKg: plan.cableWeightsKg,
      machineWeightsKg: plan.machineWeightsKg,
      bandResistanceKg: plan.bandResistanceKg,
      machineStationProfiles: plan.machineStationProfiles,
      barWeightKg: plan.barWeightKg,
      availablePlatesKg: plan.availablePlatesKg,
    })
    await db.gymProfiles.add(profile)
    if (equipment.length > 0) await db.gymEquipment.bulkAdd(equipment)
    const current = await getPlanConfig()
    await db.planConfig.put({ ...current, activeGymProfileId: profile.id })
    return profile.id
  })
}

export async function applyGymProfile(profileId: string): Promise<void> {
  await db.transaction('rw', db.gymProfiles, db.gymEquipment, db.planConfig, async () => {
    const profile = await db.gymProfiles.get(profileId)
    if (!profile) throw new Error('Gym profile not found.')
    const equipment = await db.gymEquipment.where('gymProfileId').equals(profileId).sortBy('equipment')
    const current = await getPlanConfig()
    await db.planConfig.put({ ...current, ...gymProfilePlanPatch(profile, equipment), id: 'singleton' })
  })
}

export async function deleteGymProfile(profileId: string): Promise<void> {
  await db.transaction('rw', db.gymProfiles, db.gymEquipment, db.planConfig, async () => {
    await db.gymEquipment.where({ gymProfileId: profileId }).delete()
    await db.gymProfiles.delete(profileId)
    const current = await getPlanConfig()
    if (current.activeGymProfileId === profileId) {
      await db.planConfig.put({ ...current, activeGymProfileId: null })
    }
  })
}

// ---- Full JSON backup / restore -------------------------------------------

const UNIT_VALUES: Units[] = ['kg', 'lb']
const EXPERIENCE_VALUES: Experience[] = ['beginner', 'intermediate', 'advanced']
const SPLIT_VALUES: TrainingSplit[] = ['full_body', 'upper_lower', 'push_pull_legs']
const GOAL_VALUES: Goal[] = ['build_muscle', 'strength', 'endurance', 'general']
const FITNESS_DISCIPLINE_VALUES: FitnessDiscipline[] = [
  'general_fitness',
  'bodybuilding',
  'powerlifting',
  'olympic_weightlifting',
]
const VARIABILITY_VALUES: Variability[] = ['consistent', 'balanced', 'varied']
const PROGRESSION_ACTION_VALUES = [
  'add_reps',
  'increase_weight',
  'hold',
  'deload',
  'blocked',
] as const
const PROGRESSION_MODE_VALUES = ['reps_first', 'weight_first'] as const

function asRecord(value: unknown, label: string): Record<string, unknown> {
  if (typeof value !== 'object' || value == null || Array.isArray(value)) {
    throw new Error(`${label} must be an object.`)
  }
  return value as Record<string, unknown>
}

function stringField(obj: Record<string, unknown>, key: string, label: string): string {
  const value = obj[key]
  if (typeof value !== 'string' || value.trim() === '') {
    throw new Error(`${label}.${key} must be a non-empty string.`)
  }
  return value
}

function boolField(obj: Record<string, unknown>, key: string, label: string): boolean {
  const value = obj[key]
  if (typeof value !== 'boolean') throw new Error(`${label}.${key} must be a boolean.`)
  return value
}

function optionalBoolField(
  obj: Record<string, unknown>,
  key: string,
  label: string,
  fallback: boolean,
): boolean {
  const value = obj[key]
  if (value == null) return fallback
  if (typeof value !== 'boolean') throw new Error(`${label}.${key} must be a boolean.`)
  return value
}

function optionalNullableStringField(
  obj: Record<string, unknown>,
  key: string,
  label: string,
): string | null {
  const value = obj[key]
  if (value == null) return null
  if (typeof value !== 'string') throw new Error(`${label}.${key} must be a string or null.`)
  return value.trim() || null
}

function optionalFiniteNumberField(
  obj: Record<string, unknown>,
  key: string,
  label: string,
  fallback: number,
): number {
  const value = obj[key]
  if (value == null) return fallback
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new Error(`${label}.${key} must be a finite number.`)
  }
  return value
}

function finiteNumberField(obj: Record<string, unknown>, key: string, label: string): number {
  const value = obj[key]
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new Error(`${label}.${key} must be a finite number.`)
  }
  return value
}

function nullableFiniteField(
  obj: Record<string, unknown>,
  key: string,
  label: string,
): number | null {
  const value = obj[key]
  if (value == null) return null
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new Error(`${label}.${key} must be a finite number or null.`)
  }
  return value
}

function nullableStringField(
  obj: Record<string, unknown>,
  key: string,
  label: string,
): string | null {
  const value = obj[key]
  if (value == null) return null
  if (typeof value !== 'string') throw new Error(`${label}.${key} must be a string or null.`)
  return value
}

function oneOf<T extends string>(
  value: unknown,
  values: readonly T[],
  label: string,
): T {
  if (typeof value === 'string' && (values as readonly string[]).includes(value)) {
    return value as T
  }
  throw new Error(`${label} has an unsupported value.`)
}

function singletonIdField(obj: Record<string, unknown>, label: string): void {
  if (obj.id !== 'singleton') throw new Error(`${label}.id must be singleton.`)
}

function tableArray<T>(
  obj: Record<string, unknown>,
  key: string,
  mapper: (value: unknown, label: string) => T,
): T[] {
  const value = obj[key]
  if (!Array.isArray(value)) throw new Error(`backup.data.${key} must be an array.`)
  return value.map((item, index) => mapper(item, `backup.data.${key}[${index}]`))
}

function requiredField(obj: Record<string, unknown>, key: string, label: string): unknown {
  if (!Object.prototype.hasOwnProperty.call(obj, key) || obj[key] == null) {
    throw new Error(`${label}.${key} is required.`)
  }
  return obj[key]
}

function versionedBackupTableArray<T>(
  obj: Record<string, unknown>,
  key: keyof typeof BACKUP_TABLE_INTRODUCED_IN_VERSION,
  mapper: (value: unknown, label: string) => T,
  backupVersion: number,
): T[] {
  // An omitted additive table is an empty-table default only before its format version introduced
  // it. Once the version promises this key, require the array so a malformed backup cannot erase
  // that local table during whole-database replacement.
  if (
    backupVersion < BACKUP_TABLE_INTRODUCED_IN_VERSION[key] &&
    !Object.prototype.hasOwnProperty.call(obj, key)
  ) return []
  return tableArray(obj, key, mapper)
}

function optionalArrayField(
  obj: Record<string, unknown>,
  key: string,
  label: string,
): unknown[] | null {
  const value = obj[key]
  if (value == null) return null
  if (!Array.isArray(value)) throw new Error(`${label}.${key} must be an array.`)
  return value
}

function optionalStringArrayField(
  obj: Record<string, unknown>,
  key: string,
  label: string,
): string[] {
  const value = obj[key]
  if (value == null) return []
  if (!Array.isArray(value)) throw new Error(`${label}.${key} must be an array.`)
  return value.map((item, index) => {
    if (typeof item !== 'string') throw new Error(`${label}.${key}[${index}] must be a string.`)
    return item
  }).filter((item) => item.trim() !== '')
}

function uniqueWholeNumbers(
  values: unknown[] | null,
  min: number,
  max: number,
  limit: number,
  fallback: number[] = [],
): number[] {
  if (!values) return fallback
  const seen = new Set<number>()
  for (const item of values) {
    if (typeof item !== 'number' || !Number.isFinite(item)) continue
    const whole = Math.round(item)
    if (whole < min || whole > max) continue
    seen.add(whole)
    if (seen.size >= limit) break
  }
  const out = [...seen].sort((a, b) => a - b)
  return out.length > 0 ? out : fallback
}

function uniqueStringIds(values: string[] | null, limit: number, fallback: string[] = []): string[] {
  if (!values) return fallback
  const seen = new Set<string>()
  for (const value of values) {
    const id = value.trim()
    if (!id) continue
    seen.add(id)
    if (seen.size >= limit) break
  }
  return [...seen]
}

function normalizePlanFocusTargets(values: unknown[] | null): PlanMuscleFocus[] {
  if (!values) return DEFAULT_PLAN.focusMuscleTargets
  const out: PlanMuscleFocus[] = []
  const seen = new Set<number>()
  let remaining = 5
  for (const item of values) {
    const record = asRecord(item, 'backup.data.planConfig.focusMuscleTargets[]')
    const muscleGroupId = Math.round(
      finiteNumberField(record, 'muscleGroupId', 'backup.data.planConfig.focusMuscleTargets[]'),
    )
    const points = Math.round(
      finiteNumberField(record, 'points', 'backup.data.planConfig.focusMuscleTargets[]'),
    )
    if (muscleGroupId < 1 || muscleGroupId > 14 || seen.has(muscleGroupId) || remaining <= 0) {
      continue
    }
    const safePoints = clamp(points, 1, remaining)
    out.push({ muscleGroupId, points: safePoints })
    seen.add(muscleGroupId)
    remaining -= safePoints
  }
  return out.sort((a, b) => a.muscleGroupId - b.muscleGroupId)
}

function roundKg(value: number): number {
  return Math.round(value * 1000) / 1000
}

function normalizeAvailableWeights(values: unknown[] | null): number[] {
  if (!values) return DEFAULT_PLAN.availableWeightsKg
  const seen = new Set<number>()
  for (const item of values) {
    if (typeof item !== 'number' || !Number.isFinite(item) || item <= 0 || item > 1000) continue
    seen.add(roundKg(item))
  }
  return [...seen].sort((a, b) => a - b)
}

function normalizeAvailablePlates(values: unknown[] | null): number[] {
  if (!values) return DEFAULT_PLAN.availablePlatesKg
  const seen = new Set<number>()
  for (const item of values) {
    if (typeof item !== 'number' || !Number.isFinite(item) || item <= 0 || item > 100) continue
    seen.add(roundKg(item))
  }
  const out = [...seen].sort((a, b) => b - a)
  return out.length > 0 ? out : DEFAULT_PLAN.availablePlatesKg
}

function normalizeBackupSettings(value: unknown): Settings {
  const obj = asRecord(value, 'backup.data.settings')
  singletonIdField(obj, 'backup.data.settings')
  const rawOnboardingCompletedAt = obj.onboardingCompletedAt
  const onboardingCompletedAt =
    rawOnboardingCompletedAt == null
      ? null
      : sanitizeNonNegative(
          finiteNumberField(obj, 'onboardingCompletedAt', 'backup.data.settings'),
        )
  return {
    id: 'singleton',
    units: oneOf(obj.units, UNIT_VALUES, 'backup.data.settings.units'),
    defaultRestSeconds: clamp(
      Math.round(finiteNumberField(obj, 'defaultRestSeconds', 'backup.data.settings')),
      0,
      3600,
    ),
    bodyweightKg: clamp(finiteNumberField(obj, 'bodyweightKg', 'backup.data.settings'), 0, 1000),
    onboardingCompletedAt,
  }
}

function normalizeBackupPlan(value: unknown): PlanConfig {
  const obj = asRecord(value, 'backup.data.planConfig')
  singletonIdField(obj, 'backup.data.planConfig')
  const equipment = obj.equipment
  if (!Array.isArray(equipment)) {
    throw new Error('backup.data.planConfig.equipment must be an array.')
  }
  const focusMuscleTargets = normalizePlanFocusTargets(
    optionalArrayField(obj, 'focusMuscleTargets', 'backup.data.planConfig'),
  )
  const focusIds = new Set(focusMuscleTargets.map((item) => item.muscleGroupId))
  return {
    id: 'singleton',
    workoutsPerWeek: clamp(
      Math.round(finiteNumberField(obj, 'workoutsPerWeek', 'backup.data.planConfig')),
      1,
      14,
    ),
    scheduleDays: uniqueWholeNumbers(
      optionalArrayField(obj, 'scheduleDays', 'backup.data.planConfig'),
      0,
      6,
      7,
      DEFAULT_PLAN.scheduleDays,
    ),
    sessionDurationMin: clamp(
      Math.round(finiteNumberField(obj, 'sessionDurationMin', 'backup.data.planConfig')),
      10,
      180,
    ),
    experience: oneOf(obj.experience, EXPERIENCE_VALUES, 'backup.data.planConfig.experience'),
    trainingSplit: oneOf(obj.trainingSplit, SPLIT_VALUES, 'backup.data.planConfig.trainingSplit'),
    goal: oneOf(obj.goal, GOAL_VALUES, 'backup.data.planConfig.goal'),
    fitnessDiscipline: obj.fitnessDiscipline == null
      ? DEFAULT_PLAN.fitnessDiscipline
      : oneOf(
        obj.fitnessDiscipline,
        FITNESS_DISCIPLINE_VALUES,
        'backup.data.planConfig.fitnessDiscipline',
      ),
    exerciseVariability: oneOf(
      obj.exerciseVariability,
      VARIABILITY_VALUES,
      'backup.data.planConfig.exerciseVariability',
    ),
    focusExercisesEnabled: boolField(obj, 'focusExercisesEnabled', 'backup.data.planConfig'),
    focusExerciseIds: uniqueStringIds(
      optionalStringArrayField(obj, 'focusExerciseIds', 'backup.data.planConfig'),
      MAX_FOCUS_EXERCISES,
      DEFAULT_PLAN.focusExerciseIds ?? [],
    ),
    warmupSetsEnabled: boolField(obj, 'warmupSetsEnabled', 'backup.data.planConfig'),
    circuitsSupersetsEnabled: boolField(
      obj,
      'circuitsSupersetsEnabled',
      'backup.data.planConfig',
    ),
    timedIntervalsEnabled: optionalBoolField(
      obj,
      'timedIntervalsEnabled',
      'backup.data.planConfig',
      DEFAULT_PLAN.timedIntervalsEnabled,
    ),
    cardioEnabled: optionalBoolField(
      obj,
      'cardioEnabled',
      'backup.data.planConfig',
      DEFAULT_PLAN.cardioEnabled,
    ),
    stretchingEnabled: optionalBoolField(
      obj,
      'stretchingEnabled',
      'backup.data.planConfig',
      DEFAULT_PLAN.stretchingEnabled,
    ),
    activeGymProfileId: optionalNullableStringField(
      obj,
      'activeGymProfileId',
      'backup.data.planConfig',
    ),
    equipment: [...new Set(equipment.map((item, index) => {
      if (typeof item !== 'string') {
        throw new Error(`backup.data.planConfig.equipment[${index}] must be a string.`)
      }
      return item.trim()
    }).filter(Boolean))],
    bodyweightOnly: boolField(obj, 'bodyweightOnly', 'backup.data.planConfig'),
    focusMuscleTargets,
    deprioritizedMuscleGroupIds: uniqueWholeNumbers(
      optionalArrayField(obj, 'deprioritizedMuscleGroupIds', 'backup.data.planConfig'),
      1,
      14,
      5,
      DEFAULT_PLAN.deprioritizedMuscleGroupIds,
    ).filter((id) => !focusIds.has(id)),
    limitationTags: normalizeLimitationTags(
      optionalArrayField(obj, 'limitationTags', 'backup.data.planConfig'),
    ),
    limitationNotes: optionalNullableStringField(
      obj,
      'limitationNotes',
      'backup.data.planConfig',
    ),
    loadingIncrementKg: clamp(
      roundKg(
        optionalFiniteNumberField(
          obj,
          'loadingIncrementKg',
          'backup.data.planConfig',
          DEFAULT_PLAN.loadingIncrementKg,
        ),
      ),
      0.25,
      50,
    ),
    availableWeightsKg: normalizeAvailableWeights(
      optionalArrayField(obj, 'availableWeightsKg', 'backup.data.planConfig'),
    ),
    dumbbellWeightsKg: normalizeAvailableWeights(
      optionalArrayField(obj, 'dumbbellWeightsKg', 'backup.data.planConfig'),
    ),
    kettlebellWeightsKg: normalizeAvailableWeights(
      optionalArrayField(obj, 'kettlebellWeightsKg', 'backup.data.planConfig'),
    ),
    cableWeightsKg: normalizeAvailableWeights(
      optionalArrayField(obj, 'cableWeightsKg', 'backup.data.planConfig'),
    ),
    machineWeightsKg: normalizeAvailableWeights(
      optionalArrayField(obj, 'machineWeightsKg', 'backup.data.planConfig'),
    ),
    bandResistanceKg: normalizeAvailableWeights(
      optionalArrayField(obj, 'bandResistanceKg', 'backup.data.planConfig'),
    ),
    machineStationProfiles: normalizeMachineStationProfiles(obj.machineStationProfiles),
    barWeightKg: clamp(
      roundKg(
        optionalFiniteNumberField(
          obj,
          'barWeightKg',
          'backup.data.planConfig',
          DEFAULT_PLAN.barWeightKg,
        ),
      ),
      1,
      100,
    ),
    availablePlatesKg: normalizeAvailablePlates(
      optionalArrayField(obj, 'availablePlatesKg', 'backup.data.planConfig'),
    ),
  }
}

function nullableTimestamp(obj: Record<string, unknown>, key: string, label: string): number | null {
  const value = nullableFiniteField(obj, key, label)
  return value == null ? null : sanitizeNonNegative(value)
}

function nullablePositiveField(
  obj: Record<string, unknown>,
  key: string,
  label: string,
): number | null {
  const value = nullableFiniteField(obj, key, label)
  return value != null && value > 0 ? value : null
}

function normalizeBackupWorkout(value: unknown, label: string): Workout {
  const obj = asRecord(value, label)
  return {
    id: stringField(obj, 'id', label),
    name: stringField(obj, 'name', label).trim() || 'Workout',
    status: oneOf(obj.status, ['planned', 'in_progress', 'completed'] as const, `${label}.status`),
    source: oneOf(
      obj.source,
      ['manual', 'generated', 'template', 'program', 'import'] as const,
      `${label}.source`,
    ),
    startedAt: nullableTimestamp(obj, 'startedAt', label),
    completedAt: nullableTimestamp(obj, 'completedAt', label),
    programId: nullableStringField(obj, 'programId', label),
    programTemplateId: nullableStringField(obj, 'programTemplateId', label),
    programCycleIndex: nullableWholeNumber(obj, 'programCycleIndex', label),
    generationReasons: optionalStringArrayField(obj, 'generationReasons', label),
  }
}

function nullableWholeNumber(
  obj: Record<string, unknown>,
  key: string,
  label: string,
): number | null {
  const value = nullableFiniteField(obj, key, label)
  return value == null ? null : Math.max(0, Math.round(value))
}

/** Normalize an optional generated ramp plan without creating any logged sets. */
function normalizeWarmupPrescriptions(
  values: unknown[] | null | undefined,
  label: string,
): WarmupSetPrescription[] | null {
  if (!values || values.length === 0) return null
  const normalized = values.slice(0, 4).map((value, index) => {
    const itemLabel = `${label}[${index}]`
    const item = asRecord(value, itemLabel)
    return {
      reps: Math.max(1, Math.round(finiteNumberField(item, 'reps', itemLabel))),
      weightKg: sanitizeNonNegative(nullableFiniteField(item, 'weightKg', itemLabel)),
    }
  })
  return normalized.length > 0 ? normalized : null
}

function normalizeBackupRoundSchedule(
  values: unknown[] | null,
  label: string,
  targetDurationS: number | null,
  targetSets: number | null,
  minimum: number,
): number[] | null {
  if (!values || values.length === 0) return null
  const numericValues = values.map((value, index) => {
    if (typeof value !== 'number') {
      throw new Error(`${label}[${index}] must be a finite number.`)
    }
    return value
  })
  return normalizeTemplateRoundSchedule(
    numericValues,
    label,
    targetDurationS,
    targetSets,
    minimum,
  )
}

function normalizeBackupWorkoutExercise(value: unknown, label: string): WorkoutExercise {
  const obj = asRecord(value, label)
  const targetSets = nullableWholeNumber(obj, 'targetSets', label)
  const targetDurationS = nullablePositiveField(obj, 'targetDurationS', label)
  const targetReps = nullableWholeNumber(obj, 'targetReps', label)
  const targetWeightKg = sanitizeNonNegative(nullableFiniteField(obj, 'targetWeightKg', label))
  const repRange = normalizeTemplateRepRange(
    nullableWholeNumber(obj, 'minReps', label),
    nullableWholeNumber(obj, 'maxReps', label),
  )
  const targetRir = targetDurationS == null
    ? sanitizeTargetRir(nullableFiniteField(obj, 'targetRir', label))
    : null
  const setType = targetDurationS == null
    ? normalizePlannedSetType(obj.setType, `${label}.setType`)
    : null
  return {
    id: stringField(obj, 'id', label),
    workoutId: stringField(obj, 'workoutId', label),
    exerciseId: stringField(obj, 'exerciseId', label),
    orderIndex: Math.max(0, Math.round(finiteNumberField(obj, 'orderIndex', label))),
    isFocus: boolField(obj, 'isFocus', label),
    supersetGroup: nullableWholeNumber(obj, 'supersetGroup', label),
    targetSets,
    targetReps: targetDurationS == null ? targetReps : null,
    targetWeightKg: targetDurationS == null ? targetWeightKg : null,
    setType,
    minReps: targetDurationS == null ? repRange.minReps : null,
    maxReps: targetDurationS == null ? repRange.maxReps : null,
    progressionMode:
      targetDurationS == null
        ? obj.progressionMode == null
          ? null
          : oneOf(obj.progressionMode, PROGRESSION_MODE_VALUES, `${label}.progressionMode`)
        : null,
    tempoNotes:
      targetDurationS == null
        ? sanitizeNote(nullableStringField(obj, 'tempoNotes', label))
        : null,
    targetRir,
    targetDurationS,
    roundDurationsS: normalizeBackupRoundSchedule(
      optionalArrayField(obj, 'roundDurationsS', label),
      `${label}.roundDurationsS`,
      targetDurationS,
      targetSets,
      1,
    ),
    roundRestSeconds: normalizeBackupRoundSchedule(
      optionalArrayField(obj, 'roundRestSeconds', label),
      `${label}.roundRestSeconds`,
      targetDurationS,
      targetSets,
      0,
    ),
    warmupSets: targetDurationS == null
      ? normalizeWarmupPrescriptions(
        optionalArrayField(obj, 'warmupSets', label),
        `${label}.warmupSets`,
      )
      : null,
    restSeconds: nullableWholeNumber(obj, 'restSeconds', label),
    progressionAction:
      obj.progressionAction == null
        ? null
        : oneOf(obj.progressionAction, PROGRESSION_ACTION_VALUES, `${label}.progressionAction`),
    progressionReasons: optionalStringArrayField(obj, 'progressionReasons', label),
    selectionReasons: optionalStringArrayField(obj, 'selectionReasons', label),
  }
}

function normalizeBackupSet(value: unknown, label: string): ExerciseSet {
  const obj = asRecord(value, label)
  const isWarmup = boolField(obj, 'isWarmup', label)
  const hasSide = Object.prototype.hasOwnProperty.call(obj, 'side')
  const side = hasSide
    ? obj.side == null
      ? null
      : oneOf(obj.side, EXERCISE_SET_SIDES, `${label}.side`)
    : undefined
  const clean = sanitizeSetFields({
    reps: nullableFiniteField(obj, 'reps', label),
    weightKg: nullableFiniteField(obj, 'weightKg', label),
    durationS: nullableFiniteField(obj, 'durationS', label),
    distanceM: nullableFiniteField(obj, 'distanceM', label),
    incline: nullableFiniteField(obj, 'incline', label),
    resistance: nullableFiniteField(obj, 'resistance', label),
    multiplier: finiteNumberField(obj, 'multiplier', label),
    partialReps: nullableFiniteField(obj, 'partialReps', label),
    ...(hasSide ? { side } : {}),
    rir: nullableFiniteField(obj, 'rir', label),
    setType: normalizeSetType(obj.setType, `${label}.setType`),
  })
  const setType = canonicalSetType(
    { setType: clean.setType, isWarmup, durationS: clean.durationS },
    `${label}.setType`,
  )
  if ((setType === 'drop' || setType === 'myo') && isWarmup) {
    throw new Error(`${label} cannot be both a warm-up and a ${setType} set.`)
  }
  if ((setType === 'drop' || setType === 'myo') && (clean.durationS ?? 0) > 0) {
    throw new Error(`${label} cannot be both timed and a ${setType} set.`)
  }
  return {
    id: stringField(obj, 'id', label),
    workoutExerciseId: stringField(obj, 'workoutExerciseId', label),
    setIndex: Math.max(0, Math.round(finiteNumberField(obj, 'setIndex', label))),
    reps: setType === 'timed' ? null : clean.reps ?? null,
    weightKg: setType === 'timed' ? null : clean.weightKg ?? null,
    durationS: clean.durationS ?? null,
    distanceM: clean.distanceM ?? null,
    incline: clean.incline ?? null,
    resistance: clean.resistance ?? null,
    setType,
    ...(hasSide ? { side: clean.side ?? null } : {}),
    isWarmup: setType === 'warmup',
    note: sanitizeNote(nullableStringField(obj, 'note', label)),
    multiplier: clean.multiplier ?? 1,
    partialReps: setType === 'timed' ? null : clean.partialReps ?? null,
    rir: setType === 'warmup' || setType === 'timed' ? null : clean.rir ?? null,
    hitFailure: optionalBoolField(obj, 'hitFailure', label, false),
    loggedAt: validLoggedAt(finiteNumberField(obj, 'loggedAt', label)),
  }
}

function normalizeBackupSetSegment(value: unknown, label: string): SetSegment {
  const obj = asRecord(value, label)
  const segmentIndex = finiteNumberField(obj, 'segmentIndex', label)
  if (!Number.isInteger(segmentIndex) || segmentIndex < 0) {
    throw new Error(`${label}.segmentIndex must be a non-negative whole number.`)
  }
  const reps = positiveSegmentReps(finiteNumberField(obj, 'reps', label), `${label}.reps`)
  const weightKg = nullableFiniteField(obj, 'weightKg', label)
  const partialReps = nullableFiniteField(obj, 'partialReps', label)
  const rir = nullableFiniteField(obj, 'rir', label)
  const hitFailure = boolField(obj, 'hitFailure', label)
  const restSeconds = nullableFiniteField(obj, 'restSeconds', label)
  validateGroupedBout({ reps, weightKg, partialReps, rir, hitFailure, restSeconds }, label)
  return {
    id: stringField(obj, 'id', label),
    exerciseSetId: stringField(obj, 'exerciseSetId', label),
    segmentIndex,
    reps,
    weightKg,
    partialReps,
    rir,
    hitFailure,
    restSeconds,
    loggedAt: segmentLoggedAt(
      finiteNumberField(obj, 'loggedAt', label),
      0,
      `${label}.loggedAt`,
    ),
  }
}

function normalizeBackupBodyMetric(value: unknown, label: string): BodyMetric {
  const obj = asRecord(value, label)
  return buildBodyMetricRecord(
    {
      loggedAt: finiteNumberField(obj, 'loggedAt', label),
      bodyweightKg: nullableFiniteField(obj, 'bodyweightKg', label),
      bodyFatPct: nullableFiniteField(obj, 'bodyFatPct', label),
      chestCm: nullableFiniteField(obj, 'chestCm', label),
      waistCm: nullableFiniteField(obj, 'waistCm', label),
      hipsCm: nullableFiniteField(obj, 'hipsCm', label),
      armCm: nullableFiniteField(obj, 'armCm', label),
      thighCm: nullableFiniteField(obj, 'thighCm', label),
      note: nullableStringField(obj, 'note', label),
    },
    stringField(obj, 'id', label),
  )
}

function normalizeBackupProgressPhoto(value: unknown, label: string): ProgressPhoto {
  const obj = asRecord(value, label)
  return buildProgressPhotoRecord(
    {
      takenAt: finiteNumberField(obj, 'takenAt', label),
      pose: stringField(obj, 'pose', label) as ProgressPhotoPose,
      imageDataUrl: stringField(obj, 'imageDataUrl', label),
      note: nullableStringField(obj, 'note', label),
    },
    stringField(obj, 'id', label),
    finiteNumberField(obj, 'createdAt', label),
  )
}

function normalizeBackupGymProfile(value: unknown, label: string): GymProfile {
  const obj = asRecord(value, label)
  return {
    id: stringField(obj, 'id', label),
    name: stringField(obj, 'name', label).trim() || 'Gym Profile',
    bodyweightOnly: boolField(obj, 'bodyweightOnly', label),
    loadingIncrementKg: clamp(
      roundKg(optionalFiniteNumberField(obj, 'loadingIncrementKg', label, DEFAULT_PLAN.loadingIncrementKg)),
      0.25,
      50,
    ),
    availableWeightsKg: normalizeAvailableWeights(
      optionalArrayField(obj, 'availableWeightsKg', label),
    ),
    dumbbellWeightsKg: normalizeAvailableWeights(
      optionalArrayField(obj, 'dumbbellWeightsKg', label),
    ),
    kettlebellWeightsKg: normalizeAvailableWeights(
      optionalArrayField(obj, 'kettlebellWeightsKg', label),
    ),
    cableWeightsKg: normalizeAvailableWeights(
      optionalArrayField(obj, 'cableWeightsKg', label),
    ),
    machineWeightsKg: normalizeAvailableWeights(
      optionalArrayField(obj, 'machineWeightsKg', label),
    ),
    bandResistanceKg: normalizeAvailableWeights(
      optionalArrayField(obj, 'bandResistanceKg', label),
    ),
    machineStationProfiles: normalizeMachineStationProfiles(obj.machineStationProfiles),
    barWeightKg: clamp(
      roundKg(optionalFiniteNumberField(obj, 'barWeightKg', label, DEFAULT_PLAN.barWeightKg)),
      1,
      100,
    ),
    availablePlatesKg: normalizeAvailablePlates(
      optionalArrayField(obj, 'availablePlatesKg', label),
    ),
    createdAt: validLoggedAt(finiteNumberField(obj, 'createdAt', label)),
    updatedAt: validLoggedAt(finiteNumberField(obj, 'updatedAt', label)),
  }
}

function normalizeBackupGymEquipment(value: unknown, label: string): GymEquipment {
  const obj = asRecord(value, label)
  return {
    id: stringField(obj, 'id', label),
    gymProfileId: stringField(obj, 'gymProfileId', label),
    equipment: stringField(obj, 'equipment', label).trim(),
  }
}

function normalizeBackupExerciseFeedback(value: unknown, label: string): ExerciseFeedback {
  const obj = asRecord(value, label)
  stringField(obj, 'id', label)
  const rating = nullableFiniteField(obj, 'rating', label)
  const restSeconds = nullableFiniteField(obj, 'restSeconds', label)
  const recommendation =
    obj.recommendation == null
      ? null
      : oneOf(obj.recommendation, EXERCISE_FEEDBACK_RECOMMENDATION_VALUES, `${label}.recommendation`)
  const exerciseId = stringField(obj, 'exerciseId', label).trim()
  if (!exerciseId) throw new Error(`${label}.exerciseId must be a non-empty string.`)
  return {
    id: exerciseFeedbackId(exerciseId),
    exerciseId,
    rating: sanitizeExerciseFeedbackRating(rating),
    recommendation,
    restSeconds: sanitizeExerciseFeedbackRestSeconds(restSeconds),
    createdAt: validLoggedAt(finiteNumberField(obj, 'createdAt', label)),
    updatedAt: validLoggedAt(finiteNumberField(obj, 'updatedAt', label)),
  }
}

function normalizeBackupCustomExercise(value: unknown, label: string): Exercise {
  const obj = asRecord(value, label)
  if (!boolField(obj, 'isCustom', label) || stringField(obj, 'source', label) !== 'user') {
    throw new Error(`${label} must be a user custom exercise.`)
  }
  const category = oneOf(obj.category, CUSTOM_EXERCISE_CATEGORIES, `${label}.category`)
  const rawImages = optionalStringArrayField(obj, 'images', label)
  if (rawImages.length > 0) throw new Error(`${label}.images must be empty for custom exercises.`)
  const rawMuscles = obj.muscles
  if (!Array.isArray(rawMuscles) || rawMuscles.length === 0) {
    throw new Error(`${label}.muscles must contain a primary muscle.`)
  }
  const seen = new Set<number>()
  let primaryMuscleGroupId: number | null = null
  const secondaryMuscleGroupIds: number[] = []
  for (const [index, item] of rawMuscles.entries()) {
    const muscleLabel = `${label}.muscles[${index}]`
    const muscle = asRecord(item, muscleLabel)
    const muscleGroupId = finiteNumberField(muscle, 'muscleGroupId', muscleLabel)
    if (!Number.isInteger(muscleGroupId) || muscleGroupId < 1 || muscleGroupId > 14 || seen.has(muscleGroupId)) {
      throw new Error(`${muscleLabel}.muscleGroupId must be a unique canonical id.`)
    }
    const role = oneOf(muscle.role, ['primary', 'secondary'] as const, `${muscleLabel}.role`)
    const expectedWeight = role === 'primary' ? 1 : 0.5
    const weight = finiteNumberField(muscle, 'weight', muscleLabel)
    if (Math.abs(weight - expectedWeight) > 0.0001) {
      throw new Error(`${muscleLabel}.weight does not match its role.`)
    }
    seen.add(muscleGroupId)
    if (role === 'primary') {
      if (primaryMuscleGroupId != null) throw new Error(`${label} must contain one primary muscle.`)
      primaryMuscleGroupId = muscleGroupId
    } else {
      secondaryMuscleGroupIds.push(muscleGroupId)
    }
  }
  if (primaryMuscleGroupId == null) throw new Error(`${label} must contain one primary muscle.`)
  const bodyweightLoadFraction = Object.prototype.hasOwnProperty.call(obj, 'bodyweightLoadFraction')
    ? normalizeBodyweightLoadFraction(nullableFiniteField(obj, 'bodyweightLoadFraction', label))
    : undefined
  const trackingMetric = Object.prototype.hasOwnProperty.call(obj, 'trackingMetric')
    ? oneOf(obj.trackingMetric, CUSTOM_EXERCISE_TRACKING_METRICS, `${label}.trackingMetric`)
    : undefined
  const laterality = Object.prototype.hasOwnProperty.call(obj, 'laterality')
    ? obj.laterality == null
      ? null
      : oneOf(obj.laterality, CUSTOM_EXERCISE_LATERALITIES, `${label}.laterality`)
    : undefined
  return buildCustomExerciseRecord(
    {
      name: stringField(obj, 'name', label),
      ...(Object.prototype.hasOwnProperty.call(obj, 'note')
        ? { note: optionalNullableStringField(obj, 'note', label) }
        : {}),
      aliases: optionalStringArrayField(obj, 'aliases', label),
      category,
      force: optionalNullableStringField(obj, 'force', label),
      level: oneOf(obj.level, ['beginner', 'intermediate', 'expert'] as const, `${label}.level`),
      mechanic:
        obj.mechanic == null
          ? null
          : oneOf(obj.mechanic, ['compound', 'isolation'] as const, `${label}.mechanic`),
      equipment: optionalNullableStringField(obj, 'equipment', label),
      bodyweightLoadFraction,
      trackingMetric,
      laterality,
      instructions: optionalStringArrayField(obj, 'instructions', label),
      primaryMuscleGroupId,
      secondaryMuscleGroupIds,
    },
    stringField(obj, 'id', label),
  )
}

function ensurePortableCustomExerciseDefinitions(customExercises: readonly Exercise[]): void {
  const customExerciseNames = new Map<string, string>()
  const customExerciseAliases = new Map<string, string>()
  for (const exercise of customExercises) {
    if (!exercise.id.startsWith(CUSTOM_EXERCISE_ID_PREFIX)) {
      throw new Error(`Custom exercise ${exercise.id} does not use the custom_ id prefix.`)
    }
    const normalizedName = normalizeExerciseName(exercise.name)
    if (!normalizedName) throw new Error(`Custom exercise ${exercise.id} must have a name.`)
    const bundledMatch = findBundledExerciseByName(exercise.name)
    if (bundledMatch) {
      throw new Error(`Custom exercise ${exercise.id} duplicates bundled exercise ${bundledMatch.name}.`)
    }
    if (customExerciseNames.has(normalizedName)) {
      throw new Error(`Portable export has duplicate custom exercise name ${exercise.name}.`)
    }
    customExerciseNames.set(normalizedName, exercise.id)
  }
  for (const exercise of customExercises) {
    for (const alias of exercise.aliases ?? []) {
      const normalizedAlias = normalizeExerciseName(alias)
      if (!normalizedAlias) continue
      if (customExerciseNames.has(normalizedAlias)) {
        throw new Error(`Custom exercise alias ${alias} conflicts with a custom exercise name.`)
      }
      if (customExerciseAliases.has(normalizedAlias)) {
        throw new Error(`Portable export has duplicate custom exercise alias ${alias}.`)
      }
      const bundledMatch = findBundledExerciseByName(alias)
      if (bundledMatch) {
        throw new Error(`Custom exercise alias ${alias} matches bundled exercise ${bundledMatch.name}.`)
      }
      customExerciseAliases.set(normalizedAlias, exercise.id)
    }
  }
}

function normalizePortableCustomExercises(value: unknown, label: string): Exercise[] {
  if (value == null) return []
  if (!Array.isArray(value)) throw new Error(`${label}.customExercises must be an array.`)
  const customExercises = value.map((item, index) =>
    normalizeBackupCustomExercise(item, `${label}.customExercises[${index}]`),
  )
  ensureUniqueBackupIds(customExercises, 'portable custom exercise')
  ensurePortableCustomExerciseDefinitions(customExercises)
  return customExercises
}

function ensureCustomExerciseReference(
  exerciseId: string | null | undefined,
  customExerciseIds: ReadonlySet<string>,
  label: string,
): void {
  if (
    typeof exerciseId === 'string' &&
    exerciseId.startsWith(CUSTOM_EXERCISE_ID_PREFIX) &&
    !customExerciseIds.has(exerciseId)
  ) {
    throw new Error(`${label} references missing custom exercise ${exerciseId}.`)
  }
}

function normalizeBackupProgram(value: unknown, label: string): Program {
  const obj = asRecord(value, label)
  const cycleCount = clamp(Math.round(finiteNumberField(obj, 'cycleCount', label)), 1, 52)
  const emphasis = normalizeProgramEmphasis({
    focusMuscleTargets: optionalArrayField(obj, 'focusMuscleTargets', label),
    deprioritizedMuscleGroupIds: optionalArrayField(obj, 'deprioritizedMuscleGroupIds', label),
  })
  return {
    id: stringField(obj, 'id', label),
    name: stringField(obj, 'name', label).trim() || 'Program',
    notes: sanitizeNote(nullableStringField(obj, 'notes', label)),
    status: oneOf(obj.status, PROGRAM_STATUS_VALUES, `${label}.status`),
    source: oneOf(obj.source, PROGRAM_SOURCE_VALUES, `${label}.source`),
    revision: normalizeProgramRevision(nullableWholeNumber(obj, 'revision', label)),
    cycleCount,
    currentCycleIndex: clamp(
      Math.round(finiteNumberField(obj, 'currentCycleIndex', label)),
      0,
      cycleCount - 1,
    ),
    currentTemplateIndex: Math.max(0, Math.round(finiteNumberField(obj, 'currentTemplateIndex', label))),
    workoutsPerWeek: clamp(Math.round(finiteNumberField(obj, 'workoutsPerWeek', label)), 1, 14),
    scheduleDays: uniqueWholeNumbers(
      optionalArrayField(obj, 'scheduleDays', label),
      0,
      6,
      7,
      DEFAULT_PLAN.scheduleDays,
    ),
    sessionDurationMin: clamp(Math.round(finiteNumberField(obj, 'sessionDurationMin', label)), 10, 180),
    trainingSplit: oneOf(obj.trainingSplit, SPLIT_VALUES, `${label}.trainingSplit`),
    goal: oneOf(obj.goal, GOAL_VALUES, `${label}.goal`),
    focusMuscleTargets: emphasis.focusMuscleTargets,
    deprioritizedMuscleGroupIds: emphasis.deprioritizedMuscleGroupIds,
    focusExerciseIds: uniqueStringIds(
      optionalStringArrayField(obj, 'focusExerciseIds', label),
      MAX_FOCUS_EXERCISES,
      [],
    ),
    gymProfileId: optionalNullableStringField(obj, 'gymProfileId', label),
    deloadMode: obj.deloadMode == null ? 'none' : oneOf(obj.deloadMode, PROGRAM_DELOAD_VALUES, `${label}.deloadMode`),
    createdAt: validLoggedAt(finiteNumberField(obj, 'createdAt', label)),
    updatedAt: validLoggedAt(finiteNumberField(obj, 'updatedAt', label)),
  }
}

function normalizeBackupTemplate(value: unknown, label: string): WorkoutTemplate {
  const obj = asRecord(value, label)
  const programId = nullableStringField(obj, 'programId', label)
  const sourceWorkoutId = obj.sourceWorkoutId == null
    ? null
    : stringField(obj, 'sourceWorkoutId', label)
  return {
    id: stringField(obj, 'id', label),
    name: stringField(obj, 'name', label).trim() || 'Template',
    notes: nullableStringField(obj, 'notes', label),
    source: oneOf(obj.source, TEMPLATE_SOURCE_VALUES, `${label}.source`),
    sourceWorkoutId,
    programId,
    programOrderIndex: nullableWholeNumber(obj, 'programOrderIndex', label),
    programRevision:
      programId == null
        ? null
        : normalizeProgramRevision(nullableWholeNumber(obj, 'programRevision', label)),
    isRestDay: optionalBoolField(obj, 'isRestDay', label, false),
    createdAt: validLoggedAt(finiteNumberField(obj, 'createdAt', label)),
    updatedAt: validLoggedAt(finiteNumberField(obj, 'updatedAt', label)),
  }
}

// Prescription fields are normalized byte-for-byte like normalizeBackupWorkoutExercise so a
// from_workout template restores consistently with its origin workout.
function normalizeBackupTemplateExercise(value: unknown, label: string): TemplateExercise {
  const obj = asRecord(value, label)
  const targetSets = nullableWholeNumber(obj, 'targetSets', label)
  const targetDurationS = nullablePositiveField(obj, 'targetDurationS', label)
  const targetReps = nullableWholeNumber(obj, 'targetReps', label)
  const targetWeightKg = sanitizeNonNegative(nullableFiniteField(obj, 'targetWeightKg', label))
  const repRange = normalizeTemplateRepRange(
    nullableWholeNumber(obj, 'minReps', label),
    nullableWholeNumber(obj, 'maxReps', label),
  )
  const targetRir = targetDurationS == null
    ? sanitizeTargetRir(nullableFiniteField(obj, 'targetRir', label))
    : null
  const setType = targetDurationS == null
    ? normalizePlannedSetType(obj.setType, `${label}.setType`)
    : null
  return {
    id: stringField(obj, 'id', label),
    templateId: stringField(obj, 'templateId', label),
    exerciseId: stringField(obj, 'exerciseId', label),
    orderIndex: Math.max(0, Math.round(finiteNumberField(obj, 'orderIndex', label))),
    isFocus: boolField(obj, 'isFocus', label),
    supersetGroup: nullableWholeNumber(obj, 'supersetGroup', label),
    targetSets,
    targetReps: targetDurationS == null ? targetReps : null,
    targetWeightKg: targetDurationS == null ? targetWeightKg : null,
    setType,
    minReps: targetDurationS == null ? repRange.minReps : null,
    maxReps: targetDurationS == null ? repRange.maxReps : null,
    progressionMode:
      targetDurationS == null
        ? obj.progressionMode == null
          ? null
          : oneOf(obj.progressionMode, PROGRESSION_MODE_VALUES, `${label}.progressionMode`)
        : null,
    tempoNotes:
      targetDurationS == null
        ? sanitizeNote(nullableStringField(obj, 'tempoNotes', label))
        : null,
    targetRir,
    targetDurationS,
    roundDurationsS: normalizeBackupRoundSchedule(
      optionalArrayField(obj, 'roundDurationsS', label),
      `${label}.roundDurationsS`,
      targetDurationS,
      targetSets,
      1,
    ),
    roundRestSeconds: normalizeBackupRoundSchedule(
      optionalArrayField(obj, 'roundRestSeconds', label),
      `${label}.roundRestSeconds`,
      targetDurationS,
      targetSets,
      0,
    ),
    warmupSets: targetDurationS == null
      ? normalizeWarmupPrescriptions(
        optionalArrayField(obj, 'warmupSets', label),
        `${label}.warmupSets`,
      )
      : null,
    restSeconds: nullableWholeNumber(obj, 'restSeconds', label),
  }
}

function normalizeBackupProgramCycleOverride(value: unknown, label: string): ProgramCycleOverride {
  const obj = asRecord(value, label)
  const targetSets = nullableWholeNumber(obj, 'targetSets', label)
  const targetDurationS = nullablePositiveField(obj, 'targetDurationS', label)
  const targetReps = nullableWholeNumber(obj, 'targetReps', label)
  const targetWeightKg = sanitizeNonNegative(nullableFiniteField(obj, 'targetWeightKg', label))
  const repRange = normalizeTemplateRepRange(
    nullableWholeNumber(obj, 'minReps', label),
    nullableWholeNumber(obj, 'maxReps', label),
  )
  const targetRir = targetDurationS == null
    ? sanitizeTargetRir(nullableFiniteField(obj, 'targetRir', label))
    : null
  const setType = targetDurationS == null
    ? normalizePlannedSetType(obj.setType, `${label}.setType`)
    : null
  return {
    id: stringField(obj, 'id', label),
    programId: stringField(obj, 'programId', label),
    cycleIndex: Math.max(0, Math.round(finiteNumberField(obj, 'cycleIndex', label))),
    templateExerciseId: stringField(obj, 'templateExerciseId', label),
    exerciseId: obj.exerciseId == null ? null : stringField(obj, 'exerciseId', label),
    targetSets,
    targetReps: targetDurationS == null ? targetReps : null,
    targetWeightKg: targetDurationS == null ? targetWeightKg : null,
    setType,
    minReps: targetDurationS == null ? repRange.minReps : null,
    maxReps: targetDurationS == null ? repRange.maxReps : null,
    progressionMode:
      targetDurationS == null
        ? obj.progressionMode == null
          ? null
          : oneOf(obj.progressionMode, PROGRESSION_MODE_VALUES, `${label}.progressionMode`)
        : null,
    tempoNotes:
      targetDurationS == null
        ? sanitizeNote(nullableStringField(obj, 'tempoNotes', label))
        : null,
    targetRir,
    targetDurationS,
    roundDurationsS: normalizeBackupRoundSchedule(
      optionalArrayField(obj, 'roundDurationsS', label),
      `${label}.roundDurationsS`,
      targetDurationS,
      targetSets,
      1,
    ),
    roundRestSeconds: normalizeBackupRoundSchedule(
      optionalArrayField(obj, 'roundRestSeconds', label),
      `${label}.roundRestSeconds`,
      targetDurationS,
      targetSets,
      0,
    ),
    ...(Object.prototype.hasOwnProperty.call(obj, 'warmupSets')
      ? {
        warmupSets: targetDurationS == null
          ? normalizeWarmupPrescriptions(
            optionalArrayField(obj, 'warmupSets', label),
            `${label}.warmupSets`,
          )
          : null,
      }
      : {}),
    restSeconds: nullableWholeNumber(obj, 'restSeconds', label),
    createdAt: validLoggedAt(finiteNumberField(obj, 'createdAt', label)),
    updatedAt: validLoggedAt(finiteNumberField(obj, 'updatedAt', label)),
  }
}

export function normalizeWorkoutTemplateExport(
  value: unknown,
): HypertrophyOSWorkoutTemplateExport {
  const file = asRecord(value, 'template export')
  if (file.app !== BACKUP_APP) throw new Error('Template file is not a HypertrophyOS file.')
  if (file.kind !== TEMPLATE_EXPORT_KIND) throw new Error('Template file has the wrong kind.')
  if (file.version !== TEMPLATE_EXPORT_VERSION) {
    throw new Error(`Unsupported HypertrophyOS template version: ${String(file.version)}.`)
  }
  const data = asRecord(file.data, 'template export.data')
  const template = normalizeBackupTemplate(data.template, 'template export.data.template')
  const rawExercises = data.templateExercises
  if (!Array.isArray(rawExercises)) {
    throw new Error('template export.data.templateExercises must be an array.')
  }
  const templateExercises = rawExercises.map((item, index) =>
    normalizeBackupTemplateExercise(item, `template export.data.templateExercises[${index}]`),
  )
  ensureUniqueBackupIds(templateExercises, 'template exercise')
  const customExercises = normalizePortableCustomExercises(
    data.customExercises,
    'template export.data',
  )
  const customExerciseIds = new Set(customExercises.map((exercise) => exercise.id))
  for (const te of templateExercises) {
    if (te.templateId !== template.id) {
      throw new Error(`Template export exercise ${te.id} points to a different template.`)
    }
    ensureCustomExerciseReference(
      te.exerciseId,
      customExerciseIds,
      `Template export exercise ${te.id}`,
    )
  }
  return {
    app: BACKUP_APP,
    kind: TEMPLATE_EXPORT_KIND,
    version: TEMPLATE_EXPORT_VERSION,
    exportedAt: validLoggedAt(finiteNumberField(file, 'exportedAt', 'template export')),
    data: { template, templateExercises, customExercises },
  }
}

export function parseWorkoutTemplateExportJson(text: string): HypertrophyOSWorkoutTemplateExport {
  try {
    return normalizeWorkoutTemplateExport(JSON.parse(text) as unknown)
  } catch (err) {
    if (err instanceof SyntaxError) throw new Error('Template file is not valid JSON.')
    throw err
  }
}

export function normalizeProgramExport(value: unknown): HypertrophyOSProgramExport {
  const file = asRecord(value, 'program export')
  if (file.app !== BACKUP_APP) throw new Error('Program file is not a HypertrophyOS file.')
  if (file.kind !== PROGRAM_EXPORT_KIND) throw new Error('Program file has the wrong kind.')
  if (file.version !== PROGRAM_EXPORT_VERSION) {
    throw new Error(`Unsupported HypertrophyOS program version: ${String(file.version)}.`)
  }
  const data = asRecord(file.data, 'program export.data')
  const program = normalizeBackupProgram(data.program, 'program export.data.program')
  const rawTemplates = data.workoutTemplates
  if (!Array.isArray(rawTemplates)) {
    throw new Error('program export.data.workoutTemplates must be an array.')
  }
  const workoutTemplates = rawTemplates.map((item, index) =>
    normalizeBackupTemplate(item, `program export.data.workoutTemplates[${index}]`),
  )
  ensureUniqueBackupIds(workoutTemplates, 'program template')
  if (workoutTemplates.length === 0) {
    throw new Error('Program file needs at least one program day.')
  }
  const templateIds = new Set(workoutTemplates.map((template) => template.id))
  for (const template of workoutTemplates) {
    if (template.programId !== program.id) {
      throw new Error(`Program template ${template.id} points to a different program.`)
    }
    if (template.programOrderIndex == null) {
      throw new Error(`Program template ${template.id} is missing an order index.`)
    }
    if (templateProgramRevision(template) !== programRevisionOf(program)) {
      throw new Error(`Program template ${template.id} is from a different program revision.`)
    }
  }
  const rawExercises = data.templateExercises
  if (!Array.isArray(rawExercises)) {
    throw new Error('program export.data.templateExercises must be an array.')
  }
  const templateExercises = rawExercises.map((item, index) =>
    normalizeBackupTemplateExercise(item, `program export.data.templateExercises[${index}]`),
  )
  ensureUniqueBackupIds(templateExercises, 'program template exercise')
  const customExercises = normalizePortableCustomExercises(
    data.customExercises,
    'program export.data',
  )
  const customExerciseIds = new Set(customExercises.map((exercise) => exercise.id))
  for (const te of templateExercises) {
    if (!templateIds.has(te.templateId)) {
      throw new Error(`Program exercise ${te.id} points to a missing template.`)
    }
    const template = workoutTemplates.find((item) => item.id === te.templateId)
    if (template?.isRestDay === true) {
      throw new Error(`Program rest day ${template.id} cannot contain exercises.`)
    }
    ensureCustomExerciseReference(
      te.exerciseId,
      customExerciseIds,
      `Program export exercise ${te.id}`,
    )
  }
  const exerciseCountByTemplate = new Map<string, number>()
  for (const exercise of templateExercises) {
    exerciseCountByTemplate.set(
      exercise.templateId,
      (exerciseCountByTemplate.get(exercise.templateId) ?? 0) + 1,
    )
  }
  for (const template of workoutTemplates) {
    if (template.isRestDay !== true && (exerciseCountByTemplate.get(template.id) ?? 0) === 0) {
      throw new Error(`Program training day ${template.id} needs at least one exercise.`)
    }
  }
  const templateExerciseById = new Map(templateExercises.map((exercise) => [exercise.id, exercise]))
  const rawOverrides = data.programCycleOverrides
  const programCycleOverrides = rawOverrides == null
    ? []
    : Array.isArray(rawOverrides)
      ? rawOverrides.map((item, index) =>
        normalizeBackupProgramCycleOverride(item, `program export.data.programCycleOverrides[${index}]`),
      )
      : (() => {
        throw new Error('program export.data.programCycleOverrides must be an array.')
      })()
  ensureUniqueBackupIds(programCycleOverrides, 'program cycle override')
  const cycleOverrideKeys = new Set<string>()
  for (const override of programCycleOverrides) {
    if (override.programId !== program.id) {
      throw new Error(`Program cycle override ${override.id} points to a different program.`)
    }
    if (override.cycleIndex >= program.cycleCount) {
      throw new Error(`Program cycle override ${override.id} points to an invalid cycle.`)
    }
    const templateExercise = templateExerciseById.get(override.templateExerciseId)
    if (!templateExercise) {
      throw new Error(`Program cycle override ${override.id} points to a missing template exercise.`)
    }
    const key = `${override.cycleIndex}:${override.templateExerciseId}`
    if (cycleOverrideKeys.has(key)) {
      throw new Error(`Program export has duplicate cycle override for ${key}.`)
    }
    cycleOverrideKeys.add(key)
    ensureCustomExerciseReference(
      override.exerciseId,
      customExerciseIds,
      `Program export cycle override ${override.id}`,
    )
  }
  for (const exerciseId of program.focusExerciseIds ?? []) {
    ensureCustomExerciseReference(
      exerciseId,
      customExerciseIds,
      'Program export focus exercise',
    )
  }
  return {
    app: BACKUP_APP,
    kind: PROGRAM_EXPORT_KIND,
    version: PROGRAM_EXPORT_VERSION,
    exportedAt: validLoggedAt(finiteNumberField(file, 'exportedAt', 'program export')),
    data: { program, workoutTemplates, templateExercises, programCycleOverrides, customExercises },
  }
}

export function parseProgramExportJson(text: string): HypertrophyOSProgramExport {
  try {
    return normalizeProgramExport(JSON.parse(text) as unknown)
  } catch (err) {
    if (err instanceof SyntaxError) throw new Error('Program file is not valid JSON.')
    throw err
  }
}

function ensureUniqueBackupIds<T extends { id: string }>(rows: readonly T[], label: string): void {
  const ids = new Set<string>()
  for (const row of rows) {
    if (ids.has(row.id)) throw new Error(`Backup has duplicate ${label} ${row.id}.`)
    ids.add(row.id)
  }
}

function ensureBackupLinks(data: HypertrophyOSBackup['data']): void {
  ensureUniqueBackupIds(data.workouts, 'workout')
  ensureUniqueBackupIds(data.workoutExercises, 'workout exercise')
  ensureUniqueBackupIds(data.exerciseSets, 'exercise set')
  ensureUniqueBackupIds(data.exerciseSetSegments, 'exercise set segment')
  ensureUniqueBackupIds(data.bodyMetrics, 'body metric')
  ensureUniqueBackupIds(data.progressPhotos, 'progress photo')
  ensureUniqueBackupIds(data.gymProfiles, 'gym profile')
  ensureUniqueBackupIds(data.gymEquipment, 'gym equipment')
  ensureUniqueBackupIds(data.programs, 'program')
  ensureUniqueBackupIds(data.workoutTemplates, 'workout template')
  ensureUniqueBackupIds(data.templateExercises, 'template exercise')
  ensureUniqueBackupIds(data.programCycleOverrides, 'program cycle override')
  ensureUniqueBackupIds(data.exerciseFeedback, 'exercise feedback record')
  ensureUniqueBackupIds(data.customExercises, 'custom exercise')
  const workoutIds = new Set(data.workouts.map((w) => w.id))
  const workoutExerciseIds = new Set(data.workoutExercises.map((we) => we.id))
  const exerciseSetsById = new Map(data.exerciseSets.map((set) => [set.id, set]))
  const gymProfileIds = new Set(data.gymProfiles.map((profile) => profile.id))
  const programIds = new Set(data.programs.map((program) => program.id))
  const templateIds = new Set(data.workoutTemplates.map((t) => t.id))
  const templatesById = new Map(data.workoutTemplates.map((template) => [template.id, template]))
  const feedbackExerciseIds = new Set<string>()
  const customExerciseIds = new Set<string>()
  const customExerciseNames = new Map<string, string>()
  const customExerciseAliases = new Map<string, string>()
  const activePrograms = data.programs.filter((program) => program.status === 'active')
  if (activePrograms.length > 1) throw new Error('Backup has more than one active program.')
  if (data.planConfig.activeGymProfileId != null && !gymProfileIds.has(data.planConfig.activeGymProfileId)) {
    throw new Error(`Plan points to missing gym profile ${data.planConfig.activeGymProfileId}.`)
  }
  for (const program of data.programs) {
    if (program.gymProfileId != null && !gymProfileIds.has(program.gymProfileId)) {
      throw new Error(`Backup program ${program.id} points to a missing gym profile.`)
    }
  }
  for (const template of data.workoutTemplates) {
    if (template.source === 'from_workout') {
      if (template.sourceWorkoutId == null) {
        throw new Error(`Backup template ${template.id} is missing its source workout id.`)
      }
    } else if (template.sourceWorkoutId != null) {
      throw new Error(`Backup non-workout template ${template.id} has source provenance.`)
    }
    if (template.programId != null && !programIds.has(template.programId)) {
      throw new Error(`Backup template ${template.id} points to a missing program.`)
    }
  }
  for (const we of data.workoutExercises) {
    if (!workoutIds.has(we.workoutId)) {
      throw new Error(`Backup exercise ${we.id} points to a missing workout.`)
    }
  }
  for (const workout of data.workouts) {
    const hasProgramProvenance =
      workout.programId != null || workout.programTemplateId != null || workout.programCycleIndex != null
    if (workout.source === 'program') {
      if (workout.programId == null || workout.programTemplateId == null) {
        throw new Error(`Backup program workout ${workout.id} is missing program provenance.`)
      }
    } else if (hasProgramProvenance) {
      throw new Error(`Backup non-program workout ${workout.id} has program provenance.`)
    }
    if (workout.programId != null && !programIds.has(workout.programId)) {
      throw new Error(`Backup workout ${workout.id} points to a missing program.`)
    }
    if (workout.programTemplateId != null && !templateIds.has(workout.programTemplateId)) {
      throw new Error(`Backup workout ${workout.id} points to a missing program template.`)
    }
    if (workout.programTemplateId != null) {
      const programTemplate = templatesById.get(workout.programTemplateId)
      if (workout.programId == null || programTemplate?.programId !== workout.programId) {
        throw new Error(`Backup workout ${workout.id} points outside its program template.`)
      }
    }
  }
  for (const template of data.workoutTemplates) {
    if (template.programId == null) {
      if (template.programOrderIndex != null) {
        throw new Error(`Backup standalone template ${template.id} has a program order.`)
      }
      if (template.isRestDay === true) {
        throw new Error(`Backup standalone template ${template.id} cannot be a rest day.`)
      }
    } else if (template.programOrderIndex == null) {
      throw new Error(`Backup program template ${template.id} is missing an order index.`)
    }
  }
  for (const set of data.exerciseSets) {
    if (!workoutExerciseIds.has(set.workoutExerciseId)) {
      throw new Error(`Backup set ${set.id} points to a missing workout exercise.`)
    }
  }
  const segmentIndexesBySet = new Map<string, number[]>()
  for (const segment of data.exerciseSetSegments) {
    const parent = exerciseSetsById.get(segment.exerciseSetId)
    if (!parent) {
      throw new Error(`Backup set segment ${segment.id} points to a missing set.`)
    }
    if (parent.isWarmup || effectiveSetType(parent) === 'warmup') {
      throw new Error(`Backup set segment ${segment.id} hangs off a warm-up set.`)
    }
    const parentType = effectiveSetType(parent)
    if (parentType !== 'drop' && parentType !== 'myo') {
      throw new Error(`Backup set segment ${segment.id} hangs off a non-grouped set.`)
    }
    if ((parent.durationS ?? 0) > 0) {
      throw new Error(`Backup set segment ${segment.id} hangs off a timed set.`)
    }
    const indexes = segmentIndexesBySet.get(parent.id)
    if (indexes) indexes.push(segment.segmentIndex)
    else segmentIndexesBySet.set(parent.id, [segment.segmentIndex])
  }
  for (const [setId, indexes] of segmentIndexesBySet) {
    const ordered = [...indexes].sort((left, right) => left - right)
    if (ordered.some((segmentIndex, expected) => segmentIndex !== expected)) {
      throw new Error(`Backup set ${setId} has duplicate or non-contiguous segment indexes.`)
    }
  }
  for (const feedback of data.exerciseFeedback) {
    if (feedbackExerciseIds.has(feedback.exerciseId)) {
      throw new Error(`Backup has duplicate exercise feedback for ${feedback.exerciseId}.`)
    }
    feedbackExerciseIds.add(feedback.exerciseId)
  }
  for (const exercise of data.customExercises) {
    if (!exercise.id.startsWith(CUSTOM_EXERCISE_ID_PREFIX)) {
      throw new Error(`Custom exercise ${exercise.id} does not use the custom_ id prefix.`)
    }
    customExerciseIds.add(exercise.id)
    const normalizedName = normalizeExerciseName(exercise.name)
    if (!normalizedName) throw new Error(`Custom exercise ${exercise.id} must have a name.`)
    const bundledMatch = findBundledExerciseByName(exercise.name)
    if (bundledMatch) {
      throw new Error(`Custom exercise ${exercise.id} duplicates bundled exercise ${bundledMatch.name}.`)
    }
    if (customExerciseNames.has(normalizedName)) {
      throw new Error(`Backup has duplicate custom exercise name ${exercise.name}.`)
    }
    customExerciseNames.set(normalizedName, exercise.id)
  }
  for (const exercise of data.customExercises) {
    for (const alias of exercise.aliases ?? []) {
      const normalizedAlias = normalizeExerciseName(alias)
      if (!normalizedAlias) continue
      if (customExerciseNames.has(normalizedAlias)) {
        throw new Error(`Custom exercise alias ${alias} conflicts with a custom exercise name.`)
      }
      if (customExerciseAliases.has(normalizedAlias)) {
        throw new Error(`Backup has duplicate custom exercise alias ${alias}.`)
      }
      const bundledMatch = findBundledExerciseByName(alias)
      if (bundledMatch) {
        throw new Error(`Custom exercise alias ${alias} matches bundled exercise ${bundledMatch.name}.`)
      }
      customExerciseAliases.set(normalizedAlias, exercise.id)
    }
  }
  for (const exerciseId of data.planConfig.focusExerciseIds ?? []) {
    ensureCustomExerciseReference(
      exerciseId,
      customExerciseIds,
      'Backup plan focus exercise',
    )
  }
  for (const [stationIndex, station] of (data.planConfig.machineStationProfiles ?? []).entries()) {
    for (const [exerciseIndex, exerciseId] of station.exerciseIds.entries()) {
      ensureCustomExerciseReference(
        exerciseId,
        customExerciseIds,
        `Backup plan machine station ${stationIndex + 1} exercise ${exerciseIndex + 1}`,
      )
    }
  }
  for (const program of data.programs) {
    for (const exerciseId of program.focusExerciseIds ?? []) {
      ensureCustomExerciseReference(
        exerciseId,
        customExerciseIds,
        `Backup program ${program.id} focus exercise`,
      )
    }
  }
  for (const profile of data.gymProfiles) {
    for (const [stationIndex, station] of (profile.machineStationProfiles ?? []).entries()) {
      for (const [exerciseIndex, exerciseId] of station.exerciseIds.entries()) {
        ensureCustomExerciseReference(
          exerciseId,
          customExerciseIds,
          `Backup gym profile ${profile.id} machine station ${stationIndex + 1} exercise ${exerciseIndex + 1}`,
        )
      }
    }
  }
  for (const we of data.workoutExercises) {
    if (we.exerciseId.startsWith(CUSTOM_EXERCISE_ID_PREFIX) && !customExerciseIds.has(we.exerciseId)) {
      throw new Error(`Backup workout exercise ${we.id} points to a missing custom exercise.`)
    }
  }
  for (const te of data.templateExercises) {
    if (te.exerciseId.startsWith(CUSTOM_EXERCISE_ID_PREFIX) && !customExerciseIds.has(te.exerciseId)) {
      throw new Error(`Backup template exercise ${te.id} points to a missing custom exercise.`)
    }
  }
  for (const feedback of data.exerciseFeedback) {
    if (feedback.exerciseId.startsWith(CUSTOM_EXERCISE_ID_PREFIX) && !customExerciseIds.has(feedback.exerciseId)) {
      throw new Error(`Backup feedback points to a missing custom exercise ${feedback.exerciseId}.`)
    }
  }
  for (const row of data.gymEquipment) {
    if (!gymProfileIds.has(row.gymProfileId)) {
      throw new Error(`Backup gym equipment ${row.id} points to a missing gym profile.`)
    }
  }
  for (const te of data.templateExercises) {
    if (!templateIds.has(te.templateId)) {
      throw new Error(`Backup template exercise ${te.id} points to a missing template.`)
    }
    const template = data.workoutTemplates.find((item) => item.id === te.templateId)
    if (template?.isRestDay === true) {
      throw new Error(`Backup rest day ${template.id} cannot contain exercises.`)
    }
  }
  const templateExerciseById = new Map(data.templateExercises.map((exercise) => [exercise.id, exercise]))
  const cycleOverrideKeys = new Set<string>()
  for (const override of data.programCycleOverrides) {
    const program = data.programs.find((item) => item.id === override.programId)
    if (!program) {
      throw new Error(`Backup program cycle override ${override.id} points to a missing program.`)
    }
    if (override.cycleIndex < 0 || override.cycleIndex >= program.cycleCount) {
      throw new Error(`Backup program cycle override ${override.id} points to an invalid cycle.`)
    }
    const templateExercise = templateExerciseById.get(override.templateExerciseId)
    if (!templateExercise) {
      throw new Error(`Backup program cycle override ${override.id} points to a missing template exercise.`)
    }
    const template = data.workoutTemplates.find((item) => item.id === templateExercise.templateId)
    if (!template || template.programId !== program.id) {
      throw new Error(`Backup program cycle override ${override.id} points outside its program.`)
    }
    if (
      override.exerciseId?.startsWith(CUSTOM_EXERCISE_ID_PREFIX) &&
      !customExerciseIds.has(override.exerciseId)
    ) {
      throw new Error(`Backup cycle override ${override.id} points to a missing custom exercise.`)
    }
    const key = `${override.programId}:${override.cycleIndex}:${override.templateExerciseId}`
    if (cycleOverrideKeys.has(key)) {
      throw new Error(`Backup has duplicate program cycle override for ${key}.`)
    }
    cycleOverrideKeys.add(key)
  }
}

export function normalizeHypertrophyOSBackup(value: unknown): HypertrophyOSBackup {
  const backup = asRecord(value, 'backup')
  if (backup.app !== BACKUP_APP) throw new Error('Backup is not a HypertrophyOS file.')
  // Membership check, not equality: every shipped version must stay restorable. v1 files predate
  // workout templates and have no template arrays, so they normalize to empty (coalesced below).
  if (
    typeof backup.version !== 'number' ||
    !(ACCEPTED_BACKUP_VERSIONS as readonly number[]).includes(backup.version)
  ) {
    throw new Error(`Unsupported HypertrophyOS backup version: ${String(backup.version)}.`)
  }
  const data = asRecord(backup.data, 'backup.data')
  const normalized: HypertrophyOSBackup = {
    app: BACKUP_APP,
    version: BACKUP_VERSION,
    exportedAt: validLoggedAt(finiteNumberField(backup, 'exportedAt', 'backup')),
    data: {
      settings: normalizeBackupSettings(requiredField(data, 'settings', 'backup.data')),
      planConfig: normalizeBackupPlan(requiredField(data, 'planConfig', 'backup.data')),
      workouts: tableArray(data, 'workouts', normalizeBackupWorkout),
      workoutExercises: tableArray(data, 'workoutExercises', normalizeBackupWorkoutExercise),
      exerciseSets: tableArray(data, 'exerciseSets', normalizeBackupSet),
      exerciseSetSegments: backup.version >= BACKUP_TABLE_INTRODUCED_IN_VERSION.exerciseSetSegments
        ? versionedBackupTableArray(
          data,
          'exerciseSetSegments',
          normalizeBackupSetSegment,
          backup.version,
        )
        : [],
      bodyMetrics: tableArray(data, 'bodyMetrics', normalizeBackupBodyMetric),
      progressPhotos: versionedBackupTableArray(
        data,
        'progressPhotos',
        normalizeBackupProgressPhoto,
        backup.version,
      ),
      gymProfiles: versionedBackupTableArray(
        data,
        'gymProfiles',
        normalizeBackupGymProfile,
        backup.version,
      ),
      gymEquipment: versionedBackupTableArray(
        data,
        'gymEquipment',
        normalizeBackupGymEquipment,
        backup.version,
      ),
      programs: versionedBackupTableArray(data, 'programs', normalizeBackupProgram, backup.version),
      workoutTemplates: versionedBackupTableArray(
        data,
        'workoutTemplates',
        normalizeBackupTemplate,
        backup.version,
      ),
      templateExercises: versionedBackupTableArray(
        data,
        'templateExercises',
        normalizeBackupTemplateExercise,
        backup.version,
      ),
      programCycleOverrides: versionedBackupTableArray(
        data,
        'programCycleOverrides',
        normalizeBackupProgramCycleOverride,
        backup.version,
      ),
      exerciseFeedback: versionedBackupTableArray(
        data,
        'exerciseFeedback',
        normalizeBackupExerciseFeedback,
        backup.version,
      ),
      customExercises: versionedBackupTableArray(
        data,
        'customExercises',
        normalizeBackupCustomExercise,
        backup.version,
      ),
    },
  }
  ensureBackupLinks(normalized.data)
  return normalized
}

export function parseHypertrophyOSBackupJson(text: string): HypertrophyOSBackup {
  try {
    return normalizeHypertrophyOSBackup(JSON.parse(text) as unknown)
  } catch (err) {
    if (err instanceof SyntaxError) throw new Error('Backup file is not valid JSON.')
    throw err
  }
}

export async function exportHypertrophyOSBackup(): Promise<string> {
  const [
    settings,
    planConfig,
    workouts,
    workoutExercises,
    exerciseSets,
    exerciseSetSegments,
    bodyMetrics,
    progressPhotos,
    gymProfiles,
    gymEquipment,
    programs,
    workoutTemplates,
    templateExercises,
    programCycleOverrides,
    exerciseFeedback,
    customExercises,
  ] = await db.transaction('r', [
    db.settings,
    db.planConfig,
    db.workouts,
    db.workoutExercises,
    db.exerciseSets,
    db.exerciseSetSegments,
    db.bodyMetrics,
    db.progressPhotos,
    db.gymProfiles,
    db.gymEquipment,
    db.programs,
    db.workoutTemplates,
    db.templateExercises,
    db.programCycleOverrides,
    db.exerciseFeedback,
    db.customExercises,
  ], () => Promise.all([
    // Every source read belongs to one snapshot, including absent singleton defaults.
    // Formatting below stays outside the transaction so it does not hold up writers.
    getSettings({ createIfMissing: false }),
    getPlanConfig({ createIfMissing: false }),
    db.workouts.toArray(),
    db.workoutExercises.toArray(),
    db.exerciseSets.toArray(),
    db.exerciseSetSegments.toArray(),
    db.bodyMetrics.toArray(),
    db.progressPhotos.toArray(),
    db.gymProfiles.toArray(),
    db.gymEquipment.toArray(),
    db.programs.toArray(),
    db.workoutTemplates.toArray(),
    db.templateExercises.toArray(),
    db.programCycleOverrides.toArray(),
    db.exerciseFeedback.toArray(),
    db.customExercises.toArray(),
  ]))

  const backup: HypertrophyOSBackup = {
    app: BACKUP_APP,
    version: BACKUP_VERSION,
    exportedAt: Date.now(),
    data: {
      settings,
      planConfig,
      workouts: workouts.map((workout) => ({
        ...workout,
        generationReasons: workout.generationReasons ?? [],
      })).sort(
        (a, b) =>
          (a.startedAt ?? a.completedAt ?? 0) - (b.startedAt ?? b.completedAt ?? 0) ||
          a.id.localeCompare(b.id),
      ),
      workoutExercises: workoutExercises.map((workoutExercise) => ({
        ...workoutExercise,
        selectionReasons: workoutExercise.selectionReasons ?? [],
      })).sort(
        (a, b) =>
          a.workoutId.localeCompare(b.workoutId) ||
          a.orderIndex - b.orderIndex ||
          a.id.localeCompare(b.id),
      ),
      exerciseSets: exerciseSets.map((set) => {
        const setType = effectiveSetType(set)
        return {
          ...set,
          setType,
          isWarmup: setType === 'warmup',
          note: sanitizeNote(set.note),
          rir: setType === 'warmup' || setType === 'timed' ? null : set.rir,
        }
      }).sort(
        (a, b) =>
          a.loggedAt - b.loggedAt ||
          a.workoutExerciseId.localeCompare(b.workoutExerciseId) ||
          a.setIndex - b.setIndex ||
          a.id.localeCompare(b.id),
      ),
      exerciseSetSegments: exerciseSetSegments.sort(
        (left, right) =>
          left.exerciseSetId.localeCompare(right.exerciseSetId) ||
          left.segmentIndex - right.segmentIndex ||
          left.id.localeCompare(right.id),
      ),
      bodyMetrics: bodyMetrics.sort((a, b) => a.loggedAt - b.loggedAt || a.id.localeCompare(b.id)),
      progressPhotos: progressPhotos.sort((a, b) => a.takenAt - b.takenAt || a.id.localeCompare(b.id)),
      gymProfiles: gymProfiles.map((profile) => ({
        ...profile,
        bandResistanceKg: profile.bandResistanceKg ?? [],
        machineStationProfiles: normalizeMachineStationProfiles(profile.machineStationProfiles),
      })).sort((a, b) => a.updatedAt - b.updatedAt || a.id.localeCompare(b.id)),
      gymEquipment: gymEquipment.sort(
        (a, b) =>
          a.gymProfileId.localeCompare(b.gymProfileId) ||
          a.equipment.localeCompare(b.equipment) ||
          a.id.localeCompare(b.id),
      ),
      programs: programs.map(withNormalizedProgramEmphasis).sort(
        (a, b) => a.updatedAt - b.updatedAt || a.id.localeCompare(b.id),
      ),
      workoutTemplates: workoutTemplates.map((template) => ({
        ...template,
        programRevision:
          template.programId == null ? null : normalizeProgramRevision(template.programRevision),
        isRestDay: template.programId == null ? false : template.isRestDay === true,
      })).sort(
        (a, b) => a.updatedAt - b.updatedAt || a.id.localeCompare(b.id),
      ),
      templateExercises: templateExercises.sort(
        (a, b) =>
          a.templateId.localeCompare(b.templateId) ||
          a.orderIndex - b.orderIndex ||
          a.id.localeCompare(b.id),
      ),
      programCycleOverrides: programCycleOverrides.sort(
        (a, b) =>
          a.programId.localeCompare(b.programId) ||
          a.cycleIndex - b.cycleIndex ||
          a.templateExerciseId.localeCompare(b.templateExerciseId) ||
          a.id.localeCompare(b.id),
      ),
      exerciseFeedback: exerciseFeedback.map((feedback) => ({
        ...feedback,
        restSeconds: feedback.restSeconds ?? null,
      })).sort(
        (a, b) => a.updatedAt - b.updatedAt || a.exerciseId.localeCompare(b.exerciseId),
      ),
      customExercises: customExercises.sort((a, b) => a.name.localeCompare(b.name) || a.id.localeCompare(b.id)),
    },
  }
  return `${JSON.stringify(backup, null, 2)}\n`
}

export async function restoreHypertrophyOSBackup(text: string): Promise<BackupRestoreResult> {
  const backup = parseHypertrophyOSBackupJson(text)
  const {
    settings,
    planConfig,
    workouts,
    workoutExercises,
    exerciseSets,
    exerciseSetSegments,
    bodyMetrics,
    progressPhotos,
    gymProfiles,
    gymEquipment,
    programs,
    workoutTemplates,
    templateExercises,
    programCycleOverrides,
    exerciseFeedback,
    customExercises,
  } = backup.data
  const latestBodyweightMetric = latestBodyweightMetricAt(
    [...bodyMetrics].sort(
      (a, b) => b.loggedAt - a.loggedAt || b.id.localeCompare(a.id),
    ),
    Date.now(),
  )
  const settingsToRestore = latestBodyweightMetric?.bodyweightKg == null
    ? settings
    : { ...settings, bodyweightKg: latestBodyweightMetric.bodyweightKg }

  await db.transaction(
    'rw',
    [
      db.settings,
      db.planConfig,
      db.workouts,
      db.workoutExercises,
      db.exerciseSets,
      db.exerciseSetSegments,
      db.bodyMetrics,
      db.progressPhotos,
      db.gymProfiles,
      db.gymEquipment,
      db.programs,
      db.workoutTemplates,
      db.templateExercises,
      db.programCycleOverrides,
      db.exerciseFeedback,
      db.customExercises,
    ],
    async () => {
      await db.exerciseSetSegments.clear()
      await db.exerciseSets.clear()
      await db.workoutExercises.clear()
      await db.workouts.clear()
      await db.bodyMetrics.clear()
      await db.progressPhotos.clear()
      await db.gymEquipment.clear()
      await db.gymProfiles.clear()
      await db.programs.clear()
      await db.templateExercises.clear()
      await db.programCycleOverrides.clear()
      await db.exerciseFeedback.clear()
      await db.customExercises.clear()
      await db.workoutTemplates.clear()
      await db.settings.clear()
      await db.planConfig.clear()
      await db.settings.put(settingsToRestore)
      await db.planConfig.put(planConfig)
      if (workouts.length > 0) await db.workouts.bulkPut(workouts)
      if (workoutExercises.length > 0) await db.workoutExercises.bulkPut(workoutExercises)
      if (exerciseSets.length > 0) await db.exerciseSets.bulkPut(exerciseSets)
      if (exerciseSetSegments.length > 0) {
        await db.exerciseSetSegments.bulkPut(exerciseSetSegments)
      }
      if (bodyMetrics.length > 0) await db.bodyMetrics.bulkPut(bodyMetrics)
      if (progressPhotos.length > 0) await db.progressPhotos.bulkPut(progressPhotos)
      if (gymProfiles.length > 0) await db.gymProfiles.bulkPut(gymProfiles)
      if (gymEquipment.length > 0) await db.gymEquipment.bulkPut(gymEquipment)
      if (programs.length > 0) await db.programs.bulkPut(programs)
      if (workoutTemplates.length > 0) await db.workoutTemplates.bulkPut(workoutTemplates)
      if (templateExercises.length > 0) await db.templateExercises.bulkPut(templateExercises)
      if (programCycleOverrides.length > 0) await db.programCycleOverrides.bulkPut(programCycleOverrides)
      if (exerciseFeedback.length > 0) await db.exerciseFeedback.bulkPut(exerciseFeedback)
      if (customExercises.length > 0) await db.customExercises.bulkPut(customExercises)
    },
  )
  hydrateCustomExercises(customExercises)

  return {
    workoutsRestored: workouts.length,
    workoutExercisesRestored: workoutExercises.length,
    setsRestored: exerciseSets.length,
    setSegmentsRestored: exerciseSetSegments.length,
    bodyMetricsRestored: bodyMetrics.length,
    progressPhotosRestored: progressPhotos.length,
    gymProfilesRestored: gymProfiles.length,
    gymEquipmentRestored: gymEquipment.length,
    programsRestored: programs.length,
    templatesRestored: workoutTemplates.length,
    templateExercisesRestored: templateExercises.length,
    programCycleOverridesRestored: programCycleOverrides.length,
    exerciseFeedbackRestored: exerciseFeedback.length,
    customExercisesRestored: customExercises.length,
  }
}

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
    rir: null,
    hitFailure: false,
    loggedAt: r.loggedAt,
  }
}

function sessionName(names: string[]): string {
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
