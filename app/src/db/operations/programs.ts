import {
db,
newId,
getSettings,
getPlanConfig,
DEFAULT_SETTINGS,
DEFAULT_PLAN,
MAX_FOCUS_EXERCISES,
} from '../db'
import {
getExercise as getExerciseContent
} from '../content'
import { clamp } from '../../lib/num'
import { plannedMuscleSets } from '../../lib/programMuscleSets'
import { normalizeMachineStationProfiles } from '../../lib/machineStations'
import {
generateWorkout,loadingConstraintsForExercise,
splitDaysForTrainingSplit,startingWeightKg
} from '../../engines/generator'
import { applyProgramDeload } from '../../engines/programDeload'
import { PROGRAM_REP_SCHEME_VALUES,applyRepScheme } from '../../engines/repScheme'
import { rampedRir } from '../../engines/rirRamp'
import { isProgramDeloadCycle } from '../../engines/programDeload'
import {
resolveStarterProgram
} from '../../lib/starterPrograms'
import {
applyProgramEmphasisToPlan,
normalizeProgramEmphasis,
} from '../../lib/programEmphasis'
import type {
ProgramRepScheme,
GymProfile,
GymEquipment,PlanConfig,
PlanMuscleFocus,TrainingSplit,
Goal,WorkoutTemplate,
TemplateExercise,
ProgramCycleOverride,Program,
ProgramStatus,
ProgramSource,
ProgramDeloadMode
} from '../../types'
import { GOAL_VALUES,SPLIT_VALUES,uniqueStringIds,uniqueWholeNumbers } from './backupFields'
import { getCurrentGeneratorInput } from './generatedWorkouts'
import { assertGymProfileExists,sanitizeBarWeight,sanitizeEquipmentList,sanitizeLoadingIncrement,sanitizePlateList,sanitizeWeightList } from './gymProfiles'
import { PROGRAM_DELOAD_VALUES,copyRoundSchedule,copyWarmupPrescriptions,sanitizeNote,sanitizeWholeNonNegative } from './shared'
import { applyProgramCycleOverrides } from './templatePrescriptions'
import { DEFAULT_PROGRAM_REVISION,assertProgramCanBeRegenerated,buildGeneratedProgramRecords,buildProgramRecordsFromTemplates,buildRegeneratedProgramRecords,buildStarterProgramRecords,buildWorkoutRecordsFromTemplate,isCurrentProgramTemplate,normalizeProgramRevision,orderedTemplateExercises,programRevisionOf,templateProgramRevision } from './templateRecords'
import type { BuilderOptions } from './templateRecords'
import { getLatestProgressionSessionByExercise,getTemplateExercises,recommendTemplateProgression,repRangeForTemplateExercise } from './templates'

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
  /** Planned sets per muscle id (primary 1, secondary 0.5) from the day's saved prescription. */
  muscleSets: Map<number, number>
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

export function gymProfilePlanPatch(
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

export function withNormalizedProgramEmphasis(program: Program): Program {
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
export async function listCurrentProgramTemplates(program: Program): Promise<WorkoutTemplate[]> {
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
  await db.transaction('rw', db.programs, db.gymProfiles, async () => {
    await assertGymProfileExists(program.gymProfileId)
    await db.programs.add(program)
  })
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
  await db.transaction('rw', db.programs, db.workoutTemplates, db.templateExercises, db.gymProfiles, async () => {
    await assertGymProfileExists(program.gymProfileId)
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
  await db.transaction('rw', db.programs, db.workoutTemplates, db.templateExercises, db.gymProfiles, async () => {
    await assertGymProfileExists(program.gymProfileId)
    // A starter is a "start training now" choice: make it the active program unless one already
    // runs, so Train home offers its first day without a second "Use" tap.
    const hasActive = (await db.programs.where('status').equals('active').count()) > 0
    await db.programs.add(hasActive ? program : { ...program, status: 'active' })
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
  await db.transaction('rw', db.programs, db.workoutTemplates, db.templateExercises, db.gymProfiles, async () => {
    await assertGymProfileExists(program.gymProfileId)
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
  const slotsByTemplate = new Map<string, TemplateExercise[]>()
  for (const exercise of await db.templateExercises.toArray()) {
    if (templateIds.has(exercise.templateId)) {
      const slots = slotsByTemplate.get(exercise.templateId) ?? []
      slots.push(exercise)
      slotsByTemplate.set(exercise.templateId, slots)
    }
  }
  const musclesFor = (exerciseId: string) => getExerciseContent(exerciseId)?.muscles ?? []
  return templates.map((template) => {
    const slots = slotsByTemplate.get(template.id) ?? []
    return {
      template,
      exerciseCount: slots.length,
      muscleSets: template.isRestDay === true ? new Map() : plannedMuscleSets(slots, musclesFor),
    }
  })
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

export async function setProgramRepScheme(
  programId: string,
  repScheme: ProgramRepScheme,
): Promise<void> {
  if (!PROGRAM_REP_SCHEME_VALUES.includes(repScheme)) throw new Error('Invalid program rep scheme.')
  await db.transaction('rw', db.programs, async () => {
    const program = await db.programs.get(programId)
    if (!program) throw new Error('Program not found.')
    await db.programs.put({ ...program, repScheme, updatedAt: Date.now() })
  })
}

export async function setProgramRirRamp(programId: string, enabled: boolean): Promise<void> {
  await db.transaction('rw', db.programs, async () => {
    const program = await db.programs.get(programId)
    if (!program) throw new Error('Program not found.')
    await db.programs.put({ ...program, rirRamp: enabled === true, updatedAt: Date.now() })
  })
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
      db.settings,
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
      const overriddenExercises = applyProgramCycleOverrides(sourceTemplateExercises, cycleOverrides)
      // Effort ramp: slots without an authored RIR take this cycle's ramped target.
      const rampRir = program.rirRamp === true
        ? rampedRir(cycleIndex, cycleCount, isProgramDeloadCycle(program.deloadMode ?? 'none', cycleIndex, cycleCount))
        : null
      const prescribedExercises = rampRir == null
        ? overriddenExercises
        : overriddenExercises.map((slot) =>
          slot.targetDurationS == null && slot.targetRir == null ? { ...slot, targetRir: rampRir } : slot)
      if (prescribedExercises.length === 0) throw new Error('Program day has no exercises.')

      const plan = await getPlanConfig()
      const progressionPlan = { ...plan, goal: program.goal }
      const asOf = Date.now()
      const sessionByExercise = await getLatestProgressionSessionByExercise(
        new Set(prescribedExercises.map((templateExercise) => templateExercise.exerciseId)),
        asOf,
      )
      // A loaded lift the lifter has never logged gets the generator's conservative cold-start
      // weight instead of an empty box. Logged history (progression) always takes precedence.
      const { bodyweightKg } = await getSettings({ createIfMissing: false })
      const templateExercises = prescribedExercises.map((templateExercise) => {
        if (
          templateExercise.targetWeightKg != null ||
          templateExercise.targetDurationS != null ||
          sessionByExercise.has(templateExercise.exerciseId)
        ) return templateExercise
        const exercise = getExerciseContent(templateExercise.exerciseId)
        const seeded = exercise ? startingWeightKg(exercise, progressionPlan, bodyweightKg) : null
        return seeded != null && seeded > 0 ? { ...templateExercise, targetWeightKg: seeded } : templateExercise
      })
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
      // Rep scheme first (where in the rep range this cycle/day sits), then any scheduled deload.
      const schemed = applyRepScheme(
        templateExercises,
        recommendations,
        new Map(templateExercises.map((slot) => [slot.id, repRangeForTemplateExercise(slot, progressionPlan)] as const)),
        loadingByTemplateExerciseId,
        {
          scheme: program.repScheme ?? 'static',
          cycleIndex,
          cycleCount,
          trainingDayIndex: templates.slice(0, dayIndex).filter((day) => day.isRestDay !== true).length,
        },
      )
      const progressionByTemplateExerciseId = applyProgramDeload(
        templateExercises,
        schemed,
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
