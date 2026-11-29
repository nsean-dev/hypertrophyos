import { PROGRAM_REP_SCHEME_VALUES } from '../../engines/repScheme'
import {
DEFAULT_PLAN,
MAX_FOCUS_EXERCISES
} from '../db'
import {
findBundledExerciseByName,
normalizeExerciseName
} from '../content'
import { clamp,sanitizeNonNegative } from '../../lib/num'
import {
canonicalSetType,normalizeSetType
} from '../../lib/setType'
import { normalizeLimitationTags } from '../../lib/limitations'
import { normalizeMachineStationProfiles } from '../../lib/machineStations'
import { normalizeBodyweightLoadFraction } from '../../lib/bodyweightLoad'
import { EXERCISE_SET_SIDES } from '../../lib/laterality'
import {
buildCustomExerciseRecord,
CUSTOM_EXERCISE_CATEGORIES,
CUSTOM_EXERCISE_ID_PREFIX,
CUSTOM_EXERCISE_LATERALITIES,
CUSTOM_EXERCISE_TRACKING_METRICS
} from '../../lib/customExercise'
import {
normalizePlannedSetType,
validateGroupedBout
} from '../../lib/groupedSet'
import {
normalizeProgramEmphasis
} from '../../lib/programEmphasis'
import type {
Workout,
WorkoutExercise,
ExerciseSet,
SetSegment,
BodyMetric,
ProgressPhoto,
ProgressPhotoPose,
GymProfile,
GymEquipment,PlanConfig,WorkoutTemplate,
TemplateExercise,
ProgramCycleOverride,Program,ExerciseFeedback,Exercise,
WarmupSetPrescription
} from '../../types'
import { ensureUniqueBackupIds } from './backup'
import { EXPERIENCE_VALUES,FITNESS_DISCIPLINE_VALUES,GOAL_VALUES,PROGRESSION_ACTION_VALUES,PROGRESSION_MODE_VALUES,SPLIT_VALUES,VARIABILITY_VALUES,asRecord,boolField,finiteNumberField,normalizeAvailablePlates,normalizeAvailableWeights,normalizePlanFocusTargets,nullableFiniteField,nullableStringField,oneOf,optionalArrayField,optionalBoolField,optionalFiniteNumberField,optionalNullableStringField,optionalStringArrayField,roundKg,singletonIdField,stringField,uniqueStringIds,uniqueWholeNumbers } from './backupFields'
import { buildBodyMetricRecord,buildProgressPhotoRecord } from './body'
import { exerciseFeedbackId,sanitizeExerciseFeedbackRating,sanitizeExerciseFeedbackRestSeconds } from './exerciseFeedback'
import { positiveSegmentReps,segmentLoggedAt } from './sets'
import { BACKUP_APP,EXERCISE_FEEDBACK_RECOMMENDATION_VALUES,PROGRAM_DELOAD_VALUES,PROGRAM_EXPORT_KIND,PROGRAM_EXPORT_VERSION,PROGRAM_SOURCE_VALUES,PROGRAM_STATUS_VALUES,TEMPLATE_EXPORT_KIND,TEMPLATE_EXPORT_VERSION,TEMPLATE_SOURCE_VALUES,sanitizeNote,sanitizeSetFields,sanitizeTargetRir,validLoggedAt } from './shared'
import type { HypertrophyOSProgramExport,HypertrophyOSWorkoutTemplateExport } from './shared'
import { normalizeTemplateRepRange,normalizeTemplateRoundSchedule } from './templatePrescriptions'
import { normalizeProgramRevision,programRevisionOf,templateProgramRevision } from './templateRecords'

export function normalizeBackupPlan(value: unknown): PlanConfig {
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
    ...(obj.equipmentPreference == null
      ? {}
      : { equipmentPreference: oneOf(obj.equipmentPreference, ['free_weights', 'machines'] as const, 'backup.data.planConfig.equipmentPreference') }),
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

export function normalizeBackupWorkout(value: unknown, label: string): Workout {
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
export function normalizeWarmupPrescriptions(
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

export function normalizeBackupWorkoutExercise(value: unknown, label: string): WorkoutExercise {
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

export function normalizeBackupSet(value: unknown, label: string): ExerciseSet {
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

export function normalizeBackupSetSegment(value: unknown, label: string): SetSegment {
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

export function normalizeBackupBodyMetric(value: unknown, label: string): BodyMetric {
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

export function normalizeBackupProgressPhoto(value: unknown, label: string): ProgressPhoto {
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

export function normalizeBackupGymProfile(value: unknown, label: string): GymProfile {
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

export function normalizeBackupGymEquipment(value: unknown, label: string): GymEquipment {
  const obj = asRecord(value, label)
  return {
    id: stringField(obj, 'id', label),
    gymProfileId: stringField(obj, 'gymProfileId', label),
    equipment: stringField(obj, 'equipment', label).trim(),
  }
}

export function normalizeBackupExerciseFeedback(value: unknown, label: string): ExerciseFeedback {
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

export function normalizeBackupCustomExercise(value: unknown, label: string): Exercise {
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

export function ensurePortableCustomExerciseDefinitions(customExercises: readonly Exercise[]): void {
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

export function ensureCustomExerciseReference(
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

export function normalizeBackupProgram(value: unknown, label: string): Program {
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
    // Optional: legacy rows/backups omit it (static), and stay byte-identical on round trip.
    ...(obj.repScheme == null
      ? {}
      : { repScheme: oneOf(obj.repScheme, PROGRAM_REP_SCHEME_VALUES, `${label}.repScheme`) }),
    ...(obj.rirRamp == null ? {} : { rirRamp: boolField(obj, 'rirRamp', label) }),
    createdAt: validLoggedAt(finiteNumberField(obj, 'createdAt', label)),
    updatedAt: validLoggedAt(finiteNumberField(obj, 'updatedAt', label)),
  }
}

export function normalizeBackupTemplate(value: unknown, label: string): WorkoutTemplate {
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
export function normalizeBackupTemplateExercise(value: unknown, label: string): TemplateExercise {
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

export function normalizeBackupProgramCycleOverride(value: unknown, label: string): ProgramCycleOverride {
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
