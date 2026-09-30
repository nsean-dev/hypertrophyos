import {
newId
} from '../db'
import { clamp } from '../../lib/num'
import {
CUSTOM_EXERCISE_ID_PREFIX
} from '../../lib/customExercise'
import {
type GeneratedWorkout
} from '../../engines/generator'
import {
type ProgressionRecommendation
} from '../../engines/progression'
import {
type ResolvedOnDemandWorkout
} from '../../lib/onDemandWorkouts'
import {
type ResolvedStarterProgram
} from '../../lib/starterPrograms'
import {
normalizeProgramEmphasis
} from '../../lib/programEmphasis'
import type {
Workout,
WorkoutExercise,PlanMuscleFocus,WorkoutTemplate,
TemplateExercise,
ProgramCycleOverride,
TemplateSource,
Program,ProgramDeloadMode,Exercise
} from '../../types'
import { buildProgramRecord,normalizeProgramFocusExerciseIds } from './programs'
import type { ProgramInput } from './programs'
import { canonicalTimedPrescriptionFields,copyRoundSchedule,copyWarmupPrescriptions,sanitizeNote } from './shared'
import type { HypertrophyOSProgramExport,HypertrophyOSWorkoutTemplateExport } from './shared'

// ---- Workout templates (saved workouts, Phase 4) ---------------------------

export interface BuilderOptions {
  now?: number
  makeId?: (prefix: string) => string
  programRevision?: number
  baseExerciseId?: string
}

export function copyExerciseRecord(exercise: Exercise, id = exercise.id): Exercise {
  return {
    ...exercise,
    id,
    instructions: [...exercise.instructions],
    images: [...exercise.images],
    muscles: exercise.muscles.map((muscle) => ({ ...muscle })),
    ...(exercise.aliases ? { aliases: [...exercise.aliases] } : {}),
  }
}

export function buildImportedCustomExerciseRecords(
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

export function remapImportedExerciseId(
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

export const DEFAULT_PROGRAM_REVISION = 0

/** Normalize the additive program source revision; legacy rows are revision zero. */
export function normalizeProgramRevision(value: number | null | undefined): number {
  return typeof value === 'number' && Number.isFinite(value)
    ? Math.max(DEFAULT_PROGRAM_REVISION, Math.round(value))
    : DEFAULT_PROGRAM_REVISION
}

export function programRevisionOf(program: Pick<Program, 'revision'>): number {
  return normalizeProgramRevision(program.revision)
}

export function templateProgramRevision(template: Pick<WorkoutTemplate, 'programRevision'>): number {
  return normalizeProgramRevision(template.programRevision)
}

export function isCurrentProgramTemplate(
  program: Pick<Program, 'id' | 'revision'>,
  template: Pick<WorkoutTemplate, 'programId' | 'programRevision'>,
): boolean {
  return (
    template.programId === program.id &&
    templateProgramRevision(template) === programRevisionOf(program)
  )
}

/** Copy a workout-exercise prescription into a fresh template slot (pure). */
export function templateExerciseFromWorkoutExercise(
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

export function assertGeneratedProgramDays(generatedWorkouts: GeneratedWorkout[]): void {
  if (generatedWorkouts.length === 0) throw new Error('Generate at least one program day.')
  for (const [index, generated] of generatedWorkouts.entries()) {
    if (generated.exercises.length === 0) {
      throw new Error(`Generated program day ${index + 1} has no eligible exercises.`)
    }
  }
}

export function buildGeneratedProgramDayRecords(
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

export function orderedTemplateExercises(sourceExercises: TemplateExercise[]): TemplateExercise[] {
  return [...sourceExercises].sort((a, b) => a.orderIndex - b.orderIndex || a.id.localeCompare(b.id))
}

export function compactTemplateExerciseOrder(sourceExercises: TemplateExercise[]): TemplateExercise[] {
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
