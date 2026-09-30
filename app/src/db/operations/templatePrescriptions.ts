import {
newId
} from '../db'
import { clamp } from '../../lib/num'
import {
normalizePlannedSetType
} from '../../lib/groupedSet'
import type {
WorkoutExercise,TemplateExercise,
ProgramCycleOverride,WarmupSetPrescription,
ProgressionMode
} from '../../types'
import { normalizeWarmupPrescriptions } from './backupNormalize'
import { canonicalTimedPrescriptionFields,copyRoundSchedule,copyWarmupPrescriptions,sanitizeNote } from './shared'
import type { BuilderOptions } from './templateRecords'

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

export function normalizeTemplatePrescriptionWhole(
  value: number | null,
  label: string,
  minimum: number,
): number | null {
  if (value == null) return null
  if (!Number.isFinite(value)) throw new Error(`${label} must be finite.`)
  return Math.max(minimum, Math.round(value))
}

export function normalizeTemplatePrescriptionWeight(value: number | null): number | null {
  if (value == null) return null
  if (!Number.isFinite(value)) throw new Error('targetWeightKg must be finite.')
  return Math.max(0, value)
}

export function normalizeTemplateSetType(
  value: TemplateExercisePrescriptionPatch['setType'],
): TemplateExercise['setType'] {
  return normalizePlannedSetType(value)
}

export function normalizeTemplateProgressionMode(value: ProgressionMode | null | undefined): ProgressionMode | null {
  if (value == null) return null
  if (value !== 'reps_first' && value !== 'weight_first') {
    throw new Error('progressionMode must be reps_first or weight_first.')
  }
  return value
}

export function normalizeTemplateTempoNotes(value: string | null | undefined): string | null {
  if (value == null) return null
  if (typeof value !== 'string') throw new Error('tempoNotes must be a string or null.')
  return sanitizeNote(value)
}

export function normalizeTemplateRepBound(value: number | null | undefined, label: string): number | null {
  if (value == null) return null
  if (!Number.isFinite(value)) throw new Error(`${label} must be finite.`)
  return Math.max(1, Math.round(value))
}

export function normalizeTemplateRepRange(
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

export function normalizeTemplatePrescriptionRir(value: number | null): number | null {
  if (value == null) return null
  if (!Number.isFinite(value)) throw new Error('targetRir must be finite.')
  return clamp(Math.round(value), 0, 10)
}

export function normalizeTemplatePrescriptionDuration(value: number | null): number | null {
  if (value == null) return null
  if (!Number.isFinite(value) || value <= 0) {
    throw new Error('targetDurationS must be a positive finite number.')
  }
  return Math.max(1, Math.round(value))
}

export function normalizeTemplateRoundSchedule(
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

export function clearIncompatibleTemplateRoundSchedules(next: TemplateExercise): void {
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

export type ProgramCycleOverrideFields = Pick<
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

export function programCycleOverrideFieldsFromTemplate(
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

export function sameNumberArray(left: number[] | null, right: number[] | null): boolean {
  return left === right || (
    left != null &&
    right != null &&
    left.length === right.length &&
    left.every((value, index) => value === right[index])
  )
}

export function sameWarmupPrescriptions(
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

export function sameProgramCycleOverrideFields(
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

export function indexProgramCycleOverrides(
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
