import { clamp,sanitizeFinite,sanitizeNonNegative,sanitizeMultiplier } from '../../lib/num'
import {
normalizeSetType
} from '../../lib/setType'
import { normalizeExerciseSetSide } from '../../lib/laterality'
import type {
Workout,
WorkoutExercise,
ExerciseSet,
SetSegment,
BodyMetric,
ProgressPhoto,GymProfile,
GymEquipment,
Settings,
PlanConfig,WorkoutTemplate,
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
WarmupSetPrescription
} from '../../types'


export const BACKUP_APP = 'HypertrophyOS'
export const BACKUP_VERSION = 9
// Restore accepts every shipped backup version; export always writes the current one. v1 files
// predate workout templates; v1/v2 files predate gym profiles; v1/v2/v3 files predate progress
// photos; v1-v4 files predate exercise feedback; v1-v5 files predate custom exercises; v1-v6
// files predate generator explanations; v1-v7 files predate cycle-only exercise replacements;
// v1-v8 files predate normalized drop/myo child bouts. Missing table arrays default to empty only
// before the version that introduced them; after introduction, the key is required.
export const ACCEPTED_BACKUP_VERSIONS = [1, 2, 3, 4, 5, 6, 7, 8, 9] as const
export const BACKUP_TABLE_INTRODUCED_IN_VERSION = {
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
export const TEMPLATE_EXPORT_KIND = 'workout_template'
export const TEMPLATE_EXPORT_VERSION = 1
export const PROGRAM_EXPORT_KIND = 'program'
export const PROGRAM_EXPORT_VERSION = 1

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

export const TEMPLATE_SOURCE_VALUES: TemplateSource[] = ['manual', 'from_workout', 'generated']
export const PROGRAM_STATUS_VALUES: ProgramStatus[] = ['active', 'library', 'completed', 'archived']
export const PROGRAM_SOURCE_VALUES: ProgramSource[] = ['manual', 'generated', 'imported']
export const PROGRAM_DELOAD_VALUES: ProgramDeloadMode[] = ['none', 'first_cycle', 'last_cycle']
export const EXERCISE_FEEDBACK_RECOMMENDATION_VALUES: ExerciseFeedbackRecommendation[] = [
  'more',
  'less',
  'exclude',
]

export function copyRoundSchedule(values: number[] | null | undefined): number[] | null {
  return values == null ? null : [...values]
}

export function copyWarmupPrescriptions(
  values: WarmupSetPrescription[] | null | undefined,
): WarmupSetPrescription[] | null {
  return values == null ? null : values.map((value) => ({ ...value }))
}

/** Normalize the numeric fields of a set patch so NaN/Infinity/negatives never persist. */
export function sanitizeSetFields(p: Partial<ExerciseSet>): Partial<ExerciseSet> {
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

export function withoutUndefinedFields<T extends object>(patch: T): Partial<T> {
  return Object.fromEntries(
    Object.entries(patch).filter(([, value]) => value !== undefined),
  ) as Partial<T>
}

/** A logged-at timestamp must be a positive epoch-ms; 0/negative/NaN fall back to now. */
export function validLoggedAt(v: number | null | undefined): number {
  const t = sanitizeNonNegative(v)
  return t != null && t > 0 ? t : Date.now()
}

export function sanitizeRange(v: number | null | undefined, max: number): number | null {
  const n = sanitizeNonNegative(v)
  return n == null ? null : clamp(n, 0, max)
}

export function sanitizeWholeNonNegative(v: number | null | undefined): number | null {
  const n = sanitizeNonNegative(v)
  return n == null ? null : Math.round(n)
}

export function sanitizeWholeRange(v: number | null | undefined, max: number): number | null {
  const n = sanitizeWholeNonNegative(v)
  return n == null ? null : clamp(n, 0, max)
}

export function sanitizeTargetRir(v: number | null | undefined): number | null {
  return sanitizeWholeRange(v, 10)
}

export function sanitizeNote(v: string | null | undefined): string | null {
  return typeof v === 'string' ? v.trim() || null : null
}

export type TimedPrescriptionFields = Pick<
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
export function canonicalTimedPrescriptionFields(source: TimedPrescriptionFields): TimedPrescriptionFields {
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
