import {
db,getSettings,
getPlanConfig
} from '../db'
import {
findBundledExerciseByName,
normalizeExerciseName,hydrateCustomExercises
} from '../content'
import {
effectiveSetType
} from '../../lib/setType'
import { normalizeMachineStationProfiles } from '../../lib/machineStations'
import { endRestSession } from '../../lib/restSession'
import {
CUSTOM_EXERCISE_ID_PREFIX
} from '../../lib/customExercise'
import { asRecord,finiteNumberField,normalizeBackupSettings,requiredField,tableArray,versionedBackupTableArray } from './backupFields'
import { ensureCustomExerciseReference,normalizeBackupBodyMetric,normalizeBackupCustomExercise,normalizeBackupExerciseFeedback,normalizeBackupGymEquipment,normalizeBackupGymProfile,normalizeBackupPlan,normalizeBackupProgram,normalizeBackupProgramCycleOverride,normalizeBackupProgressPhoto,normalizeBackupSet,normalizeBackupSetSegment,normalizeBackupTemplate,normalizeBackupTemplateExercise,normalizeBackupWorkout,normalizeBackupWorkoutExercise } from './backupNormalize'
import { latestBodyweightMetricAt } from './body'
import { withNormalizedProgramEmphasis } from './programs'
import { ACCEPTED_BACKUP_VERSIONS,BACKUP_APP,BACKUP_TABLE_INTRODUCED_IN_VERSION,BACKUP_VERSION,sanitizeNote,validLoggedAt } from './shared'
import type { BackupRestoreResult,HypertrophyOSBackup } from './shared'
import { normalizeProgramRevision } from './templateRecords'

export function ensureUniqueBackupIds<T extends { id: string }>(rows: readonly T[], label: string): void {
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
  // Only a committed replacement invalidates the old session; native calls stay outside Dexie.
  await endRestSession()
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
