import {
db,getPlanConfig
} from '../db'
import {
getExercise as getExerciseContent,upsertCustomExercise
} from '../content'
import { clamp } from '../../lib/num'
import { filterRowsAt } from '../../lib/historyTime'
import { effectiveRepCredit } from '../../lib/reps'
import {
CUSTOM_EXERCISE_ID_PREFIX
} from '../../lib/customExercise'
import {
GENERATOR_CONFIG,loadingConstraintsForExercise
} from '../../engines/generator'
import {
recommendProgression,
type ProgressionRecommendation,
type ProgressionSetPerformance,
} from '../../engines/progression'
import {
resolveOnDemandWorkout
} from '../../lib/onDemandWorkouts'
import type {
Workout,
WorkoutExercise,
ExerciseSet,PlanConfig,WorkoutTemplate,
TemplateExercise,
ProgramCycleOverride,Program,Exercise
} from '../../types'
import { ensurePortableCustomExerciseDefinitions,parseProgramExportJson,parseWorkoutTemplateExportJson } from './backupNormalize'
import { assertPersistedCustomExerciseBatchNamesAvailable } from './customExercises'
import { generateAndCreateWorkout } from './generatedWorkouts'
import { assertGymProfileExists } from './gymProfiles'
import { listCurrentProgramTemplates,withNormalizedProgramEmphasis } from './programs'
import { BACKUP_APP,PROGRAM_EXPORT_KIND,PROGRAM_EXPORT_VERSION,TEMPLATE_EXPORT_KIND,TEMPLATE_EXPORT_VERSION,canonicalTimedPrescriptionFields } from './shared'
import type { HypertrophyOSProgramExport,HypertrophyOSWorkoutTemplateExport } from './shared'
import { applyProgramCycleOverride,applyProgramCycleOverrides,applyProgramTemplateExercisePrescriptionScope,applyTemplateExercisePrescription,buildProgramCycleOverrideRecord,buildReplacedTemplateExercise,indexProgramCycleOverrides,programCycleOverrideFieldsFromTemplate,sameProgramCycleOverrideFields } from './templatePrescriptions'
import type { ProgramPrescriptionScope,TemplateExercisePrescriptionPatch } from './templatePrescriptions'
import { buildDuplicatedProgramRecords,buildDuplicatedTemplateRecords,buildImportedProgramRecords,buildImportedTemplateRecords,buildOnDemandWorkoutRecords,buildTemplateFromWorkout,buildWorkoutRecordsFromTemplate,copyExerciseRecord,isCurrentProgramTemplate,moveTemplateExerciseInList,programRevisionOf,removeProgramTemplateExerciseFromList,removeTemplateExerciseFromList } from './templateRecords'

export interface TemplateSummary {
  template: WorkoutTemplate
  exerciseCount: number
  /** Always returned by listTemplateSummaries; optional for older callers and summary fixtures. */
  templateExercises?: TemplateExercise[]
}

/** Templates with ordered exercise previews from one consistent templates/slots read transaction. */
export async function listTemplateSummaries(): Promise<TemplateSummary[]> {
  return db.transaction('r', db.workoutTemplates, db.templateExercises, async () => {
    const templates = (await db.workoutTemplates.orderBy('updatedAt').reverse().toArray()).filter(
      (template) => template.programId == null,
    )
    if (templates.length === 0) return []
    const slotsByTemplate = new Map<string, TemplateExercise[]>()
    for (const slot of await db.templateExercises.toArray()) {
      const slots = slotsByTemplate.get(slot.templateId) ?? []
      slots.push(slot)
      slotsByTemplate.set(slot.templateId, slots)
    }
    return templates.map((template) => {
      const templateExercises = (slotsByTemplate.get(template.id) ?? [])
        .sort((a, b) => a.orderIndex - b.orderIndex || a.id.localeCompare(b.id))
      return { template, exerciseCount: templateExercises.length, templateExercises }
    })
  })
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

export async function getLatestProgressionSessionByExercise(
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

export function repRangeForTemplateExercise(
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
    db.gymProfiles,
    db.workoutTemplates,
    db.templateExercises,
    db.programCycleOverrides,
    async () => {
    await assertGymProfileExists(built.program.gymProfileId)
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
