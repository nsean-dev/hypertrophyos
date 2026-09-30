import {
buildProgramCycleOverrideRecord,type ProgressionHistorySession
} from '../../operations'
import { EXERCISES } from '../../content'
import { buildCustomExerciseRecord } from '../../../lib/customExercise'
import { type GroupedSession,type ParsedSetRow } from '../../../lib/csv'
import type { ProgressionSetPerformance } from '../../../engines/progression'
import type { GeneratedWorkout } from '../../../engines/generator'
import type {
ExerciseSet,Workout,
WorkoutExercise,
WorkoutTemplate,
TemplateExercise,Program
} from '../../../types'
import { atomicDb } from './memoryDb'

export function loggedSet(p: Partial<ExerciseSet> = {}): ExerciseSet {
  return {
    id: 'set_x',
    workoutExerciseId: 'we_x',
    setIndex: 0,
    reps: 8,
    weightKg: 60,
    durationS: null,
    distanceM: null,
    incline: null,
    resistance: null,
    isWarmup: false,
    note: null,
    multiplier: 1,
    rir: null,
    hitFailure: false,
    loggedAt: 1,
    ...p,
  }
}

/** Deterministic id factory for asserting fresh-id behavior in pure builders. */
export function idGen(): (prefix: string) => string {
  let n = 0
  return (prefix) => `${prefix}_${++n}`
}

export function portableCustomExercise(id = 'custom_exported_press') {
  return buildCustomExerciseRecord(
    {
      name: 'Personal Export Press',
      aliases: ['Export Press Variant'],
      level: 'intermediate',
      mechanic: 'compound',
      primaryMuscleGroupId: 2,
    },
    id,
  )
}

export function portableCustomDefinition(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return structuredClone({ ...portableCustomExercise(), ...overrides }) as Record<string, unknown>
}

export type PortableCustomDataMutator = (data: Record<string, unknown>) => void

export const portableCustomImportValidationCases: readonly [
  string,
  PortableCustomDataMutator,
  RegExp,
][] = [
  ['isCustom false', (data) => {
    const custom = portableCustomDefinition({ isCustom: false })
    data.customExercises = [custom]
  }, /user custom exercise/i],
  ['source other than user', (data) => {
    const custom = portableCustomDefinition({ source: 'wger' })
    data.customExercises = [custom]
  }, /user custom exercise/i],
  ['non-empty images', (data) => {
    const custom = portableCustomDefinition({ images: ['custom.jpg'] })
    data.customExercises = [custom]
  }, /images.*empty/i],
  ['missing muscles', (data) => {
    const custom = portableCustomDefinition()
    delete custom.muscles
    data.customExercises = [custom]
  }, /muscles.*primary/i],
  ['empty muscles', (data) => {
    const custom = portableCustomDefinition({ muscles: [] })
    data.customExercises = [custom]
  }, /muscles.*primary/i],
  ['unexpected primary muscle weight', (data) => {
    const custom = portableCustomDefinition({
      muscles: [{ muscleGroupId: 2, role: 'primary', weight: 0.5 }],
    })
    data.customExercises = [custom]
  }, /weight.*role/i],
  ['two primary muscles', (data) => {
    const custom = portableCustomDefinition({
      muscles: [
        { muscleGroupId: 2, role: 'primary', weight: 1 },
        { muscleGroupId: 3, role: 'primary', weight: 1 },
      ],
    })
    data.customExercises = [custom]
  }, /one primary muscle/i],
  ['zero primary muscles', (data) => {
    const custom = portableCustomDefinition({
      muscles: [{ muscleGroupId: 2, role: 'secondary', weight: 0.5 }],
    })
    data.customExercises = [custom]
  }, /one primary muscle/i],
  ['id without the custom prefix', (data) => {
    const custom = portableCustomDefinition({ id: 'exported_press' })
    data.customExercises = [custom]
  }, /custom_.*prefix/i],
  ['blank name', (data) => {
    const custom = portableCustomDefinition({ name: '   ' })
    data.customExercises = [custom]
  }, /name.*non-empty/i],
  ['bundled canonical name', (data) => {
    const custom = portableCustomDefinition({ name: 'Pushups' })
    data.customExercises = [custom]
  }, /duplicates bundled exercise/i],
  ['duplicate custom names', (data) => {
    data.customExercises = [
      portableCustomDefinition({ id: 'custom_first', name: 'Same Portable Press', aliases: [] }),
      portableCustomDefinition({ id: 'custom_second', name: 'Same Portable Press', aliases: [] }),
    ]
  }, /duplicate custom exercise name/i],
  ['alias matching a bundled exercise', (data) => {
    const custom = portableCustomDefinition({ aliases: ['Pushups'] })
    data.customExercises = [custom]
  }, /matches bundled exercise/i],
  ['alias matching another custom name', (data) => {
    data.customExercises = [
      portableCustomDefinition({ id: 'custom_first', name: 'First Portable Press', aliases: [] }),
      portableCustomDefinition({
        id: 'custom_second',
        name: 'Second Portable Press',
        aliases: ['First Portable Press'],
      }),
    ]
  }, /conflicts with a custom exercise name/i],
  ['alias duplicating another custom alias', (data) => {
    data.customExercises = [
      portableCustomDefinition({ id: 'custom_first', name: 'First Portable Press', aliases: ['Shared Alias'] }),
      portableCustomDefinition({ id: 'custom_second', name: 'Second Portable Press', aliases: ['Shared Alias'] }),
    ]
  }, /duplicate custom exercise alias/i],
  ['customExercises not an array', (data) => {
    data.customExercises = { invalid: true }
  }, /customExercises must be an array/i],
]

export function we(p: Partial<WorkoutExercise> = {}): WorkoutExercise {
  return {
    id: 'we_x',
    workoutId: 'w_x',
    exerciseId: EXERCISES[0].id,
    orderIndex: 0,
    isFocus: false,
    supersetGroup: null,
    targetSets: 3,
    targetReps: 10,
    targetWeightKg: 60,
    progressionMode: null,
    targetRir: null,
    targetDurationS: null,
    warmupSets: null,
    restSeconds: 90,
    progressionAction: null,
    progressionReasons: [],
    ...p,
  }
}

export function tpl(p: Partial<WorkoutTemplate> = {}): WorkoutTemplate {
  return {
    id: 'wt_x',
    name: 'My Template',
    notes: null,
    source: 'from_workout',
    sourceWorkoutId: 'w0',
    programId: null,
    programOrderIndex: null,
    createdAt: 1,
    updatedAt: 1,
    ...p,
  }
}

export function te(p: Partial<TemplateExercise> = {}): TemplateExercise {
  return {
    id: 'te_x',
    templateId: 'wt_x',
    exerciseId: EXERCISES[0].id,
    orderIndex: 0,
    isFocus: false,
    supersetGroup: null,
    targetSets: 3,
    targetReps: 10,
    targetWeightKg: 60,
    progressionMode: null,
    targetRir: null,
    targetDurationS: null,
    warmupSets: null,
    restSeconds: 90,
    ...p,
  }
}

export function progressionHistorySession(
  performance: ProgressionSetPerformance[],
  prescription: ProgressionHistorySession['prescription'] = {},
): ProgressionHistorySession {
  return { performance, prescription }
}

export function generatedWorkout(p: Partial<GeneratedWorkout> = {}): GeneratedWorkout {
  return {
    name: 'Generated Day',
    day: 'full',
    exercises: [
      {
        exerciseId: EXERCISES[0].id,
        isFocus: true,
        targetSets: 3,
        targetReps: 8,
        targetWeightKg: 60,
        restSeconds: 90,
        supersetGroup: null,
        selectionReasons: ['Primary muscle coverage'],
        targetDurationS: null,
        warmupSets: null,
      },
    ],
    notes: [],
    generationReasons: ['Built from the current plan.'],
    ...p,
  }
}

export const ATOMIC_EXERCISE_ID =
  EXERCISES.find((exercise) => exercise.category === 'strength' && exercise.equipment !== 'body only')?.id ??
  EXERCISES[0].id

export function atomicWorkoutRecord(p: Partial<Workout> = {}): Workout {
  return {
    id: 'w-atomic',
    name: 'Atomic workout',
    status: 'in_progress',
    source: 'manual',
    startedAt: 1_700_000_000_000,
    completedAt: null,
    programId: null,
    programTemplateId: null,
    programCycleIndex: null,
    generationReasons: [],
    ...p,
  }
}

export function atomicProgramRecord(p: Partial<Program> = {}): Program {
  return {
    id: 'prog-atomic',
    name: 'Atomic program',
    notes: null,
    status: 'library',
    source: 'manual',
    revision: 0,
    cycleCount: 4,
    currentCycleIndex: 0,
    currentTemplateIndex: 0,
    workoutsPerWeek: 3,
    scheduleDays: [1, 3, 5],
    sessionDurationMin: 45,
    trainingSplit: 'full_body',
    goal: 'build_muscle',
    focusMuscleTargets: [],
    deprioritizedMuscleGroupIds: [],
    focusExerciseIds: [],
    gymProfileId: null,
    deloadMode: 'none',
    createdAt: 1,
    updatedAt: 2,
    ...p,
  }
}

export function atomicSet(workoutExerciseId: string, loggedAt = 1_700_000_000_000 - 1_000): ExerciseSet {
  return loggedSet({
    id: `set-${workoutExerciseId}`,
    workoutExerciseId,
    loggedAt,
    reps: 8,
    weightKg: 60,
  })
}

export function atomicTransactionTables(): string[] {
  return atomicDb.transactionTables.at(-1) ?? []
}

export async function programSourceSnapshot() {
  return {
    programs: await atomicDb.programs.toArray(),
    workoutTemplates: await atomicDb.workoutTemplates.toArray(),
    templateExercises: await atomicDb.templateExercises.toArray(),
    programCycleOverrides: await atomicDb.programCycleOverrides.toArray(),
  }
}

export async function loggedSourceSnapshot() {
  return {
    workouts: await atomicDb.workouts.toArray(),
    workoutExercises: await atomicDb.workoutExercises.toArray(),
    exerciseSets: await atomicDb.exerciseSets.toArray(),
  }
}

export async function backupSourceSnapshot() {
  return {
    settings: await atomicDb.settings.toArray(),
    planConfig: await atomicDb.planConfig.toArray(),
    workouts: await atomicDb.workouts.toArray(),
    workoutExercises: await atomicDb.workoutExercises.toArray(),
    exerciseSets: await atomicDb.exerciseSets.toArray(),
    bodyMetrics: await atomicDb.bodyMetrics.toArray(),
    progressPhotos: await atomicDb.progressPhotos.toArray(),
    gymProfiles: await atomicDb.gymProfiles.toArray(),
    gymEquipment: await atomicDb.gymEquipment.toArray(),
    programs: await atomicDb.programs.toArray(),
    workoutTemplates: await atomicDb.workoutTemplates.toArray(),
    templateExercises: await atomicDb.templateExercises.toArray(),
    programCycleOverrides: await atomicDb.programCycleOverrides.toArray(),
    exerciseFeedback: await atomicDb.exerciseFeedback.toArray(),
    customExercises: await atomicDb.customExercises.toArray(),
  }
}

export async function seedProgramDayEditorState() {
  const program = atomicProgramRecord({
    id: 'prog-editor',
    revision: 3,
    currentCycleIndex: 2,
    currentTemplateIndex: 1,
  })
  const dayA = tpl({
    id: 'wt-editor-a',
    name: 'Upper day',
    source: 'manual',
    sourceWorkoutId: null,
    programId: program.id,
    programOrderIndex: 0,
    programRevision: program.revision,
  })
  const dayB = tpl({
    id: 'wt-editor-b',
    name: 'Lower day',
    source: 'manual',
    sourceWorkoutId: null,
    programId: program.id,
    programOrderIndex: 1,
    programRevision: program.revision,
  })
  const dayC = tpl({
    id: 'wt-editor-c',
    name: 'Accessory day',
    source: 'manual',
    sourceWorkoutId: null,
    programId: program.id,
    programOrderIndex: 2,
    programRevision: program.revision,
  })
  const slotA1 = te({
    id: 'te-editor-a1',
    templateId: dayA.id,
    orderIndex: 0,
    exerciseId: ATOMIC_EXERCISE_ID,
    targetSets: 4,
    targetReps: 8,
    targetWeightKg: 80,
    warmupSets: [{ reps: 5, weightKg: 40 }],
  })
  const slotA2 = te({
    id: 'te-editor-a2',
    templateId: dayA.id,
    orderIndex: 1,
    exerciseId: EXERCISES[1].id,
    targetSets: 3,
    targetReps: 10,
    targetWeightKg: 60,
  })
  const slotB = te({
    id: 'te-editor-b1',
    templateId: dayB.id,
    orderIndex: 0,
    exerciseId: EXERCISES[2].id,
  })
  const slotC = te({
    id: 'te-editor-c1',
    templateId: dayC.id,
    orderIndex: 0,
    exerciseId: EXERCISES[3].id,
  })
  const overrideA = buildProgramCycleOverrideRecord(
    program.id,
    program.currentCycleIndex,
    slotA1.id,
    { ...slotA1, targetSets: 5 },
    { now: 30, makeId: () => 'pco-editor-a' },
  )
  const overrideB = buildProgramCycleOverrideRecord(
    program.id,
    program.currentCycleIndex,
    slotB.id,
    { ...slotB, targetReps: 12 },
    { now: 31, makeId: () => 'pco-editor-b' },
  )
  const history = atomicWorkoutRecord({
    id: 'w-editor-history',
    name: 'Historical program workout',
    status: 'completed',
    source: 'program',
    programId: program.id,
    programTemplateId: dayA.id,
    programCycleIndex: 1,
    completedAt: 1_700_000_100_000,
  })
  const historySlot = we({
    id: 'we-editor-history',
    workoutId: history.id,
    exerciseId: slotA1.exerciseId,
    orderIndex: 0,
    targetSets: 4,
    targetReps: 8,
    targetWeightKg: 80,
  })
  const historySet = atomicSet(historySlot.id, 1_700_000_000_500)

  await atomicDb.programs.put(program)
  await atomicDb.workoutTemplates.bulkPut([dayA, dayB, dayC])
  await atomicDb.templateExercises.bulkPut([slotA1, slotA2, slotB, slotC])
  await atomicDb.programCycleOverrides.bulkPut([overrideA, overrideB])
  await atomicDb.workouts.put(history)
  await atomicDb.workoutExercises.put(historySlot)
  await atomicDb.exerciseSets.put(historySet)

  return { program, dayA, dayB, dayC, slotA1, slotA2, slotB, slotC, overrideA, overrideB, history }
}

export async function seedLifecycleProgram(
  programPatch: Partial<Program> = {},
  { dayCount = 1, withHistory = false }: { dayCount?: number; withHistory?: boolean } = {},
) {
  const program = atomicProgramRecord({
    id: 'prog-lifecycle',
    ...programPatch,
  })
  const days = Array.from({ length: dayCount }, (_, index) =>
    tpl({
      id: `wt-${program.id}-${index}`,
      name: `Lifecycle day ${index + 1}`,
      source: 'manual',
      sourceWorkoutId: null,
      programId: program.id,
      programOrderIndex: index,
      programRevision: program.revision,
    }),
  )
  const slots = days.map((day, index) =>
    te({
      id: `te-${program.id}-${index}`,
      templateId: day.id,
      exerciseId: index === 0 ? ATOMIC_EXERCISE_ID : EXERCISES[index].id,
      targetSets: 3,
      targetReps: 8,
      targetWeightKg: 60,
    }),
  )
  await atomicDb.programs.put(program)
  if (days.length > 0) await atomicDb.workoutTemplates.bulkPut(days)
  if (slots.length > 0) await atomicDb.templateExercises.bulkPut(slots)

  let history: { workout: Workout; slot: WorkoutExercise; set: ExerciseSet } | null = null
  if (withHistory && days[0] && slots[0]) {
    const workout = atomicWorkoutRecord({
      id: `w-${program.id}-history`,
      name: 'Historical lifecycle workout',
      status: 'completed',
      source: 'program',
      programId: program.id,
      programTemplateId: days[0].id,
      programCycleIndex: program.currentCycleIndex,
      completedAt: 1_700_000_100_000,
    })
    const slot = we({
      id: `we-${program.id}-history`,
      workoutId: workout.id,
      exerciseId: slots[0].exerciseId,
      targetSets: slots[0].targetSets,
      targetReps: slots[0].targetReps,
      targetWeightKg: slots[0].targetWeightKg,
    })
    const set = atomicSet(slot.id, 1_700_000_000_500)
    await atomicDb.workouts.put(workout)
    await atomicDb.workoutExercises.put(slot)
    await atomicDb.exerciseSets.put(set)
    history = { workout, slot, set }
  }

  return { program, days, slots, history }
}

// EXERCISES[0].name is guaranteed to match exactly via findExerciseByName.
export const KNOWN = EXERCISES[0].name
export const FAKE = 'Zzz Nonexistent Lift 9000'
export const TINY_PNG_DATA_URL = 'data:image/png;base64,iVBORw0KGgo='

export function imageDataUrlForBytes(bytes: number): string {
  const padding = bytes % 3 === 0 ? '' : bytes % 3 === 1 ? '==' : '='
  const payloadLength = Math.ceil(bytes / 3) * 4
  return `data:image/png;base64,${'A'.repeat(payloadLength - padding.length)}${padding}`
}

export function row(p: Partial<ParsedSetRow> = {}): ParsedSetRow {
  return {
    date: '2026-06-23 23:00:45 +0000',
    loggedAt: 1000,
    exercise: KNOWN,
    reps: 5,
    weightKg: 60,
    durationS: null,
    distanceM: null,
    incline: null,
    resistance: null,
    isWarmup: false,
    note: null,
    multiplier: 1,
    ...p,
  }
}

export function session(exercises: { name: string; rows: ParsedSetRow[] }[]): GroupedSession {
  return { dayKey: '2026-06-23', loggedAt: 1000, exercises }
}
