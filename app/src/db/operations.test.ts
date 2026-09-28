import { beforeEach, describe, expect, it, vi } from 'vitest'

type AtomicMemoryRow = { id: string; [key: string]: unknown }

interface FailureOwner {
  consumeFailure(table: string, operation: string): void
}

const { atomicDb, idControl, AtomicMemoryCollection } = vi.hoisted(() => {
class AtomicMemoryCollection {
  private readonly table: AtomicMemoryTable
  private readonly predicate: (row: AtomicMemoryRow) => boolean
  private readonly sortKey: string | null
  private readonly descending: boolean

  constructor(
    table: AtomicMemoryTable,
    predicate: (row: AtomicMemoryRow) => boolean = () => true,
    sortKey: string | null = null,
    descending = false,
  ) {
    this.table = table
    this.predicate = predicate
    this.sortKey = sortKey
    this.descending = descending
  }

  equals(value: unknown): AtomicMemoryCollection {
    return new AtomicMemoryCollection(
      this.table,
      (row) => this.predicate(row) && row[this.sortKey ?? ''] === value,
    )
  }

  anyOf(values: readonly unknown[]): AtomicMemoryCollection {
    const allowed = new Set(values)
    return new AtomicMemoryCollection(
      this.table,
      (row) => this.predicate(row) && allowed.has(row[this.sortKey ?? '']),
    )
  }

  aboveOrEqual(value: unknown): AtomicMemoryCollection {
    return new AtomicMemoryCollection(
      this.table,
      (row) => this.predicate(row) && (row[this.sortKey ?? ''] as number) >= (value as number),
      this.sortKey,
      this.descending,
    )
  }

  filter(predicate: (row: AtomicMemoryRow) => boolean): AtomicMemoryCollection {
    return new AtomicMemoryCollection(this.table, (row) => this.predicate(row) && predicate(row))
  }

  sortBy(key: string): Promise<AtomicMemoryRow[]> {
    return new AtomicMemoryCollection(this.table, this.predicate, key).toArray()
  }

  reverse(): AtomicMemoryCollection {
    return new AtomicMemoryCollection(
      this.table,
      this.predicate,
      this.sortKey,
      !this.descending,
    )
  }

  async toArray(): Promise<AtomicMemoryRow[]> {
    const rows = this.table.rowsMatching(this.predicate)
    if (this.sortKey != null) {
      rows.sort((left, right) => {
        const leftValue = left[this.sortKey ?? '']
        const rightValue = right[this.sortKey ?? '']
        const result =
          leftValue === rightValue ? 0 : leftValue == null ? -1 : rightValue == null ? 1 : leftValue < rightValue ? -1 : 1
        return this.descending ? -result : result
      })
    }
    return rows
  }

  async count(): Promise<number> {
    return (await this.toArray()).length
  }

  async delete(): Promise<number> {
    const rows = await this.toArray()
    for (const row of rows) await this.table.delete(row.id)
    return rows.length
  }
}

class AtomicMemoryTable implements FailureOwner {
  readonly rows = new Map<string, AtomicMemoryRow>()
  private readonly owner: AtomicMemoryDatabase
  readonly name: string

  constructor(owner: AtomicMemoryDatabase, name: string) {
    this.owner = owner
    this.name = name
  }

  consumeFailure(table: string, operation: string): void {
    this.owner.consumeFailure(table, operation)
  }

  async get(id: string): Promise<AtomicMemoryRow | undefined> {
    const row = this.rows.get(id)
    return row == null ? undefined : structuredClone(row)
  }

  async put<T extends { id: string }>(row: T): Promise<string> {
    this.consumeFailure(this.name, 'put')
    this.rows.set(row.id, structuredClone(row) as AtomicMemoryRow)
    return row.id
  }

  async add<T extends { id: string }>(row: T): Promise<string> {
    this.consumeFailure(this.name, 'add')
    if (this.rows.has(row.id)) throw new Error(`${this.name} id ${row.id} already exists.`)
    this.rows.set(row.id, structuredClone(row) as AtomicMemoryRow)
    return row.id
  }

  async bulkPut<T extends { id: string }>(rows: T[]): Promise<void> {
    this.consumeFailure(this.name, 'bulkPut')
    for (const row of rows) this.rows.set(row.id, structuredClone(row) as AtomicMemoryRow)
  }

  async bulkAdd<T extends { id: string }>(rows: T[]): Promise<void> {
    this.consumeFailure(this.name, 'bulkAdd')
    const pending = new Set<string>()
    for (const row of rows) {
      if (this.rows.has(row.id) || pending.has(row.id)) {
        throw new Error(`${this.name} id ${row.id} already exists.`)
      }
      pending.add(row.id)
    }
    for (const row of rows) this.rows.set(row.id, structuredClone(row) as AtomicMemoryRow)
  }

  async update(id: string, patch: Record<string, unknown>): Promise<number> {
    this.consumeFailure(this.name, 'update')
    const row = this.rows.get(id)
    if (!row) return 0
    this.rows.set(id, { ...row, ...structuredClone(patch) })
    return 1
  }

  async delete(id: string): Promise<void> {
    this.consumeFailure(this.name, 'delete')
    this.rows.delete(id)
  }

  async bulkDelete(ids: string[]): Promise<void> {
    this.consumeFailure(this.name, 'bulkDelete')
    for (const id of ids) this.rows.delete(id)
  }

  async clear(): Promise<void> {
    this.consumeFailure(this.name, 'clear')
    this.rows.clear()
  }

  async toArray(): Promise<AtomicMemoryRow[]> {
    return [...this.rows.values()].map((row) => structuredClone(row))
  }

  async count(): Promise<number> {
    return this.rows.size
  }

  async bulkGet(ids: readonly string[]): Promise<(AtomicMemoryRow | undefined)[]> {
    return Promise.all(ids.map((id) => this.get(id)))
  }

  filter(predicate: (row: AtomicMemoryRow) => boolean): AtomicMemoryCollection {
    return new AtomicMemoryCollection(this, predicate)
  }

  where(keyOrObject: string | Record<string, unknown>): AtomicMemoryCollection {
    if (typeof keyOrObject === 'string') {
      return new AtomicMemoryCollection(this, () => true, keyOrObject)
    }
    return new AtomicMemoryCollection(this, (row) =>
      Object.entries(keyOrObject).every(([key, value]) => row[key] === value),
    )
  }

  orderBy(key: string): AtomicMemoryCollection {
    return new AtomicMemoryCollection(this, () => true, key)
  }

  toCollection(): AtomicMemoryCollection {
    return new AtomicMemoryCollection(this)
  }

  rowsMatching(predicate: (row: AtomicMemoryRow) => boolean): AtomicMemoryRow[] {
    return [...this.rows.values()]
      .filter(predicate)
      .map((row) => structuredClone(row))
  }

  snapshot(): Map<string, AtomicMemoryRow> {
    return new Map([...this.rows].map(([id, row]) => [id, structuredClone(row)]))
  }

  restore(snapshot: Map<string, AtomicMemoryRow>): void {
    this.rows.clear()
    for (const [id, row] of snapshot) this.rows.set(id, structuredClone(row))
  }

  reset(): void {
    this.rows.clear()
  }
}

class AtomicMemoryDatabase implements FailureOwner {
  readonly workouts = new AtomicMemoryTable(this, 'workouts')
  readonly workoutExercises = new AtomicMemoryTable(this, 'workoutExercises')
  readonly exerciseSets = new AtomicMemoryTable(this, 'exerciseSets')
  readonly exerciseSetSegments = new AtomicMemoryTable(this, 'exerciseSetSegments')
  readonly settings = new AtomicMemoryTable(this, 'settings')
  readonly planConfig = new AtomicMemoryTable(this, 'planConfig')
  readonly bodyMetrics = new AtomicMemoryTable(this, 'bodyMetrics')
  readonly progressPhotos = new AtomicMemoryTable(this, 'progressPhotos')
  readonly gymProfiles = new AtomicMemoryTable(this, 'gymProfiles')
  readonly gymEquipment = new AtomicMemoryTable(this, 'gymEquipment')
  readonly programs = new AtomicMemoryTable(this, 'programs')
  readonly workoutTemplates = new AtomicMemoryTable(this, 'workoutTemplates')
  readonly templateExercises = new AtomicMemoryTable(this, 'templateExercises')
  readonly programCycleOverrides = new AtomicMemoryTable(this, 'programCycleOverrides')
  readonly exerciseFeedback = new AtomicMemoryTable(this, 'exerciseFeedback')
  readonly customExercises = new AtomicMemoryTable(this, 'customExercises')
  readonly transactionTables: string[][] = []
  private failure: { table: string; operation: string } | null = null

  private tables(): AtomicMemoryTable[] {
    return [
      this.workouts,
      this.workoutExercises,
      this.exerciseSets,
      this.exerciseSetSegments,
      this.settings,
      this.planConfig,
      this.bodyMetrics,
      this.progressPhotos,
      this.gymProfiles,
      this.gymEquipment,
      this.programs,
      this.workoutTemplates,
      this.templateExercises,
      this.programCycleOverrides,
      this.exerciseFeedback,
      this.customExercises,
    ]
  }

  failNext(table: string, operation: string): void {
    this.failure = { table, operation }
  }

  consumeFailure(table: string, operation: string): void {
    if (!this.failure || this.failure.table !== table || this.failure.operation !== operation) return
    this.failure = null
    throw new Error(`Injected ${table}.${operation} failure`)
  }

  async transaction<T>(...args: unknown[]): Promise<T> {
    const callback = args.at(-1)
    if (typeof callback !== 'function') throw new Error('transaction callback missing')
    const tableArgs = args.slice(1, -1).flatMap((arg) => Array.isArray(arg) ? arg : [arg])
    this.transactionTables.push(
      tableArgs.map((table) => (table as AtomicMemoryTable).name),
    )
    const snapshots = this.tables().map((table) => ({ table, snapshot: table.snapshot() }))
    try {
      return await (callback as () => Promise<T>)()
    } catch (error) {
      for (const { table, snapshot } of snapshots) table.restore(snapshot)
      throw error
    }
  }

  reset(): void {
    for (const table of this.tables()) table.reset()
    this.transactionTables.length = 0
    this.failure = null
  }
}

  return {
    AtomicMemoryCollection,
    atomicDb: new AtomicMemoryDatabase(),
    idControl: {
      make: null as ((prefix: string) => string) | null,
    },
  }
})

vi.mock('./db', async () => {
  const actual = await vi.importActual<typeof import('./db')>('./db')
  return {
    ...actual,
    db: atomicDb,
    newId: (prefix = 'id') => idControl.make?.(prefix) ?? actual.newId(prefix),
    getSettings: async () => (await atomicDb.settings.get('singleton')) ?? actual.DEFAULT_SETTINGS,
    getPlanConfig: async () => (await atomicDb.planConfig.get('singleton')) ?? actual.DEFAULT_PLAN,
    updateSettings: async (patch: Record<string, unknown>) => {
      const current = (await atomicDb.settings.get('singleton')) ?? actual.DEFAULT_SETTINGS
      await atomicDb.settings.put({ ...current, ...patch, id: 'singleton' })
    },
    updatePlanConfig: async (patch: Record<string, unknown>) => {
      const current = (await atomicDb.planConfig.get('singleton')) ?? actual.DEFAULT_PLAN
      await atomicDb.planConfig.put({ ...current, ...patch, id: 'singleton' })
    },
  }
})

beforeEach(() => {
  idControl.make = null
})

import {
  addExerciseToWorkout,
  addProgramDay,
  addProgramDayFromTemplate,
  addProgramRestDay,
  addProgramTemplateExercise,
  addSetSegment,
  applyProgramReplacementFromWorkout,
  assertProgramCanBeActivated,
  assertCustomExerciseNamesAvailable,
  advanceProgramPointer,
  buildBodyMetricRecord,
  buildDuplicatedProgramRecords,
  buildDuplicatedProgramDayRecords,
  buildDuplicatedTemplateRecords,
  buildEmptyProgramDayRecord,
  buildRestProgramDayRecord,
  buildGeneratedProgramRecords,
  buildRegeneratedProgramRecords,
  buildStarterProgramRecords,
  buildPastWorkoutRecord,
  buildProgramReplacementFromWorkout,
  buildReplacedTemplateExercise,
  buildGymProfileRecords,
  buildImportRecords,
  buildImportedProgramRecords,
  buildImportedTemplateRecords,
  buildOnDemandWorkoutRecords,
  buildProgramRecord,
  buildProgramDayRecordsFromTemplate,
  buildProgramTemplateExerciseRecord,
  buildProgramGenerationPlan,
  buildProgramRecordsFromTemplates,
  buildProgressPhotoRecord,
  filterProgressPhotosAt,
  adaptTemplateExercisesToLatestLogged,
  latestLoggedWeightAt,
  latestProgressionSessionByExerciseAt,
  buildExerciseFeedbackRecord,
  normalizeExerciseFeedbackPatch,
  adaptTemplateExercisesWithProgression,
  applyTemplateExercisePrescription,
  applyProgramCycleOverride,
  applyProgramCycleOverrides,
  buildProgramCycleOverrideRecord,
  applyProgramSettingsPatch,
  applyProgramTemplateExercisePrescriptionScope,
  assertProgramCanBeRegenerated,
  archiveProgram,
  buildTemplateFromWorkout,
  buildWorkoutRecordsFromTemplate,
  applyGymProfile,
  completeWorkout,
  createBodyMetric,
  createCustomExercise,
  createPastWorkout,
  createGeneratedWorkout,
  createProgressPhoto,
  createStarterProgram,
  createWorkoutFromOnDemand,
  createWorkoutFromTemplate,
  createWorkoutFromTemplateWithOptions,
  createWorkoutFromProgramNextDay,
  createWorkout,
  deleteTemplate,
  deleteProgram,
  deleteProgramDay,
  deleteSet,
  deleteSetSegment,
  deleteWorkout,
  groupWorkoutExercises,
  duplicateProgram,
  duplicateProgramDay,
  exportHypertrophyOSBackup,
  exportWorkoutsCsv,
  exportWorkoutTemplateJson,
  generateAndCreateWorkout,
  getTemplateExercisesForProgramCycle,
  importWorkoutCsv,
  importProgramJson,
  importWorkoutTemplateJson,
  listBodyMetrics,
  listGymProfileSummaries,
  programRevisionOf,
  normalizeProgramRevision,
  saveExerciseFeedback,
  savePlanAsGymProfile,
  clearExerciseFeedback,
  listExerciseFeedback,
  latestBodyMetric,
  updateBodyMetric,
  listProgramDaySummaries,
  listProgressPhotos,
  listSetSegments,
  logSet,
  logGroupedSet,
  recommendTemplateProgression,
  moveProgramDay,
  moveProgramDayInList,
  moveProgramTemplateExercise,
  moveTemplateExercise,
  moveTemplateExerciseInList,
  latestBodyweightMetricAt,
  MAX_PROGRESS_PHOTO_FILE_BYTES,
  type ProgressionHistorySession,
  normalizeBodyMetricPatch,
  normalizeProgramFocusExerciseIds,
  normalizeHypertrophyOSBackup,
  normalizeProgramExport,
  normalizeWorkoutTemplateExport,
  parseHypertrophyOSBackupJson,
  parseProgramExportJson,
  parseWorkoutTemplateExportJson,
  removeProgramDayFromList,
  removeProgramTemplateExercise,
  removeProgramTemplateExerciseFromList,
  removeWorkoutExercise,
  removeTemplateExercise,
  removeTemplateExerciseFromList,
  renameTemplate,
  renameProgram,
  restoreHypertrophyOSBackup,
  restartCompletedProgram,
  restoreProgram,
  pauseWorkout,
  renameProgramDay,
  replaceProgramCycleExercise,
  replaceProgramTemplateExercise,
  resumePausedWorkout,
  resumeWorkout,
  saveWorkoutAsTemplate,
  setSegmentsBySet,
  setActiveProgram,
  setProgramDayRestStatus,
  sortPausedWorkouts,
  ungroupWorkoutExercises,
  replaceWorkoutExercise,
  updateProgramTemplateExercisePrescription,
  updateTemplateExercisePrescription,
  updateSet,
  updateSetSegment,
} from './operations'
import { EXERCISES } from './content'
import { DEFAULT_PLAN, DEFAULT_SETTINGS } from './db'
import { listOnDemandWorkouts } from '../lib/onDemandWorkouts'
import { listStarterPrograms } from '../lib/starterPrograms'
import { buildCustomExerciseRecord } from '../lib/customExercise'
import { toWorkoutCsv, type GroupedSession, type ParsedSetRow } from '../lib/csv'
import type { ProgressionSetPerformance } from '../engines/progression'
import type { GeneratedWorkout } from '../engines/generator'
import * as generatorEngine from '../engines/generator'
import type {
  ExerciseSet,
  SetSegment,
  Workout,
  WorkoutExercise,
  WorkoutTemplate,
  TemplateExercise,
  ProgramCycleOverride,
  Program,
} from '../types'
import { computeRecovery, RECOVERY_CONFIG } from '../engines/recovery'
import { computeStrength, STRENGTH_CONFIG } from '../engines/strength'
import { computeWeeklyTargets, weekBounds } from '../engines/targets'
import { GENERATOR_CONFIG } from '../engines/generator'

function loggedSet(p: Partial<ExerciseSet> = {}): ExerciseSet {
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
function idGen(): (prefix: string) => string {
  let n = 0
  return (prefix) => `${prefix}_${++n}`
}

function portableCustomExercise(id = 'custom_exported_press') {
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

function portableCustomDefinition(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return structuredClone({ ...portableCustomExercise(), ...overrides }) as Record<string, unknown>
}

type PortableCustomDataMutator = (data: Record<string, unknown>) => void

const portableCustomImportValidationCases: readonly [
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

function we(p: Partial<WorkoutExercise> = {}): WorkoutExercise {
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

describe('grouped set child operations', () => {
  beforeEach(async () => {
    atomicDb.reset()
    idControl.make = idGen()
    await atomicDb.workoutExercises.put(we({ id: 'we1' }))
  })

  it('logs one parent and ordered child bouts in the same transaction with inherited timestamps', async () => {
    const id = await logGroupedSet('we1', { reps: 10, weightKg: 60, setType: 'drop', side: 'left', multiplier: 2, loggedAt: 5_000 }, [
      { reps: 6, weightKg: 40, partialReps: 2, restSeconds: 0 },
      { reps: 4, weightKg: 50, rir: 0, hitFailure: true, loggedAt: 5_100 },
    ])
    expect(await atomicDb.exerciseSets.toArray()).toEqual([expect.objectContaining({ id, setIndex: 0, side: 'left', multiplier: 2, reps: 10, setType: 'drop' })])
    expect(await listSetSegments(id)).toEqual([
      expect.objectContaining({ exerciseSetId: id, segmentIndex: 0, reps: 6, weightKg: 40, restSeconds: 0, loggedAt: 5_000 }),
      expect.objectContaining({ exerciseSetId: id, segmentIndex: 1, reps: 4, weightKg: 50, hitFailure: true, loggedAt: 5_100 }),
    ])
    expect((await listSetSegments(id)).every((bout) => !('side' in bout) && !('multiplier' in bout))).toBe(true)
    expect(atomicTransactionTables()).toEqual(['workoutExercises', 'exerciseSets', 'exerciseSetSegments'])
  })

  it.each(['ordinary', 'grouped'] as const)(
    'rejects a stale %s set submission after its workout slot is removed',
    async (kind) => {
      await removeWorkoutExercise('we1')

      const log = kind === 'ordinary'
        ? logSet('we1', { reps: 8, weightKg: 60 })
        : logGroupedSet('we1', { reps: 8, weightKg: 60, setType: 'drop' }, [{ reps: 4, weightKg: 40 }])
      await expect(log).rejects.toThrow(/exercise slot.*not found/i)

      expect(await atomicDb.workoutExercises.get('we1')).toBeUndefined()
      expect(await atomicDb.exerciseSets.toArray()).toEqual([])
      expect(await atomicDb.exerciseSetSegments.toArray()).toEqual([])
      expect(atomicTransactionTables()).toEqual(kind === 'ordinary'
        ? ['workoutExercises', 'exerciseSets']
        : ['workoutExercises', 'exerciseSets', 'exerciseSetSegments'])
    },
  )

  it('preserves earlier sets and all-or-nothing writes after a child persistence failure', async () => {
    const first = await logSet('we1', { reps: 8, weightKg: 60 })
    const before = await atomicDb.exerciseSets.toArray()
    atomicDb.failNext('exerciseSetSegments', 'bulkAdd')
    await expect(logGroupedSet('we1', { reps: 8, setType: 'myo' }, [{ reps: 4 }])).rejects.toThrow(/injected/i)
    expect(await atomicDb.exerciseSets.toArray()).toEqual(before)
    expect(await atomicDb.exerciseSetSegments.toArray()).toEqual([])
    expect(await atomicDb.exerciseSets.get(first)).toBeDefined()
  })

  it('rejects a fresh grouped-parent id collision without replacing the existing set', async () => {
    const existing = loggedSet({ id: 's-grouped-collision', workoutExerciseId: 'we1' })
    await atomicDb.exerciseSets.put(existing)
    const before = await atomicDb.exerciseSets.toArray()
    idControl.make = (prefix) => prefix === 's' ? existing.id : `${prefix}_fresh`

    await expect(logGroupedSet('we1', { reps: 8, setType: 'drop' }, [{ reps: 4 }])).rejects.toThrow(
      /already exists/i,
    )

    expect(await atomicDb.exerciseSets.toArray()).toEqual(before)
    expect(await atomicDb.exerciseSetSegments.toArray()).toEqual([])
  })

  it('captures parent and child input before asynchronous work begins', async () => {
    const data: Partial<ExerciseSet> = { reps: 8, setType: 'drop' }
    const bouts = [{ reps: 4, weightKg: 20 }]
    const pending = logGroupedSet('we1', data, bouts)
    data.reps = 99
    bouts[0].reps = 0
    bouts.push({ reps: 2, weightKg: 10 })
    const id = await pending
    expect((await atomicDb.exerciseSets.get(id))?.reps).toBe(8)
    expect(await listSetSegments(id)).toEqual([expect.objectContaining({ reps: 4, weightKg: 20 })])
  })

  it('validates every bout before any source write, including invalid optional values', async () => {
    for (const invalid of [{ reps: 0 }, { reps: 2.5 }, { reps: 3, weightKg: Infinity }, { reps: 3, rir: 11 }, { reps: 3, restSeconds: -1 }, { reps: 3, loggedAt: -1 }]) {
      await expect(logGroupedSet('we1', { reps: 8, setType: 'drop' }, [{ reps: 5 }, invalid])).rejects.toThrow()
      expect(await atomicDb.exerciseSets.count()).toBe(0)
      expect(await atomicDb.exerciseSetSegments.count()).toBe(0)
    }
    for (const invalid of [{ reps: 0, setType: 'drop' as const }, { reps: 8, setType: 'normal' as const }, { reps: 8, setType: 'myo' as const, isWarmup: true }, { reps: 8, setType: 'drop' as const, durationS: 10 }]) {
      await expect(logGroupedSet('we1', invalid, [{ reps: 3 }])).rejects.toThrow()
    }
    await expect(logGroupedSet('we1', { reps: 8, setType: 'myo' }, [])).rejects.toThrow(/at least one/i)
    expect(await atomicDb.exerciseSets.count()).toBe(0)
  })

  it('keeps distinct parent indexes after deletions and across repeated ordinary/grouped calls', async () => {
    const first = await logSet('we1', { reps: 8 })
    await logSet('we1', { reps: 8 })
    await deleteSet(first)
    const grouped = await logGroupedSet('we1', { reps: 8, setType: 'myo' }, [{ reps: 4 }])
    const next = await logGroupedSet('we1', { reps: 8, setType: 'drop' }, [{ reps: 2 }])
    const ordinary = await logSet('we1', { reps: 8 })
    expect((await atomicDb.exerciseSets.toArray()).map((row) => row.setIndex)).toEqual([1, 2, 3, 4])
    expect(new Set([grouped, next, ordinary]).size).toBe(3)
    expect((await listSetSegments(grouped)).map((bout) => bout.reps)).toEqual([4])
    expect((await listSetSegments(next)).map((bout) => bout.reps)).toEqual([2])
    expect(atomicTransactionTables()).toEqual(['workoutExercises', 'exerciseSets'])
  })

  it('creates, updates, orders, batches, and gaplessly deletes child bouts', async () => {
    const parent = loggedSet({ id: 'drop-parent', setType: 'drop', loggedAt: 5_000 })
    await atomicDb.exerciseSets.put(parent)

    const firstId = await addSetSegment(parent.id, {
      reps: 6,
      weightKg: 40,
      partialReps: 1,
      rir: 2,
      restSeconds: 15,
    })
    const secondId = await addSetSegment(parent.id, { reps: 4, weightKg: 30 })
    await updateSetSegment(firstId, {
      reps: 5,
      partialReps: 1,
      hitFailure: true,
      loggedAt: 5_100,
    })

    expect(await listSetSegments(parent.id)).toEqual([
      expect.objectContaining({
        id: firstId,
        segmentIndex: 0,
        reps: 5,
        partialReps: 1,
        hitFailure: true,
        loggedAt: 5_100,
      }),
      expect.objectContaining({ id: secondId, segmentIndex: 1, reps: 4 }),
    ])
    expect((await setSegmentsBySet([parent.id, parent.id])).get(parent.id)?.map((row) => row.id))
      .toEqual([firstId, secondId])

    await deleteSetSegment(firstId)
    expect(await listSetSegments(parent.id)).toEqual([
      expect.objectContaining({ id: secondId, segmentIndex: 0 }),
    ])
  })

  it('preserves children when rejecting an incompatible parent type change', async () => {
    const parent = loggedSet({ id: 'myo-parent', setType: 'myo' })
    await atomicDb.exerciseSets.put(parent)
    const segmentId = await addSetSegment(parent.id, { reps: 4, weightKg: 60 })

    await expect(updateSet(parent.id, { setType: 'normal' })).rejects.toThrow(
      /remove this set's drop\/myo bouts/i,
    )
    await expect(atomicDb.exerciseSets.get(parent.id)).resolves.toEqual(parent)
    await expect(atomicDb.exerciseSetSegments.get(segmentId)).resolves.toEqual(
      expect.objectContaining({ exerciseSetId: parent.id }),
    )
  })

  it('cascade-deletes children with a parent set, workout slot, or workout', async () => {
    const parent = loggedSet({ id: 'drop-parent', setType: 'drop' })
    await atomicDb.exerciseSets.put(parent)
    await addSetSegment(parent.id, { reps: 4, weightKg: 40 })
    await deleteSet(parent.id)
    expect(await atomicDb.exerciseSetSegments.count()).toBe(0)

    const slot = we({ id: 'slot-parent', workoutId: 'workout-parent' })
    const slotSet = loggedSet({
      id: 'slot-set',
      workoutExerciseId: slot.id,
      setType: 'myo',
    })
    await atomicDb.workoutExercises.put(slot)
    await atomicDb.exerciseSets.put(slotSet)
    await addSetSegment(slotSet.id, { reps: 3, weightKg: 60 })
    await removeWorkoutExercise(slot.id)
    expect(await atomicDb.exerciseSetSegments.count()).toBe(0)

    const workout: Workout = {
      id: 'workout-parent',
      name: 'Grouped workout',
      status: 'in_progress',
      source: 'manual',
      startedAt: 1,
      completedAt: null,
      programId: null,
      programTemplateId: null,
      programCycleIndex: null,
    }
    const workoutSlot = we({ id: 'workout-slot', workoutId: workout.id })
    const workoutSet = loggedSet({
      id: 'workout-set',
      workoutExerciseId: workoutSlot.id,
      setType: 'drop',
    })
    await atomicDb.workouts.put(workout)
    await atomicDb.workoutExercises.put(workoutSlot)
    await atomicDb.exerciseSets.put(workoutSet)
    await addSetSegment(workoutSet.id, { reps: 3, weightKg: 40 })
    await deleteWorkout(workout.id)
    expect(await atomicDb.exerciseSetSegments.count()).toBe(0)
  })
})

function tpl(p: Partial<WorkoutTemplate> = {}): WorkoutTemplate {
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

function te(p: Partial<TemplateExercise> = {}): TemplateExercise {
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

function progressionHistorySession(
  performance: ProgressionSetPerformance[],
  prescription: ProgressionHistorySession['prescription'] = {},
): ProgressionHistorySession {
  return { performance, prescription }
}

function generatedWorkout(p: Partial<GeneratedWorkout> = {}): GeneratedWorkout {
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

const ATOMIC_EXERCISE_ID =
  EXERCISES.find((exercise) => exercise.category === 'strength' && exercise.equipment !== 'body only')?.id ??
  EXERCISES[0].id

function atomicWorkoutRecord(p: Partial<Workout> = {}): Workout {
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

function atomicProgramRecord(p: Partial<Program> = {}): Program {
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

function atomicSet(workoutExerciseId: string, loggedAt = 1_700_000_000_000 - 1_000): ExerciseSet {
  return loggedSet({
    id: `set-${workoutExerciseId}`,
    workoutExerciseId,
    loggedAt,
    reps: 8,
    weightKg: 60,
  })
}

function atomicTransactionTables(): string[] {
  return atomicDb.transactionTables.at(-1) ?? []
}

async function programSourceSnapshot() {
  return {
    programs: await atomicDb.programs.toArray(),
    workoutTemplates: await atomicDb.workoutTemplates.toArray(),
    templateExercises: await atomicDb.templateExercises.toArray(),
    programCycleOverrides: await atomicDb.programCycleOverrides.toArray(),
  }
}

async function loggedSourceSnapshot() {
  return {
    workouts: await atomicDb.workouts.toArray(),
    workoutExercises: await atomicDb.workoutExercises.toArray(),
    exerciseSets: await atomicDb.exerciseSets.toArray(),
  }
}

async function backupSourceSnapshot() {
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

async function seedProgramDayEditorState() {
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

async function seedLifecycleProgram(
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
const KNOWN = EXERCISES[0].name
const FAKE = 'Zzz Nonexistent Lift 9000'
const TINY_PNG_DATA_URL = 'data:image/png;base64,iVBORw0KGgo='

function imageDataUrlForBytes(bytes: number): string {
  const padding = bytes % 3 === 0 ? '' : bytes % 3 === 1 ? '==' : '='
  const payloadLength = Math.ceil(bytes / 3) * 4
  return `data:image/png;base64,${'A'.repeat(payloadLength - padding.length)}${padding}`
}

function row(p: Partial<ParsedSetRow> = {}): ParsedSetRow {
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

function session(exercises: { name: string; rows: ParsedSetRow[] }[]): GroupedSession {
  return { dayKey: '2026-06-23', loggedAt: 1000, exercises }
}

describe('database mutation atomicity', () => {
  beforeEach(() => {
    atomicDb.reset()
  })

  it('does not leave a workout shell or slots when generated creation fails', async () => {
    atomicDb.failNext('workoutExercises', 'bulkAdd')

    await expect(createGeneratedWorkout(generatedWorkout())).rejects.toThrow(
      /injected workoutExercises\.bulkAdd failure/i,
    )

    expect(await atomicDb.workouts.count()).toBe(0)
    expect(await atomicDb.workoutExercises.count()).toBe(0)
    expect(await atomicDb.exerciseSets.count()).toBe(0)
    expect(atomicTransactionTables()).toEqual(['workouts', 'workoutExercises'])
  })

  it('rejects an empty generator result before opening a workout transaction', async () => {
    await expect(createGeneratedWorkout(generatedWorkout({ exercises: [] }))).rejects.toThrow(
      /no eligible exercises matched.*no workout was created/i,
    )

    expect(await atomicDb.workouts.count()).toBe(0)
    expect(await atomicDb.workoutExercises.count()).toBe(0)
    expect(atomicDb.transactionTables).toEqual([])
  })

  it('rejects invalid Pick Muscles controls before creating any workout state', async () => {
    const historyRead = vi.spyOn(atomicDb.exerciseSets, 'where').mockImplementation(() => {
      throw new Error('history should not be read for invalid generator options')
    })
    try {
      await expect(generateAndCreateWorkout({ muscleGroupIds: [] })).rejects.toThrow(/at least one muscle/i)
      await expect(generateAndCreateWorkout({ muscleGroupIds: [999] })).rejects.toThrow(/canonical muscle-group ids/i)
      await expect(generateAndCreateWorkout('not-a-split-day' as unknown as Parameters<typeof generateAndCreateWorkout>[0])).rejects.toThrow(
        /unsupported workout split day/i,
      )
      await expect(generateAndCreateWorkout({ day: 'full', muscleGroupIds: [1] })).rejects.toThrow(
        /either a split day or explicit muscles/i,
      )
      await expect(generateAndCreateWorkout({ muscleGroupIds: [1], sessionDurationMin: 9 })).rejects.toThrow(/10 and 180/i)
      await expect(generateAndCreateWorkout({ muscleGroupIds: [1], sessionEquipment: [] })).rejects.toThrow(/at least one equipment/i)
      await expect(generateAndCreateWorkout({
        muscleGroupIds: [1],
        sessionEquipment: 'barbell' as unknown as string[],
      })).rejects.toThrow(/session equipment must be a list/i)
      await expect(generateAndCreateWorkout({
        muscleGroupIds: [1],
        sessionEquipment: [''],
      })).rejects.toThrow(/available equipment labels/i)
      await expect(generateAndCreateWorkout({
        muscleGroupIds: [1],
        sessionEquipment: [42 as unknown as string],
      })).rejects.toThrow(/available equipment labels/i)
      await expect(generateAndCreateWorkout({ muscleGroupIds: [1], sessionEquipment: ['missing machine'] })).rejects.toThrow(/not available/i)
      await expect(generateAndCreateWorkout({
        muscleGroupIds: [1],
        sessionBodyweightOnly: true,
        sessionEquipment: ['barbell'],
      })).rejects.toThrow(/either bodyweight-only mode or specific equipment/i)
    } finally {
      historyRead.mockRestore()
    }

    expect(await atomicDb.workouts.count()).toBe(0)
    expect(await atomicDb.workoutExercises.count()).toBe(0)
    expect(atomicDb.transactionTables).toEqual([])
  })

  it('accepts split-day shorthand and nullish options through the public generator entry point', async () => {
    const splitDayId = await generateAndCreateWorkout('full')
    expect(await atomicDb.workouts.get(splitDayId)).toMatchObject({
      id: splitDayId,
      name: 'Full Body',
      source: 'generated',
    })

    atomicDb.reset()
    const nullOptionsId = await generateAndCreateWorkout(
      null as unknown as Parameters<typeof generateAndCreateWorkout>[0],
    )
    expect(await atomicDb.workouts.get(nullOptionsId)).toMatchObject({
      id: nullOptionsId,
      name: 'Push Day',
      source: 'generated',
    })

    atomicDb.reset()
    const undefinedOptionsId = await generateAndCreateWorkout()
    expect(await atomicDb.workouts.get(undefinedOptionsId)).toMatchObject({
      id: undefinedOptionsId,
      name: 'Push Day',
      source: 'generated',
    })
  })

  it('de-duplicates valid session equipment before creating the generated workout', async () => {
    const workoutId = await generateAndCreateWorkout({
      muscleGroupIds: [1],
      sessionEquipment: ['barbell', 'barbell'],
    })

    const workout = await atomicDb.workouts.get(workoutId) as unknown as Workout
    expect(workout.generationReasons).toContain(
      'Session equipment was limited to barbell for this workout.',
    )
    expect(workout.generationReasons).not.toContain(
      'Session equipment was limited to barbell, barbell for this workout.',
    )
    expect(await atomicDb.workoutExercises.count()).toBeGreaterThan(0)
  })

  it('ignores a missing workout-exercise history row while generating a fresh workout', async () => {
    const orphanSet = loggedSet({
      id: 'orphan-generator-history-set',
      workoutExerciseId: 'missing-generator-history-slot',
      loggedAt: Date.now() - 1_000,
    })
    await atomicDb.exerciseSets.put(orphanSet)

    const workoutId = await generateAndCreateWorkout({ muscleGroupIds: [1] })

    expect(await atomicDb.workouts.get(workoutId)).toMatchObject({
      id: workoutId,
      source: 'generated',
      status: 'in_progress',
    })
    expect(await atomicDb.exerciseSets.get(orphanSet.id)).toEqual(orphanSet)
    expect(await atomicDb.workoutExercises.count()).toBeGreaterThan(0)
  })

  it.each([
    ['weight-only', { reps: null, weightKg: 120 }],
    ['timed row with stale reps and load', { reps: 8, weightKg: 120, durationS: 600 }],
  ] as const)('does not seed generator history from a %s CSV row', async (_kind, setFields) => {
    const exercise = EXERCISES.find((candidate) =>
      candidate.category === 'strength' &&
      candidate.muscles.some((muscle) => muscle.muscleGroupId === 1 && muscle.role === 'primary'),
    )
    if (!exercise) throw new Error('Expected a bundled primary chest strength exercise.')

    const importedAt = Date.parse('2026-09-26T12:00:00.000Z')
    const generateSpy = vi.spyOn(generatorEngine, 'generateWorkout')
    vi.useFakeTimers()
    vi.setSystemTime(importedAt + 60_000)
    try {
      const csv = toWorkoutCsv([row({
        date: '2026-09-26 12:00:00 +0000',
        loggedAt: importedAt,
        exercise: exercise.name,
        ...setFields,
      })])
      await expect(importWorkoutCsv(csv)).resolves.toMatchObject({ setsImported: 1 })

      await generateAndCreateWorkout({ muscleGroupIds: [1] })

      const generatorInput = generateSpy.mock.calls.at(-1)?.[0]
      expect(generatorInput?.lastWeightByExercise.has(exercise.id)).toBe(false)
      expect(generatorInput?.progressionByExercise?.has(exercise.id)).toBe(false)
    } finally {
      generateSpy.mockRestore()
      vi.useRealTimers()
    }
  })

  it('does not pass legacy timed rows with stale reps and load into generator progression', async () => {
    const exercise = EXERCISES.find((candidate) =>
      candidate.category === 'strength' &&
      candidate.muscles.some((muscle) => muscle.muscleGroupId === 1 && muscle.role === 'primary'),
    )
    if (!exercise) throw new Error('Expected a bundled primary chest strength exercise.')

    const now = Date.parse('2026-09-27T12:00:00.000Z')
    await atomicDb.planConfig.put({ ...DEFAULT_PLAN, goal: 'general' })
    const historyWorkoutId = 'w-generator-timed-history'
    const historySlotId = 'we-generator-timed-history'
    await atomicDb.workouts.put(atomicWorkoutRecord({
      id: historyWorkoutId,
      status: 'completed',
      startedAt: now - 3_000,
      completedAt: now - 500,
    }))
    await atomicDb.workoutExercises.put(we({
      id: historySlotId,
      workoutId: historyWorkoutId,
      exerciseId: exercise.id,
      targetSets: 1,
      targetReps: 8,
      targetWeightKg: 80,
    }))
    await atomicDb.exerciseSets.bulkPut([
      loggedSet({
        id: 'generator-history-working',
        workoutExerciseId: historySlotId,
        setIndex: 0,
        reps: 8,
        weightKg: 80,
        loggedAt: now - 2_000,
      }),
      loggedSet({
        id: 'generator-history-timed-legacy',
        workoutExerciseId: historySlotId,
        setIndex: 1,
        reps: 15,
        weightKg: 120,
        durationS: 60,
        setType: 'timed',
        loggedAt: now - 1_000,
      }),
      loggedSet({
        id: 'generator-history-duration-only',
        workoutExerciseId: historySlotId,
        setIndex: 2,
        reps: 15,
        weightKg: 120,
        durationS: 45,
        loggedAt: now - 500,
      }),
    ])

    const generateSpy = vi.spyOn(generatorEngine, 'generateWorkout')
    vi.useFakeTimers()
    vi.setSystemTime(now)
    try {
      await generateAndCreateWorkout({ muscleGroupIds: [1] })

      const history = generateSpy.mock.calls.at(-1)?.[0].progressionByExercise?.get(exercise.id)
      expect(history?.performance).toHaveLength(1)
      expect(history?.performance[0]).toMatchObject({ reps: 8, weightKg: 80 })
      expect(generateSpy.mock.calls.at(-1)?.[0].targetDeficit?.get(1)).toBeCloseTo(10 / 7)
    } finally {
      generateSpy.mockRestore()
      vi.useRealTimers()
    }
  })

  it('fetches history through a longer configured generator variability window', async () => {
    const now = 1_800_000_000_000
    const previousWindowDays = GENERATOR_CONFIG.recentExerciseWindowDays
    const longWindowDays = Math.max(
      RECOVERY_CONFIG.capacityWindowDays,
      STRENGTH_CONFIG.recencyWindowDays,
    ) + 1
    const cutoffSpy = vi.spyOn(AtomicMemoryCollection.prototype, 'aboveOrEqual')
    GENERATOR_CONFIG.recentExerciseWindowDays = longWindowDays
    vi.useFakeTimers()
    vi.setSystemTime(now)
    try {
      await generateAndCreateWorkout({ muscleGroupIds: [1] })

      expect(cutoffSpy).toHaveBeenCalledWith(now - longWindowDays * 86_400_000)
    } finally {
      GENERATOR_CONFIG.recentExerciseWindowDays = previousWindowDays
      vi.useRealTimers()
      cutoffSpy.mockRestore()
    }
  })

  it('applies one-session overrides without rewriting the saved plan', async () => {
    const savedPlan = {
      ...DEFAULT_PLAN,
      sessionDurationMin: 55,
      equipment: ['barbell', 'dumbbell'],
      bodyweightOnly: false,
    }
    await atomicDb.planConfig.put(savedPlan)
    const before = await atomicDb.planConfig.get('singleton')

    const workoutId = await generateAndCreateWorkout({
      muscleGroupIds: [1],
      sessionDurationMin: 30,
      sessionBodyweightOnly: true,
    })

    const workout = await atomicDb.workouts.get(workoutId) as unknown as Workout
    const slots = await atomicDb.workoutExercises.toArray() as unknown as WorkoutExercise[]
    expect(await atomicDb.planConfig.get('singleton')).toEqual(before)
    expect(workout).toMatchObject({
      id: workoutId,
      name: 'Chest Workout',
      source: 'generated',
      status: 'in_progress',
    })
    expect(workout.generationReasons).toEqual(expect.arrayContaining([
      'Session duration was set to 30 minutes for this workout.',
      'Session equipment was limited to bodyweight-only movements for this workout.',
    ]))
    expect(slots.length).toBeGreaterThan(0)
    expect(slots.every((slot) =>
      EXERCISES.find((exercise) => exercise.id === slot.exerciseId)?.equipment === 'body only'
    )).toBe(true)
  })

  it('does not create an activity-only shell when every selected muscle is too fatigued', async () => {
    const now = 1_800_000_000_000
    const chestExercise = EXERCISES.find((exercise) =>
      exercise.category === 'strength' &&
      exercise.muscles.some((muscle) => muscle.muscleGroupId === 1 && muscle.role === 'primary'),
    )
    if (!chestExercise) throw new Error('Expected a bundled primary chest exercise.')
    const historySlot = we({
      id: 'we-fatigued-chest',
      workoutId: 'w-fatigued-history',
      exerciseId: chestExercise.id,
    })
    const historySets = Array.from({ length: 4 }, (_, index) => loggedSet({
      id: `set-fatigued-chest-${index}`,
      workoutExerciseId: historySlot.id,
      setIndex: index,
      reps: 8,
      weightKg: 80,
      loggedAt: now - 1_000,
    }))
    await atomicDb.planConfig.put({ ...DEFAULT_PLAN, cardioEnabled: true })
    await atomicDb.workoutExercises.put(historySlot)
    await atomicDb.exerciseSets.bulkPut(historySets)

    vi.useFakeTimers()
    vi.setSystemTime(now)
    try {
      await expect(generateAndCreateWorkout({ muscleGroupIds: [1] })).rejects.toThrow(
        /no eligible exercises matched the selected muscles.*no workout was created/i,
      )
    } finally {
      vi.useRealTimers()
    }

    expect(await atomicDb.workouts.count()).toBe(0)
    expect(await atomicDb.workoutExercises.toArray()).toEqual([historySlot])
    expect(await atomicDb.exerciseSets.toArray()).toEqual(historySets)
  })

  it('starts an on-demand workout without mutating plans, programs, templates, or the catalog', async () => {
    const definition = listOnDemandWorkouts()[0]
    const savedPlan = { ...DEFAULT_PLAN, sessionDurationMin: 65 }
    const program = atomicProgramRecord({ id: 'prog-on-demand', status: 'active' })
    await atomicDb.planConfig.put(savedPlan)
    await atomicDb.programs.put(program)
    const catalogBefore = structuredClone(listOnDemandWorkouts())

    const workoutId = await createWorkoutFromOnDemand(definition.slug)

    const workout = await atomicDb.workouts.get(workoutId) as unknown as Workout
    const slots = await atomicDb.workoutExercises.toArray() as unknown as WorkoutExercise[]
    expect(workout).toMatchObject({ name: definition.name, source: 'template', status: 'in_progress' })
    expect(slots.map((slot) => slot.exerciseId)).toEqual(
      definition.exercises.map((exercise) => exercise.exerciseId),
    )
    expect(await atomicDb.exerciseSets.count()).toBe(0)
    expect(await atomicDb.workoutTemplates.count()).toBe(0)
    expect(await atomicDb.templateExercises.count()).toBe(0)
    expect(await atomicDb.planConfig.get('singleton')).toEqual(savedPlan)
    expect(await atomicDb.programs.get(program.id)).toEqual(program)
    expect(listOnDemandWorkouts()).toEqual(catalogBefore)
  })

  it('rejects unavailable on-demand requests and rolls back failed starts', async () => {
    await expect(createWorkoutFromOnDemand('not-a-real-workout')).rejects.toThrow(/not available/i)
    expect(await atomicDb.workouts.count()).toBe(0)
    expect(atomicDb.transactionTables).toEqual([])

    atomicDb.failNext('workoutExercises', 'bulkAdd')
    await expect(createWorkoutFromOnDemand(listOnDemandWorkouts()[0].slug)).rejects.toThrow(
      /injected workoutExercises\.bulkAdd failure/i,
    )
    expect(await atomicDb.workouts.count()).toBe(0)
    expect(await atomicDb.workoutExercises.count()).toBe(0)
    expect(atomicTransactionTables()).toEqual(['workouts', 'workoutExercises'])
  })

  it('creates repeated starter programs as independent linked plan graphs', async () => {
    const definition = listStarterPrograms()[0]
    const savedPlan = {
      ...DEFAULT_PLAN,
      focusMuscleTargets: [{ muscleGroupId: 1, points: 3 }],
      deprioritizedMuscleGroupIds: [4],
      focusExercisesEnabled: true,
      focusExerciseIds: [EXERCISES[0].id],
    }
    await atomicDb.planConfig.put(savedPlan)

    const firstId = await createStarterProgram(definition.slug)
    const secondId = await createStarterProgram(definition.slug)

    expect(secondId).not.toBe(firstId)
    const programs = await atomicDb.programs.toArray() as unknown as Program[]
    const templates = await atomicDb.workoutTemplates.toArray() as unknown as WorkoutTemplate[]
    const slots = await atomicDb.templateExercises.toArray() as unknown as TemplateExercise[]
    expect(programs).toHaveLength(2)
    expect(templates).toHaveLength(definition.days.length * 2)
    expect(slots).toHaveLength(
      definition.days.reduce((total, day) => total + day.exercises.length, 0) * 2,
    )
    for (const program of programs) {
      const ownedTemplates = templates
        .filter((template) => template.programId === program.id)
        .sort((left, right) => (left.programOrderIndex ?? 0) - (right.programOrderIndex ?? 0))
      expect(ownedTemplates.map((template) => template.programOrderIndex)).toEqual(
        definition.days.map((_, index) => index),
      )
      expect(ownedTemplates.every((template) => template.programRevision === program.revision)).toBe(true)
      const ownedTemplateIds = new Set(ownedTemplates.map((template) => template.id))
      expect(slots.filter((slot) => ownedTemplateIds.has(slot.templateId))).toHaveLength(
        definition.days.reduce((total, day) => total + day.exercises.length, 0),
      )
      expect(program).toMatchObject({
        cycleCount: definition.cycleCount,
        workoutsPerWeek: definition.workoutsPerWeek,
        scheduleDays: definition.scheduleDays,
        sessionDurationMin: definition.sessionDurationMin,
        trainingSplit: definition.trainingSplit,
        goal: definition.goal,
        focusMuscleTargets: [{ muscleGroupId: 1, points: 3 }],
        deprioritizedMuscleGroupIds: [4],
        focusExerciseIds: [EXERCISES[0].id],
      })
    }
    expect(await atomicDb.planConfig.get('singleton')).toEqual(savedPlan)
    expect(await atomicDb.workouts.count()).toBe(0)
    expect(await atomicDb.exerciseSets.count()).toBe(0)
  })

  it('rolls back every starter-program source row after a late write failure', async () => {
    const definition = listStarterPrograms()[0]
    atomicDb.failNext('templateExercises', 'bulkAdd')

    await expect(createStarterProgram(definition.slug)).rejects.toThrow(
      /injected templateExercises\.bulkAdd failure/i,
    )

    expect(await atomicDb.programs.count()).toBe(0)
    expect(await atomicDb.workoutTemplates.count()).toBe(0)
    expect(await atomicDb.templateExercises.count()).toBe(0)
    expect(await atomicDb.workouts.count()).toBe(0)
    expect(await atomicDb.exerciseSets.count()).toBe(0)
    expect(atomicTransactionTables()).toEqual(['programs', 'workoutTemplates', 'templateExercises'])
  })

  it('keeps existing source rows when CSV import fails after creating its parent rows', async () => {
    const oldWorkout = atomicWorkoutRecord({ id: 'w-old-import' })
    const oldSlot = we({ id: 'we-old-import', workoutId: oldWorkout.id, exerciseId: ATOMIC_EXERCISE_ID })
    const oldSet = atomicSet(oldSlot.id)
    await atomicDb.workouts.put(oldWorkout)
    await atomicDb.workoutExercises.put(oldSlot)
    await atomicDb.exerciseSets.put(oldSet)
    const before = {
      workouts: await atomicDb.workouts.toArray(),
      workoutExercises: await atomicDb.workoutExercises.toArray(),
      exerciseSets: await atomicDb.exerciseSets.toArray(),
    }

    atomicDb.failNext('workoutExercises', 'bulkAdd')
    await expect(importWorkoutCsv(toWorkoutCsv([row()]))).rejects.toThrow(
      /injected workoutExercises\.bulkAdd failure/i,
    )

    expect(await atomicDb.workouts.toArray()).toEqual(before.workouts)
    expect(await atomicDb.workoutExercises.toArray()).toEqual(before.workoutExercises)
    expect(await atomicDb.exerciseSets.toArray()).toEqual(before.exerciseSets)
    expect(atomicTransactionTables()).toEqual(['workouts', 'workoutExercises', 'exerciseSets'])
  })

  it('rejects a CSV import whose fresh workout id collides, without overwriting the existing log', async () => {
    const existingWorkout = atomicWorkoutRecord({ id: 'w-import-collision', name: 'Keep this workout' })
    const existingSlot = we({ id: 'we-import-keep', workoutId: existingWorkout.id, exerciseId: ATOMIC_EXERCISE_ID })
    const existingSet = atomicSet(existingSlot.id)
    await atomicDb.workouts.put(existingWorkout)
    await atomicDb.workoutExercises.put(existingSlot)
    await atomicDb.exerciseSets.put(existingSet)
    const before = {
      workouts: await atomicDb.workouts.toArray(),
      workoutExercises: await atomicDb.workoutExercises.toArray(),
      exerciseSets: await atomicDb.exerciseSets.toArray(),
    }
    idControl.make = (prefix) => prefix === 'w' ? existingWorkout.id : `${prefix}_fresh`

    await expect(importWorkoutCsv(toWorkoutCsv([row()]))).rejects.toThrow(/already exists/i)

    expect(await atomicDb.workouts.toArray()).toEqual(before.workouts)
    expect(await atomicDb.workoutExercises.toArray()).toEqual(before.workoutExercises)
    expect(await atomicDb.exerciseSets.toArray()).toEqual(before.exerciseSets)
  })

  it('keeps create, log, and finish source rows unchanged when their writes fail', async () => {
    atomicDb.failNext('workouts', 'add')
    await expect(createWorkout('Failed manual workout')).rejects.toThrow(
      /injected workouts\.add failure/i,
    )
    expect(await atomicDb.workouts.count()).toBe(0)

    const workout = atomicWorkoutRecord({ id: 'w-log-finish' })
    const slot = we({ id: 'we-log-finish', workoutId: workout.id, exerciseId: ATOMIC_EXERCISE_ID })
    await atomicDb.workouts.put(workout)
    await atomicDb.workoutExercises.put(slot)

    atomicDb.failNext('exerciseSets', 'add')
    await expect(logSet(slot.id, { reps: 8, weightKg: 60 })).rejects.toThrow(
      /injected exerciseSets\.add failure/i,
    )
    expect(await atomicDb.exerciseSets.toArray()).toEqual([])

    atomicDb.failNext('workouts', 'update')
    await expect(completeWorkout(workout.id)).rejects.toThrow(/injected workouts\.update failure/i)
    expect((await atomicDb.workouts.get(workout.id))?.status).toBe('in_progress')

    await expect(logSet(slot.id, { reps: 8, weightKg: 60 })).resolves.toMatch(/^s_/)
    await completeWorkout(workout.id)
    expect((await atomicDb.workouts.get(workout.id))?.status).toBe('completed')
    expect(await atomicDb.exerciseSets.count()).toBe(1)
  })

  it('rejects fresh manual workout, slot, and set id collisions without overwriting source rows', async () => {
    const existingWorkout = atomicWorkoutRecord({ id: 'w-manual-collision', name: 'Keep this workout' })
    await atomicDb.workouts.put(existingWorkout)
    idControl.make = (prefix) => prefix === 'w' ? existingWorkout.id : `${prefix}_fresh`

    await expect(createWorkout('Colliding workout')).rejects.toThrow(/already exists/i)
    await expect(createPastWorkout('Colliding past workout', existingWorkout.startedAt ?? 1_700_000_000_000)).rejects.toThrow(
      /already exists/i,
    )
    expect(await atomicDb.workouts.toArray()).toEqual([existingWorkout])

    const existingSlot = we({ id: 'we-manual-collision', workoutId: existingWorkout.id })
    await atomicDb.workoutExercises.put(existingSlot)
    idControl.make = (prefix) => prefix === 'we' ? existingSlot.id : `${prefix}_fresh`

    await expect(addExerciseToWorkout(existingWorkout.id, ATOMIC_EXERCISE_ID)).rejects.toThrow(/already exists/i)
    expect(await atomicDb.workoutExercises.toArray()).toEqual([existingSlot])

    const existingSet = atomicSet(existingSlot.id, 1_700_000_000_001)
    await atomicDb.exerciseSets.put({ ...existingSet, id: 's-manual-collision' })
    idControl.make = (prefix) => prefix === 's' ? 's-manual-collision' : `${prefix}_fresh`

    await expect(logSet(existingSlot.id, { reps: 8, weightKg: 60 })).rejects.toThrow(/already exists/i)
    expect(await atomicDb.exerciseSets.toArray()).toEqual([{ ...existingSet, id: 's-manual-collision' }])
  })

  it('rejects a fresh custom-exercise id collision without replacing local content', async () => {
    const existing = { id: 'custom_exercise_collision', name: 'Keep this custom exercise' }
    await atomicDb.customExercises.put(existing)
    idControl.make = (prefix) => prefix === 'custom' ? existing.id : `${prefix}_fresh`

    await expect(createCustomExercise({
      name: 'Fresh collision exercise',
      level: 'intermediate',
      mechanic: 'compound',
      primaryMuscleGroupId: 1,
    })).rejects.toThrow(/already exists/i)

    expect(await atomicDb.customExercises.toArray()).toEqual([existing])
  })

  it('restores a deleted workout, slots, and sets when the final delete fails', async () => {
    const workout = atomicWorkoutRecord({ id: 'w-delete' })
    const firstSlot = we({ id: 'we-delete-a', workoutId: workout.id, exerciseId: ATOMIC_EXERCISE_ID })
    const secondSlot = we({ id: 'we-delete-b', workoutId: workout.id, orderIndex: 1, exerciseId: ATOMIC_EXERCISE_ID })
    const firstSet = { ...atomicSet(firstSlot.id), setType: 'drop' as const }
    const secondSet = atomicSet(secondSlot.id)
    const firstSegment: SetSegment = {
      id: 'segment-delete-a',
      exerciseSetId: firstSet.id,
      segmentIndex: 0,
      reps: 4,
      weightKg: 40,
      partialReps: null,
      rir: 2,
      hitFailure: false,
      restSeconds: 20,
      loggedAt: firstSet.loggedAt + 500,
    }
    await atomicDb.workouts.put(workout)
    await atomicDb.workoutExercises.bulkPut([firstSlot, secondSlot])
    await atomicDb.exerciseSets.bulkPut([firstSet, secondSet])
    await atomicDb.exerciseSetSegments.put(firstSegment)
    const before = {
      workouts: await atomicDb.workouts.toArray(),
      workoutExercises: await atomicDb.workoutExercises.toArray(),
      exerciseSets: await atomicDb.exerciseSets.toArray(),
      exerciseSetSegments: await atomicDb.exerciseSetSegments.toArray(),
    }

    atomicDb.failNext('workouts', 'delete')
    await expect(deleteWorkout(workout.id)).rejects.toThrow(/injected workouts\.delete failure/i)

    await expect(atomicDb.workouts.toArray()).resolves.toEqual(before.workouts)
    await expect(atomicDb.workoutExercises.toArray()).resolves.toEqual(before.workoutExercises)
    await expect(atomicDb.exerciseSets.toArray()).resolves.toEqual(before.exerciseSets)
    await expect(atomicDb.exerciseSetSegments.toArray()).resolves.toEqual(before.exerciseSetSegments)
    expect(atomicTransactionTables()).toEqual([
      'workouts',
      'workoutExercises',
      'exerciseSets',
      'exerciseSetSegments',
    ])

    // The surviving normalized source rows are enough to rebuild derived views; no persisted
    // recovery, strength, target, or volume row is needed to make the failed delete recoverable.
    const now = 1_700_000_000_000
    const sourceSets = (await atomicDb.exerciseSets.toArray()) as unknown as ExerciseSet[]
    const sourceSegments = (await atomicDb.exerciseSetSegments.toArray()) as unknown as SetSegment[]
    const exerciseIdByWe = new Map([
      [firstSlot.id, ATOMIC_EXERCISE_ID],
      [secondSlot.id, ATOMIC_EXERCISE_ID],
    ])
    const workoutIdByWe = new Map([
      [firstSlot.id, firstSlot.workoutId],
      [secondSlot.id, secondSlot.workoutId],
    ])
    const recoveryWithoutSegments = computeRecovery(sourceSets, exerciseIdByWe, {
      now,
      bodyweightKg: 80,
      experience: 'intermediate',
      workoutIdByWe,
    })
    const recovery = computeRecovery(sourceSets, exerciseIdByWe, {
      now,
      bodyweightKg: 80,
      experience: 'intermediate',
      workoutIdByWe,
      segmentsBySet: new Map([[firstSet.id, sourceSegments]]),
    })
    const strength = computeStrength(sourceSets, exerciseIdByWe, {
      now,
      bodyweightKg: 80,
    })
    const { start, end } = weekBounds(now)
    const targets = computeWeeklyTargets(sourceSets, exerciseIdByWe, {
      weekStart: start,
      weekEnd: end,
      goal: 'general',
    })
    expect(recovery.some((state) => state.fatigue > 0)).toBe(true)
    expect(recovery.reduce((sum, state) => sum + state.fatigue, 0)).toBeGreaterThan(
      recoveryWithoutSegments.reduce((sum, state) => sum + state.fatigue, 0),
    )
    expect(strength.perExercise.get(ATOMIC_EXERCISE_ID)).toBeGreaterThan(0)
    expect(targets.muscles.some((muscle) => muscle.completed > 0)).toBe(true)
  })

  it('refuses to discard a completed workout and preserves every source row', async () => {
    const workout = atomicWorkoutRecord({
      id: 'w-completed-discard',
      status: 'completed',
      completedAt: 1_700_000_100_000,
    })
    const slot = we({ id: 'we-completed-discard', workoutId: workout.id, exerciseId: ATOMIC_EXERCISE_ID })
    const set = atomicSet(slot.id)
    await atomicDb.workouts.put(workout)
    await atomicDb.workoutExercises.put(slot)
    await atomicDb.exerciseSets.put(set)
    const before = await loggedSourceSnapshot()

    await expect(deleteWorkout(workout.id)).rejects.toThrow(/completed workouts cannot be discarded/i)
    await expect(completeWorkout(workout.id)).rejects.toThrow(/completed workouts cannot be finished/i)
    await expect(pauseWorkout(workout.id)).rejects.toThrow(/completed workouts cannot be paused/i)

    expect(await loggedSourceSnapshot()).toEqual(before)
    expect(atomicTransactionTables()).toEqual(['workouts'])
  })

  it('does not leave a template without its slots when template save fails', async () => {
    const workout = atomicWorkoutRecord({ id: 'w-template', status: 'completed' })
    const slot = we({ id: 'we-template', workoutId: workout.id, exerciseId: ATOMIC_EXERCISE_ID })
    await atomicDb.workouts.put(workout)
    await atomicDb.workoutExercises.put(slot)
    const sourceBefore = await loggedSourceSnapshot()
    atomicDb.failNext('templateExercises', 'bulkAdd')

    await expect(saveWorkoutAsTemplate(workout.id)).rejects.toThrow(
      /injected templateExercises\.bulkAdd failure/i,
    )

    expect(await atomicDb.workoutTemplates.count()).toBe(0)
    expect(await atomicDb.templateExercises.count()).toBe(0)
    expect(await loggedSourceSnapshot()).toEqual(sourceBefore)
    expect(atomicTransactionTables()).toEqual(['workoutTemplates', 'templateExercises'])
  })

  it('rolls back a failed additive template import without changing an existing saved workout', async () => {
    const existing = tpl({ id: 'wt-existing-import', name: 'Existing saved workout' })
    const existingSlot = te({
      id: 'te-existing-import',
      templateId: existing.id,
      targetReps: 8,
      targetWeightKg: 60,
    })
    await atomicDb.workoutTemplates.put(existing)
    await atomicDb.templateExercises.put(existingSlot)
    const before = await backupSourceSnapshot()
    const importedTemplate = tpl({ id: 'wt-remote-import', name: 'Imported workout' })
    const importedText = JSON.stringify({
      app: 'HypertrophyOS',
      kind: 'workout_template',
      version: 1,
      exportedAt: 2_000,
      data: {
        template: importedTemplate,
        templateExercises: [te({ id: 'te-remote-import', templateId: importedTemplate.id })],
        customExercises: [],
      },
    })
    atomicDb.failNext('templateExercises', 'bulkAdd')

    await expect(importWorkoutTemplateJson(importedText)).rejects.toThrow(
      /injected templateExercises\.bulkAdd failure/i,
    )

    expect(await backupSourceSnapshot()).toEqual(before)
    expect(atomicTransactionTables()).toEqual(['workoutTemplates', 'templateExercises', 'customExercises'])
  })

  it('rejects a generated template id collision instead of overwriting an existing saved workout', async () => {
    const existing = tpl({ id: 'wt-template-collision', name: 'Do not overwrite' })
    const existingSlot = te({ id: 'te-template-collision', templateId: existing.id })
    await atomicDb.workoutTemplates.put(existing)
    await atomicDb.templateExercises.put(existingSlot)
    const before = await backupSourceSnapshot()
    let sequence = 0
    idControl.make = (prefix) => prefix === 'wt' ? existing.id : `${prefix}_fresh_${++sequence}`

    await expect(importWorkoutTemplateJson(JSON.stringify({
      app: 'HypertrophyOS',
      kind: 'workout_template',
      version: 1,
      exportedAt: 2_000,
      data: {
        template: tpl({ id: 'wt-remote-collision', name: 'Imported workout' }),
        templateExercises: [te({ id: 'te-remote-collision', templateId: 'wt-remote-collision' })],
        customExercises: [],
      },
    }))).rejects.toThrow(/already exists/i)

    expect(await backupSourceSnapshot()).toEqual(before)
    expect(atomicTransactionTables()).toEqual(['workoutTemplates', 'templateExercises', 'customExercises'])
  })

  it('rejects a fresh saved-workout id collision instead of overwriting an existing workout', async () => {
    const template = tpl({ id: 'wt-start-collision', name: 'Start collision' })
    const slot = te({ id: 'te-start-collision', templateId: template.id })
    const existing = atomicWorkoutRecord({ id: 'w-start-collision', name: 'Do not overwrite' })
    await atomicDb.workoutTemplates.put(template)
    await atomicDb.templateExercises.put(slot)
    await atomicDb.workouts.put(existing)
    const before = await loggedSourceSnapshot()
    idControl.make = (prefix) => prefix === 'w' ? existing.id : `${prefix}_fresh`

    await expect(createWorkoutFromTemplate(template.id)).rejects.toThrow(/already exists/i)

    expect(await loggedSourceSnapshot()).toEqual(before)
    expect(atomicTransactionTables()).toEqual(['workouts', 'workoutExercises'])
  })

  it('exports canonical timed prescriptions without mutating the saved source rows', async () => {
    const template = tpl({ id: 'wt-export-timed', name: 'Timed export' })
    const slot = te({
      id: 'te-export-timed',
      templateId: template.id,
      targetSets: 2,
      targetReps: 12,
      targetWeightKg: 80,
      setType: 'amrap',
      minReps: 8,
      maxReps: 12,
      progressionMode: 'weight_first',
      tempoNotes: '3-1-1',
      targetRir: 2,
      targetDurationS: 30,
      roundDurationsS: [30, 45],
      roundRestSeconds: [15, 20],
      warmupSets: [{ reps: 5, weightKg: 40 }],
    })
    await atomicDb.workoutTemplates.put(template)
    await atomicDb.templateExercises.put(slot)

    const exported = JSON.parse(await exportWorkoutTemplateJson(template.id)) as {
      data: { templateExercises: TemplateExercise[] }
    }

    expect(exported.data.templateExercises[0]).toMatchObject({
      targetSets: 2,
      targetReps: null,
      targetWeightKg: null,
      setType: null,
      minReps: null,
      maxReps: null,
      progressionMode: null,
      tempoNotes: null,
      targetRir: null,
      targetDurationS: 30,
      roundDurationsS: [30, 45],
      roundRestSeconds: [15, 20],
      warmupSets: null,
    })
    expect(await atomicDb.templateExercises.get(slot.id)).toEqual(slot)
  })

  it('applies saved-workout prescription edits only to future workouts and leaves history immutable', async () => {
    const template = tpl({ id: 'wt-future-only', name: 'Future only' })
    const templateSlot = te({
      id: 'te-future-only',
      templateId: template.id,
      targetReps: 8,
      targetWeightKg: 60,
    })
    const history = atomicWorkoutRecord({
      id: 'w-template-history',
      name: template.name,
      source: 'template',
      status: 'completed',
      completedAt: 1_700_000_100_000,
    })
    const historySlot = we({
      id: 'we-template-history',
      workoutId: history.id,
      exerciseId: templateSlot.exerciseId,
      targetReps: 8,
      targetWeightKg: 60,
    })
    const historySet = atomicSet(historySlot.id)
    await atomicDb.workoutTemplates.put(template)
    await atomicDb.templateExercises.put(templateSlot)
    await atomicDb.workouts.put(history)
    await atomicDb.workoutExercises.put(historySlot)
    await atomicDb.exerciseSets.put(historySet)
    const historyBefore = await loggedSourceSnapshot()

    await updateTemplateExercisePrescription(templateSlot.id, { targetReps: 10, targetWeightKg: 65 })
    const futureWorkoutId = await createWorkoutFromTemplate(template.id)
    const futureSlots = await atomicDb.workoutExercises.where('workoutId').equals(futureWorkoutId).toArray()

    expect(futureSlots).toHaveLength(1)
    expect(futureSlots[0]).toMatchObject({ targetReps: 10, targetWeightKg: 65 })
    expect(await atomicDb.workouts.get(history.id)).toEqual(historyBefore.workouts[0])
    expect(await atomicDb.workoutExercises.get(historySlot.id)).toEqual(historyBefore.workoutExercises[0])
    expect(await atomicDb.exerciseSets.get(historySet.id)).toEqual(historyBefore.exerciseSets[0])
    expect(await atomicDb.templateExercises.get(templateSlot.id)).toMatchObject({
      targetReps: 10,
      targetWeightKg: 65,
    })
  })

  it('continues current-recommendation starts from the latest workout prescription', async () => {
    const now = Date.now()
    const template = tpl({ id: 'wt-progression-repeat', name: 'Progression repeat' })
    const templateSlot = te({
      id: 'te-progression-repeat',
      templateId: template.id,
      targetSets: 3,
      targetReps: 8,
      targetWeightKg: 100,
      minReps: 8,
      maxReps: 15,
    })
    const history = atomicWorkoutRecord({
      id: 'w-progression-repeat-history',
      status: 'completed',
      startedAt: now - 10_000,
      completedAt: now - 5_000,
    })
    const historySlot = we({
      id: 'we-progression-repeat-history',
      workoutId: history.id,
      exerciseId: templateSlot.exerciseId,
      targetSets: 3,
      targetReps: 9,
      targetWeightKg: 100,
      minReps: 8,
      maxReps: 15,
    })
    const historySets = [0, 1, 2].map((setIndex) => loggedSet({
      id: `s-progression-repeat-${setIndex}`,
      workoutExerciseId: historySlot.id,
      setIndex,
      loggedAt: now - 4_000 + setIndex,
      reps: 9,
      weightKg: 100,
    }))
    await atomicDb.workoutTemplates.put(template)
    await atomicDb.templateExercises.put(templateSlot)
    await atomicDb.workouts.put(history)
    await atomicDb.workoutExercises.put(historySlot)
    await atomicDb.exerciseSets.bulkPut(historySets)

    const newWorkoutId = await createWorkoutFromTemplateWithOptions(template.id, {
      weightAdaptation: 'current_recommendation',
    })
    const newSlots = await atomicDb.workoutExercises.where('workoutId').equals(newWorkoutId).toArray()

    expect(newSlots).toHaveLength(1)
    expect(newSlots[0]).toMatchObject({
      targetSets: 3,
      targetReps: 10,
      targetWeightKg: 100,
      progressionAction: 'add_reps',
    })
    expect(await atomicDb.templateExercises.get(templateSlot.id)).toEqual(templateSlot)
    expect(await atomicDb.workoutExercises.get(historySlot.id)).toEqual(historySlot)
    expect(await atomicDb.exerciseSets.bulkGet(historySets.map((set) => set.id))).toEqual(historySets)
  })

  it('rejects standalone template mutators for program-owned days without changing plans or history', async () => {
    const operations: Array<{
      name: string
      invoke: (day: WorkoutTemplate, slots: TemplateExercise[]) => Promise<unknown>
    }> = [
      { name: 'rename', invoke: (day) => renameTemplate(day.id, 'Changed through the wrong surface') },
      { name: 'delete', invoke: (day) => deleteTemplate(day.id) },
      { name: 'move', invoke: (_day, slots) => moveTemplateExercise(slots[0].id, 1) },
      { name: 'remove', invoke: (_day, slots) => removeTemplateExercise(slots[0].id) },
      {
        name: 'prescription update',
        invoke: (_day, slots) => updateTemplateExercisePrescription(slots[0].id, { targetReps: 12 }),
      },
    ]

    for (const operation of operations) {
      atomicDb.reset()
      const program = atomicProgramRecord({ id: `prog-owned-${operation.name}` })
      const day = tpl({
        id: `wt-owned-${operation.name}`,
        programId: program.id,
        programOrderIndex: 0,
        programRevision: 0,
      })
      const slots = [
        te({ id: `te-owned-a-${operation.name}`, templateId: day.id, orderIndex: 0 }),
        te({ id: `te-owned-b-${operation.name}`, templateId: day.id, orderIndex: 1 }),
      ]
      const history = atomicWorkoutRecord({
        id: `w-owned-history-${operation.name}`,
        source: 'program',
        status: 'completed',
        completedAt: 1_700_000_100_000,
        programId: program.id,
        programTemplateId: day.id,
        programCycleIndex: 0,
      })
      const historySlot = we({
        id: `we-owned-history-${operation.name}`,
        workoutId: history.id,
        exerciseId: slots[0].exerciseId,
      })
      const historySet = atomicSet(historySlot.id)
      await atomicDb.programs.put(program)
      await atomicDb.workoutTemplates.put(day)
      await atomicDb.templateExercises.bulkPut(slots)
      await atomicDb.workouts.put(history)
      await atomicDb.workoutExercises.put(historySlot)
      await atomicDb.exerciseSets.put(historySet)
      const before = await backupSourceSnapshot()

      await expect(operation.invoke(day, slots), operation.name).rejects.toThrow(/program editor/i)
      expect(await backupSourceSnapshot(), operation.name).toEqual(before)
    }
  })

  it('rolls back program-day creation and reorder edits at their owning boundaries', async () => {
    const program = atomicProgramRecord({ id: 'prog-add-day' })
    const existingDay = tpl({
      id: 'wt-existing-day',
      programId: program.id,
      programOrderIndex: 0,
      programRevision: 0,
    })
    const sourceDay = tpl({ id: 'wt-source-day' })
    const sourceExercise = te({ id: 'te-source-day', templateId: sourceDay.id, exerciseId: ATOMIC_EXERCISE_ID })
    await atomicDb.programs.put(program)
    await atomicDb.workoutTemplates.bulkPut([existingDay, sourceDay])
    await atomicDb.templateExercises.put(sourceExercise)

    atomicDb.failNext('templateExercises', 'bulkAdd')
    await expect(addProgramDayFromTemplate(program.id, sourceDay.id)).rejects.toThrow(
      /injected templateExercises\.bulkAdd failure/i,
    )
    expect(await atomicDb.programs.toArray()).toEqual([program])
    expect(await atomicDb.workoutTemplates.toArray()).toEqual([existingDay, sourceDay])
    expect(await atomicDb.templateExercises.toArray()).toEqual([sourceExercise])
    expect(atomicTransactionTables()).toEqual(['programs', 'workoutTemplates', 'templateExercises'])

    atomicDb.reset()
    const reorderProgram = atomicProgramRecord({ id: 'prog-reorder' })
    const firstDay = tpl({
      id: 'wt-first-day',
      programId: reorderProgram.id,
      programOrderIndex: 0,
      programRevision: 0,
    })
    const secondDay = tpl({
      id: 'wt-second-day',
      programId: reorderProgram.id,
      programOrderIndex: 1,
      programRevision: 0,
    })
    await atomicDb.programs.put(reorderProgram)
    await atomicDb.workoutTemplates.bulkPut([firstDay, secondDay])
    atomicDb.failNext('programs', 'put')

    await expect(moveProgramDay(reorderProgram.id, secondDay.id, -1)).rejects.toThrow(
      /injected programs\.put failure/i,
    )
    expect(await atomicDb.programs.toArray()).toEqual([reorderProgram])
    expect(await atomicDb.workoutTemplates.toArray()).toEqual([firstDay, secondDay])
    expect(atomicTransactionTables()).toEqual(['programs', 'workoutTemplates'])
  })

  it('keeps an archived program archived when restore fails, then restores it normally', async () => {
    const archived = atomicProgramRecord({ id: 'prog-restore', status: 'archived' })
    await atomicDb.programs.put(archived)
    atomicDb.failNext('programs', 'put')

    await expect(restoreProgram(archived.id)).rejects.toThrow(/injected programs\.put failure/i)
    expect(await atomicDb.programs.get(archived.id)).toEqual(archived)
    expect(atomicTransactionTables()).toEqual(['programs'])

    await restoreProgram(archived.id)
    expect((await atomicDb.programs.get(archived.id))?.status).toBe('library')
  })
})

describe('logged-set validation and source boundaries', () => {
  beforeEach(() => {
    atomicDb.reset()
  })

  async function seedSlot(
    slotPatch: Partial<WorkoutExercise> = {},
  ): Promise<WorkoutExercise> {
    const slot = we({ id: 'we-validation', ...slotPatch })
    await atomicDb.workoutExercises.put(slot)
    return slot
  }

  it('normalizes count fields while preserving zero, decimal load, and note boundaries', async () => {
    const slot = await seedSlot()

    await logSet(slot.id, {
      reps: 8.5,
      weightKg: 82.5,
      partialReps: 2.6,
      rir: 2.6,
      multiplier: 2.5,
      note: '  controlled eccentric  ',
      loggedAt: 1_700_000_000_001,
    })
    await logSet(slot.id, {
      reps: 0,
      weightKg: 0,
      partialReps: 0,
      rir: 0,
      multiplier: 1,
      loggedAt: 1_700_000_000_002,
    })
    await logSet(slot.id, {
      reps: -1,
      weightKg: -5,
      partialReps: -2,
      rir: -1,
      multiplier: 0,
      note: '   ',
      loggedAt: 1_700_000_000_003,
    })

    const rows = (await atomicDb.exerciseSets.toArray()) as unknown as ExerciseSet[]
    expect(rows).toHaveLength(3)
    expect(rows[0]).toMatchObject({
      reps: 9,
      weightKg: 82.5,
      partialReps: 3,
      rir: 3,
      multiplier: 2.5,
      note: 'controlled eccentric',
    })
    expect(rows[1]).toMatchObject({
      reps: 0,
      weightKg: 0,
      partialReps: 0,
      rir: 0,
      multiplier: 1,
      note: null,
    })
    expect(rows[2]).toMatchObject({
      reps: null,
      weightKg: null,
      partialReps: null,
      rir: null,
      multiplier: 1,
      note: null,
    })
  })

  it('keeps note-only edits atomic while trimming long text and clearing blanks', async () => {
    const slot = await seedSlot({ id: 'we-note-edit' })
    const longNote = `First line, quoted "cue".\n${'brace and breathe '.repeat(300)}Last line.`
    const prior = loggedSet({
      id: 'set-note-edit',
      workoutExerciseId: slot.id,
      setIndex: 4,
      reps: 9,
      weightKg: 82.5,
      partialReps: 2,
      rir: 1,
      hitFailure: true,
      note: 'prior cue',
      multiplier: 2,
      loggedAt: 1_700_000_000_123,
    })
    await atomicDb.exerciseSets.put(prior)

    await updateSet(prior.id, { note: `  ${longNote}  ` })
    const saved = await atomicDb.exerciseSets.get(prior.id)
    expect(saved).toEqual({ ...prior, note: longNote })

    atomicDb.failNext('exerciseSets', 'update')
    await expect(updateSet(prior.id, { note: 'must not replace the saved cue' })).rejects.toThrow(
      /injected exerciseSets\.update failure/i,
    )
    expect(await atomicDb.exerciseSets.get(prior.id)).toEqual(saved)

    await updateSet(prior.id, { note: ' \r\n\t ' })
    expect(await atomicDb.exerciseSets.get(prior.id)).toEqual({ ...prior, note: null })
  })

  it('round-trips distinct set notes through CSV without leaking them between exercises', async () => {
    const secondExercise = EXERCISES.find((exercise) => exercise.id !== EXERCISES[0].id)
    if (!secondExercise) throw new Error('Expected a second bundled exercise fixture.')
    const firstSlot = we({ id: 'we-csv-note-a', exerciseId: EXERCISES[0].id, orderIndex: 0 })
    const secondSlot = we({ id: 'we-csv-note-b', exerciseId: secondExercise.id, orderIndex: 1 })
    const multilineNote = 'Top set,\n"bar path" stayed steady'
    const sourceSets = [
      loggedSet({
        id: 'set-csv-note-warmup',
        workoutExerciseId: firstSlot.id,
        setIndex: 0,
        reps: 5,
        weightKg: 40,
        isWarmup: true,
        setType: 'warmup',
        note: '  warm-up cue  ',
        loggedAt: Date.parse('2026-08-20T12:00:00Z'),
      }),
      loggedSet({
        id: 'set-csv-note-working',
        workoutExerciseId: firstSlot.id,
        setIndex: 1,
        note: `  ${multilineNote}  `,
        loggedAt: Date.parse('2026-08-20T12:01:00Z'),
      }),
      loggedSet({
        id: 'set-csv-note-other',
        workoutExerciseId: secondSlot.id,
        setIndex: 0,
        reps: 10,
        weightKg: 50,
        note: '  second exercise only  ',
        loggedAt: Date.parse('2026-08-20T12:02:00Z'),
      }),
    ]
    await atomicDb.workoutExercises.bulkPut([firstSlot, secondSlot])
    await atomicDb.exerciseSets.bulkPut(sourceSets)

    const csv = await exportWorkoutsCsv()
    expect(csv).not.toContain('  warm-up cue  ')
    expect(csv).not.toContain(`  ${multilineNote}  `)
    expect(await atomicDb.exerciseSets.get(sourceSets[0].id)).toEqual(sourceSets[0])

    atomicDb.reset()
    await expect(importWorkoutCsv(csv)).resolves.toMatchObject({ workoutsCreated: 1, setsImported: 3 })
    const slotById = new Map(
      (await atomicDb.workoutExercises.toArray()).map((slot) => [slot.id, slot]),
    )
    const imported = (await atomicDb.exerciseSets.toArray())
      .sort((a, b) => Number(a.loggedAt) - Number(b.loggedAt))
      .map((set) => ({
        exerciseId: slotById.get(String(set.workoutExerciseId))?.exerciseId,
        isWarmup: set.isWarmup,
        note: set.note,
      }))
    expect(imported).toEqual([
      { exerciseId: EXERCISES[0].id, isWarmup: true, note: 'warm-up cue' },
      { exerciseId: EXERCISES[0].id, isWarmup: false, note: multilineNote },
      { exerciseId: secondExercise.id, isWarmup: false, note: 'second exercise only' },
    ])
  })

  it('canonicalizes warm-up, back-off, AMRAP, and timed rows at the write boundary', async () => {
    const slot = await seedSlot()

    const warmupId = await logSet(slot.id, {
      reps: 5,
      weightKg: 40,
      partialReps: 1,
      rir: 4,
      setType: 'warmup',
      isWarmup: false,
    })
    const backoffId = await logSet(slot.id, {
      reps: 10,
      weightKg: 70,
      partialReps: 2,
      rir: 2,
      setType: 'backoff',
    })
    const amrapId = await logSet(slot.id, {
      reps: 15,
      weightKg: 65,
      rir: 0,
      setType: 'amrap',
    })
    const timedId = await logSet(slot.id, {
      durationS: 30,
      reps: 10,
      weightKg: 20,
      partialReps: 2,
      rir: 3,
    })

    await expect(atomicDb.exerciseSets.get(warmupId)).resolves.toMatchObject({
      setType: 'warmup',
      isWarmup: true,
      rir: null,
    })
    await expect(atomicDb.exerciseSets.get(backoffId)).resolves.toMatchObject({
      setType: 'backoff',
      isWarmup: false,
      partialReps: 2,
      rir: 2,
    })
    await expect(atomicDb.exerciseSets.get(amrapId)).resolves.toMatchObject({
      setType: 'amrap',
      isWarmup: false,
      rir: 0,
    })
    await expect(atomicDb.exerciseSets.get(timedId)).resolves.toMatchObject({
      setType: 'timed',
      isWarmup: false,
      reps: null,
      weightKg: null,
      partialReps: null,
      rir: null,
    })
  })

  it('does not create a set when validation or persistence fails, and preserves prior performance', async () => {
    const slot = await seedSlot()
    const prior = loggedSet({
      id: 'prior-validation-set',
      workoutExerciseId: slot.id,
      setIndex: 0,
      reps: 8,
      weightKg: 80,
      note: 'prior performance',
      loggedAt: 1_700_000_000_000,
    })
    await atomicDb.exerciseSets.put(prior)
    const before = await atomicDb.exerciseSets.toArray()

    await expect(logSet(slot.id, { setType: 'cluster' as never, reps: 10 })).rejects.toThrow(
      /setType must be one of/i,
    )
    expect(await atomicDb.exerciseSets.toArray()).toEqual(before)

    atomicDb.failNext('exerciseSets', 'add')
    await expect(logSet(slot.id, { reps: 10, weightKg: 85 })).rejects.toThrow(
      /injected exerciseSets\.add failure/i,
    )
    expect(await atomicDb.exerciseSets.toArray()).toEqual(before)

    atomicDb.failNext('exerciseSets', 'update')
    await expect(updateSet(prior.id, { reps: 12, weightKg: 90 })).rejects.toThrow(
      /injected exerciseSets\.update failure/i,
    )
    await expect(atomicDb.exerciseSets.get(prior.id)).resolves.toEqual(prior)
  })

  it('replaces only an unlogged slot movement while preserving its structural prescription', async () => {
    const replacementId = EXERCISES.find((exercise) => exercise.id !== ATOMIC_EXERCISE_ID)?.id
    if (!replacementId) throw new Error('Expected a second bundled exercise fixture.')
    const workout = atomicWorkoutRecord({ id: 'w-replacement-success' })
    const slot = await seedSlot({
      id: 'we-replacement-success',
      workoutId: workout.id,
      exerciseId: ATOMIC_EXERCISE_ID,
      orderIndex: 4,
      isFocus: true,
      supersetGroup: 3,
      targetSets: 4,
      targetReps: 7,
      targetWeightKg: 82.5,
      setType: 'amrap',
      minReps: 5,
      maxReps: 8,
      progressionMode: 'weight_first',
      tempoNotes: 'old movement cue',
      targetRir: 1,
      targetDurationS: 45,
      roundDurationsS: [30, 40, 45, 50],
      roundRestSeconds: [10, 20, 30, 40],
      warmupSets: [{ reps: 5, weightKg: 40 }],
      restSeconds: 135,
      progressionAction: 'increase_weight',
      progressionReasons: ['Old movement progression.'],
      selectionReasons: ['Old movement selection.'],
    })
    await atomicDb.workouts.put(workout)
    const slotBefore = structuredClone(slot)

    await replaceWorkoutExercise(slot.id, replacementId)

    await expect(atomicDb.workoutExercises.get(slot.id)).resolves.toEqual({
      ...slot,
      exerciseId: replacementId,
      targetWeightKg: null,
      targetDurationS: null,
      roundDurationsS: null,
      roundRestSeconds: null,
      warmupSets: null,
      tempoNotes: null,
      progressionAction: null,
      progressionReasons: [],
      selectionReasons: [],
    })
    expect(slot).toEqual(slotBefore)
    await expect(atomicDb.workouts.get(workout.id)).resolves.toEqual(workout)
    expect(atomicTransactionTables()).toEqual(['workoutExercises', 'exerciseSets'])
  })

  it('rejects unknown, current, and missing-slot replacements without changing source rows', async () => {
    const replacementId = EXERCISES.find((exercise) => exercise.id !== ATOMIC_EXERCISE_ID)?.id
    if (!replacementId) throw new Error('Expected a second bundled exercise fixture.')
    const slot = await seedSlot({
      id: 'we-replacement-invalid',
      exerciseId: ATOMIC_EXERCISE_ID,
    })
    const before = await loggedSourceSnapshot()

    await expect(
      replaceWorkoutExercise(slot.id, `  ${slot.exerciseId}  `),
    ).rejects.toThrow(/must differ/i)
    await expect(
      replaceWorkoutExercise(slot.id, '__missing_replacement__'),
    ).rejects.toThrow(/not found/i)
    await expect(
      replaceWorkoutExercise('we-missing-replacement-slot', replacementId),
    ).rejects.toThrow(/workout exercise was not found/i)

    expect(await loggedSourceSnapshot()).toEqual(before)
  })

  it('rejects replacement after logging and keeps the logged history unchanged', async () => {
    const replacementId = EXERCISES.find((exercise) => exercise.id !== ATOMIC_EXERCISE_ID)?.id
    if (!replacementId) throw new Error('Expected a second bundled exercise fixture.')
    const workout = atomicWorkoutRecord({ id: 'w-replacement-history' })
    const slot = await seedSlot({
      id: 'we-replacement-history',
      workoutId: workout.id,
      exerciseId: ATOMIC_EXERCISE_ID,
    })
    const prior = loggedSet({
      id: 'set-replacement-left',
      workoutExerciseId: slot.id,
      side: 'left',
    })
    await atomicDb.workouts.put(workout)
    await atomicDb.exerciseSets.put(prior)
    const before = await loggedSourceSnapshot()

    await expect(replaceWorkoutExercise(slot.id, replacementId)).rejects.toThrow(
      /after a set has been logged/i,
    )
    expect(await loggedSourceSnapshot()).toEqual(before)
  })

  it('applies an approved future program replacement without rewriting historical logs', async () => {
    const replacementId = EXERCISES.find((exercise) => exercise.id !== ATOMIC_EXERCISE_ID)?.id
    if (!replacementId) throw new Error('Expected a second bundled exercise fixture.')
    const program = atomicProgramRecord({ id: 'prog-replacement-history', revision: 1 })
    const template = tpl({
      id: 'wt-replacement-history',
      programId: program.id,
      programOrderIndex: 0,
      programRevision: program.revision,
    })
    const source = te({
      id: 'te-replacement-history',
      templateId: template.id,
      exerciseId: ATOMIC_EXERCISE_ID,
      orderIndex: 0,
      isFocus: true,
      supersetGroup: 2,
      targetSets: 4,
      targetReps: 6,
      targetWeightKg: 90,
      setType: 'amrap',
      minReps: 4,
      maxReps: 7,
      progressionMode: 'weight_first',
      tempoNotes: 'old program movement cue',
      targetRir: 1,
      warmupSets: [{ reps: 5, weightKg: 45 }],
      restSeconds: 150,
    })
    const otherSource = te({
      id: 'te-replacement-unrelated',
      templateId: template.id,
      exerciseId: replacementId,
      orderIndex: 1,
    })
    const sourceOverride = buildProgramCycleOverrideRecord(
      program.id,
      0,
      source.id,
      { ...source, targetSets: 5 },
      { now: 10, makeId: () => 'pco-replacement-source' },
    )
    const unrelatedOverride = buildProgramCycleOverrideRecord(
      program.id,
      0,
      otherSource.id,
      { ...otherSource, targetSets: 6 },
      { now: 11, makeId: () => 'pco-replacement-unrelated' },
    )
    const currentWorkout = atomicWorkoutRecord({
      id: 'w-replacement-current',
      source: 'program',
      programId: program.id,
      programTemplateId: template.id,
      programCycleIndex: 0,
    })
    const currentSlot = we({
      id: 'we-replacement-current',
      workoutId: currentWorkout.id,
      exerciseId: replacementId,
      orderIndex: 0,
    })
    const historicalWorkout = atomicWorkoutRecord({
      id: 'w-replacement-historical',
      status: 'completed',
      source: 'program',
      programId: program.id,
      programTemplateId: template.id,
      programCycleIndex: 0,
      completedAt: 1_700_000_100_000,
    })
    const historicalSlot = we({
      id: 'we-replacement-historical',
      workoutId: historicalWorkout.id,
      exerciseId: ATOMIC_EXERCISE_ID,
      orderIndex: 0,
    })
    const historicalSet = atomicSet(historicalSlot.id, 1_700_000_000_500)

    await atomicDb.programs.put(program)
    await atomicDb.workoutTemplates.put(template)
    await atomicDb.templateExercises.bulkPut([source, otherSource])
    await atomicDb.programCycleOverrides.bulkPut([sourceOverride, unrelatedOverride])
    await atomicDb.workouts.bulkPut([currentWorkout, historicalWorkout])
    await atomicDb.workoutExercises.bulkPut([currentSlot, historicalSlot])
    await atomicDb.exerciseSets.put(historicalSet)
    const beforeHistory = await loggedSourceSnapshot()

    await applyProgramReplacementFromWorkout(currentSlot.id, ATOMIC_EXERCISE_ID)

    await expect(atomicDb.templateExercises.get(source.id)).resolves.toEqual({
      ...source,
      exerciseId: replacementId,
      targetWeightKg: null,
      targetDurationS: null,
      roundDurationsS: null,
      roundRestSeconds: null,
      warmupSets: null,
      tempoNotes: null,
    })
    await expect(atomicDb.templateExercises.get(otherSource.id)).resolves.toEqual(otherSource)
    expect(await atomicDb.programCycleOverrides.toArray()).toEqual([unrelatedOverride])
    const updatedTemplate = await atomicDb.workoutTemplates.get(template.id)
    const updatedProgram = await atomicDb.programs.get(program.id)
    expect(updatedTemplate?.updatedAt).toBe(updatedProgram?.updatedAt)
    expect(Number(updatedTemplate?.updatedAt)).toBeGreaterThan(template.updatedAt)
    expect(await loggedSourceSnapshot()).toEqual(beforeHistory)
    expect(atomicTransactionTables()).toEqual([
      'workouts',
      'workoutExercises',
      'exerciseSets',
      'programs',
      'workoutTemplates',
      'templateExercises',
      'programCycleOverrides',
    ])
  })

  it('rolls back an approved program replacement when a later source write fails', async () => {
    const replacementId = EXERCISES.find((exercise) => exercise.id !== ATOMIC_EXERCISE_ID)?.id
    if (!replacementId) throw new Error('Expected a second bundled exercise fixture.')
    const program = atomicProgramRecord({ id: 'prog-replacement-rollback' })
    const template = tpl({
      id: 'wt-replacement-rollback',
      programId: program.id,
      programOrderIndex: 0,
      programRevision: program.revision,
    })
    const source = te({
      id: 'te-replacement-rollback',
      templateId: template.id,
      exerciseId: ATOMIC_EXERCISE_ID,
    })
    const override = buildProgramCycleOverrideRecord(
      program.id,
      0,
      source.id,
      { ...source, targetSets: 5 },
      { now: 10, makeId: () => 'pco-replacement-rollback' },
    )
    const workout = atomicWorkoutRecord({
      id: 'w-replacement-rollback',
      source: 'program',
      programId: program.id,
      programTemplateId: template.id,
      programCycleIndex: 0,
    })
    const slot = we({
      id: 'we-replacement-rollback',
      workoutId: workout.id,
      exerciseId: replacementId,
    })
    await atomicDb.programs.put(program)
    await atomicDb.workoutTemplates.put(template)
    await atomicDb.templateExercises.put(source)
    await atomicDb.programCycleOverrides.put(override)
    await atomicDb.workouts.put(workout)
    await atomicDb.workoutExercises.put(slot)
    const sourceBefore = await programSourceSnapshot()
    const workoutBefore = await loggedSourceSnapshot()

    atomicDb.failNext('programs', 'put')
    await expect(
      applyProgramReplacementFromWorkout(slot.id, ATOMIC_EXERCISE_ID),
    ).rejects.toThrow(/injected programs\.put failure/i)

    expect(await programSourceSnapshot()).toEqual(sourceBefore)
    expect(await loggedSourceSnapshot()).toEqual(workoutBefore)
  })

  it('rejects an ambiguous program source match instead of updating an arbitrary slot', async () => {
    const replacementId = EXERCISES.find((exercise) => exercise.id !== ATOMIC_EXERCISE_ID)?.id
    if (!replacementId) throw new Error('Expected a second bundled exercise fixture.')
    const program = atomicProgramRecord({ id: 'prog-replacement-ambiguous' })
    const template = tpl({
      id: 'wt-replacement-ambiguous',
      programId: program.id,
      programOrderIndex: 0,
      programRevision: program.revision,
    })
    const matchingSources = [
      te({
        id: 'te-replacement-ambiguous-a',
        templateId: template.id,
        exerciseId: ATOMIC_EXERCISE_ID,
        orderIndex: 0,
      }),
      te({
        id: 'te-replacement-ambiguous-b',
        templateId: template.id,
        exerciseId: ATOMIC_EXERCISE_ID,
        orderIndex: 0,
      }),
    ]
    const workout = atomicWorkoutRecord({
      id: 'w-replacement-ambiguous',
      source: 'program',
      programId: program.id,
      programTemplateId: template.id,
      programCycleIndex: 0,
    })
    const slot = we({
      id: 'we-replacement-ambiguous',
      workoutId: workout.id,
      exerciseId: replacementId,
      orderIndex: 0,
    })
    await atomicDb.programs.put(program)
    await atomicDb.workoutTemplates.put(template)
    await atomicDb.templateExercises.bulkPut(matchingSources)
    await atomicDb.workouts.put(workout)
    await atomicDb.workoutExercises.put(slot)
    const sourceBefore = await programSourceSnapshot()
    const workoutBefore = await loggedSourceSnapshot()

    await expect(
      applyProgramReplacementFromWorkout(slot.id, ATOMIC_EXERCISE_ID),
    ).rejects.toThrow(/program day no longer matches/i)

    expect(await programSourceSnapshot()).toEqual(sourceBefore)
    expect(await loggedSourceSnapshot()).toEqual(workoutBefore)
  })

  it('rejects every stale or invalid program-replacement state without mutating sources', async () => {
    const replacementId = EXERCISES.find((exercise) => exercise.id !== ATOMIC_EXERCISE_ID)?.id
    if (!replacementId) throw new Error('Expected a second bundled exercise fixture.')

    const expectRejectedWithoutMutation = async (
      operation: () => Promise<unknown>,
      message: RegExp,
    ) => {
      const sourceBefore = await programSourceSnapshot()
      const historyBefore = await loggedSourceSnapshot()
      await expect(operation()).rejects.toThrow(message)
      expect(await programSourceSnapshot()).toEqual(sourceBefore)
      expect(await loggedSourceSnapshot()).toEqual(historyBefore)
    }

    await expectRejectedWithoutMutation(
      () => applyProgramReplacementFromWorkout('we-missing-original', '   '),
      /original exercise is required/i,
    )

    await expectRejectedWithoutMutation(
      () => applyProgramReplacementFromWorkout('we-replacement-missing', ATOMIC_EXERCISE_ID),
      /workout exercise was not found/i,
    )

    atomicDb.reset()
    const currentSlot = await seedSlot({
      id: 'we-replacement-current',
      exerciseId: ATOMIC_EXERCISE_ID,
    })
    await expectRejectedWithoutMutation(
      () => applyProgramReplacementFromWorkout(currentSlot.id, ATOMIC_EXERCISE_ID),
      /has not been replaced/i,
    )

    atomicDb.reset()
    const unknownReplacementSlot = await seedSlot({
      id: 'we-replacement-unknown',
      exerciseId: '__deleted-exercise__',
    })
    await expectRejectedWithoutMutation(
      () => applyProgramReplacementFromWorkout(unknownReplacementSlot.id, ATOMIC_EXERCISE_ID),
      /replacement exercise was not found/i,
    )

    atomicDb.reset()
    const loggedSlot = await seedSlot({
      id: 'we-replacement-logged',
      exerciseId: replacementId,
    })
    await atomicDb.exerciseSets.put(loggedSet({ workoutExerciseId: loggedSlot.id }))
    await expectRejectedWithoutMutation(
      () => applyProgramReplacementFromWorkout(loggedSlot.id, ATOMIC_EXERCISE_ID),
      /after a set has been logged/i,
    )

    atomicDb.reset()
    const manualWorkout = atomicWorkoutRecord({ id: 'w-replacement-manual' })
    const manualSlot = await seedSlot({
      id: 'we-replacement-manual',
      workoutId: manualWorkout.id,
      exerciseId: replacementId,
    })
    await atomicDb.workouts.put(manualWorkout)
    await expectRejectedWithoutMutation(
      () => applyProgramReplacementFromWorkout(manualSlot.id, ATOMIC_EXERCISE_ID),
      /not from a structured program/i,
    )

    atomicDb.reset()
    const missingProgramWorkout = atomicWorkoutRecord({
      id: 'w-replacement-missing-program',
      source: 'program',
      programId: 'prog-replacement-missing',
      programTemplateId: 'wt-replacement-missing-program',
      programCycleIndex: 0,
    })
    const missingProgramSlot = await seedSlot({
      id: 'we-replacement-missing-program',
      workoutId: missingProgramWorkout.id,
      exerciseId: replacementId,
    })
    await atomicDb.workouts.put(missingProgramWorkout)
    await expectRejectedWithoutMutation(
      () => applyProgramReplacementFromWorkout(missingProgramSlot.id, ATOMIC_EXERCISE_ID),
      /program not found/i,
    )

    atomicDb.reset()
    const staleProgram = atomicProgramRecord({ id: 'prog-replacement-stale', revision: 1 })
    const staleTemplate = tpl({
      id: 'wt-replacement-stale',
      programId: staleProgram.id,
      programOrderIndex: 0,
      programRevision: 0,
    })
    const staleWorkout = atomicWorkoutRecord({
      id: 'w-replacement-stale',
      source: 'program',
      programId: staleProgram.id,
      programTemplateId: staleTemplate.id,
      programCycleIndex: 0,
    })
    const staleSlot = await seedSlot({
      id: 'we-replacement-stale',
      workoutId: staleWorkout.id,
      exerciseId: replacementId,
    })
    await atomicDb.programs.put(staleProgram)
    await atomicDb.workoutTemplates.put(staleTemplate)
    await atomicDb.workouts.put(staleWorkout)
    await expectRejectedWithoutMutation(
      () => applyProgramReplacementFromWorkout(staleSlot.id, ATOMIC_EXERCISE_ID),
      /program day does not belong/i,
    )
  })

  it('leaves source overlays and logged history unchanged when a replacement no longer maps to a source slot', async () => {
    const replacementId = EXERCISES.find((exercise) => exercise.id !== ATOMIC_EXERCISE_ID)?.id
    if (!replacementId) throw new Error('Expected a second bundled exercise fixture.')
    const program = atomicProgramRecord({ id: 'prog-replacement-unmapped' })
    const template = tpl({
      id: 'wt-replacement-unmapped',
      programId: program.id,
      programOrderIndex: 0,
      programRevision: program.revision,
    })
    const source = te({
      id: 'te-replacement-unmapped',
      templateId: template.id,
      exerciseId: ATOMIC_EXERCISE_ID,
      orderIndex: 1,
      warmupSets: [{ reps: 5, weightKg: 40 }],
    })
    const overlay = buildProgramCycleOverrideRecord(
      program.id,
      0,
      source.id,
      { ...source, targetSets: 5 },
      { now: 10, makeId: () => 'pco-replacement-unmapped' },
    )
    const workout = atomicWorkoutRecord({
      id: 'w-replacement-unmapped',
      source: 'program',
      programId: program.id,
      programTemplateId: template.id,
      programCycleIndex: 0,
    })
    const currentSlot = we({
      id: 'we-replacement-unmapped',
      workoutId: workout.id,
      exerciseId: replacementId,
      orderIndex: 0,
    })
    const history = atomicWorkoutRecord({
      id: 'w-replacement-unmapped-history',
      status: 'completed',
      source: 'program',
      programId: program.id,
      programTemplateId: template.id,
      programCycleIndex: 0,
      completedAt: 1_700_000_100_000,
    })
    const historySlot = we({
      id: 'we-replacement-unmapped-history',
      workoutId: history.id,
      exerciseId: ATOMIC_EXERCISE_ID,
      orderIndex: 1,
    })
    const historySet = atomicSet(historySlot.id)

    await atomicDb.programs.put(program)
    await atomicDb.workoutTemplates.put(template)
    await atomicDb.templateExercises.put(source)
    await atomicDb.programCycleOverrides.put(overlay)
    await atomicDb.workouts.bulkPut([workout, history])
    await atomicDb.workoutExercises.bulkPut([currentSlot, historySlot])
    await atomicDb.exerciseSets.put(historySet)
    const sourceBefore = await programSourceSnapshot()
    const historyBefore = await loggedSourceSnapshot()

    await expect(
      applyProgramReplacementFromWorkout(currentSlot.id, ATOMIC_EXERCISE_ID),
    ).rejects.toThrow(/program day no longer matches/i)

    expect(await programSourceSnapshot()).toEqual(sourceBefore)
    expect(await loggedSourceSnapshot()).toEqual(historyBefore)
  })

  it('updates a matching source slot without deleting absent overlays or changing history', async () => {
    const replacementId = EXERCISES.find((exercise) => exercise.id !== ATOMIC_EXERCISE_ID)?.id
    if (!replacementId) throw new Error('Expected a second bundled exercise fixture.')
    const program = atomicProgramRecord({ id: 'prog-replacement-no-overlay' })
    const template = tpl({
      id: 'wt-replacement-no-overlay',
      programId: program.id,
      programOrderIndex: 0,
      programRevision: program.revision,
    })
    const source = te({
      id: 'te-replacement-no-overlay',
      templateId: template.id,
      exerciseId: ATOMIC_EXERCISE_ID,
      orderIndex: 0,
      targetSets: 4,
      targetWeightKg: 85,
      warmupSets: [{ reps: 5, weightKg: 40 }],
    })
    const workout = atomicWorkoutRecord({
      id: 'w-replacement-no-overlay',
      source: 'program',
      programId: program.id,
      programTemplateId: template.id,
      programCycleIndex: 0,
    })
    const currentSlot = we({
      id: 'we-replacement-no-overlay',
      workoutId: workout.id,
      exerciseId: replacementId,
      orderIndex: 0,
    })
    const history = atomicWorkoutRecord({
      id: 'w-replacement-no-overlay-history',
      status: 'completed',
      completedAt: 1_700_000_100_000,
    })
    const historySlot = we({
      id: 'we-replacement-no-overlay-history',
      workoutId: history.id,
      exerciseId: ATOMIC_EXERCISE_ID,
    })
    const historySet = atomicSet(historySlot.id)

    await atomicDb.programs.put(program)
    await atomicDb.workoutTemplates.put(template)
    await atomicDb.templateExercises.put(source)
    await atomicDb.workouts.bulkPut([workout, history])
    await atomicDb.workoutExercises.bulkPut([currentSlot, historySlot])
    await atomicDb.exerciseSets.put(historySet)
    const historyBefore = await loggedSourceSnapshot()

    await applyProgramReplacementFromWorkout(currentSlot.id, ATOMIC_EXERCISE_ID)

    expect(await atomicDb.templateExercises.get(source.id)).toMatchObject({
      ...source,
      exerciseId: replacementId,
      targetWeightKg: null,
      targetDurationS: null,
      roundDurationsS: null,
      roundRestSeconds: null,
      warmupSets: null,
      tempoNotes: null,
    })
    expect(await atomicDb.programCycleOverrides.toArray()).toEqual([])
    expect(await loggedSourceSnapshot()).toEqual(historyBefore)
  })
})

describe('structured program lifecycle boundaries', () => {
  beforeEach(() => {
    atomicDb.reset()
  })

  it('activates a library program, demotes the previous active program, and rejects empty shells', async () => {
    const current = await seedLifecycleProgram({ id: 'prog-current', status: 'active' })
    const library = await seedLifecycleProgram({ id: 'prog-library', status: 'library' })

    await setActiveProgram(library.program.id)

    expect((await atomicDb.programs.get(current.program.id))?.status).toBe('library')
    expect((await atomicDb.programs.get(library.program.id))?.status).toBe('active')
    expect(await atomicDb.programs.where('status').equals('active').count()).toBe(1)
    expect(atomicTransactionTables()).toEqual(['programs', 'workoutTemplates'])
    expect(await atomicDb.workoutTemplates.get(library.days[0].id)).toEqual(library.days[0])
    expect(await atomicDb.templateExercises.get(library.slots[0].id)).toEqual(library.slots[0])

    const empty = await seedLifecycleProgram(
      { id: 'prog-empty-shell', status: 'library' },
      { dayCount: 0 },
    )
    const beforeEmptyActivation = await programSourceSnapshot()
    await expect(setActiveProgram(empty.program.id)).rejects.toThrow(/no workout days/i)
    expect(await programSourceSnapshot()).toEqual(beforeEmptyActivation)
    expect((await atomicDb.programs.get(library.program.id))?.status).toBe('active')
  })

  it('rejects status-invalid lifecycle transitions without changing the active selection', async () => {
    const active = await seedLifecycleProgram({ id: 'prog-status-active', status: 'active' })
    const library = await seedLifecycleProgram({ id: 'prog-status-library', status: 'library' })
    const completed = await seedLifecycleProgram({ id: 'prog-status-completed', status: 'completed' })
    const archived = await seedLifecycleProgram({ id: 'prog-status-archived', status: 'archived' })
    const before = await programSourceSnapshot()

    await expect(setActiveProgram(completed.program.id)).rejects.toThrow(/duplicate/i)
    await expect(setActiveProgram(archived.program.id)).rejects.toThrow(/restore/i)
    await expect(restartCompletedProgram(active.program.id)).rejects.toThrow(/only completed/i)
    await expect(restartCompletedProgram(library.program.id)).rejects.toThrow(/only completed/i)
    await expect(restartCompletedProgram(archived.program.id)).rejects.toThrow(/only completed/i)
    await expect(restoreProgram(active.program.id)).rejects.toThrow(/only archived/i)
    await expect(restoreProgram(completed.program.id)).rejects.toThrow(/only archived/i)

    expect(await programSourceSnapshot()).toEqual(before)
    expect((await atomicDb.programs.get(active.program.id))?.status).toBe('active')
    expect(await atomicDb.programs.where('status').equals('active').count()).toBe(1)
  })

  it('copies blank-named programs with fresh library provenance and allows blank renames', async () => {
    const source = await seedLifecycleProgram(
      { id: 'prog-copy-source', name: '   ', status: 'active' },
      { withHistory: true },
    )
    const loggedBefore = await loggedSourceSnapshot()

    const copiedId = await duplicateProgram(source.program.id)
    const copied = await atomicDb.programs.get(copiedId)
    const copiedDays = await atomicDb.workoutTemplates.where('programId').equals(copiedId).toArray()
    const copiedSlots = await atomicDb.templateExercises.where('templateId').equals(copiedDays[0].id).toArray()

    expect(copied).toMatchObject({
      name: 'Program Copy',
      status: 'library',
      source: 'manual',
      currentCycleIndex: 0,
      currentTemplateIndex: 0,
    })
    expect(copied?.id).not.toBe(source.program.id)
    expect(copiedDays).toHaveLength(1)
    expect(copiedDays[0].id).not.toBe(source.days[0].id)
    expect(copiedSlots).toHaveLength(1)
    expect(copiedSlots[0].id).not.toBe(source.slots[0].id)
    expect(copiedSlots[0].templateId).toBe(copiedDays[0].id)
    expect(await loggedSourceSnapshot()).toEqual(loggedBefore)
    expect((await atomicDb.programs.get(source.program.id))?.status).toBe('active')

    await renameProgram(source.program.id, '   ')
    await renameProgram(copiedId, 'Program')
    expect((await atomicDb.programs.get(source.program.id))?.name).toBe('Program')
    expect((await atomicDb.programs.get(copiedId))?.name).toBe('Program')
  })

  it('copies completed and archived programs into independent library plans', async () => {
    const active = await seedLifecycleProgram({ id: 'prog-copy-active', status: 'active', name: 'Shared name' })
    const completed = await seedLifecycleProgram({
      id: 'prog-copy-completed',
      status: 'completed',
      name: 'Shared name',
      currentCycleIndex: 3,
      currentTemplateIndex: 2,
    })
    const archived = await seedLifecycleProgram({ id: 'prog-copy-archived', status: 'archived', name: 'Shared name' })

    const completedCopyId = await duplicateProgram(completed.program.id)
    const archivedCopyId = await duplicateProgram(archived.program.id)

    for (const [source, copyId] of [
      [completed.program, completedCopyId],
      [archived.program, archivedCopyId],
    ] as const) {
      const copy = await atomicDb.programs.get(copyId)
      expect(copy).toMatchObject({
        name: 'Shared name Copy',
        status: 'library',
        source: 'manual',
        currentCycleIndex: 0,
        currentTemplateIndex: 0,
      })
      expect(copy?.id).not.toBe(source.id)
    }
    expect((await atomicDb.programs.get(active.program.id))?.status).toBe('active')
    expect((await atomicDb.programs.get(completed.program.id))?.status).toBe('completed')
    expect((await atomicDb.programs.get(archived.program.id))?.status).toBe('archived')
    expect(await atomicDb.programs.where('status').equals('active').count()).toBe(1)
  })

  it('rejects a fresh duplicate-program id collision without overwriting local plans', async () => {
    const source = await seedLifecycleProgram({ id: 'prog-copy-collision-source', status: 'library' })
    const existing = atomicProgramRecord({ id: 'prog-copy-collision', name: 'Keep me' })
    await atomicDb.programs.put(existing)
    const before = await programSourceSnapshot()
    let sequence = 0
    idControl.make = (prefix) => prefix === 'prog' ? existing.id : `${prefix}_fresh_${++sequence}`

    await expect(duplicateProgram(source.program.id)).rejects.toThrow(/already exists/i)

    expect(await programSourceSnapshot()).toEqual(before)
  })

  it('archives and restores a program without changing its days, workouts, or logged sets', async () => {
    const seeded = await seedLifecycleProgram(
      { id: 'prog-archive', status: 'active' },
      { withHistory: true },
    )
    const loggedBefore = await loggedSourceSnapshot()
    const templatesBefore = await atomicDb.workoutTemplates.toArray()
    const slotsBefore = await atomicDb.templateExercises.toArray()

    await archiveProgram(seeded.program.id)
    expect((await atomicDb.programs.get(seeded.program.id))?.status).toBe('archived')
    expect(await atomicDb.workoutTemplates.toArray()).toEqual(templatesBefore)
    expect(await atomicDb.templateExercises.toArray()).toEqual(slotsBefore)
    expect(await loggedSourceSnapshot()).toEqual(loggedBefore)

    await restoreProgram(seeded.program.id)
    expect((await atomicDb.programs.get(seeded.program.id))?.status).toBe('library')
    expect(await atomicDb.workoutTemplates.toArray()).toEqual(templatesBefore)
    expect(await atomicDb.templateExercises.toArray()).toEqual(slotsBefore)
    expect(await loggedSourceSnapshot()).toEqual(loggedBefore)
  })

  it('completes the final started day with program provenance and no planned-set rows', async () => {
    const seeded = await seedLifecycleProgram({
      id: 'prog-completion',
      status: 'active',
      cycleCount: 1,
      currentCycleIndex: 0,
      currentTemplateIndex: 0,
    })

    const workoutId = await createWorkoutFromProgramNextDay(seeded.program.id)
    const workout = await atomicDb.workouts.get(workoutId)
    const completed = await atomicDb.programs.get(seeded.program.id)

    expect(workout).toMatchObject({
      id: workoutId,
      source: 'program',
      programId: seeded.program.id,
      programTemplateId: seeded.days[0].id,
      programCycleIndex: 0,
      status: 'in_progress',
    })
    expect(completed).toMatchObject({
      status: 'completed',
      currentCycleIndex: 0,
      currentTemplateIndex: 0,
      revision: seeded.program.revision,
    })
    expect(await atomicDb.exerciseSets.count()).toBe(0)
  })

  it('completes only after the final day of the final cycle and keeps each workout provenance', async () => {
    const seeded = await seedLifecycleProgram({
      id: 'prog-multi-cycle-completion',
      status: 'active',
      cycleCount: 2,
      currentCycleIndex: 0,
      currentTemplateIndex: 0,
    }, { dayCount: 2 })

    const first = await createWorkoutFromProgramNextDay(seeded.program.id)
    expect(await atomicDb.programs.get(seeded.program.id)).toMatchObject({
      status: 'active',
      currentCycleIndex: 0,
      currentTemplateIndex: 1,
    })
    const second = await createWorkoutFromProgramNextDay(seeded.program.id)
    expect(await atomicDb.programs.get(seeded.program.id)).toMatchObject({
      status: 'active',
      currentCycleIndex: 1,
      currentTemplateIndex: 0,
    })
    const third = await createWorkoutFromProgramNextDay(seeded.program.id)
    expect(await atomicDb.programs.get(seeded.program.id)).toMatchObject({
      status: 'active',
      currentCycleIndex: 1,
      currentTemplateIndex: 1,
    })
    const fourth = await createWorkoutFromProgramNextDay(seeded.program.id)
    expect(await atomicDb.programs.get(seeded.program.id)).toMatchObject({
      status: 'completed',
      currentCycleIndex: 1,
      currentTemplateIndex: 1,
    })

    expect(await atomicDb.workouts.bulkGet([first, second, third, fourth])).toMatchObject([
      { programId: seeded.program.id, programTemplateId: seeded.days[0].id, programCycleIndex: 0 },
      { programId: seeded.program.id, programTemplateId: seeded.days[1].id, programCycleIndex: 0 },
      { programId: seeded.program.id, programTemplateId: seeded.days[0].id, programCycleIndex: 1 },
      { programId: seeded.program.id, programTemplateId: seeded.days[1].id, programCycleIndex: 1 },
    ])
    expect(await atomicDb.exerciseSets.count()).toBe(0)
  })

  it('restarts a completed program in place, preserving revision and historical provenance', async () => {
    const completed = await seedLifecycleProgram(
      {
        id: 'prog-restart',
        status: 'completed',
        revision: 4,
        cycleCount: 1,
        currentCycleIndex: 0,
        currentTemplateIndex: 0,
      },
      { withHistory: true },
    )
    const otherActive = await seedLifecycleProgram({ id: 'prog-other-active', status: 'active' })
    const loggedBefore = await loggedSourceSnapshot()

    await restartCompletedProgram(completed.program.id)

    const restarted = await atomicDb.programs.get(completed.program.id)
    expect(restarted).toMatchObject({
      id: completed.program.id,
      status: 'active',
      revision: 4,
      currentCycleIndex: 0,
      currentTemplateIndex: 0,
    })
    expect((await atomicDb.programs.get(otherActive.program.id))?.status).toBe('library')
    expect(await atomicDb.workouts.get(completed.history?.workout.id ?? '')).toEqual(completed.history?.workout)
    expect(await atomicDb.workoutExercises.get(completed.history?.slot.id ?? '')).toEqual(completed.history?.slot)
    expect(await atomicDb.exerciseSets.get(completed.history?.set.id ?? '')).toEqual(completed.history?.set)
    expect(await loggedSourceSnapshot()).toEqual(loggedBefore)

    const newWorkoutId = await createWorkoutFromProgramNextDay(completed.program.id)
    expect(await atomicDb.workouts.get(newWorkoutId)).toMatchObject({
      source: 'program',
      programId: completed.program.id,
      programTemplateId: completed.days[0].id,
      programCycleIndex: 0,
    })
    expect(await atomicDb.exerciseSets.get(completed.history?.set.id ?? '')).toEqual(completed.history?.set)
  })

  it('rejects starting or restarting programs with no days without changing active selection', async () => {
    const active = await seedLifecycleProgram(
      { id: 'prog-empty-active', status: 'active' },
      { dayCount: 0 },
    )
    const completed = await seedLifecycleProgram(
      { id: 'prog-empty-completed', status: 'completed' },
      { dayCount: 0 },
    )
    const before = await programSourceSnapshot()

    await expect(createWorkoutFromProgramNextDay(active.program.id)).rejects.toThrow(/no workout days/i)
    await expect(restartCompletedProgram(completed.program.id)).rejects.toThrow(/no workout days/i)

    expect(await programSourceSnapshot()).toEqual(before)
    expect((await atomicDb.programs.get(active.program.id))?.status).toBe('active')
    expect((await atomicDb.programs.get(completed.program.id))?.status).toBe('completed')
    expect(await atomicDb.workouts.count()).toBe(0)
    expect(await atomicDb.exerciseSets.count()).toBe(0)
  })

  it('rejects missing, inactive, rest, and empty current program days without writing source or history', async () => {
    const inactive = await seedLifecycleProgram({
      id: 'prog-next-inactive',
      status: 'library',
    })
    const rest = await seedLifecycleProgram({
      id: 'prog-next-rest',
      status: 'active',
    })
    const empty = await seedLifecycleProgram({
      id: 'prog-next-empty',
      status: 'active',
    })
    await atomicDb.workoutTemplates.put({ ...rest.days[0], isRestDay: true })
    await atomicDb.templateExercises.delete(empty.slots[0].id)
    const sourceBefore = await programSourceSnapshot()
    const historyBefore = await loggedSourceSnapshot()

    await expect(createWorkoutFromProgramNextDay('prog-next-missing')).rejects.toThrow(
      /program not found/i,
    )
    await expect(createWorkoutFromProgramNextDay(inactive.program.id)).rejects.toThrow(
      /must be active/i,
    )
    await expect(createWorkoutFromProgramNextDay(rest.program.id)).rejects.toThrow(
      /current program day is a rest day/i,
    )
    await expect(createWorkoutFromProgramNextDay(empty.program.id)).rejects.toThrow(
      /program day has no exercises/i,
    )

    expect(await programSourceSnapshot()).toEqual(sourceBefore)
    expect(await loggedSourceSnapshot()).toEqual(historyBefore)
  })

  it('starts a legacy program slot with unknown content and a missing deload mode without changing its source prescription', async () => {
    const program = atomicProgramRecord({
      id: 'prog-next-legacy',
      status: 'active',
      cycleCount: 2,
      deloadMode: undefined as never,
    })
    const template = tpl({
      id: 'wt-next-legacy',
      name: 'Legacy day',
      source: 'manual',
      sourceWorkoutId: null,
      programId: program.id,
      programOrderIndex: 0,
      programRevision: program.revision,
    })
    const sourceSlot = te({
      id: 'te-next-legacy',
      templateId: template.id,
      exerciseId: '__removed-from-library__',
      targetSets: 3,
      targetReps: 8,
      targetWeightKg: 60,
    })
    const history = atomicWorkoutRecord({
      id: 'w-next-legacy-history',
      status: 'completed',
      completedAt: 1_700_000_100_000,
    })
    const historySlot = we({
      id: 'we-next-legacy-history',
      workoutId: history.id,
      exerciseId: ATOMIC_EXERCISE_ID,
    })
    const historySet = atomicSet(historySlot.id)
    await atomicDb.programs.put(program)
    await atomicDb.workoutTemplates.put(template)
    await atomicDb.templateExercises.put(sourceSlot)
    await atomicDb.workouts.put(history)
    await atomicDb.workoutExercises.put(historySlot)
    await atomicDb.exerciseSets.put(historySet)
    const historyBefore = await loggedSourceSnapshot()

    const workoutId = await createWorkoutFromProgramNextDay(program.id)

    expect(await atomicDb.workouts.get(workoutId)).toMatchObject({
      source: 'program',
      programId: program.id,
      programTemplateId: template.id,
      programCycleIndex: 0,
    })
    expect(await atomicDb.workoutExercises.where({ workoutId }).toArray()).toEqual([
      expect.objectContaining({
        exerciseId: sourceSlot.exerciseId,
        targetSets: sourceSlot.targetSets,
        targetReps: sourceSlot.targetReps,
        targetWeightKg: sourceSlot.targetWeightKg,
      }),
    ])
    expect(await atomicDb.templateExercises.get(sourceSlot.id)).toEqual(sourceSlot)
    expect(await atomicDb.programCycleOverrides.toArray()).toEqual([])
    expect(await atomicDb.workouts.get(history.id)).toEqual(history)
    expect(await atomicDb.workoutExercises.get(historySlot.id)).toEqual(historySlot)
    expect(await atomicDb.exerciseSets.get(historySet.id)).toEqual(historySet)
    expect(await atomicDb.exerciseSets.count()).toBe(historyBefore.exerciseSets.length)
    expect(await atomicDb.programs.get(program.id)).toMatchObject({
      status: 'active',
      currentCycleIndex: 1,
      currentTemplateIndex: 0,
    })
  })

  it('deletes an unstarted program, refuses historical deletion, and rejects missing ids', async () => {
    const unstarted = await seedLifecycleProgram({ id: 'prog-delete', status: 'library' })
    await deleteProgram(unstarted.program.id)
    expect(await atomicDb.programs.get(unstarted.program.id)).toBeUndefined()
    expect(await atomicDb.workoutTemplates.where('programId').equals(unstarted.program.id).count()).toBe(0)
    expect(await atomicDb.templateExercises.where('templateId').equals(unstarted.days[0].id).count()).toBe(0)

    const historical = await seedLifecycleProgram(
      { id: 'prog-delete-history', status: 'active' },
      { withHistory: true },
    )
    const sourceBefore = await programSourceSnapshot()
    const loggedBefore = await loggedSourceSnapshot()
    await expect(deleteProgram(historical.program.id)).rejects.toThrow(/archive it instead/i)
    expect(await programSourceSnapshot()).toEqual(sourceBefore)
    expect(await loggedSourceSnapshot()).toEqual(loggedBefore)
    expect((await atomicDb.programs.get(historical.program.id))?.status).toBe('active')

    await expect(deleteProgram('prog-missing')).rejects.toThrow(/program not found/i)
    expect(await programSourceSnapshot()).toEqual(sourceBefore)
  })

  it('rolls back activation and restart failures without changing the active selection', async () => {
    const active = await seedLifecycleProgram({ id: 'prog-failure-active', status: 'active' })
    const library = await seedLifecycleProgram({ id: 'prog-failure-library', status: 'library' })
    const beforeActivation = await programSourceSnapshot()
    atomicDb.failNext('programs', 'put')

    await expect(setActiveProgram(library.program.id)).rejects.toThrow(/injected programs\.put failure/i)
    expect(await programSourceSnapshot()).toEqual(beforeActivation)
    expect((await atomicDb.programs.get(active.program.id))?.status).toBe('active')

    atomicDb.reset()
    const completed = await seedLifecycleProgram(
      { id: 'prog-failure-completed', status: 'completed' },
      { withHistory: true },
    )
    const otherActive = await seedLifecycleProgram({ id: 'prog-failure-other', status: 'active' })
    const beforeRestart = await programSourceSnapshot()
    atomicDb.failNext('programs', 'put')

    await expect(restartCompletedProgram(completed.program.id)).rejects.toThrow(/injected programs\.put failure/i)
    expect(await programSourceSnapshot()).toEqual(beforeRestart)
    expect((await atomicDb.programs.get(completed.program.id))?.status).toBe('completed')
    expect((await atomicDb.programs.get(otherActive.program.id))?.status).toBe('active')
  })

  it('rolls back copy, start, rename, archive, restore, and delete failures', async () => {
    const source = await seedLifecycleProgram({ id: 'prog-failure-copy', status: 'library' })
    const beforeCopy = await programSourceSnapshot()
    atomicDb.failNext('templateExercises', 'bulkAdd')
    await expect(duplicateProgram(source.program.id)).rejects.toThrow(
      /injected templateExercises\.bulkAdd failure/i,
    )
    expect(await programSourceSnapshot()).toEqual(beforeCopy)

    atomicDb.reset()
    const active = await seedLifecycleProgram({ id: 'prog-failure-start', status: 'active' })
    const beforeStart = await loggedSourceSnapshot()
    const beforeStartProgram = await atomicDb.programs.get(active.program.id)
    atomicDb.failNext('workoutExercises', 'bulkAdd')
    await expect(createWorkoutFromProgramNextDay(active.program.id)).rejects.toThrow(
      /injected workoutExercises\.bulkAdd failure/i,
    )
    expect(await loggedSourceSnapshot()).toEqual(beforeStart)
    expect(await atomicDb.programs.get(active.program.id)).toEqual(beforeStartProgram)

    atomicDb.reset()
    const editable = await seedLifecycleProgram({ id: 'prog-failure-edits', status: 'library' })
    const beforeRename = await programSourceSnapshot()
    atomicDb.failNext('programs', 'put')
    await expect(renameProgram(editable.program.id, 'Renamed')).rejects.toThrow(
      /injected programs\.put failure/i,
    )
    expect(await programSourceSnapshot()).toEqual(beforeRename)

    atomicDb.failNext('programs', 'put')
    await expect(archiveProgram(editable.program.id)).rejects.toThrow(/injected programs\.put failure/i)
    expect(await programSourceSnapshot()).toEqual(beforeRename)

    await archiveProgram(editable.program.id)
    const archivedBeforeRestore = await programSourceSnapshot()
    atomicDb.failNext('programs', 'put')
    await expect(restoreProgram(editable.program.id)).rejects.toThrow(
      /injected programs\.put failure/i,
    )
    expect(await programSourceSnapshot()).toEqual(archivedBeforeRestore)

    atomicDb.failNext('programs', 'delete')
    await expect(deleteProgram(editable.program.id)).rejects.toThrow(
      /injected programs\.delete failure/i,
    )
    expect(await programSourceSnapshot()).toEqual(archivedBeforeRestore)
  })
})

describe('structured program-day mutation invariants', () => {
  beforeEach(() => {
    atomicDb.reset()
  })

  it('keeps day order, ownership, the current day, and logged history stable across future edits', async () => {
    const { program, dayA, dayB, dayC, slotA1, slotA2, slotB, overrideA } = await seedProgramDayEditorState()
    const historyBefore = await loggedSourceSnapshot()
    const replacementExerciseId = EXERCISES[4].id

    const expectHistoryUnchanged = async () => {
      expect(JSON.stringify(await loggedSourceSnapshot())).toBe(JSON.stringify(historyBefore))
    }
    const expectDayOrder = async (ids: string[]) => {
      const summaries = await listProgramDaySummaries(program.id)
      expect(summaries.map(({ template }) => template.id)).toEqual(ids)
      expect(summaries.map(({ template }) => template.programOrderIndex)).toEqual(
        ids.map((_, index) => index),
      )
      expect(summaries.every(({ template }) => (
        template.programId === program.id && template.programRevision === program.revision
      ))).toBe(true)
    }
    const expectCurrentDay = async (templateId: string) => {
      const current = await atomicDb.programs.get(program.id)
      const days = await listProgramDaySummaries(program.id)
      const currentIndex = Number(current?.currentTemplateIndex ?? -1)
      expect(days[currentIndex]?.template.id).toBe(templateId)
    }

    await expectDayOrder([dayA.id, dayB.id, dayC.id])
    await expectCurrentDay(dayB.id)

    const emptyDayId = await addProgramDay(program.id, '  Empty authoring day  ')
    const emptyDay = await atomicDb.workoutTemplates.get(emptyDayId)
    expect(emptyDay).toMatchObject({
      name: 'Empty authoring day',
      source: 'manual',
      sourceWorkoutId: null,
      programId: program.id,
      programRevision: program.revision,
      programOrderIndex: 3,
      isRestDay: false,
    })
    expect(await atomicDb.templateExercises.where('templateId').equals(emptyDayId).toArray()).toEqual([])
    await expectDayOrder([dayA.id, dayB.id, dayC.id, emptyDayId])
    await expectCurrentDay(dayB.id)
    await expectHistoryUnchanged()

    const addedSlotId = await addProgramTemplateExercise(program.id, emptyDayId, replacementExerciseId)
    const addedSlot = await atomicDb.templateExercises.get(addedSlotId)
    expect(addedSlot).toMatchObject({
      id: addedSlotId,
      templateId: emptyDayId,
      exerciseId: replacementExerciseId,
      orderIndex: 0,
      targetSets: 3,
      targetReps: 10,
      targetWeightKg: null,
    })
    await moveProgramTemplateExercise(program.id, addedSlotId, -1)
    expect(await atomicDb.templateExercises.where('templateId').equals(emptyDayId).toArray()).toMatchObject([
      { id: addedSlotId, orderIndex: 0 },
    ])
    await removeProgramTemplateExercise(program.id, addedSlotId)
    expect(await atomicDb.templateExercises.where('templateId').equals(emptyDayId).toArray()).toEqual([])
    await expectCurrentDay(dayB.id)
    await expectHistoryUnchanged()

    await removeProgramTemplateExercise(program.id, slotB.id)
    expect(await atomicDb.templateExercises.where('templateId').equals(dayB.id).toArray()).toEqual([])
    expect(
      (await atomicDb.programCycleOverrides.toArray()).some(
        (override) => override.templateExerciseId === slotB.id,
      ),
    ).toBe(false)
    await setProgramDayRestStatus(program.id, dayB.id, true)
    expect(await atomicDb.workoutTemplates.get(dayB.id)).toMatchObject({
      programId: program.id,
      programRevision: program.revision,
      programOrderIndex: 1,
      isRestDay: true,
    })
    await setProgramDayRestStatus(program.id, dayB.id, false)
    expect(await atomicDb.workoutTemplates.get(dayB.id)).toMatchObject({ isRestDay: false })
    expect(await atomicDb.templateExercises.where('templateId').equals(dayB.id).toArray()).toEqual([])
    await expectHistoryUnchanged()

    const restDayId = await addProgramRestDay(program.id, 'Recovery')
    expect(await atomicDb.workoutTemplates.get(restDayId)).toMatchObject({
      name: 'Recovery',
      source: 'manual',
      sourceWorkoutId: null,
      programId: program.id,
      programRevision: program.revision,
      programOrderIndex: 4,
      isRestDay: true,
    })
    expect(await atomicDb.templateExercises.where('templateId').equals(restDayId).toArray()).toEqual([])
    await expectDayOrder([dayA.id, dayB.id, dayC.id, emptyDayId, restDayId])
    await expectCurrentDay(dayB.id)
    await expectHistoryUnchanged()

    await moveProgramDay(program.id, dayA.id, -1)
    await moveProgramDay(program.id, restDayId, 1)
    await expectDayOrder([dayA.id, dayB.id, dayC.id, emptyDayId, restDayId])
    await expectCurrentDay(dayB.id)

    await moveProgramDay(program.id, dayA.id, 1)
    await expectDayOrder([dayB.id, dayA.id, dayC.id, emptyDayId, restDayId])
    await expectCurrentDay(dayB.id)
    await expectHistoryUnchanged()

    const copiedFirstDayId = await duplicateProgramDay(program.id, dayB.id)
    await expectDayOrder([dayB.id, copiedFirstDayId, dayA.id, dayC.id, emptyDayId, restDayId])
    await expectCurrentDay(dayB.id)
    expect(await atomicDb.workoutTemplates.get(copiedFirstDayId)).toMatchObject({
      source: 'manual',
      sourceWorkoutId: null,
      programId: program.id,
      programRevision: program.revision,
      programOrderIndex: 1,
      isRestDay: false,
    })
    expect(await atomicDb.templateExercises.where('templateId').equals(copiedFirstDayId).toArray()).toEqual([])

    const copiedDayId = await duplicateProgramDay(program.id, dayA.id)
    await expectDayOrder([dayB.id, copiedFirstDayId, dayA.id, copiedDayId, dayC.id, emptyDayId, restDayId])
    await expectCurrentDay(dayB.id)
    const copiedDay = await atomicDb.workoutTemplates.get(copiedDayId)
    expect(copiedDay).toMatchObject({
      name: 'Upper day Copy',
      source: 'manual',
      sourceWorkoutId: null,
      programId: program.id,
      programRevision: program.revision,
      programOrderIndex: 3,
      isRestDay: false,
    })
    const copiedSlots = await atomicDb.templateExercises.where('templateId').equals(copiedDayId).sortBy('orderIndex')
    expect(copiedSlots.map((slot) => slot.orderIndex)).toEqual([0, 1])
    expect(copiedSlots.every((slot) => slot.templateId === copiedDayId)).toBe(true)
    const copiedOverride = (await atomicDb.programCycleOverrides.toArray()).find(
      (override) => override.templateExerciseId === copiedSlots[0]?.id,
    )
    expect(copiedOverride).toMatchObject({
      programId: program.id,
      cycleIndex: program.currentCycleIndex,
    })
    expect(copiedOverride?.id).not.toBe(overrideA.id)

    const copiedRestDayId = await duplicateProgramDay(program.id, restDayId)
    await expectDayOrder([dayB.id, copiedFirstDayId, dayA.id, copiedDayId, dayC.id, emptyDayId, restDayId, copiedRestDayId])
    await expectCurrentDay(dayB.id)
    expect(await atomicDb.workoutTemplates.get(copiedRestDayId)).toMatchObject({
      programId: program.id,
      programRevision: program.revision,
      isRestDay: true,
      programOrderIndex: 7,
    })
    expect(await atomicDb.templateExercises.where('templateId').equals(copiedRestDayId).toArray()).toEqual([])
    await expectHistoryUnchanged()

    await renameProgramDay(program.id, copiedDayId, '  Renamed upper  ')
    expect(await atomicDb.workoutTemplates.get(copiedDayId)).toMatchObject({
      name: 'Renamed upper',
      programId: program.id,
      programRevision: program.revision,
    })
    await expectCurrentDay(dayB.id)
    await expectHistoryUnchanged()

    await replaceProgramTemplateExercise(program.id, slotA1.id, replacementExerciseId)
    const replaced = await atomicDb.templateExercises.get(slotA1.id)
    expect(replaced).toMatchObject({
      id: slotA1.id,
      templateId: dayA.id,
      exerciseId: replacementExerciseId,
      orderIndex: 0,
      targetSets: slotA1.targetSets,
      targetReps: slotA1.targetReps,
      targetWeightKg: null,
      warmupSets: null,
    })
    expect(
      (await atomicDb.programCycleOverrides.toArray()).some(
        (override) => override.templateExerciseId === slotA1.id,
      ),
    ).toBe(false)
    expect(
      (await atomicDb.programCycleOverrides.toArray()).some(
        (override) => override.templateExerciseId === copiedSlots[0]?.id,
      ),
    ).toBe(true)
    await expectCurrentDay(dayB.id)
    await expectHistoryUnchanged()

    await updateProgramTemplateExercisePrescription(
      program.id,
      slotA2.id,
      { targetSets: 5, targetWeightKg: 72.5 },
      'this_day',
    )
    expect(await atomicDb.templateExercises.get(slotA2.id)).toMatchObject({
      templateId: dayA.id,
      targetSets: 5,
      targetWeightKg: 72.5,
    })
    await expectCurrentDay(dayB.id)
    await expectHistoryUnchanged()
    await moveProgramTemplateExercise(program.id, slotA1.id, -1)
    await moveProgramTemplateExercise(program.id, slotA2.id, 1)
    expect(
      (await atomicDb.templateExercises.where('templateId').equals(dayA.id).sortBy('orderIndex')).map(
        (slot) => slot.id,
      ),
    ).toEqual([slotA1.id, slotA2.id])
    await moveProgramTemplateExercise(program.id, slotA1.id, 1)
    expect(
      (await atomicDb.templateExercises.where('templateId').equals(dayA.id).sortBy('orderIndex')).map(
        (slot) => slot.id,
      ),
    ).toEqual([slotA2.id, slotA1.id])
    await expectCurrentDay(dayB.id)
    await expectHistoryUnchanged()

    await deleteProgramDay(program.id, copiedDayId)
    await expectDayOrder([dayB.id, copiedFirstDayId, dayA.id, dayC.id, emptyDayId, restDayId, copiedRestDayId])
    await expectCurrentDay(dayB.id)
    expect(await atomicDb.templateExercises.where('templateId').equals(copiedDayId).toArray()).toEqual([])
    await expectHistoryUnchanged()
  })

  it('duplicates legacy and timed overlays with warm-up semantics while preserving a missing current pointer', async () => {
    await expect(duplicateProgramDay('prog-duplicate-missing', 'wt-missing')).rejects.toThrow(
      /program not found/i,
    )

    const program = atomicProgramRecord({
      id: 'prog-duplicate-overlays',
      currentCycleIndex: 1,
      currentTemplateIndex: 1,
      cycleCount: 3,
    })
    const day = tpl({
      id: 'wt-duplicate-overlays',
      name: 'Overlay day',
      source: 'manual',
      sourceWorkoutId: null,
      programId: program.id,
      programOrderIndex: 0,
      programRevision: program.revision,
    })
    // A legacy/malformed current day without an id has no current-template identity, so the
    // operation must preserve the numeric pointer while still duplicating the requested source.
    const currentDay = tpl({
      id: null as never,
      name: 'Legacy current day',
      source: 'manual',
      sourceWorkoutId: null,
      programId: program.id,
      programOrderIndex: 1,
      programRevision: program.revision,
    })
    const legacySource = te({
      id: 'te-duplicate-legacy',
      templateId: day.id,
      exerciseId: ATOMIC_EXERCISE_ID,
      orderIndex: 0,
      warmupSets: [{ reps: 5, weightKg: 40 }],
    })
    const timedSource = te({
      id: 'te-duplicate-timed',
      templateId: day.id,
      exerciseId: EXERCISES[1].id,
      orderIndex: 1,
      targetSets: 2,
      targetReps: null,
      targetWeightKg: null,
      targetDurationS: 30,
      roundDurationsS: [30, 30],
      roundRestSeconds: [10, 10],
      warmupSets: null,
    })
    const legacyOverlay = structuredClone(buildProgramCycleOverrideRecord(
      program.id,
      program.currentCycleIndex,
      legacySource.id,
      { ...legacySource, targetSets: 5 },
      { now: 10, makeId: () => 'pco-duplicate-legacy' },
    ))
    delete legacyOverlay.warmupSets
    const timedOverlay = buildProgramCycleOverrideRecord(
      program.id,
      program.currentCycleIndex,
      timedSource.id,
      { ...timedSource, targetDurationS: 45, warmupSets: [{ reps: 2, weightKg: 20 }] },
      { now: 11, makeId: () => 'pco-duplicate-timed' },
    )
    timedOverlay.warmupSets = [{ reps: 2, weightKg: 20 }]
    const history = atomicWorkoutRecord({
      id: 'w-duplicate-overlay-history',
      status: 'completed',
      source: 'program',
      programId: program.id,
      programTemplateId: day.id,
      programCycleIndex: program.currentCycleIndex,
      completedAt: 1_700_000_100_000,
    })
    const historySlot = we({
      id: 'we-duplicate-overlay-history',
      workoutId: history.id,
      exerciseId: legacySource.exerciseId,
    })
    const historySet = atomicSet(historySlot.id)

    await atomicDb.programs.put(program)
    await atomicDb.workoutTemplates.bulkPut([day, currentDay])
    await atomicDb.templateExercises.bulkPut([legacySource, timedSource])
    await atomicDb.programCycleOverrides.bulkPut([legacyOverlay, timedOverlay])
    await atomicDb.workouts.put(history)
    await atomicDb.workoutExercises.put(historySlot)
    await atomicDb.exerciseSets.put(historySet)
    const historyBefore = await loggedSourceSnapshot()

    const duplicatedDayId = await duplicateProgramDay(program.id, day.id)

    const duplicatedDay = await atomicDb.workoutTemplates.get(duplicatedDayId)
    const duplicatedSlots = await atomicDb.templateExercises
      .where('templateId')
      .equals(duplicatedDayId)
      .sortBy('orderIndex')
    const duplicatedOverrides = (await atomicDb.programCycleOverrides.toArray()).filter(
      (override) => duplicatedSlots.some((slot) => slot.id === override.templateExerciseId),
    )
    const duplicatedLegacySlot = duplicatedSlots[0]
    const duplicatedTimedSlot = duplicatedSlots[1]
    const copiedLegacy = duplicatedOverrides.find(
      (override) => override.templateExerciseId === duplicatedLegacySlot?.id,
    )
    const copiedTimed = duplicatedOverrides.find(
      (override) => override.templateExerciseId === duplicatedTimedSlot?.id,
    )

    expect(duplicatedDay).toMatchObject({
      id: duplicatedDayId,
      name: 'Overlay day Copy',
      programId: program.id,
      programOrderIndex: 1,
      isRestDay: false,
    })
    expect(duplicatedSlots.map((slot) => slot.orderIndex)).toEqual([0, 1])
    expect(duplicatedSlots.map((slot) => slot.templateId)).toEqual([duplicatedDayId, duplicatedDayId])
    expect(duplicatedOverrides).toHaveLength(2)
    expect(copiedLegacy).toMatchObject({
      cycleIndex: legacyOverlay.cycleIndex,
      exerciseId: legacyOverlay.exerciseId,
      targetSets: legacyOverlay.targetSets,
      templateExerciseId: duplicatedLegacySlot?.id,
    })
    expect(copiedLegacy?.id).not.toBe(legacyOverlay.id)
    expect('warmupSets' in (copiedLegacy ?? {})).toBe(false)
    expect(copiedTimed).toMatchObject({
      cycleIndex: timedOverlay.cycleIndex,
      exerciseId: timedOverlay.exerciseId,
      targetDurationS: timedOverlay.targetDurationS,
      templateExerciseId: duplicatedTimedSlot?.id,
      warmupSets: null,
    })
    expect(copiedTimed?.id).not.toBe(timedOverlay.id)

    const updatedSourceDay = await atomicDb.workoutTemplates.get(day.id)
    expect(updatedSourceDay).toMatchObject({ ...day, updatedAt: expect.any(Number) })
    expect(Number(updatedSourceDay?.updatedAt)).toBeGreaterThan(day.updatedAt)
    const updatedCurrentDay = await atomicDb.workoutTemplates.get(currentDay.id)
    expect(updatedCurrentDay).toMatchObject({
      ...currentDay,
      programOrderIndex: 2,
      updatedAt: expect.any(Number),
    })
    expect(Number(updatedCurrentDay?.updatedAt)).toBeGreaterThan(currentDay.updatedAt)
    expect(await atomicDb.templateExercises.bulkGet([legacySource.id, timedSource.id])).toEqual([
      legacySource,
      timedSource,
    ])
    expect(await atomicDb.programCycleOverrides.bulkGet([legacyOverlay.id, timedOverlay.id])).toEqual([
      legacyOverlay,
      timedOverlay,
    ])
    expect(await atomicDb.workouts.get(history.id)).toEqual(history)
    expect(await atomicDb.workoutExercises.get(historySlot.id)).toEqual(historySlot)
    expect(await atomicDb.exerciseSets.get(historySet.id)).toEqual(historySet)
    expect(await loggedSourceSnapshot()).toEqual(historyBefore)
    expect((await atomicDb.programs.get(program.id))?.currentTemplateIndex).toBe(1)
  })

  it('rejects or rolls back day edits without leaving partial source rows', async () => {
    const { program, dayA, slotA1, slotA2 } = await seedProgramDayEditorState()

    const beforeRejectedRest = await programSourceSnapshot()
    await expect(setProgramDayRestStatus(program.id, dayA.id, true)).rejects.toThrow(
      /remove the exercises before marking this day as a rest day/i,
    )
    expect(await programSourceSnapshot()).toEqual(beforeRejectedRest)

    const assertFailedEditRestoresSource = async (operation: () => Promise<unknown>) => {
      const before = await programSourceSnapshot()
      atomicDb.failNext('programs', 'put')
      await expect(operation()).rejects.toThrow(/injected programs\.put failure/i)
      expect(await programSourceSnapshot()).toEqual(before)
    }

    await assertFailedEditRestoresSource(() => addProgramDay(program.id, 'Failed empty day'))
    await assertFailedEditRestoresSource(() => duplicateProgramDay(program.id, dayA.id))
    await assertFailedEditRestoresSource(() => removeProgramTemplateExercise(program.id, slotA1.id))
    await assertFailedEditRestoresSource(() => renameProgramDay(program.id, dayA.id, 'Failed rename'))
    await assertFailedEditRestoresSource(() => replaceProgramTemplateExercise(
      program.id,
      slotA2.id,
      EXERCISES[4].id,
    ))

    const beforeWrongOwner = await programSourceSnapshot()
    await expect(replaceProgramTemplateExercise('wrong-program', slotA1.id, EXERCISES[4].id)).rejects.toThrow(
      /template exercise does not belong to this program|program not found/i,
    )
    expect(await programSourceSnapshot()).toEqual(beforeWrongOwner)

    atomicDb.reset()
    const onlyProgram = atomicProgramRecord({ id: 'prog-only-day' })
    const onlyDay = tpl({
      id: 'wt-only-day',
      programId: onlyProgram.id,
      programOrderIndex: 0,
      programRevision: onlyProgram.revision,
    })
    await atomicDb.programs.put(onlyProgram)
    await atomicDb.workoutTemplates.put(onlyDay)
    const beforeFinalDelete = await programSourceSnapshot()
    await expect(deleteProgramDay(onlyProgram.id, onlyDay.id)).rejects.toThrow(/at least one day/i)
    expect(await programSourceSnapshot()).toEqual(beforeFinalDelete)
  })
})

describe('program cycle override scope boundaries', () => {
  beforeEach(() => {
    atomicDb.reset()
  })

  it('rejects a fresh cycle-override id collision without replacing another cycle\'s override', async () => {
    const { program, slotA2 } = await seedProgramDayEditorState()
    const prior = buildProgramCycleOverrideRecord(
      program.id,
      program.currentCycleIndex - 1,
      slotA2.id,
      { ...slotA2, targetSets: 6 },
      { now: 20, makeId: () => 'pco-collision-prior' },
    )
    await atomicDb.programCycleOverrides.put(prior)
    const overridesBefore = await atomicDb.programCycleOverrides.toArray()
    const programBefore = await atomicDb.programs.get(program.id)
    idControl.make = (prefix) => prefix === 'pco' ? prior.id : `${prefix}_fresh`

    await expect(updateProgramTemplateExercisePrescription(
      program.id,
      slotA2.id,
      { targetSets: 8 },
      'current_cycle',
    )).rejects.toThrow(/already exists/i)

    const replacementExerciseId = EXERCISES.find((exercise) => exercise.id !== slotA2.exerciseId)?.id
    if (!replacementExerciseId) throw new Error('Expected a replacement exercise fixture.')
    await expect(replaceProgramCycleExercise(program.id, slotA2.id, replacementExerciseId)).rejects.toThrow(
      /already exists/i,
    )

    expect(await atomicDb.programCycleOverrides.toArray()).toEqual(overridesBefore)
    expect(await atomicDb.programs.get(program.id)).toEqual(programBefore)
  })

  it('creates and composes only the current-cycle override while preserving adjacent cycles and history', async () => {
    const { program, dayA, slotA2 } = await seedProgramDayEditorState()
    const prior = buildProgramCycleOverrideRecord(
      program.id,
      program.currentCycleIndex - 1,
      slotA2.id,
      { ...slotA2, targetSets: 6 },
      { now: 20, makeId: () => 'pco-scope-prior' },
    )
    const future = buildProgramCycleOverrideRecord(
      program.id,
      program.currentCycleIndex + 1,
      slotA2.id,
      { ...slotA2, targetSets: 7 },
      { now: 40, makeId: () => 'pco-scope-future' },
    )
    await atomicDb.programCycleOverrides.bulkPut([prior, future])
    const sourceBefore = await atomicDb.templateExercises.toArray()
    const historyBefore = await loggedSourceSnapshot()

    await updateProgramTemplateExercisePrescription(
      program.id,
      slotA2.id,
      { targetSets: 8 },
      'current_cycle',
    )
    const created = (await atomicDb.programCycleOverrides.toArray()).find(
      (override) =>
        override.templateExerciseId === slotA2.id &&
        override.cycleIndex === program.currentCycleIndex,
    )
    expect(created).toMatchObject({ targetSets: 8, targetReps: slotA2.targetReps })

    await updateProgramTemplateExercisePrescription(
      program.id,
      slotA2.id,
      { targetReps: 6 },
      'current_cycle',
    )
    const composed = (await atomicDb.programCycleOverrides.toArray()).find(
      (override) =>
        override.templateExerciseId === slotA2.id &&
        override.cycleIndex === program.currentCycleIndex,
    )
    expect(composed).toMatchObject({
      id: created?.id,
      createdAt: created?.createdAt,
      targetSets: 8,
      targetReps: 6,
    })
    expect(await atomicDb.programCycleOverrides.get(prior.id)).toEqual(prior)
    expect(await atomicDb.programCycleOverrides.get(future.id)).toEqual(future)
    expect(await atomicDb.templateExercises.toArray()).toEqual(sourceBefore)
    expect(await loggedSourceSnapshot()).toEqual(historyBefore)

    const priorCycle = await getTemplateExercisesForProgramCycle(
      program.id,
      dayA.id,
      program.currentCycleIndex - 1,
    )
    const currentCycle = await getTemplateExercisesForProgramCycle(
      program.id,
      dayA.id,
      program.currentCycleIndex,
    )
    const futureCycle = await getTemplateExercisesForProgramCycle(
      program.id,
      dayA.id,
      program.currentCycleIndex + 1,
    )
    expect(priorCycle.find((slot) => slot.id === slotA2.id)?.targetSets).toBe(6)
    expect(currentCycle.find((slot) => slot.id === slotA2.id)).toMatchObject({
      targetSets: 8,
      targetReps: 6,
    })
    expect(futureCycle.find((slot) => slot.id === slotA2.id)?.targetSets).toBe(7)
    expect(atomicTransactionTables()).toEqual([
      'programs',
      'workoutTemplates',
      'templateExercises',
      'programCycleOverrides',
    ])
  })

  it('distinguishes null and populated timed schedules when deciding cycle overlays', async () => {
    const { program, slotA2, slotC } = await seedProgramDayEditorState()
    const nullSource = {
      ...slotA2,
      targetSets: 2,
      targetDurationS: 30,
      targetReps: null,
      targetWeightKg: null,
      roundDurationsS: null,
      roundRestSeconds: null,
    }
    const populatedSource = {
      ...slotC,
      targetSets: 2,
      targetDurationS: 30,
      targetReps: null,
      targetWeightKg: null,
      roundDurationsS: [30, 45],
      roundRestSeconds: [15, 20],
    }
    await atomicDb.templateExercises.bulkPut([nullSource, populatedSource])

    await updateProgramTemplateExercisePrescription(
      program.id,
      nullSource.id,
      { roundDurationsS: [30, 45], roundRestSeconds: [15, 20] },
      'current_cycle',
    )
    await updateProgramTemplateExercisePrescription(
      program.id,
      populatedSource.id,
      { roundDurationsS: null, roundRestSeconds: null },
      'current_cycle',
    )

    const overrides = await atomicDb.programCycleOverrides.toArray()
    expect(overrides.find((override) => override.templateExerciseId === nullSource.id)).toMatchObject({
      roundDurationsS: [30, 45],
      roundRestSeconds: [15, 20],
    })
    expect(overrides.find((override) => override.templateExerciseId === populatedSource.id)).toMatchObject({
      roundDurationsS: null,
      roundRestSeconds: null,
    })
  })

  it('compares timed schedules with unequal lengths even when other fields match', async () => {
    const { program, slotA2 } = await seedProgramDayEditorState()
    const source = {
      ...slotA2,
      targetSets: 3,
      targetDurationS: 30,
      targetReps: null,
      targetWeightKg: null,
      roundDurationsS: [30, 45],
      roundRestSeconds: [15, 20],
    }
    await atomicDb.templateExercises.put(source)

    await updateProgramTemplateExercisePrescription(
      program.id,
      source.id,
      { roundDurationsS: [30, 45, 60], roundRestSeconds: [15, 20, 25] },
      'current_cycle',
    )

    const override = (await atomicDb.programCycleOverrides.where('programId').equals(program.id).toArray())
      .find((row) => row.templateExerciseId === source.id)
    expect(override).toMatchObject({
      targetSets: 3,
      roundDurationsS: [30, 45, 60],
      roundRestSeconds: [15, 20, 25],
    })
  })

  it('compares equal-length timed schedules by their elements and removes a redundant overlay', async () => {
    const { program, slotA2 } = await seedProgramDayEditorState()
    const source = {
      ...slotA2,
      targetSets: 2,
      targetDurationS: 30,
      targetReps: null,
      targetWeightKg: null,
      roundDurationsS: [30, 45],
      roundRestSeconds: [15, 20],
    }
    await atomicDb.templateExercises.put(source)

    await updateProgramTemplateExercisePrescription(
      program.id,
      source.id,
      { roundDurationsS: [30, 50], roundRestSeconds: [15, 25] },
      'current_cycle',
    )
    const override = (await atomicDb.programCycleOverrides.where('programId').equals(program.id).toArray())
      .find((row) => row.templateExerciseId === source.id)
    expect(override).toMatchObject({
      roundDurationsS: [30, 50],
      roundRestSeconds: [15, 25],
    })

    await updateProgramTemplateExercisePrescription(
      program.id,
      source.id,
      { roundDurationsS: [30, 45], roundRestSeconds: [15, 20] },
      'current_cycle',
    )
    expect((await atomicDb.programCycleOverrides.where('programId').equals(program.id).toArray())
      .find((row) => row.templateExerciseId === source.id)).toBeUndefined()
  })

  it('deletes only a redundant current-cycle overlay when its prescription resets to the source', async () => {
    const { program, dayA, slotA1, overrideA, overrideB } = await seedProgramDayEditorState()
    const prior = buildProgramCycleOverrideRecord(
      program.id,
      program.currentCycleIndex - 1,
      slotA1.id,
      { ...slotA1, targetSets: 6 },
      { now: 20, makeId: () => 'pco-reset-prior' },
    )
    const future = buildProgramCycleOverrideRecord(
      program.id,
      program.currentCycleIndex + 1,
      slotA1.id,
      { ...slotA1, targetSets: 7 },
      { now: 40, makeId: () => 'pco-reset-future' },
    )
    await atomicDb.programCycleOverrides.bulkPut([prior, future])
    const sourceBefore = await atomicDb.templateExercises.toArray()
    const historyBefore = await loggedSourceSnapshot()

    await updateProgramTemplateExercisePrescription(
      program.id,
      slotA1.id,
      { targetSets: slotA1.targetSets },
      'current_cycle',
    )

    expect(await atomicDb.programCycleOverrides.get(overrideA.id)).toBeUndefined()
    expect(await atomicDb.programCycleOverrides.get(prior.id)).toEqual(prior)
    expect(await atomicDb.programCycleOverrides.get(future.id)).toEqual(future)
    expect(await atomicDb.programCycleOverrides.get(overrideB.id)).toEqual(overrideB)
    expect(await atomicDb.templateExercises.toArray()).toEqual(sourceBefore)
    expect(await loggedSourceSnapshot()).toEqual(historyBefore)
    const effective = await getTemplateExercisesForProgramCycle(
      program.id,
      dayA.id,
      program.currentCycleIndex,
    )
    expect(effective.find((slot) => slot.id === slotA1.id)).toEqual(slotA1)
  })

  it('keeps cycle-only exercise replacements scoped while allowing a return to the source movement', async () => {
    const { program, dayA, slotA1, overrideA } = await seedProgramDayEditorState()
    const replacementExerciseId = EXERCISES.find((exercise) => exercise.id !== slotA1.exerciseId)?.id
    if (!replacementExerciseId) throw new Error('Expected a replacement exercise fixture.')
    const prior = buildProgramCycleOverrideRecord(
      program.id,
      program.currentCycleIndex - 1,
      slotA1.id,
      { ...slotA1, targetSets: 6 },
      { now: 20, makeId: () => 'pco-replace-prior' },
    )
    const future = buildProgramCycleOverrideRecord(
      program.id,
      program.currentCycleIndex + 1,
      slotA1.id,
      { ...slotA1, targetSets: 7 },
      { now: 40, makeId: () => 'pco-replace-future' },
    )
    await atomicDb.programCycleOverrides.bulkPut([prior, future])
    const sourceBefore = await atomicDb.templateExercises.toArray()
    const historyBefore = await loggedSourceSnapshot()

    await replaceProgramCycleExercise(program.id, slotA1.id, replacementExerciseId)
    expect(await atomicDb.programCycleOverrides.get(overrideA.id)).toMatchObject({
      cycleIndex: program.currentCycleIndex,
      exerciseId: replacementExerciseId,
      targetSets: 5,
      targetWeightKg: null,
    })
    expect(await atomicDb.programCycleOverrides.get(prior.id)).toEqual(prior)
    expect(await atomicDb.programCycleOverrides.get(future.id)).toEqual(future)

    await replaceProgramCycleExercise(program.id, slotA1.id, slotA1.exerciseId)
    const returned = await atomicDb.programCycleOverrides.get(overrideA.id)
    expect(returned).toMatchObject({
      exerciseId: null,
      targetSets: 5,
      targetWeightKg: null,
    })
    expect(await atomicDb.templateExercises.toArray()).toEqual(sourceBefore)
    expect(await loggedSourceSnapshot()).toEqual(historyBefore)
    const effective = await getTemplateExercisesForProgramCycle(
      program.id,
      dayA.id,
      program.currentCycleIndex,
    )
    expect(effective.find((slot) => slot.id === slotA1.id)).toMatchObject({
      exerciseId: slotA1.exerciseId,
      targetSets: 5,
      targetWeightKg: null,
    })
  })

  it('applies selected-day and all-matching-slot edits without deleting any cycle overlay', async () => {
    const { program, dayA, slotA1, slotA2, slotC } = await seedProgramDayEditorState()
    const matchingSlot = {
      ...slotC,
      exerciseId: slotA1.exerciseId,
      targetSets: 2,
      targetReps: 6,
    }
    await atomicDb.templateExercises.put(matchingSlot)
    const matchingOverride = buildProgramCycleOverrideRecord(
      program.id,
      program.currentCycleIndex,
      matchingSlot.id,
      { ...matchingSlot, targetSets: 7 },
      { now: 35, makeId: () => 'pco-scope-matching' },
    )
    await atomicDb.programCycleOverrides.put(matchingOverride)
    const overlaysBefore = await atomicDb.programCycleOverrides.toArray()
    const historyBefore = await loggedSourceSnapshot()

    await updateProgramTemplateExercisePrescription(
      program.id,
      slotA1.id,
      { targetSets: 6 },
      'this_day',
    )
    expect(await atomicDb.templateExercises.get(slotA1.id)).toMatchObject({ ...slotA1, targetSets: 6 })
    expect(await atomicDb.templateExercises.get(matchingSlot.id)).toEqual(matchingSlot)
    expect(await atomicDb.programCycleOverrides.toArray()).toEqual(overlaysBefore)

    await updateProgramTemplateExercisePrescription(
      program.id,
      slotA1.id,
      { targetReps: 12 },
      'all_program',
    )
    expect(await atomicDb.templateExercises.get(slotA1.id)).toMatchObject({
      ...slotA1,
      targetSets: 6,
      targetReps: 12,
    })
    expect(await atomicDb.templateExercises.get(matchingSlot.id)).toMatchObject({
      ...matchingSlot,
      targetReps: 12,
    })
    expect(await atomicDb.templateExercises.get(slotA2.id)).toEqual(slotA2)
    expect(await atomicDb.programCycleOverrides.toArray()).toEqual(overlaysBefore)
    expect(await loggedSourceSnapshot()).toEqual(historyBefore)

    const effective = await getTemplateExercisesForProgramCycle(
      program.id,
      dayA.id,
      program.currentCycleIndex,
    )
    expect(effective.find((slot) => slot.id === slotA1.id)).toMatchObject({
      targetSets: 5,
      targetReps: slotA1.targetReps,
    })
    expect(atomicDb.transactionTables.slice(-2)).toEqual([
      ['programs', 'workoutTemplates', 'templateExercises', 'programCycleOverrides'],
      ['programs', 'workoutTemplates', 'templateExercises', 'programCycleOverrides'],
    ])
  })

  it('rejects invalid cycle, day, slot, and duplicate-override inputs without changing source rows', async () => {
    const { program, dayA, slotA1, overrideA } = await seedProgramDayEditorState()
    const beforeInvalid = await programSourceSnapshot()
    const historyBefore = await loggedSourceSnapshot()

    for (const invalidCycle of [-1, 1.5, program.cycleCount, Number.NaN]) {
      await expect(
        getTemplateExercisesForProgramCycle(program.id, dayA.id, invalidCycle),
      ).rejects.toThrow(/program cycle not found/i)
    }
    await expect(
      getTemplateExercisesForProgramCycle(program.id, 'missing-day', 0),
    ).rejects.toThrow(/program day not found/i)
    await expect(
      updateProgramTemplateExercisePrescription(program.id, 'missing-slot', { targetSets: 5 }),
    ).rejects.toThrow(/template exercise not found/i)
    await expect(
      replaceProgramCycleExercise(program.id, 'missing-slot', EXERCISES[1].id),
    ).rejects.toThrow(/template exercise not found/i)
    expect(await programSourceSnapshot()).toEqual(beforeInvalid)
    expect(await loggedSourceSnapshot()).toEqual(historyBefore)

    await atomicDb.programCycleOverrides.put({
      ...overrideA,
      id: 'pco-duplicate-current',
      targetSets: 9,
    })
    const beforeDuplicate = await programSourceSnapshot()
    await expect(
      getTemplateExercisesForProgramCycle(program.id, dayA.id, program.currentCycleIndex),
    ).rejects.toThrow(/duplicate program cycle override/i)
    await expect(
      updateProgramTemplateExercisePrescription(
        program.id,
        slotA1.id,
        { targetSets: 6 },
        'current_cycle',
      ),
    ).rejects.toThrow(/duplicate program cycle override/i)
    const replacementExerciseId = EXERCISES.find((exercise) => exercise.id !== slotA1.exerciseId)?.id
    if (!replacementExerciseId) throw new Error('Expected a replacement exercise fixture.')
    await expect(
      replaceProgramCycleExercise(program.id, slotA1.id, replacementExerciseId),
    ).rejects.toThrow(/duplicate program cycle override/i)
    expect(await programSourceSnapshot()).toEqual(beforeDuplicate)
    expect(await loggedSourceSnapshot()).toEqual(historyBefore)
  })
})

describe('buildImportRecords', () => {
  it('skips a session where every exercise is unmatched (no ghost workout)', () => {
    const r = buildImportRecords([
      session([{ name: FAKE, rows: [row({ exercise: FAKE })] }]),
    ])
    expect(r.workouts).toHaveLength(0)
    expect(r.workoutExercises).toHaveLength(0)
    expect(r.exerciseSets).toHaveLength(0)
    expect(r.unmatched).toContain(FAKE)
  })

  it('creates a workout from matched exercises only, with contiguous order', () => {
    const r = buildImportRecords([
      session([
        { name: KNOWN, rows: [row(), row()] },
        { name: FAKE, rows: [row({ exercise: FAKE })] },
      ]),
    ])
    expect(r.workouts).toHaveLength(1)
    expect(r.workoutExercises).toHaveLength(1) // unmatched dropped
    expect(r.workoutExercises[0].orderIndex).toBe(0)
    expect(r.workoutExercises[0].progressionAction).toBeNull()
    expect(r.workoutExercises[0].progressionReasons).toEqual([])
    expect(r.exerciseSets).toHaveLength(2)
    expect(r.unmatched).toContain(FAKE)
  })

  it('re-sanitizes numeric fields at the DB boundary (negative/NaN/zero-multiplier)', () => {
    const r = buildImportRecords([
      session([
        {
          name: KNOWN,
          rows: [row({ reps: -5, weightKg: NaN as unknown as number, multiplier: 0, partialReps: 2.6, note: '  set cue  ' })],
        },
      ]),
    ])
    const s = r.exerciseSets[0]
    expect(s.reps).toBeNull() // negative -> null
    expect(s.weightKg).toBeNull() // NaN -> null
    expect(s.multiplier).toBe(1) // 0 -> 1
    expect(s.note).toBe('set cue') // whitespace-only edges are removed at import
    expect(s.partialReps).toBe(3) // partial reps are stored as a whole count
    expect(s.rir).toBeNull()
    expect(s.hitFailure).toBe(false)
  })

  it('preserves a valid unilateral side through imported atomic rows and drops unsupported values', () => {
    const right = buildImportRecords([
      session([{ name: KNOWN, rows: [row({ side: 'right' })] }]),
    ])
    expect(right.exerciseSets[0].side).toBe('right')

    const invalid = buildImportRecords([
      session([{ name: KNOWN, rows: [row({ side: 'middle' as never })] }]),
    ])
    expect(invalid.exerciseSets[0].side).toBeNull()
  })
})

describe('paused workout lifecycle', () => {
  beforeEach(() => {
    atomicDb.reset()
  })

  const paused: Workout = {
    id: 'w-paused',
    name: 'Evening session',
    status: 'planned',
    source: 'generated',
    startedAt: 1234,
    completedAt: null,
    programId: 'prog-1',
    programTemplateId: 'wt-1',
    programCycleIndex: 2,
    generationReasons: ['Recovery kept the session eligible.'],
  }

  it('resumes only planned workouts and preserves their source fields', () => {
    expect(resumePausedWorkout(paused)).toEqual({
      ...paused,
      status: 'in_progress',
    })
  })

  it('sorts paused sessions newest-first without mutating the input', () => {
    const older = { ...paused, id: 'w-older', startedAt: 1000 }
    const input = [older, paused]

    expect(sortPausedWorkouts(input).map((workout) => workout.id)).toEqual(['w-paused', 'w-older'])
    expect(input.map((workout) => workout.id)).toEqual(['w-older', 'w-paused'])
  })

  it('rejects an already active or completed workout', () => {
    expect(() => resumePausedWorkout({ ...paused, status: 'in_progress' })).toThrow(/not paused/i)
    expect(() => resumePausedWorkout({ ...paused, status: 'completed' })).toThrow(/not paused/i)
  })

  it('pauses and resumes in place without changing workout children or provenance', async () => {
    const sourceWorkout = atomicWorkoutRecord({
      id: 'w-pause-resume',
      name: paused.name,
      source: paused.source,
      programId: paused.programId,
      programTemplateId: paused.programTemplateId,
      programCycleIndex: paused.programCycleIndex,
      generationReasons: paused.generationReasons,
    })
    const slot = we({ id: 'we-pause-resume', workoutId: sourceWorkout.id, exerciseId: ATOMIC_EXERCISE_ID })
    const set = atomicSet(slot.id)
    await atomicDb.workouts.put(sourceWorkout)
    await atomicDb.workoutExercises.put(slot)
    await atomicDb.exerciseSets.put(set)
    const childrenBefore = {
      workoutExercises: await atomicDb.workoutExercises.toArray(),
      exerciseSets: await atomicDb.exerciseSets.toArray(),
    }

    await pauseWorkout(sourceWorkout.id)
    expect(await atomicDb.workouts.get(sourceWorkout.id)).toEqual({
      ...sourceWorkout,
      status: 'planned',
      completedAt: null,
    })

    await resumeWorkout(sourceWorkout.id)
    expect(await atomicDb.workouts.get(sourceWorkout.id)).toEqual({
      ...sourceWorkout,
      status: 'in_progress',
      completedAt: null,
    })
    expect({
      workoutExercises: await atomicDb.workoutExercises.toArray(),
      exerciseSets: await atomicDb.exerciseSets.toArray(),
    }).toEqual(childrenBefore)
  })

  it('resumes only a still-paused row and rolls back a failed transition', async () => {
    const sourceWorkout = atomicWorkoutRecord({
      id: 'w-resume-atomic',
      status: 'planned',
      completedAt: null,
    })
    await atomicDb.workouts.put(sourceWorkout)
    atomicDb.failNext('workouts', 'update')

    await expect(resumeWorkout(sourceWorkout.id)).rejects.toThrow(
      /injected workouts\.update failure/i,
    )
    expect(await atomicDb.workouts.get(sourceWorkout.id)).toEqual(sourceWorkout)
    expect(atomicTransactionTables()).toEqual(['workouts'])

    await atomicDb.workouts.put({ ...sourceWorkout, status: 'completed', completedAt: 9_000 })
    await expect(resumeWorkout(sourceWorkout.id)).rejects.toThrow(/not paused/i)
    expect(await atomicDb.workouts.get(sourceWorkout.id)).toEqual({
      ...sourceWorkout,
      status: 'completed',
      completedAt: 9_000,
    })
  })
})

describe('active workout superset source boundaries', () => {
  beforeEach(() => {
    atomicDb.reset()
  })

  it('groups and ungroups slots without rewriting their logged source rows', async () => {
    const workout = atomicWorkoutRecord({ id: 'w-superset-boundary' })
    const first = we({ id: 'we-superset-first', workoutId: workout.id, orderIndex: 0, exerciseId: ATOMIC_EXERCISE_ID })
    const second = we({ id: 'we-superset-second', workoutId: workout.id, orderIndex: 1, exerciseId: EXERCISES[1].id })
    const third = we({ id: 'we-superset-third', workoutId: workout.id, orderIndex: 2, exerciseId: EXERCISES[2].id })
    const sets = [atomicSet(first.id), atomicSet(second.id), atomicSet(third.id)]
    await atomicDb.workouts.put(workout)
    await atomicDb.workoutExercises.bulkPut([first, second, third])
    await atomicDb.exerciseSets.bulkPut(sets)

    await groupWorkoutExercises(workout.id, [second.id, third.id])
    expect(await atomicDb.workoutExercises.toArray()).toEqual([
      { ...first, orderIndex: 0 },
      { ...second, orderIndex: 1, supersetGroup: 1 },
      { ...third, orderIndex: 2, supersetGroup: 1 },
    ])
    expect(await atomicDb.exerciseSets.toArray()).toEqual(sets)

    await ungroupWorkoutExercises(workout.id, 1)
    expect(await atomicDb.workoutExercises.toArray()).toEqual([
      { ...first, orderIndex: 0 },
      { ...second, orderIndex: 1, supersetGroup: null },
      { ...third, orderIndex: 2, supersetGroup: null },
    ])
    expect(await atomicDb.exerciseSets.toArray()).toEqual(sets)
  })
})

describe('past workout backfill', () => {
  it('builds a completed manual shell at the selected date', () => {
    expect(buildPastWorkoutRecord('  Saturday Push  ', 1_754_236_800_000, 'w-past')).toEqual({
      id: 'w-past',
      name: 'Saturday Push',
      status: 'completed',
      source: 'manual',
      startedAt: 1_754_236_800_000,
      completedAt: 1_754_236_800_000,
      programId: null,
      programTemplateId: null,
      programCycleIndex: null,
      generationReasons: [],
    })
  })

  it('uses a safe fallback name for an empty backfill name', () => {
    expect(buildPastWorkoutRecord('   ', 1_754_236_800_000, 'w-past').name).toBe('Past Workout')
  })
})

describe('body metric records', () => {
  beforeEach(() => {
    atomicDb.reset()
  })

  it('sanitizes and clamps body-composition fields', () => {
    const patch = normalizeBodyMetricPatch({
      loggedAt: -1,
      bodyweightKg: Number.NaN,
      bodyFatPct: 145,
      waistCm: -20,
      chestCm: 120,
      note: '  check-in  ',
    })
    expect(patch.loggedAt).toBeGreaterThan(0)
    expect(patch.bodyweightKg).toBeNull()
    expect(patch.bodyFatPct).toBe(100)
    expect(patch.waistCm).toBeNull()
    expect(patch.chestCm).toBe(120)
    expect(patch.note).toBe('check-in')
  })

  it('builds a complete nullable record with deterministic id and time', () => {
    const metric = buildBodyMetricRecord({ bodyweightKg: 82.5, note: ' ' }, 'bm_test', 1234)
    expect(metric).toEqual({
      id: 'bm_test',
      loggedAt: 1234,
      bodyweightKg: 82.5,
      bodyFatPct: null,
      chestCm: null,
      waistCm: null,
      hipsCm: null,
      armCm: null,
      thighCm: null,
      note: null,
    })
  })

  it('selects the latest usable bodyweight only through the evaluation boundary', () => {
    const metrics = [
      buildBodyMetricRecord({ loggedAt: 11, bodyweightKg: 99 }, 'future'),
      buildBodyMetricRecord({ loggedAt: 10, bodyweightKg: 83 }, 'boundary'),
      buildBodyMetricRecord({ loggedAt: 9, bodyweightKg: null }, 'blank'),
    ]

    expect(latestBodyweightMetricAt(metrics, 10)).toEqual(metrics[1])
  })

  it('preserves zero and decimal metrics while dropping negative and malformed values', () => {
    expect(normalizeBodyMetricPatch({
      bodyweightKg: 0,
      bodyFatPct: 12.5,
      chestCm: -1,
      waistCm: Number.POSITIVE_INFINITY,
      hipsCm: '82 cm' as never,
    })).toEqual({
      bodyweightKg: 0,
      bodyFatPct: 12.5,
      chestCm: null,
      waistCm: null,
      hipsCm: null,
    })
  })

  it('includes an exact local-today boundary and leaves future metrics in local source storage', async () => {
    const asOf = 10_000
    const past = buildBodyMetricRecord({ loggedAt: 9_000, bodyweightKg: 80 }, 'past')
    const boundary = buildBodyMetricRecord({ loggedAt: asOf, bodyweightKg: 81 }, 'boundary')
    const future = buildBodyMetricRecord({ loggedAt: asOf + 1, bodyweightKg: 99 }, 'future')
    await atomicDb.bodyMetrics.bulkPut([past, boundary, future])

    expect((await listBodyMetrics(asOf)).map((metric) => metric.id)).toEqual(['boundary', 'past'])
    expect(await atomicDb.bodyMetrics.get('future')).toEqual(future)
  })

  it('returns an empty current metric history without treating future rows as current', async () => {
    await atomicDb.bodyMetrics.put(buildBodyMetricRecord({ loggedAt: 11, bodyweightKg: 80 }, 'future-only'))

    await expect(listBodyMetrics(10)).resolves.toEqual([])
  })
})

describe('progress photo records', () => {
  beforeEach(() => {
    atomicDb.reset()
  })

  it('sanitizes photo metadata and builds a deterministic local record', () => {
    const photo = buildProgressPhotoRecord(
      {
        takenAt: 2000,
        pose: 'side',
        imageDataUrl: `  ${TINY_PNG_DATA_URL}  `,
        note: '  week 4  ',
      },
      'pp_test',
      3000,
    )

    expect(photo).toEqual({
      id: 'pp_test',
      takenAt: 2000,
      pose: 'side',
      imageDataUrl: TINY_PNG_DATA_URL,
      note: 'week 4',
      createdAt: 3000,
    })
  })

  it('rejects non-image data URLs', () => {
    expect(() =>
      buildProgressPhotoRecord({
        imageDataUrl: 'data:text/html;base64,PHNjcmlwdD4=',
      }),
    ).toThrow(/png, jpeg, webp, or gif/i)
  })

  it.each([
    'data:image/png;base64,',
    'data:image/png;base64,AA=A',
    'data:image/png;base64,A===',
    `data:image/png;base64,${'='.repeat(256)}`,
  ])('rejects an empty or malformed base64 payload without mutating a record (%s)', (imageDataUrl) => {
    expect(() => buildProgressPhotoRecord({ imageDataUrl })).toThrow(/png, jpeg, webp, or gif/i)
  })

  it('accepts the exact 6 MB boundary and rejects the first byte over it', () => {
    const atLimit = imageDataUrlForBytes(MAX_PROGRESS_PHOTO_FILE_BYTES)
    expect(buildProgressPhotoRecord({ imageDataUrl: atLimit }).imageDataUrl).toBe(atLimit)

    expect(() =>
      buildProgressPhotoRecord({ imageDataUrl: imageDataUrlForBytes(MAX_PROGRESS_PHOTO_FILE_BYTES + 1) }),
    ).toThrow(/too large/i)
  })

  it('rejects invalid photo data before the database write can mutate local storage', async () => {
    await expect(createProgressPhoto({ imageDataUrl: 'data:image/svg+xml;base64,AAAA' })).rejects.toThrow(
      /png, jpeg, webp, or gif/i,
    )
    expect(await atomicDb.progressPhotos.toArray()).toEqual([])

    await expect(
      createProgressPhoto({ imageDataUrl: imageDataUrlForBytes(MAX_PROGRESS_PHOTO_FILE_BYTES + 1) }),
    ).rejects.toThrow(/too large/i)
    expect(await atomicDb.progressPhotos.toArray()).toEqual([])
  })

  it('rejects a fresh photo id collision without replacing the existing gallery row', async () => {
    const existing = buildProgressPhotoRecord({ imageDataUrl: TINY_PNG_DATA_URL }, 'pp-photo-collision', 1_000)
    await atomicDb.progressPhotos.put(existing)
    idControl.make = (prefix) => prefix === 'pp' ? existing.id : `${prefix}_fresh`

    await expect(createProgressPhoto({ imageDataUrl: TINY_PNG_DATA_URL })).rejects.toThrow(/already exists/i)
    expect(await atomicDb.progressPhotos.toArray()).toEqual([existing])
  })

  it('keeps future photo dates out of the current gallery boundary', () => {
    const photos = [
      buildProgressPhotoRecord({ takenAt: 11, imageDataUrl: TINY_PNG_DATA_URL }, 'future', 11),
      buildProgressPhotoRecord({ takenAt: 10, imageDataUrl: TINY_PNG_DATA_URL }, 'boundary', 10),
    ]

    expect(filterProgressPhotosAt(photos, 10)).toEqual([photos[1]])
  })

  it('includes the exact photo boundary, excludes future photos, and keeps an empty gallery empty', async () => {
    const boundary = buildProgressPhotoRecord({ takenAt: 10, imageDataUrl: TINY_PNG_DATA_URL }, 'boundary', 10)
    const future = buildProgressPhotoRecord({ takenAt: 11, imageDataUrl: TINY_PNG_DATA_URL }, 'future', 11)
    await atomicDb.progressPhotos.bulkPut([boundary, future])

    expect((await listProgressPhotos(10)).map((photo) => photo.id)).toEqual(['boundary'])
    expect(await atomicDb.progressPhotos.get('future')).toEqual(future)
    expect(await listProgressPhotos(9)).toEqual([])
  })
})

describe('gym profile records', () => {
  it('sanitizes profile fields, drops equipment in bodyweight-only mode, and mints child ids', () => {
    const { profile, equipment } = buildGymProfileRecords(
      {
        name: '  Home Gym  ',
        bodyweightOnly: true,
        equipment: ['dumbbell', 'barbell'],
        loadingIncrementKg: 0.1,
        availableWeightsKg: [20, 20, -5, 1001, 30.1234],
        dumbbellWeightsKg: [10, 10, 1001, -5, 12.1234],
        kettlebellWeightsKg: [16, 24, 16],
        cableWeightsKg: [5, 2.5, 5],
        machineWeightsKg: [30, 40, 30],
        bandResistanceKg: [5, 5, -1, 1001, 7.1234],
        machineStationProfiles: [{
          id: 'station-leg-press',
          name: ' Leg press ',
          exerciseIds: ['machine-leg-press'],
          availableWeightsKg: [10, 20, 10],
          loadingIncrementKg: 1.25,
        }],
        barWeightKg: 0.5,
        availablePlatesKg: [20, 20, -5, 101, 10.1234],
      },
      { now: 3000, makeId: idGen() },
    )

    expect(profile).toEqual({
      id: 'gp_1',
      name: 'Home Gym',
      bodyweightOnly: true,
      loadingIncrementKg: 0.25,
      availableWeightsKg: [20, 30.123],
      dumbbellWeightsKg: [10, 12.123],
      kettlebellWeightsKg: [16, 24],
      cableWeightsKg: [2.5, 5],
      machineWeightsKg: [30, 40],
      bandResistanceKg: [5, 7.123],
      machineStationProfiles: [{
        id: 'station-leg-press',
        name: 'Leg press',
        exerciseIds: ['machine-leg-press'],
        availableWeightsKg: [10, 20],
        loadingIncrementKg: 1.25,
      }],
      barWeightKg: 1,
      availablePlatesKg: [20, 10.123],
      createdAt: 3000,
      updatedAt: 3000,
    })
    expect(equipment).toEqual([])
  })

  it('stores sorted unique equipment rows for equipped profiles', () => {
    const { profile, equipment } = buildGymProfileRecords(
      {
        name: '',
        bodyweightOnly: false,
        equipment: ['machine', 'dumbbell', 'machine', ' '],
        loadingIncrementKg: 2.5,
        availableWeightsKg: [],
        dumbbellWeightsKg: [],
        kettlebellWeightsKg: [],
        cableWeightsKg: [],
        machineWeightsKg: [],
        bandResistanceKg: [],
        barWeightKg: 15,
        availablePlatesKg: [5, 25, 10, 10],
      },
      { now: 1, makeId: idGen() },
    )

    expect(profile.name).toBe('Gym Profile')
    expect(profile.barWeightKg).toBe(15)
    expect(profile.availablePlatesKg).toEqual([25, 10, 5])
    expect(equipment.map((row) => row.id)).toEqual(['ge_2', 'ge_3'])
    expect(equipment.map((row) => row.gymProfileId)).toEqual(['gp_1', 'gp_1'])
    expect(equipment.map((row) => row.equipment)).toEqual(['dumbbell', 'machine'])
  })
})

describe('buildProgramRecord', () => {
  it('sanitizes a program source row without creating logs', () => {
    const program = buildProgramRecord(
      {
        name: '  Upper Lower  ',
        notes: '  start light  ',
        status: 'active',
        source: 'generated',
        cycleCount: 99,
        currentCycleIndex: 50,
        currentTemplateIndex: -3,
        workoutsPerWeek: 20,
        scheduleDays: [3, 1, 1, 99],
        sessionDurationMin: 5,
        trainingSplit: 'upper_lower',
        goal: 'strength',
        gymProfileId: '  gp_1  ',
        deloadMode: 'last_cycle',
      },
      { now: 4000, makeId: idGen() },
    )

    expect(program).toEqual({
      id: 'prog_1',
      name: 'Upper Lower',
      notes: 'start light',
      status: 'active',
      source: 'generated',
      revision: 0,
      cycleCount: 52,
      currentCycleIndex: 50,
      currentTemplateIndex: 0,
      workoutsPerWeek: 14,
      scheduleDays: [1, 3],
      sessionDurationMin: 10,
      trainingSplit: 'upper_lower',
      goal: 'strength',
      focusMuscleTargets: [],
      deprioritizedMuscleGroupIds: [],
      focusExerciseIds: [],
      gymProfileId: 'gp_1',
      deloadMode: 'last_cycle',
      createdAt: 4000,
      updatedAt: 4000,
    })
  })

  it('normalizes a program emphasis snapshot independently from the global plan', () => {
    const program = buildProgramRecord(
      {
        name: 'Focused block',
        cycleCount: 3,
        workoutsPerWeek: 3,
        scheduleDays: [1, 3, 5],
        sessionDurationMin: 45,
        trainingSplit: 'full_body',
        goal: 'build_muscle',
        focusMuscleTargets: [
          { muscleGroupId: 9, points: 3 },
          { muscleGroupId: 1, points: 4 },
        ],
        deprioritizedMuscleGroupIds: [1, 4, 5, 6, 7, 8],
        focusExerciseIds: ['  bench  ', 'bench', '', 'squat', 'deadlift', 'press'],
      },
      { now: 4000, makeId: idGen() },
    )

    expect(program.focusMuscleTargets).toEqual([
      { muscleGroupId: 1, points: 2 },
      { muscleGroupId: 9, points: 3 },
    ])
    expect(program.deprioritizedMuscleGroupIds).toEqual([4, 5, 6, 7, 8])
    expect(program.focusExerciseIds).toEqual(['bench', 'squat', 'deadlift'])
  })
})

describe('normalizeProgramFocusExerciseIds', () => {
  it('trims, deduplicates, preserves order, and caps program focus lifts', () => {
    expect(normalizeProgramFocusExerciseIds([' bench ', 'bench', '', 'squat', 'deadlift', 'press'])).toEqual([
      'bench',
      'squat',
      'deadlift',
    ])
    expect(normalizeProgramFocusExerciseIds(null)).toEqual([])
  })
})

describe('buildProgramGenerationPlan', () => {
  it('applies wizard overrides to a copied plan and preserves the saved plan', () => {
    const source = {
      ...DEFAULT_PLAN,
      focusMuscleTargets: [{ muscleGroupId: 1, points: 1 }],
      deprioritizedMuscleGroupIds: [4],
      activeGymProfileId: 'old-gym',
    }
    const generated = buildProgramGenerationPlan(source, {
      workoutsPerWeek: 20,
      scheduleDays: [5, 1, 5, 99],
      sessionDurationMin: 5,
      trainingSplit: 'push_pull_legs',
      goal: 'strength',
      gymProfileId: null,
      focusMuscleTargets: [{ muscleGroupId: 9, points: 3 }],
      deprioritizedMuscleGroupIds: [1, 2, 2, 99],
      focusExerciseIds: ['  bench  ', 'bench', 'squat'],
    })

    expect(generated).toMatchObject({
      workoutsPerWeek: 14,
      scheduleDays: [1, 5],
      sessionDurationMin: 10,
      trainingSplit: 'push_pull_legs',
      goal: 'strength',
      activeGymProfileId: null,
      focusMuscleTargets: [{ muscleGroupId: 9, points: 3 }],
      deprioritizedMuscleGroupIds: [1, 2],
      focusExercisesEnabled: true,
      focusExerciseIds: ['bench', 'squat'],
    })
    expect(source).toMatchObject({
      workoutsPerWeek: DEFAULT_PLAN.workoutsPerWeek,
      scheduleDays: DEFAULT_PLAN.scheduleDays,
      sessionDurationMin: DEFAULT_PLAN.sessionDurationMin,
      trainingSplit: DEFAULT_PLAN.trainingSplit,
      goal: DEFAULT_PLAN.goal,
      activeGymProfileId: 'old-gym',
      focusMuscleTargets: [{ muscleGroupId: 1, points: 1 }],
      deprioritizedMuscleGroupIds: [4],
    })
  })
})

describe('applyProgramSettingsPatch', () => {
  it('normalizes editable cadence and goal fields without restarting the program', () => {
    const source = buildProgramRecord(
      {
        name: 'Completed block',
        status: 'completed',
        cycleCount: 4,
        currentCycleIndex: 3,
        workoutsPerWeek: 4,
        scheduleDays: [1, 3, 5, 6],
        sessionDurationMin: 45,
        trainingSplit: 'upper_lower',
        goal: 'strength',
      },
      { now: 4000, makeId: idGen() },
    )
    const original = { ...source, scheduleDays: [...source.scheduleDays] }

    const updated = applyProgramSettingsPatch(source, {
      cycleCount: 0,
      workoutsPerWeek: 20,
      scheduleDays: [6, 6, 99],
      sessionDurationMin: 181,
      trainingSplit: 'push_pull_legs',
      goal: 'endurance',
    })

    expect(updated).toEqual({
      ...source,
      cycleCount: 1,
      currentCycleIndex: 0,
      workoutsPerWeek: 14,
      scheduleDays: [6],
      sessionDurationMin: 180,
      trainingSplit: 'push_pull_legs',
      goal: 'endurance',
    })
    expect(source).toEqual(original)
    expect(updated.status).toBe('completed')
  })

  it('retains a valid source schedule when the patch cannot provide one', () => {
    const source = buildProgramRecord(
      {
        name: 'Program',
        cycleCount: 2,
        workoutsPerWeek: 3,
        scheduleDays: [2, 4],
        sessionDurationMin: 30,
        trainingSplit: 'full_body',
        goal: 'build_muscle',
      },
      { now: 4000, makeId: idGen() },
    )

    expect(applyProgramSettingsPatch(source, { scheduleDays: null }).scheduleDays).toEqual([2, 4])
    expect(() => applyProgramSettingsPatch(source, { trainingSplit: 'invalid' as never })).toThrow(
      /invalid program training split/i,
    )
    expect(() => applyProgramSettingsPatch(source, { goal: 'invalid' as never })).toThrow(
      /invalid program goal/i,
    )
  })

  it('normalizes editable program emphasis without mutating the stored source arrays', () => {
    const source = buildProgramRecord(
      {
        name: 'Emphasis block',
        cycleCount: 4,
        workoutsPerWeek: 3,
        scheduleDays: [1, 3, 5],
        sessionDurationMin: 45,
        trainingSplit: 'full_body',
        goal: 'build_muscle',
        focusMuscleTargets: [{ muscleGroupId: 1, points: 2 }],
        deprioritizedMuscleGroupIds: [4],
        focusExerciseIds: ['bench', 'squat'],
      },
      { now: 4000, makeId: idGen() },
    )
    const original = {
      ...source,
      focusMuscleTargets: source.focusMuscleTargets?.map((item) => ({ ...item })),
      deprioritizedMuscleGroupIds: [...(source.deprioritizedMuscleGroupIds ?? [])],
    }

    const updated = applyProgramSettingsPatch(source, {
      focusMuscleTargets: [
        { muscleGroupId: 9, points: 2 },
        { muscleGroupId: 1, points: 4 },
      ],
      deprioritizedMuscleGroupIds: [1, 2, 3, 4, 5, 6],
      focusExerciseIds: ['  deadlift  ', 'deadlift', 'squat', 'bench', 'press'],
    })

    expect(updated.focusMuscleTargets).toEqual([
      { muscleGroupId: 1, points: 3 },
      { muscleGroupId: 9, points: 2 },
    ])
    expect(updated.deprioritizedMuscleGroupIds).toEqual([2, 3, 4, 5, 6])
    expect(updated.focusExerciseIds).toEqual(['deadlift', 'squat', 'bench'])
    expect(source).toEqual(original)

    const cleared = applyProgramSettingsPatch(updated, {
      focusMuscleTargets: null,
      deprioritizedMuscleGroupIds: [],
      focusExerciseIds: null,
    })
    expect(cleared.focusMuscleTargets).toEqual([])
    expect(cleared.deprioritizedMuscleGroupIds).toEqual([])
    expect(cleared.focusExerciseIds).toEqual([])
  })
})

describe('program cycle prescription overlays', () => {
  it('materializes an effective overlay without changing the source slot', () => {
    const source = te({
      id: 'te_cycle',
      targetSets: 3,
      targetReps: 10,
      targetWeightKg: 60,
      minReps: 8,
      maxReps: 12,
      progressionMode: 'reps_first',
      tempoNotes: 'controlled',
      restSeconds: 90,
    })
    const override = buildProgramCycleOverrideRecord(
      'prog_1',
      2,
      source.id,
      { ...source, targetSets: 4, targetReps: 8, targetWeightKg: 65, restSeconds: 120 },
      { now: 9000, makeId: idGen() },
    )

    expect(override).toMatchObject({
      id: 'pco_1',
      programId: 'prog_1',
      cycleIndex: 2,
      templateExerciseId: source.id,
      targetSets: 4,
      targetReps: 8,
      targetWeightKg: 65,
      restSeconds: 120,
      createdAt: 9000,
      updatedAt: 9000,
    })
    const merged = applyProgramCycleOverride(source, override)
    expect(merged).toMatchObject({
      id: source.id,
      templateId: source.templateId,
      exerciseId: source.exerciseId,
      orderIndex: source.orderIndex,
      targetSets: 4,
      targetReps: 8,
      targetWeightKg: 65,
      restSeconds: 120,
    })
    expect(source.targetSets).toBe(3)
    expect(source.targetWeightKg).toBe(60)
  })

  it('materializes a cycle-only exercise replacement without changing slot metadata', () => {
    const source = te({
      id: 'te_cycle_replacement',
      exerciseId: 'bench',
      targetSets: 4,
      targetReps: 8,
      targetWeightKg: 80,
      isFocus: true,
      supersetGroup: 3,
      orderIndex: 2,
    })
    const replacement = {
      ...source,
      exerciseId: 'squat',
      setType: null,
      minReps: null,
      maxReps: null,
      targetWeightKg: null,
      targetDurationS: null,
      roundDurationsS: null,
      roundRestSeconds: null,
      warmupSets: null,
      tempoNotes: null,
    }
    const override = buildProgramCycleOverrideRecord(
      'prog_1',
      0,
      source.id,
      replacement,
      { now: 9000, makeId: idGen(), baseExerciseId: source.exerciseId },
    )

    expect(override.exerciseId).toBe('squat')
    expect(applyProgramCycleOverride(source, override)).toEqual({
      ...source,
      exerciseId: 'squat',
      setType: null,
      minReps: null,
      maxReps: null,
      targetWeightKg: null,
      targetDurationS: null,
      roundDurationsS: null,
      roundRestSeconds: null,
      warmupSets: null,
      tempoNotes: null,
    })
    expect(source.exerciseId).toBe('bench')
    expect(source.orderIndex).toBe(2)
    expect(source.supersetGroup).toBe(3)
  })

  it('merges only matching overlay slots and preserves base order', () => {
    const first = te({ id: 'te_first', orderIndex: 0 })
    const second = te({ id: 'te_second', orderIndex: 1, targetSets: 5 })
    const override: ProgramCycleOverride = {
      ...buildProgramCycleOverrideRecord('prog_1', 0, first.id, { ...first, targetSets: 6 }),
      id: 'pco_first',
    }

    expect(applyProgramCycleOverrides([first, second], [override])).toEqual([
      expect.objectContaining({ id: first.id, targetSets: 6 }),
      second,
    ])
  })

  it('rejects duplicate overlays for one slot instead of depending on array order', () => {
    const source = te({ id: 'te_duplicate_overlay' })
    const first = {
      ...buildProgramCycleOverrideRecord('prog_1', 0, source.id, { ...source, targetSets: 4 }),
      id: 'pco_duplicate_first',
    }
    const second = { ...first, id: 'pco_duplicate_second', targetSets: 5 }

    expect(() => applyProgramCycleOverrides([source], [first, second])).toThrow(
      /duplicate program cycle override/i,
    )
  })

  it('carries cycle-specific warm-up plans and inherits source plans for legacy overlays', () => {
    const source = te({
      warmupSets: [{ reps: 5, weightKg: 40 }],
    })
    const cyclePlan = { ...source, warmupSets: [{ reps: 3, weightKg: 60 }] }
    const override = buildProgramCycleOverrideRecord('prog_1', 0, source.id, cyclePlan)

    expect(override.warmupSets).toEqual([{ reps: 3, weightKg: 60 }])
    expect(applyProgramCycleOverride(source, override).warmupSets).toEqual([
      { reps: 3, weightKg: 60 },
    ])

    const legacyOverride: ProgramCycleOverride = { ...override }
    delete legacyOverride.warmupSets
    expect(applyProgramCycleOverride(source, legacyOverride).warmupSets).toEqual([
      { reps: 5, weightKg: 40 },
    ])

    const legacyTimedOverride: ProgramCycleOverride = {
      ...legacyOverride,
      targetDurationS: 30,
    }
    expect(applyProgramCycleOverride(source, legacyTimedOverride).warmupSets).toBeNull()
  })
})

describe('assertProgramCanBeActivated', () => {
  it('allows library or active programs', () => {
    expect(() => assertProgramCanBeActivated({ status: 'library' })).not.toThrow()
    expect(() => assertProgramCanBeActivated({ status: 'active' })).not.toThrow()
  })

  it('blocks archived and completed programs', () => {
    expect(() => assertProgramCanBeActivated({ status: 'archived' })).toThrow(/restore/i)
    expect(() => assertProgramCanBeActivated({ status: 'completed' })).toThrow(/duplicate/i)
  })
})

describe('advanceProgramPointer', () => {
  const activeProgram = () =>
    buildProgramRecord(
      {
        name: 'Program',
        status: 'active',
        cycleCount: 2,
        workoutsPerWeek: 3,
        scheduleDays: [1, 3, 5],
        sessionDurationMin: 45,
        trainingSplit: 'upper_lower',
        goal: 'build_muscle',
      },
      { now: 4000, makeId: idGen() },
    )

  it('advances to the next program day inside the same cycle', () => {
    expect(advanceProgramPointer(activeProgram(), 3)).toEqual({
      currentCycleIndex: 0,
      currentTemplateIndex: 1,
      status: 'active',
    })
  })

  it('wraps to the next cycle after the last day', () => {
    const program = activeProgram()
    program.currentTemplateIndex = 2

    expect(advanceProgramPointer(program, 3)).toEqual({
      currentCycleIndex: 1,
      currentTemplateIndex: 0,
      status: 'active',
    })
  })

  it('marks the program completed after the final day of the final cycle', () => {
    const program = activeProgram()
    program.currentCycleIndex = 1
    program.currentTemplateIndex = 2

    expect(advanceProgramPointer(program, 3)).toEqual({
      currentCycleIndex: 1,
      currentTemplateIndex: 2,
      status: 'completed',
    })
  })

  it('rejects programs with no days', () => {
    expect(() => advanceProgramPointer(activeProgram(), 0)).toThrow(/no workout days/i)
  })
})

describe('buildTemplateFromWorkout', () => {
  it('copies prescription fields, reindexes order, mints fresh ids, links to template', () => {
    const wes = [
      we({
        id: 'a',
        orderIndex: 2,
        isFocus: true,
        supersetGroup: 1,
        targetSets: 4,
        targetReps: 8,
        targetWeightKg: 80,
        minReps: 6,
        maxReps: 10,
        progressionMode: 'weight_first',
        tempoNotes: '3-1-1',
        targetRir: 2,
        targetDurationS: 30,
        warmupSets: [{ reps: 5, weightKg: 40 }],
        restSeconds: 120,
      }),
      we({
        id: 'b',
        orderIndex: 5,
        exerciseId: EXERCISES[1].id,
        setType: 'amrap',
        minReps: 8,
        maxReps: 12,
        progressionMode: 'reps_first',
        tempoNotes: 'controlled eccentric',
      }),
    ]
    const { template, templateExercises } = buildTemplateFromWorkout(
      { name: '  Push Day  ', source: 'from_workout', sourceWorkoutId: 'w_origin', wes },
      { now: 1000, makeId: idGen() },
    )
    expect(template.id).toBe('wt_1')
    expect(template.name).toBe('Push Day') // trimmed
    expect(template.source).toBe('from_workout')
    expect(template.sourceWorkoutId).toBe('w_origin')
    expect(template.programId).toBeNull()
    expect(template.programOrderIndex).toBeNull()
    expect(template.createdAt).toBe(1000)
    expect(template.updatedAt).toBe(1000)

    expect(templateExercises).toHaveLength(2)
    expect(templateExercises.map((t) => t.orderIndex)).toEqual([0, 1]) // contiguous, source-sorted
    expect(templateExercises[0].templateId).toBe('wt_1')
    expect(templateExercises[0].isFocus).toBe(true)
    expect(templateExercises[0].supersetGroup).toBe(1)
    expect(templateExercises[0].targetReps).toBeNull()
    expect(templateExercises[0].targetWeightKg).toBeNull()
    expect(templateExercises[0].minReps).toBeNull()
    expect(templateExercises[0].maxReps).toBeNull()
    expect(templateExercises[0].progressionMode).toBeNull()
    expect(templateExercises[0].tempoNotes).toBeNull()
    expect(templateExercises[0].targetRir).toBeNull()
    expect(templateExercises[0].targetDurationS).toBe(30)
    expect(templateExercises[0].warmupSets).toBeNull()
    expect(templateExercises[0].restSeconds).toBe(120)
    expect(templateExercises[0].id).toBe('te_2') // fresh ids, minted after the template id
    expect(templateExercises[1].id).toBe('te_3')
    expect(templateExercises[1].minReps).toBe(8)
    expect(templateExercises[1].maxReps).toBe(12)
    expect(templateExercises[1].progressionMode).toBe('reps_first')
    expect(templateExercises[1].tempoNotes).toBe('controlled eccentric')
    expect(templateExercises[1].setType).toBe('amrap')
  })

  it('is total on an empty workout (no slots; the DB op rejects the save)', () => {
    const { template, templateExercises } = buildTemplateFromWorkout(
      { name: 'Empty', source: 'from_workout', sourceWorkoutId: 'w', wes: [] },
      { now: 1, makeId: idGen() },
    )
    expect(templateExercises).toHaveLength(0)
    expect(template.name).toBe('Empty')
  })

  it('falls back to a default name when blank', () => {
    const { template } = buildTemplateFromWorkout(
      { name: '   ', source: 'manual', sourceWorkoutId: null, wes: [we()] },
      { now: 1, makeId: idGen() },
    )
    expect(template.name).toBe('Template')
    expect(template.sourceWorkoutId).toBeNull()
  })

  it('treats a non-positive source duration as absent without erasing rep and load advice', () => {
    const { templateExercises } = buildTemplateFromWorkout(
      {
        name: 'Legacy rep workout',
        source: 'from_workout',
        sourceWorkoutId: 'w-legacy-duration',
        wes: [we({ targetDurationS: 0, targetReps: 8, targetWeightKg: 70, targetRir: 2 })],
      },
      { now: 1, makeId: idGen() },
    )

    expect(templateExercises[0]).toMatchObject({
      targetDurationS: null,
      targetReps: 8,
      targetWeightKg: 70,
      targetRir: 2,
    })
  })
})

describe('buildWorkoutRecordsFromTemplate', () => {
  it('creates an in-progress template workout with copied prescription and zero sets', () => {
    const template = tpl({ name: 'Leg Day' })
    const tes = [
      te({
        id: 't1',
        orderIndex: 1,
        targetWeightKg: 100,
        targetDurationS: 30,
        minReps: 4,
        maxReps: 8,
        progressionMode: 'weight_first',
        targetRir: 3,
        tempoNotes: 'pause at chest',
        roundDurationsS: [30, 45],
        roundRestSeconds: [60, 90],
        warmupSets: [{ reps: 5, weightKg: 50 }],
        isFocus: true,
      }),
      te({
        id: 't0',
        orderIndex: 0,
        exerciseId: EXERCISES[2].id,
        setType: 'backoff',
        targetRir: 4,
        minReps: 6,
        maxReps: 10,
        tempoNotes: 'controlled eccentric',
      }),
    ]
    const result = buildWorkoutRecordsFromTemplate(template, tes, { now: 5000, makeId: idGen() })

    expect(result.workout.id).toBe('w_1')
    expect(result.workout.status).toBe('in_progress')
    expect(result.workout.source).toBe('template')
    expect(result.workout.startedAt).toBe(5000)
    expect(result.workout.completedAt).toBeNull()
    expect(result.workout.name).toBe('Leg Day')
    expect(result.workout.programId).toBeNull()
    expect(result.workout.programTemplateId).toBeNull()
    expect(result.workout.programCycleIndex).toBeNull()

    // re-sorted by template orderIndex, then contiguous
    expect(result.workoutExercises.map((w) => w.exerciseId)).toEqual([
      EXERCISES[2].id,
      EXERCISES[0].id,
    ])
    expect(result.workoutExercises.map((w) => w.orderIndex)).toEqual([0, 1])
    expect(result.workoutExercises[0].targetRir).toBe(4)
    expect(result.workoutExercises[0].minReps).toBe(6)
    expect(result.workoutExercises[0].maxReps).toBe(10)
    expect(result.workoutExercises[0].progressionMode).toBeNull()
    expect(result.workoutExercises[0].tempoNotes).toBe('controlled eccentric')
    expect(result.workoutExercises[0].setType).toBe('backoff')
    expect(result.workoutExercises[1].targetDurationS).toBe(30)
    expect(result.workoutExercises[1].targetReps).toBeNull()
    expect(result.workoutExercises[1].targetWeightKg).toBeNull()
    expect(result.workoutExercises[1].targetRir).toBeNull()
    expect(result.workoutExercises[1].minReps).toBeNull()
    expect(result.workoutExercises[1].maxReps).toBeNull()
    expect(result.workoutExercises[1].progressionMode).toBeNull()
    expect(result.workoutExercises[1].tempoNotes).toBeNull()
    expect(result.workoutExercises[1].roundDurationsS).toEqual([30, 45])
    expect(result.workoutExercises[1].roundRestSeconds).toEqual([60, 90])
    expect(result.workoutExercises[1].warmupSets).toBeNull()
    expect(result.workoutExercises.every((w) => w.workoutId === 'w_1')).toBe(true)
    expect(result.workoutExercises.every((w) => w.progressionAction == null)).toBe(true)
    expect(result.workoutExercises.every((w) => w.progressionReasons.length === 0)).toBe(true)
    // A template is a plan, not a log: only workout + slots are produced, never ExerciseSet rows.
    expect(Object.keys(result)).toEqual(['workout', 'workoutExercises'])
  })

  it('rejects an empty template before creating an invalid workout shell', () => {
    expect(() => buildWorkoutRecordsFromTemplate(tpl(), [], { now: 5000, makeId: idGen() })).toThrow(
      /at least one exercise/i,
    )
  })

  it('preserves an unknown/deleted exerciseId verbatim (id is the source of truth)', () => {
    const result = buildWorkoutRecordsFromTemplate(
      tpl(),
      [te({ id: 't', exerciseId: 'Zzz_Deleted_Exercise_9000', orderIndex: 0 })],
      { now: 1, makeId: idGen() },
    )
    expect(result.workoutExercises).toHaveLength(1)
    expect(result.workoutExercises[0].exerciseId).toBe('Zzz_Deleted_Exercise_9000')
  })

  it('stamps program provenance when instantiating a program day', () => {
    const result = buildWorkoutRecordsFromTemplate(
      tpl({ id: 'wt_day', name: 'Upper', programId: 'prog_1', programOrderIndex: 0 }),
      [te({ id: 'te_day', templateId: 'wt_day', orderIndex: 0 })],
      {
        now: 6000,
        makeId: idGen(),
        source: 'program',
        programId: 'prog_1',
        programTemplateId: 'wt_day',
        programCycleIndex: 2,
      },
    )

    expect(result.workout).toMatchObject({
      source: 'program',
      programId: 'prog_1',
      programTemplateId: 'wt_day',
      programCycleIndex: 2,
    })
    expect(result.workoutExercises).toHaveLength(1)
  })

  it('never instantiates an explicit rest slot as a workout', () => {
    expect(() => buildWorkoutRecordsFromTemplate(tpl({ isRestDay: true }), [])).toThrow(
      /rest days do not create workouts/i,
    )
  })

  it('copies a current progression recommendation into the workout slot without changing the template', () => {
    const source = te({ id: 'te_progression', targetSets: 3, targetReps: 10, targetWeightKg: 60 })
    const recommendation = {
      targetSets: 3,
      targetReps: 11,
      targetWeightKg: 62.5,
      action: 'add_reps' as const,
      reasons: ['All working sets met the current target, so reps increase inside the range.'],
    }

    const result = buildWorkoutRecordsFromTemplate(tpl(), [source], {
      now: 6000,
      makeId: idGen(),
      progressionByTemplateExerciseId: new Map([[source.id, recommendation]]),
    })

    expect(result.workoutExercises[0]).toMatchObject({
      targetSets: 3,
      targetReps: 11,
      targetWeightKg: 62.5,
      progressionAction: 'add_reps',
      progressionReasons: recommendation.reasons,
    })
    expect(source).toMatchObject({ targetSets: 3, targetReps: 10, targetWeightKg: 60 })
  })
})

describe('buildOnDemandWorkoutRecords', () => {
  it('creates an ordinary template-sourced session with ordered prescriptions and no sets', () => {
    const definition = listOnDemandWorkouts()[0]
    const result = buildOnDemandWorkoutRecords(definition, { now: 7000, makeId: idGen() })

    expect(result.workout).toMatchObject({
      id: 'w_1',
      name: definition.name,
      source: 'template',
      status: 'in_progress',
      startedAt: 7000,
      programId: null,
      programTemplateId: null,
      programCycleIndex: null,
    })
    expect(result.workoutExercises).toHaveLength(definition.exercises.length)
    expect(result.workoutExercises.map((exercise) => exercise.orderIndex)).toEqual(
      definition.exercises.map((_, index) => index),
    )
    expect(result.workoutExercises.map((exercise) => exercise.exerciseId)).toEqual(
      definition.exercises.map((exercise) => exercise.exerciseId),
    )
    expect(result.workoutExercises[0].isFocus).toBe(true)
    expect(result.workoutExercises[0].targetSets).toBe(definition.exercises[0].targetSets)
    expect(result.workoutExercises[0].targetReps).toBe(definition.exercises[0].targetReps)
    expect(result.workoutExercises[0].targetDurationS).toBeNull()
    expect(result.workoutExercises[0].restSeconds).toBe(definition.exercises[0].restSeconds)
    expect(Object.keys(result)).toEqual(['workout', 'workoutExercises'])
  })

  it('carries a timed activity preset into the existing activity logger contract', () => {
    const definition = listOnDemandWorkouts().find((workout) => workout.slug === 'steady-cardio-starter')
    if (!definition) throw new Error('Expected the authored cardio preset.')

    const result = buildOnDemandWorkoutRecords(definition, { now: 7500, makeId: idGen() })

    expect(result.workoutExercises[0]).toMatchObject({
      targetSets: 1,
      targetReps: null,
      targetWeightKg: null,
      targetDurationS: 300,
      restSeconds: 30,
    })
    expect(result.workoutExercises.every((exercise) => exercise.targetDurationS === 300)).toBe(true)
  })
})

describe('buildStarterProgramRecords', () => {
  it('materializes editable program days with fresh links and no workout or log rows', () => {
    const definition = listStarterPrograms()[0]
    const result = buildStarterProgramRecords(
      definition,
      {
        gymProfileId: 'gp_home',
        deloadMode: 'last_cycle',
        focusExerciseIds: ['bench', 'squat', 'deadlift', 'press'],
      },
      { now: 8000, makeId: idGen() },
    )

    expect(result.program).toMatchObject({
      id: 'prog_1',
      name: definition.name,
      status: 'library',
      source: 'manual',
      workoutsPerWeek: definition.workoutsPerWeek,
      scheduleDays: definition.scheduleDays,
      gymProfileId: 'gp_home',
      deloadMode: 'last_cycle',
      focusExerciseIds: ['bench', 'squat', 'deadlift'],
      createdAt: 8000,
      updatedAt: 8000,
    })
    expect(result.workoutTemplates).toHaveLength(definition.days.length)
    expect(result.workoutTemplates.map((template) => template.programOrderIndex)).toEqual(
      definition.days.map((_, index) => index),
    )
    expect(result.workoutTemplates.every((template) => template.programId === 'prog_1')).toBe(true)
    expect(result.templateExercises).toHaveLength(
      definition.days.reduce((count, day) => count + day.exercises.length, 0),
    )
    expect(result.templateExercises.every((exercise) => exercise.targetWeightKg === null)).toBe(true)
    expect(Object.keys(result)).toEqual(['program', 'workoutTemplates', 'templateExercises'])
  })
})

describe('adaptTemplateExercisesWithProgression', () => {
  // These fixtures sit at the TOP of the plan-goal rep band on purpose — that is what selects the
  // increase_weight branch. The build_muscle band widened from 8-12 to 8-15 (see
  // Workout-Generator-Spec.md), so 12 is now mid-band and would advance by reps instead. The reps
  // are moved to 15 rather than the assertions being flipped, so the tests keep pinning weight
  // advancement, which is what they were written to cover.
  it('uses the latest working performance to advance reps or weight without mutating the template shape', () => {
    const source = te({ targetSets: 3, targetReps: 15, targetWeightKg: 100 })
    const performance: ProgressionSetPerformance[] = [
      { reps: 15, weightKg: 100, isWarmup: true },
      { reps: 15, weightKg: 100, rir: 1, hitFailure: false },
      { reps: 15, weightKg: 100, rir: 1, hitFailure: false },
      { reps: 15, weightKg: 100, rir: 1, hitFailure: false },
    ]

    const adapted = adaptTemplateExercisesWithProgression(
      [source],
      {
        ...DEFAULT_PLAN,
        availableWeightsKg: [100, 105],
      },
      new Map([[source.exerciseId, progressionHistorySession(performance)]]),
    )

    expect(adapted[0]).toMatchObject({
      id: source.id,
      templateId: source.templateId,
      targetSets: 3,
      targetReps: 8,
      targetWeightKg: 105,
    })
    expect(source.targetReps).toBe(15)
    expect(source.targetWeightKg).toBe(100)
  })

  it('uses the latest logged weight when the template has no weight target', () => {
    const source = te({ targetReps: 15, targetWeightKg: null })
    const performance: ProgressionSetPerformance[] = [
      { reps: 15, weightKg: 60 },
      { reps: 15, weightKg: 60 },
      { reps: 15, weightKg: 60 },
    ]

    const adapted = adaptTemplateExercisesWithProgression(
      [source],
      { ...DEFAULT_PLAN, availableWeightsKg: [60, 62.5] },
      new Map([[source.exerciseId, progressionHistorySession(performance)]]),
    )

    expect(adapted[0].targetWeightKg).toBe(62.5)
    expect(adapted[0].targetReps).toBe(8)
  })

  it('leaves slots without usable history unchanged', () => {
    const source = te({ targetReps: 10, targetWeightKg: 60 })
    const performance: ProgressionSetPerformance[] = [
      { reps: null, weightKg: 60, isWarmup: true },
    ]

    const adapted = adaptTemplateExercisesWithProgression(
      [source],
      DEFAULT_PLAN,
      new Map([[source.exerciseId, progressionHistorySession(performance)]]),
    )

    expect(adapted).toEqual([source])
  })
})

describe('progression history time boundaries', () => {
  it('keeps future logged sets out of latest weight and session performance selection', () => {
    const exerciseId = EXERCISES[0].id
    const workoutExercises: Array<Pick<WorkoutExercise, 'id' | 'exerciseId'> & Partial<Pick<WorkoutExercise, 'targetSets' | 'targetReps' | 'targetWeightKg'>>> = [
      { id: 'we-old', exerciseId, targetSets: 3, targetReps: 9, targetWeightKg: 80 },
      { id: 'we-future', exerciseId, targetSets: 3, targetReps: 12, targetWeightKg: 120 },
    ]
    const sets = [
      loggedSet({ id: 'old', workoutExerciseId: 'we-old', loggedAt: 10, weightKg: 80 }),
      loggedSet({ id: 'future', workoutExerciseId: 'we-future', loggedAt: 11, reps: 12, weightKg: 120 }),
    ]

    expect(latestLoggedWeightAt(sets, workoutExercises, exerciseId, 10)).toBe(80)
    expect(latestProgressionSessionByExerciseAt(
      workoutExercises,
      sets,
      new Set([exerciseId]),
      10,
    ).get(exerciseId)).toEqual({
      prescription: { targetSets: 3, targetReps: 9, targetWeightKg: 80 },
      performance: [{ reps: 8, weightKg: 80, isWarmup: false, rir: null, hitFailure: false }],
    })
  })

  it('returns no sessions for an empty request and ignores unrelated workout slots', () => {
    const workoutExercises: Pick<WorkoutExercise, 'id' | 'exerciseId'>[] = [
      { id: 'we-target', exerciseId: 'target' },
      { id: 'we-other', exerciseId: 'other' },
    ]
    const sets = [
      loggedSet({ id: 'target-set', workoutExerciseId: 'we-target', loggedAt: 10, reps: 8 }),
      loggedSet({ id: 'other-set', workoutExerciseId: 'we-other', loggedAt: 20, reps: 12 }),
    ]

    expect(latestProgressionSessionByExerciseAt(workoutExercises, sets, new Set(), 100)).toEqual(new Map())
    expect(latestProgressionSessionByExerciseAt(
      workoutExercises,
      sets,
      new Set(['target']),
      100,
    )).toEqual(new Map([
      ['target', {
        prescription: { targetSets: null, targetReps: null, targetWeightKg: null },
        performance: [{ reps: 8, weightKg: 60, isWarmup: false, rir: null, hitFailure: false }],
      }],
    ]))
  })

  it('does not treat warm-up-only or zero/repless sessions as progression history', () => {
    const workoutExercises: Pick<WorkoutExercise, 'id' | 'exerciseId'>[] = [
      { id: 'we-warmup', exerciseId: 'warmup-only' },
      { id: 'we-empty', exerciseId: 'empty' },
    ]
    const sets = [
      loggedSet({ id: 'warmup', workoutExerciseId: 'we-warmup', isWarmup: true, reps: 8 }),
      loggedSet({ id: 'zero', workoutExerciseId: 'we-empty', reps: 0 }),
      loggedSet({ id: 'repless', workoutExerciseId: 'we-empty', reps: null }),
    ]

    expect(latestProgressionSessionByExerciseAt(
      workoutExercises,
      sets,
      new Set(['warmup-only', 'empty']),
      100,
    )).toEqual(new Map())
  })

  it('excludes legacy timed rows from saved-plan progression and session ordering', () => {
    const workoutExercises: Array<
      Pick<WorkoutExercise, 'id' | 'exerciseId'> &
      Partial<Pick<WorkoutExercise, 'targetSets' | 'targetReps' | 'targetWeightKg'>>
    > = [
      { id: 'we-newest-valid', exerciseId: 'bench', targetSets: 3, targetReps: 8, targetWeightKg: 90 },
      { id: 'we-mixed-legacy', exerciseId: 'bench', targetSets: 3, targetReps: 8, targetWeightKg: 80 },
      { id: 'we-timed-only', exerciseId: 'bench', targetSets: 3, targetReps: 8, targetWeightKg: 70 },
    ]
    const sets = [
      loggedSet({
        id: 'newest-valid-working',
        workoutExerciseId: 'we-newest-valid',
        loggedAt: 250,
        reps: 8,
        weightKg: 90,
      }),
      loggedSet({
        id: 'mixed-valid-working',
        workoutExerciseId: 'we-mixed-legacy',
        loggedAt: 200,
        reps: 8,
        weightKg: 80,
      }),
      loggedSet({
        id: 'mixed-stale-timed',
        workoutExerciseId: 'we-mixed-legacy',
        loggedAt: 280,
        reps: 15,
        weightKg: 120,
        durationS: 60,
      }),
      loggedSet({
        id: 'timed-only-stale',
        workoutExerciseId: 'we-timed-only',
        loggedAt: 300,
        reps: 15,
        weightKg: 150,
        durationS: 60,
        setType: 'timed',
      }),
    ]

    expect(latestProgressionSessionByExerciseAt(
      workoutExercises,
      sets,
      new Set(['bench']),
      300,
    )).toEqual(new Map([
      ['bench', {
        prescription: { targetSets: 3, targetReps: 8, targetWeightKg: 90 },
        performance: [{ reps: 8, weightKg: 90, isWarmup: false, rir: null, hitFailure: false }],
      }],
    ]))
  })

  it('keeps the newest session, rejects older and lower-id ties, and sorts its sets', () => {
    const workoutExercises: Pick<WorkoutExercise, 'id' | 'exerciseId'>[] = [
      { id: 'we_latest', exerciseId: 'bench' },
      { id: 'we_older', exerciseId: 'bench' },
      { id: 'we_equal_low', exerciseId: 'bench' },
    ]
    const sets = [
      loggedSet({
        id: 'latest-working',
        workoutExerciseId: 'we_latest',
        setIndex: 1,
        loggedAt: 300,
        reps: 10,
        weightKg: 100,
        rir: 1,
        hitFailure: true,
      }),
      loggedSet({
        id: 'latest-warmup',
        workoutExerciseId: 'we_latest',
        setIndex: 0,
        loggedAt: 290,
        reps: 5,
        weightKg: 60,
        isWarmup: true,
      }),
      loggedSet({ id: 'older', workoutExerciseId: 'we_older', loggedAt: 200, reps: 12, weightKg: 90 }),
      loggedSet({ id: 'equal-low', workoutExerciseId: 'we_equal_low', loggedAt: 300, reps: 8, weightKg: 80 }),
    ]

    expect(latestProgressionSessionByExerciseAt(
      workoutExercises,
      sets,
      new Set(['bench']),
      300,
    )).toEqual(new Map([
      ['bench', {
        prescription: { targetSets: null, targetReps: null, targetWeightKg: null },
        performance: [
          { reps: 5, weightKg: 60, isWarmup: true, rir: null, hitFailure: false },
          { reps: 10, weightKg: 100, isWarmup: false, rir: 1, hitFailure: true },
        ],
      }],
    ]))
  })

  it('keeps a higher-id equal-time session and sorts equal-index sets by logged time', () => {
    const workoutExercises: Pick<WorkoutExercise, 'id' | 'exerciseId'>[] = [
      { id: 'we-a', exerciseId: 'bench' },
      { id: 'we-z', exerciseId: 'bench' },
      { id: 'we-empty', exerciseId: '' },
    ]
    const sets = [
      loggedSet({ id: 'low-session', workoutExerciseId: 'we-a', loggedAt: 300, reps: 8, weightKg: 80 }),
      loggedSet({ id: 'high-late', workoutExerciseId: 'we-z', setIndex: 0, loggedAt: 300, reps: 10, weightKg: 100 }),
      loggedSet({ id: 'high-early', workoutExerciseId: 'we-z', setIndex: 0, loggedAt: 290, reps: 9, weightKg: 90 }),
      loggedSet({ id: 'empty-exercise', workoutExerciseId: 'we-empty', loggedAt: 300, reps: 8 }),
    ]

    expect(latestProgressionSessionByExerciseAt(
      workoutExercises,
      sets,
      new Set(['bench', '']),
      300,
    )).toEqual(new Map([
      ['bench', {
        prescription: { targetSets: null, targetReps: null, targetWeightKg: null },
        performance: [
          { reps: 9, weightKg: 90, isWarmup: false, rir: null, hitFailure: false },
          { reps: 10, weightKg: 100, isWarmup: false, rir: null, hitFailure: false },
        ],
      }],
    ]))
  })
})

describe('recommendTemplateProgression', () => {
  it('holds when logged reps were completed below the prescribed load', () => {
    const source = te({
      id: 'te_holds_on_mismatched_load',
      targetSets: 3,
      targetReps: 8,
      targetWeightKg: 100,
      minReps: 8,
      maxReps: 15,
    })
    const session = progressionHistorySession(
      [{ reps: 8, weightKg: 80 }, { reps: 8, weightKg: 80 }, { reps: 8, weightKg: 80 }],
      { targetSets: 3, targetReps: 8, targetWeightKg: 100 },
    )

    const recommendation = recommendTemplateProgression(
      [source],
      DEFAULT_PLAN,
      new Map([[source.exerciseId, session]]),
    ).get(source.id)

    expect(recommendation).toMatchObject({
      targetSets: 3,
      targetReps: 8,
      targetWeightKg: 100,
      action: 'hold',
    })
    expect(recommendation?.reasons.join(' ')).toMatch(/logged at a different load/i)
  })

  it('continues from the latest workout target while leaving the saved template unchanged', () => {
    const source = te({
      id: 'te_progresses_from_last_workout',
      targetSets: 3,
      targetReps: 8,
      targetWeightKg: 100,
      minReps: 8,
      maxReps: 15,
    })
    const session = progressionHistorySession(
      [{ reps: 9, weightKg: 100 }, { reps: 9, weightKg: 100 }, { reps: 9, weightKg: 100 }],
      { targetSets: 3, targetReps: 9, targetWeightKg: 100 },
    )

    const recommendation = recommendTemplateProgression(
      [source],
      DEFAULT_PLAN,
      new Map([[source.exerciseId, session]]),
    ).get(source.id)

    expect(recommendation).toMatchObject({
      targetSets: 3,
      targetReps: 10,
      targetWeightKg: 100,
      action: 'add_reps',
    })
    expect(source).toMatchObject({ targetSets: 3, targetReps: 8, targetWeightKg: 100 })
  })

  it('continues weight increases from the latest recommended load', () => {
    const source = te({
      id: 'te_weight_progression_repeat',
      targetSets: 3,
      targetReps: 15,
      targetWeightKg: 100,
      minReps: 8,
      maxReps: 15,
    })
    const session = progressionHistorySession(
      [{ reps: 15, weightKg: 105 }, { reps: 15, weightKg: 105 }, { reps: 15, weightKg: 105 }],
      { targetSets: 3, targetReps: 8, targetWeightKg: 105 },
    )

    const recommendation = recommendTemplateProgression(
      [source],
      DEFAULT_PLAN,
      new Map([[source.exerciseId, session]]),
    ).get(source.id)

    expect(recommendation).toMatchObject({
      targetSets: 3,
      targetReps: 8,
      targetWeightKg: 110,
      action: 'increase_weight',
    })
  })

  it('keeps current slot set count and uses an explicit cycle prescription as its baseline', () => {
    const source = te({
      id: 'te_cycle_baseline',
      targetSets: 3,
      targetReps: 10,
      targetWeightKg: 80,
      minReps: 8,
      maxReps: 12,
    })
    const session = progressionHistorySession(
      [{ reps: 10, weightKg: 80 }, { reps: 10, weightKg: 80 }],
      { targetSets: 2, targetReps: 12, targetWeightKg: 100 },
    )

    const recommendation = recommendTemplateProgression(
      [source],
      DEFAULT_PLAN,
      new Map([[source.exerciseId, session]]),
      new Set([source.id]),
    ).get(source.id)

    expect(recommendation).toMatchObject({
      targetSets: 3,
      targetReps: 10,
      targetWeightKg: 80,
      action: 'hold',
    })
  })

  it('returns per-slot explanations for strength history and skips duration slots', () => {
    // Top of the widened build_muscle band (8-15) so this still exercises increase_weight.
    const source = te({ id: 'te_strength', targetSets: 3, targetReps: 15, targetWeightKg: 100 })
    const timed = te({ id: 'te_timed', targetDurationS: 30, targetReps: null, targetWeightKg: null })
    const performance: ProgressionSetPerformance[] = [
      { reps: 15, weightKg: 100 },
      { reps: 15, weightKg: 100 },
      { reps: 15, weightKg: 100 },
    ]

    const recommendations = recommendTemplateProgression(
      [source, timed],
      { ...DEFAULT_PLAN, availableWeightsKg: [100, 105] },
      new Map([[source.exerciseId, progressionHistorySession(performance)]]),
    )

    expect(recommendations.get(source.id)).toMatchObject({
      targetSets: 3,
      targetReps: 8,
      targetWeightKg: 105,
      action: 'increase_weight',
    })
    expect(recommendations.has(timed.id)).toBe(false)
  })

  it('uses a template slot range instead of the plan goal range', () => {
    const source = te({
      id: 'te_custom_range',
      targetSets: 3,
      targetReps: 8,
      targetWeightKg: 100,
      minReps: 6,
      maxReps: 8,
    })
    const performance: ProgressionSetPerformance[] = [
      { reps: 8, weightKg: 100 },
      { reps: 8, weightKg: 100 },
      { reps: 8, weightKg: 100 },
    ]

    const recommendation = recommendTemplateProgression(
      [source],
      { ...DEFAULT_PLAN, availableWeightsKg: [100, 105] },
      new Map([[source.exerciseId, progressionHistorySession(performance)]]),
    ).get(source.id)

    expect(recommendation).toMatchObject({
      targetReps: 6,
      targetWeightKg: 105,
      action: 'increase_weight',
    })
  })

  it('uses a slot progression mode instead of the plan goal default', () => {
    const source = te({
      id: 'te_weight_first',
      targetSets: 3,
      targetReps: 8,
      targetWeightKg: 100,
      minReps: 8,
      maxReps: 12,
      progressionMode: 'weight_first',
    })
    const performance: ProgressionSetPerformance[] = [
      { reps: 8, weightKg: 100 },
      { reps: 8, weightKg: 100 },
      { reps: 8, weightKg: 100 },
    ]

    const recommendation = recommendTemplateProgression(
      [source],
      { ...DEFAULT_PLAN, goal: 'build_muscle', availableWeightsKg: [100, 105] },
      new Map([[source.exerciseId, progressionHistorySession(performance)]]),
    ).get(source.id)

    expect(recommendation).toMatchObject({
      targetReps: 8,
      targetWeightKg: 105,
      action: 'increase_weight',
    })
  })
})

describe('buildDuplicatedTemplateRecords', () => {
  it('mints a standalone copy with fresh ids, compact order, and reset provenance', () => {
    const source = tpl({
      id: 'wt_source',
      name: '  Upper Day  ',
      source: 'from_workout',
      sourceWorkoutId: 'w_source',
      programId: 'prog_source',
      programOrderIndex: 2,
      createdAt: 100,
      updatedAt: 200,
    })
    const sourceExercises = [
      te({
        id: 'te_late',
        templateId: 'wt_source',
        orderIndex: 4,
        exerciseId: EXERCISES[1].id,
        targetDurationS: 30,
        roundDurationsS: [30, 45, 60],
        roundRestSeconds: [15, 20, 25],
      }),
      te({ id: 'te_early', templateId: 'wt_source', orderIndex: 1, targetWeightKg: 70 }),
    ]

    const { template, templateExercises } = buildDuplicatedTemplateRecords(source, sourceExercises, {
      now: 9000,
      makeId: idGen(),
    })

    expect(template).toMatchObject({
      id: 'wt_1',
      name: 'Upper Day Copy',
      source: 'manual',
      sourceWorkoutId: null,
      programId: null,
      programOrderIndex: null,
      createdAt: 9000,
      updatedAt: 9000,
    })
    expect(templateExercises.map((item) => item.id)).toEqual(['te_2', 'te_3'])
    expect(templateExercises.map((item) => item.templateId)).toEqual(['wt_1', 'wt_1'])
    expect(templateExercises.map((item) => item.orderIndex)).toEqual([0, 1])
    expect(templateExercises.map((item) => item.exerciseId)).toEqual([
      EXERCISES[0].id,
      EXERCISES[1].id,
    ])
    expect(templateExercises[0].targetWeightKg).toBe(70)
    expect(templateExercises[1].targetReps).toBeNull()
    expect(templateExercises[1].targetWeightKg).toBeNull()
    expect(templateExercises[1].roundDurationsS).toEqual([30, 45, 60])
    expect(templateExercises[1].roundRestSeconds).toEqual([15, 20, 25])
  })
})

describe('buildDuplicatedProgramRecords', () => {
  function sourceProgram() {
    return buildProgramRecord(
      {
        name: '  Hypertrophy Block  ',
        notes: '  copy me  ',
        status: 'active',
        source: 'generated',
        cycleCount: 3,
        currentCycleIndex: 2,
        currentTemplateIndex: 1,
        workoutsPerWeek: 2,
        scheduleDays: [1, 4],
        sessionDurationMin: 50,
        trainingSplit: 'upper_lower',
        goal: 'build_muscle',
      },
      { now: 1000, makeId: idGen() },
    )
  }

  it('mints an independent library copy with fresh program, template, and slot ids', () => {
    const source = sourceProgram()
    source.id = 'prog_source'
    const sourceTemplates = [
      tpl({ id: 'wt_lower', name: 'Lower', programId: 'prog_source', programOrderIndex: 1 }),
      tpl({ id: 'wt_upper', name: 'Upper', programId: 'prog_source', programOrderIndex: 0 }),
    ]
    const sourceExercises = [
      te({ id: 'te_lower', templateId: 'wt_lower', orderIndex: 0, exerciseId: EXERCISES[1].id }),
      te({ id: 'te_upper', templateId: 'wt_upper', orderIndex: 0, exerciseId: EXERCISES[0].id }),
    ]

    const result = buildDuplicatedProgramRecords(source, sourceTemplates, sourceExercises, {
      now: 9000,
      makeId: idGen(),
    })

    expect(result.program).toMatchObject({
      id: 'prog_1',
      name: 'Hypertrophy Block Copy',
      notes: 'copy me',
      status: 'library',
      source: 'manual',
      currentCycleIndex: 0,
      currentTemplateIndex: 0,
      createdAt: 9000,
      updatedAt: 9000,
    })
    expect(result.workoutTemplates.map((template) => template.id)).toEqual(['wt_2', 'wt_3'])
    expect(result.workoutTemplates.map((template) => template.name)).toEqual(['Upper', 'Lower'])
    expect(result.workoutTemplates.map((template) => template.programId)).toEqual(['prog_1', 'prog_1'])
    expect(result.workoutTemplates.map((template) => template.programOrderIndex)).toEqual([0, 1])
    expect(result.workoutTemplates.every((template) => template.source === 'manual')).toBe(true)
    expect(result.workoutTemplates.every((template) => template.sourceWorkoutId == null)).toBe(true)
    expect(result.templateExercises.map((exercise) => exercise.id)).toEqual(['te_4', 'te_5'])
    expect(result.templateExercises.map((exercise) => exercise.templateId)).toEqual(['wt_2', 'wt_3'])
  })

  it('rejects a source slot that is not attached to a copied program day', () => {
    const source = sourceProgram()
    source.id = 'prog_source'
    expect(() =>
      buildDuplicatedProgramRecords(
        source,
        [tpl({ id: 'wt_day', programId: 'prog_source', programOrderIndex: 0 })],
        [te({ id: 'te_orphan', templateId: 'wt_missing' })],
      ),
    ).toThrow(/missing template/i)
  })
})

describe('buildProgramRecordsFromTemplates', () => {
  const input = {
    name: '  Four Week Split  ',
    notes: '  base block  ',
    cycleCount: 4,
    currentTemplateIndex: 99,
    workoutsPerWeek: 2,
    scheduleDays: [1, 4],
    sessionDurationMin: 50,
    trainingSplit: 'upper_lower' as const,
    goal: 'build_muscle' as const,
    gymProfileId: null,
    deloadMode: 'none' as const,
  }

  it('creates a program from standalone saved workouts with fresh day and slot ids', () => {
    const result = buildProgramRecordsFromTemplates(
      input,
      [
        tpl({ id: 'wt_upper', name: 'Upper', source: 'from_workout', sourceWorkoutId: 'w_old' }),
        tpl({ id: 'wt_lower', name: 'Lower' }),
      ],
      [
        te({ id: 'te_lower', templateId: 'wt_lower', orderIndex: 0, exerciseId: EXERCISES[2].id }),
        te({ id: 'te_upper_late', templateId: 'wt_upper', orderIndex: 4, exerciseId: EXERCISES[1].id }),
        te({ id: 'te_upper_early', templateId: 'wt_upper', orderIndex: 1, exerciseId: EXERCISES[0].id }),
      ],
      { now: 7000, makeId: idGen() },
    )

    expect(result.program).toMatchObject({
      id: 'prog_1',
      name: 'Four Week Split',
      notes: 'base block',
      status: 'library',
      source: 'manual',
      currentCycleIndex: 0,
      currentTemplateIndex: 1,
      createdAt: 7000,
      updatedAt: 7000,
    })
    expect(result.workoutTemplates.map((template) => template.id)).toEqual(['wt_2', 'wt_3'])
    expect(result.workoutTemplates.map((template) => template.name)).toEqual(['Upper', 'Lower'])
    expect(result.workoutTemplates.map((template) => template.programId)).toEqual(['prog_1', 'prog_1'])
    expect(result.workoutTemplates.map((template) => template.programOrderIndex)).toEqual([0, 1])
    expect(result.workoutTemplates.every((template) => template.source === 'manual')).toBe(true)
    expect(result.workoutTemplates.every((template) => template.sourceWorkoutId == null)).toBe(true)
    expect(result.templateExercises.map((exercise) => exercise.id)).toEqual(['te_4', 'te_5', 'te_6'])
    expect(result.templateExercises.map((exercise) => exercise.templateId)).toEqual(['wt_2', 'wt_2', 'wt_3'])
    expect(result.templateExercises.map((exercise) => exercise.exerciseId)).toEqual([
      EXERCISES[0].id,
      EXERCISES[1].id,
      EXERCISES[2].id,
    ])
    expect(result.templateExercises.map((exercise) => exercise.orderIndex)).toEqual([0, 1, 0])
  })

  it('rejects program-owned templates and empty source days', () => {
    expect(() =>
      buildProgramRecordsFromTemplates(
        input,
        [tpl({ id: 'wt_program', programId: 'prog_old', programOrderIndex: 0 })],
        [te({ templateId: 'wt_program' })],
      ),
    ).toThrow(/standalone/i)

    expect(() =>
      buildProgramRecordsFromTemplates(input, [tpl({ id: 'wt_empty' })], []),
    ).toThrow(/at least one exercise/i)
  })

  it('rejects empty, duplicate, and orphan source graphs with outcome-specific errors', () => {
    expect(() => buildProgramRecordsFromTemplates(input, [], [])).toThrow(/choose at least one saved workout/i)

    expect(() =>
      buildProgramRecordsFromTemplates(
        input,
        [tpl({ id: 'wt_duplicate' }), tpl({ id: 'wt_duplicate' })],
        [],
      ),
    ).toThrow(/days must be unique/i)

    expect(() =>
      buildProgramRecordsFromTemplates(
        input,
        [tpl({ id: 'wt_source' })],
        [te({ id: 'te_orphan-source', templateId: 'wt_missing' })],
      ),
    ).toThrow(/points to a missing template/i)

    expect(() =>
      buildProgramRecordsFromTemplates(
        input,
        [tpl({ id: 'wt_blank', name: '   ' })],
        [],
      ),
    ).toThrow(/program day "day" needs at least one exercise/i)
  })

  it('copies blank names and clears warm-ups for a timed source slot', () => {
    const sourceTemplate = tpl({
      id: 'wt_timed_blank',
      name: '   ',
      source: 'from_workout',
      sourceWorkoutId: 'w_timed_source',
    })
    const sourceExercise = te({
      id: 'te_timed_source',
      templateId: sourceTemplate.id,
      targetSets: 2,
      targetReps: null,
      targetWeightKg: null,
      targetDurationS: 30,
      roundDurationsS: [30, 45],
      roundRestSeconds: [10, 20],
      warmupSets: [{ reps: 5, weightKg: 20 }],
    })

    const result = buildProgramRecordsFromTemplates(
      input,
      [sourceTemplate],
      [sourceExercise],
      { now: 8000, makeId: idGen() },
    )

    expect(result.workoutTemplates[0]).toMatchObject({
      name: 'Day 1',
      source: 'manual',
      sourceWorkoutId: null,
      programId: result.program.id,
    })
    expect(result.templateExercises[0]).toMatchObject({
      targetDurationS: 30,
      targetReps: null,
      targetWeightKg: null,
      roundDurationsS: [30, 45],
      roundRestSeconds: [10, 20],
      warmupSets: null,
    })
    expect(sourceTemplate.name).toBe('   ')
    expect(sourceExercise.warmupSets).toEqual([{ reps: 5, weightKg: 20 }])
  })
})

describe('buildGeneratedProgramRecords', () => {
  const input = {
    name: '  Generated Block  ',
    notes: '  from current setup  ',
    cycleCount: 6,
    workoutsPerWeek: 2,
    scheduleDays: [1, 4],
    sessionDurationMin: 45,
    trainingSplit: 'upper_lower' as const,
    goal: 'build_muscle' as const,
    focusMuscleTargets: [{ muscleGroupId: 9, points: 3 }],
    deprioritizedMuscleGroupIds: [1, 2],
    gymProfileId: null,
    deloadMode: 'none' as const,
  }

  it('copies generated days into fresh program-owned templates and slots', () => {
    const result = buildGeneratedProgramRecords(
      input,
      [
        generatedWorkout({ name: 'Upper Body', notes: ['A recovery note.'] }),
        generatedWorkout({
          name: 'Lower Body',
          exercises: [
            {
              ...generatedWorkout().exercises[0],
              exerciseId: EXERCISES[1].id,
              isFocus: false,
              targetDurationS: 30,
              warmupSets: [{ reps: 5, weightKg: 20 }],
            },
          ],
        }),
      ],
      { now: 8000, makeId: idGen() },
    )

    expect(result.program).toMatchObject({
      id: 'prog_1',
      name: 'Generated Block',
      notes: 'from current setup',
      status: 'library',
      source: 'generated',
      currentCycleIndex: 0,
      currentTemplateIndex: 0,
      focusMuscleTargets: [{ muscleGroupId: 9, points: 3 }],
      deprioritizedMuscleGroupIds: [1, 2],
      createdAt: 8000,
      updatedAt: 8000,
    })
    expect(result.workoutTemplates.map((template) => template.id)).toEqual(['wt_2', 'wt_3'])
    expect(result.workoutTemplates.map((template) => template.name)).toEqual(['Upper Body', 'Lower Body'])
    expect(result.workoutTemplates.map((template) => template.source)).toEqual(['generated', 'generated'])
    expect(result.workoutTemplates.map((template) => template.programOrderIndex)).toEqual([0, 1])
    expect(result.workoutTemplates.map((template) => template.notes)).toEqual(['A recovery note.', null])
    expect(result.templateExercises.map((exercise) => exercise.id)).toEqual(['te_4', 'te_5'])
    expect(result.templateExercises.map((exercise) => exercise.templateId)).toEqual(['wt_2', 'wt_3'])
    expect(result.templateExercises.map((exercise) => exercise.exerciseId)).toEqual([
      EXERCISES[0].id,
      EXERCISES[1].id,
    ])
    expect(result.templateExercises[1]).toMatchObject({
      targetDurationS: 30,
      warmupSets: null,
    })
  })

  it('rejects an empty generated day before source records can be persisted', () => {
    expect(() => buildGeneratedProgramRecords(input, [generatedWorkout({ exercises: [] })])).toThrow(
      /no eligible exercises/i,
    )
  })

  it('rebuilds an existing generated program with the same program identity and reset pointer', () => {
    const source = buildProgramRecord(
      {
        ...input,
        name: 'Existing block',
        status: 'active',
        source: 'generated',
        currentCycleIndex: 2,
        currentTemplateIndex: 1,
        focusExerciseIds: ['bench', 'squat'],
      },
      { now: 1000, makeId: idGen() },
    )
    const result = buildRegeneratedProgramRecords(
      source,
      [generatedWorkout({ name: 'Regenerated day' })],
      { now: 9000, makeId: idGen() },
    )

    expect(result.program).toMatchObject({
      id: source.id,
      name: 'Existing block',
      status: 'active',
      source: 'generated',
      currentCycleIndex: 0,
      currentTemplateIndex: 0,
      focusExerciseIds: ['bench', 'squat'],
      createdAt: source.createdAt,
      updatedAt: 9000,
    })
    expect(result.workoutTemplates).toMatchObject([
      { id: 'wt_1', programId: source.id, source: 'generated', programOrderIndex: 0 },
    ])
    expect(result.templateExercises).toMatchObject([
      { id: 'te_2', templateId: 'wt_1', exerciseId: EXERCISES[0].id },
    ])
  })
})

describe('assertProgramCanBeRegenerated', () => {
  it('rejects only program states that cannot be regenerated', () => {
    expect(() => assertProgramCanBeRegenerated({ source: 'manual', status: 'library' })).toThrow(
      /only generated/i,
    )
    expect(() => assertProgramCanBeRegenerated({ source: 'generated', status: 'archived' })).toThrow(
      /restore/i,
    )
    expect(() => assertProgramCanBeRegenerated({ source: 'generated', status: 'completed' })).toThrow(
      /restart or duplicate/i,
    )
  })

  it('allows history and current-cycle edits so the operation can create a new revision', () => {
    expect(() => assertProgramCanBeRegenerated({ source: 'generated', status: 'library' })).not.toThrow()
  })
})

describe('program day editing helpers', () => {
  const days = () => [
    tpl({ id: 'wt_b', programId: 'prog_x', programOrderIndex: 1 }),
    tpl({ id: 'wt_a', programId: 'prog_x', programOrderIndex: 0 }),
    tpl({ id: 'wt_c', programId: 'prog_x', programOrderIndex: 2 }),
  ]

  it('moves a program day and compacts order indexes', () => {
    const moved = moveProgramDayInList(days(), 'wt_c', -1)
    expect(moved.map((item) => item.id)).toEqual(['wt_a', 'wt_c', 'wt_b'])
    expect(moved.map((item) => item.programOrderIndex)).toEqual([0, 1, 2])
  })

  it('keeps boundary moves valid and compact', () => {
    const moved = moveProgramDayInList(days(), 'wt_a', -1)
    expect(moved.map((item) => item.id)).toEqual(['wt_a', 'wt_b', 'wt_c'])
    expect(moved.map((item) => item.programOrderIndex)).toEqual([0, 1, 2])
  })

  it('rejects a missing program day', () => {
    expect(() => moveProgramDayInList(days(), 'wt_missing', 1)).toThrow(/program day/i)
  })

  it('duplicates a day after the source day with fresh slot ids', () => {
    const result = buildDuplicatedProgramDayRecords(
      days(),
      [
        te({ id: 'te_late', templateId: 'wt_b', orderIndex: 2, exerciseId: EXERCISES[1].id }),
        te({ id: 'te_early', templateId: 'wt_b', orderIndex: 0, exerciseId: EXERCISES[0].id }),
      ],
      'wt_b',
      { now: 8000, makeId: idGen() },
    )

    expect(result.duplicatedTemplateId).toBe('wt_1')
    expect(result.workoutTemplates.map((item) => item.id)).toEqual(['wt_a', 'wt_b', 'wt_1', 'wt_c'])
    expect(result.workoutTemplates.map((item) => item.programOrderIndex)).toEqual([0, 1, 2, 3])
    expect(result.workoutTemplates[2]).toMatchObject({
      id: 'wt_1',
      name: 'My Template Copy',
      source: 'manual',
      sourceWorkoutId: null,
      programId: 'prog_x',
      createdAt: 8000,
      updatedAt: 8000,
    })
    expect(result.templateExercises.map((item) => item.id)).toEqual(['te_2', 'te_3'])
    expect(result.templateExercises.map((item) => item.templateId)).toEqual(['wt_1', 'wt_1'])
    expect(result.templateExercises.map((item) => item.exerciseId)).toEqual([
      EXERCISES[0].id,
      EXERCISES[1].id,
    ])
    expect(result.templateExercises.map((item) => item.orderIndex)).toEqual([0, 1])
  })

  it('adds a standalone saved workout as a fresh program day', () => {
    const result = buildProgramDayRecordsFromTemplate(
      tpl({ id: 'wt_saved', name: 'Saved Upper', source: 'from_workout', sourceWorkoutId: 'w_old' }),
      [
        te({ id: 'te_late', templateId: 'wt_saved', orderIndex: 2, exerciseId: EXERCISES[1].id }),
        te({ id: 'te_early', templateId: 'wt_saved', orderIndex: 0, exerciseId: EXERCISES[0].id }),
      ],
      'prog_x',
      3,
      { now: 6000, makeId: idGen() },
    )

    expect(result.workoutTemplate).toMatchObject({
      id: 'wt_1',
      name: 'Saved Upper',
      source: 'manual',
      sourceWorkoutId: null,
      programId: 'prog_x',
      programOrderIndex: 3,
      createdAt: 6000,
      updatedAt: 6000,
    })
    expect(result.templateExercises.map((item) => item.id)).toEqual(['te_2', 'te_3'])
    expect(result.templateExercises.map((item) => item.templateId)).toEqual(['wt_1', 'wt_1'])
    expect(result.templateExercises.map((item) => item.exerciseId)).toEqual([
      EXERCISES[0].id,
      EXERCISES[1].id,
    ])
    expect(result.templateExercises.map((item) => item.orderIndex)).toEqual([0, 1])
  })

  it('does not add program-owned or empty saved workouts as days', () => {
    expect(() =>
      buildProgramDayRecordsFromTemplate(
        tpl({ id: 'wt_program', programId: 'prog_old', programOrderIndex: 0 }),
        [te({ templateId: 'wt_program' })],
        'prog_x',
        0,
      ),
    ).toThrow(/standalone/i)

    expect(() =>
      buildProgramDayRecordsFromTemplate(tpl({ id: 'wt_empty' }), [], 'prog_x', 0),
    ).toThrow(/at least one exercise/i)
  })

  it('removes a program day and compacts order indexes', () => {
    const removed = removeProgramDayFromList(days(), 'wt_b')
    expect(removed.map((item) => item.id)).toEqual(['wt_a', 'wt_c'])
    expect(removed.map((item) => item.programOrderIndex)).toEqual([0, 1])
  })

  it('does not remove the final program day', () => {
    expect(() => removeProgramDayFromList([tpl({ id: 'only', programId: 'prog_x' })], 'only')).toThrow(/at least one/i)
  })
})

describe('build-from-scratch program helpers', () => {
  it('builds an ordered empty manual day with a fallback name', () => {
    const day = buildEmptyProgramDayRecord(' prog_x ', '  ', 2, { now: 5000, makeId: idGen() })

    expect(day).toMatchObject({
      id: 'wt_1',
      name: 'Day 3',
      source: 'manual',
      sourceWorkoutId: null,
      programId: 'prog_x',
      programOrderIndex: 2,
      createdAt: 5000,
      updatedAt: 5000,
    })
  })

  it('builds an explicit rest slot with no exercise rows', () => {
    const day = buildRestProgramDayRecord(' prog_x ', '  ', 2, { now: 5000, makeId: idGen() })

    expect(day).toMatchObject({
      id: 'wt_1',
      name: 'Rest day',
      programId: 'prog_x',
      programOrderIndex: 2,
      isRestDay: true,
      createdAt: 5000,
      updatedAt: 5000,
    })
  })

  it('builds a standard manual slot with fresh linkage and starter prescription', () => {
    const slot = buildProgramTemplateExerciseRecord(
      ' wt_x ',
      ` ${EXERCISES[1].id} `,
      1,
      105,
      { makeId: idGen() },
    )

    expect(slot).toMatchObject({
      id: 'te_1',
      templateId: 'wt_x',
      exerciseId: EXERCISES[1].id,
      orderIndex: 1,
      isFocus: false,
      targetSets: 3,
      targetReps: 10,
      targetWeightKg: null,
      restSeconds: 105,
    })
    expect(slot.setType).toBeNull()
    expect(slot.targetDurationS).toBeNull()
  })

  it('requires ids for scratch authoring records', () => {
    expect(() => buildEmptyProgramDayRecord(' ', 'Day', 0)).toThrow(/program id/i)
    expect(() => buildProgramTemplateExerciseRecord('wt_x', ' ', 0, 90)).toThrow(/exercise id/i)
  })
})

describe('template exercise editing helpers', () => {
  const rows = () => [
    te({ id: 'te_b', templateId: 'wt_x', orderIndex: 1, exerciseId: EXERCISES[1].id }),
    te({ id: 'te_a', templateId: 'wt_x', orderIndex: 0, exerciseId: EXERCISES[0].id }),
    te({ id: 'te_c', templateId: 'wt_x', orderIndex: 2, exerciseId: EXERCISES[2].id }),
  ]

  it('moves a template exercise and compacts order indexes', () => {
    const moved = moveTemplateExerciseInList(rows(), 'te_c', -1)
    expect(moved.map((item) => item.id)).toEqual(['te_a', 'te_c', 'te_b'])
    expect(moved.map((item) => item.orderIndex)).toEqual([0, 1, 2])
  })

  it('keeps boundary moves valid and compact', () => {
    const moved = moveTemplateExerciseInList(rows(), 'te_a', -1)
    expect(moved.map((item) => item.id)).toEqual(['te_a', 'te_b', 'te_c'])
    expect(moved.map((item) => item.orderIndex)).toEqual([0, 1, 2])
  })

  it('removes a template exercise without allowing empty saved workouts', () => {
    const removed = removeTemplateExerciseFromList(rows(), 'te_b')
    expect(removed.map((item) => item.id)).toEqual(['te_a', 'te_c'])
    expect(removed.map((item) => item.orderIndex)).toEqual([0, 1])
    expect(() => removeTemplateExerciseFromList([te({ id: 'only' })], 'only')).toThrow(/at least one/i)
  })

  it('allows a program day to become empty while compacting its remaining slots', () => {
    const removed = removeProgramTemplateExerciseFromList(rows(), 'te_b')
    expect(removed.map((item) => item.id)).toEqual(['te_a', 'te_c'])
    expect(removed.map((item) => item.orderIndex)).toEqual([0, 1])
    expect(removeProgramTemplateExerciseFromList([te({ id: 'only' })], 'only')).toEqual([])
    expect(() => removeProgramTemplateExerciseFromList(rows(), 'te_missing')).toThrow(/program template exercise/i)
  })

  it('updates only future prescription fields and preserves the rest of the slot', () => {
    const source = te({
      isFocus: true,
      supersetGroup: 2,
      targetDurationS: 30,
      warmupSets: [{ reps: 5, weightKg: 40 }],
    })

    const updated = applyTemplateExercisePrescription(source, {
      targetSets: 5,
      targetReps: null,
      targetWeightKg: 72.5,
      restSeconds: 120,
    })

    expect(updated).toMatchObject({
      id: source.id,
      exerciseId: source.exerciseId,
      orderIndex: source.orderIndex,
      isFocus: true,
      supersetGroup: 2,
      targetSets: 5,
      targetReps: null,
      targetWeightKg: null,
      targetDurationS: 30,
      warmupSets: null,
      restSeconds: 120,
    })
    expect(source.targetSets).toBe(3)
    expect(source.targetReps).toBe(10)
  })

  it('normalizes authored ramps, caps them at four, and clears them for timed slots', () => {
    const source = te({
      targetDurationS: null,
      warmupSets: [{ reps: 3, weightKg: 20 }],
    })

    const authored = applyTemplateExercisePrescription(source, {
      warmupSets: [
        { reps: 4.4, weightKg: -5 },
        { reps: 3, weightKg: 20 },
        { reps: 2, weightKg: 30 },
        { reps: 1, weightKg: null },
        { reps: 1, weightKg: 40 },
      ],
    })

    expect(authored.warmupSets).toEqual([
      { reps: 4, weightKg: null },
      { reps: 3, weightKg: 20 },
      { reps: 2, weightKg: 30 },
      { reps: 1, weightKg: null },
    ])
    expect(source.warmupSets).toEqual([{ reps: 3, weightKg: 20 }])
    expect(applyTemplateExercisePrescription(authored, { targetDurationS: 30 }).warmupSets).toBeNull()
  })

  it('switches a slot between timed and rep-based prescriptions without retaining incompatible fields', () => {
    const source = te({
      targetSets: 3,
      targetReps: 8,
      targetWeightKg: 60,
      setType: 'backoff',
      minReps: 6,
      maxReps: 10,
      progressionMode: 'reps_first',
      tempoNotes: 'controlled eccentric',
      targetRir: 2,
      warmupSets: [{ reps: 5, weightKg: 40 }],
    })

    const timed = applyTemplateExercisePrescription(source, {
      targetDurationS: 30,
      roundDurationsS: [30, 35, 40],
      roundRestSeconds: [10, 15, 20],
      warmupSets: [{ reps: 3, weightKg: 20 }],
    })

    expect(timed).toMatchObject({
      targetSets: 3,
      targetReps: null,
      targetWeightKg: null,
      setType: null,
      minReps: null,
      maxReps: null,
      progressionMode: null,
      tempoNotes: null,
      targetRir: null,
      targetDurationS: 30,
      roundDurationsS: [30, 35, 40],
      roundRestSeconds: [10, 15, 20],
      warmupSets: null,
    })

    const repBased = applyTemplateExercisePrescription(timed, {
      targetDurationS: null,
      targetReps: 10,
      targetWeightKg: 65,
      setType: 'normal',
      minReps: 8,
      maxReps: 12,
      progressionMode: 'weight_first',
      tempoNotes: '2-1-2',
      targetRir: 1,
      warmupSets: [{ reps: 5, weightKg: 40 }],
    })

    expect(repBased).toMatchObject({
      targetReps: 10,
      targetWeightKg: 65,
      setType: 'normal',
      minReps: 8,
      maxReps: 12,
      progressionMode: 'weight_first',
      tempoNotes: '2-1-2',
      targetRir: 1,
      targetDurationS: null,
      roundDurationsS: null,
      roundRestSeconds: null,
      warmupSets: [{ reps: 5, weightKg: 40 }],
    })
    expect(source).toMatchObject({
      targetReps: 8,
      targetWeightKg: 60,
      setType: 'backoff',
      warmupSets: [{ reps: 5, weightKg: 40 }],
    })
  })

  it('clears nullable prescription fields and preserves a no-op patch as a value-equal copy', () => {
    const source = te({
      targetSets: 4,
      targetReps: 8,
      targetWeightKg: 70,
      setType: null,
      minReps: 6,
      maxReps: 10,
      targetRir: 2,
      tempoNotes: null,
      restSeconds: 120,
      roundDurationsS: null,
      roundRestSeconds: null,
      warmupSets: [{ reps: 5, weightKg: 40 }],
    })

    const cleared = applyTemplateExercisePrescription(
      te({ minReps: null, maxReps: null }),
      {
        targetSets: null,
        targetWeightKg: null,
        maxReps: null,
        targetRir: null,
        restSeconds: null,
      },
    )
    expect(cleared).toMatchObject({
      targetSets: null,
      targetWeightKg: null,
      minReps: null,
      maxReps: null,
      targetRir: null,
      restSeconds: null,
    })
    expect(() => applyTemplateExercisePrescription(te({ minReps: 6, maxReps: 10 }), { maxReps: null }))
      .toThrow(/set together/i)

    const unchanged = applyTemplateExercisePrescription(source, {})
    expect(unchanged).toEqual(source)
    expect(unchanged).not.toBe(source)
    expect(unchanged.warmupSets).not.toBe(source.warmupSets)
  })

  it('applies program prescription scope to the selected slot or matching exercise slots', () => {
    const source = [
      te({ id: 'te_a', templateId: 'wt_a', exerciseId: 'bench', targetSets: 3 }),
      te({ id: 'te_b', templateId: 'wt_b', exerciseId: 'bench', targetSets: 4 }),
      te({ id: 'te_c', templateId: 'wt_a', exerciseId: 'squat', targetSets: 6 }),
    ]

    const dayOnly = applyProgramTemplateExercisePrescriptionScope(
      source,
      'te_a',
      { targetSets: 5 },
      'this_day',
    )
    expect(dayOnly.map((slot) => slot.targetSets)).toEqual([5, 4, 6])
    expect(dayOnly[1]).toBe(source[1])
    expect(dayOnly[2]).toBe(source[2])

    const allProgram = applyProgramTemplateExercisePrescriptionScope(
      source,
      'te_a',
      { targetSets: 5 },
      'all_program',
    )
    expect(allProgram.map((slot) => slot.targetSets)).toEqual([5, 5, 6])
    expect(allProgram.map((slot) => slot.id)).toEqual(['te_a', 'te_b', 'te_c'])
    expect(allProgram[0]).not.toBe(source[0])
    expect(allProgram[1]).not.toBe(source[1])
    expect(allProgram[2]).toBe(source[2])
    expect(() =>
      applyProgramTemplateExercisePrescriptionScope(source, 'missing', { targetSets: 5 }),
    ).toThrow(/not found/i)
  })

  it('turns a template slot into fixed timed rounds and clears rep/load advice', () => {
    const source = te({
      targetSets: 3,
      targetReps: 10,
      targetWeightKg: 40,
      targetDurationS: null,
    })

    const updated = applyTemplateExercisePrescription(source, {
      targetSets: 6,
      targetDurationS: 45,
      targetReps: 12,
      targetWeightKg: 50,
    })

    expect(updated).toMatchObject({
      targetSets: 6,
      targetReps: null,
      targetWeightKg: null,
      targetDurationS: 45,
    })
    expect(() => applyTemplateExercisePrescription(source, { targetDurationS: 0 })).toThrow(/positive/i)
  })

  it('applies a bounded target RIR to rep-based slots and clears it for timed slots', () => {
    const source = te({ targetRir: null, targetDurationS: null })

    const updated = applyTemplateExercisePrescription(source, { targetRir: 2.6 })
    expect(updated.targetRir).toBe(3)
    expect(source.targetRir).toBeNull()

    const cleared = applyTemplateExercisePrescription(updated, { targetDurationS: 30 })
    expect(cleared.targetRir).toBeNull()
    expect(() => applyTemplateExercisePrescription(source, { targetRir: Number.NaN })).toThrow(/finite/i)
  })

  it('validates paired rep bounds and clears them for timed slots', () => {
    const source = te({ minReps: null, maxReps: null, targetDurationS: null })

    const updated = applyTemplateExercisePrescription(source, { minReps: 6, maxReps: 10 })
    expect(updated.minReps).toBe(6)
    expect(updated.maxReps).toBe(10)
    expect(source.minReps).toBeNull()
    expect(source.maxReps).toBeNull()

    expect(() => applyTemplateExercisePrescription(source, { minReps: 6 })).toThrow(/set together/i)
    expect(() => applyTemplateExercisePrescription(source, { minReps: 10, maxReps: 6 })).toThrow(/greater than/i)
    expect(() => applyTemplateExercisePrescription(source, { minReps: Number.NaN, maxReps: 10 })).toThrow(/finite/i)

    const timed = applyTemplateExercisePrescription(updated, { targetDurationS: 30 })
    expect(timed.minReps).toBeNull()
    expect(timed.maxReps).toBeNull()
  })

  it('validates and applies a per-slot progression mode', () => {
    const source = te({ progressionMode: null, targetDurationS: null })

    const updated = applyTemplateExercisePrescription(source, { progressionMode: 'weight_first' })
    expect(updated.progressionMode).toBe('weight_first')
    expect(source.progressionMode).toBeNull()

    const cleared = applyTemplateExercisePrescription(updated, { targetDurationS: 30 })
    expect(cleared.progressionMode).toBeNull()
    expect(() =>
      applyTemplateExercisePrescription(source, { progressionMode: 'unknown' as never }),
    ).toThrow(/progressionMode/i)
  })

  it('validates and applies a working-set default, clearing it for timed slots', () => {
    const source = te({ setType: null, targetDurationS: null })

    const updated = applyTemplateExercisePrescription(source, { setType: 'backoff' })
    expect(updated.setType).toBe('backoff')
    expect(source.setType).toBeNull()

    const cleared = applyTemplateExercisePrescription(updated, { targetDurationS: 30 })
    expect(cleared.setType).toBeNull()
    expect(() =>
      applyTemplateExercisePrescription(source, { setType: 'warmup' as never }),
    ).toThrow(/normal, backoff, amrap, drop, myo/i)
  })

  it('also accepts a drop or myo-rep default, seeding the standard/guided logger on a fresh workout', () => {
    const source = te({ setType: null, targetDurationS: null })

    expect(applyTemplateExercisePrescription(source, { setType: 'drop' }).setType).toBe('drop')
    expect(applyTemplateExercisePrescription(source, { setType: 'myo' }).setType).toBe('myo')
  })

  it('trims tempo notes for rep-based slots and clears them for timed slots', () => {
    const source = te({ tempoNotes: null, targetDurationS: null })

    const updated = applyTemplateExercisePrescription(source, { tempoNotes: ' 3-1-1 ' })
    expect(updated.tempoNotes).toBe('3-1-1')
    expect(source.tempoNotes).toBeNull()

    const blank = applyTemplateExercisePrescription(updated, { tempoNotes: '   ' })
    expect(blank.tempoNotes).toBeNull()

    const cleared = applyTemplateExercisePrescription(updated, { targetDurationS: 30 })
    expect(cleared.tempoNotes).toBeNull()
    expect(() =>
      applyTemplateExercisePrescription(source, { tempoNotes: 42 as never }),
    ).toThrow(/tempoNotes/i)
  })

  it('validates and applies one timed schedule value per planned round', () => {
    const source = te({
      targetSets: 3,
      targetReps: null,
      targetWeightKg: null,
      targetDurationS: 45,
    })

    const updated = applyTemplateExercisePrescription(source, {
      roundDurationsS: [30, 45, 60],
      roundRestSeconds: [15, 20, 25],
    })

    expect(updated.roundDurationsS).toEqual([30, 45, 60])
    expect(updated.roundRestSeconds).toEqual([15, 20, 25])
    expect(updated.roundDurationsS).not.toBe(source.roundDurationsS)
    expect(() =>
      applyTemplateExercisePrescription(source, { roundDurationsS: [30, 45] }),
    ).toThrow(/exactly 3/i)
    expect(() =>
      applyTemplateExercisePrescription(source, { roundRestSeconds: [15, -1, 25] }),
    ).toThrow(/non-negative/i)

    const cleared = applyTemplateExercisePrescription(updated, { targetDurationS: null })
    expect(cleared.roundDurationsS).toBeNull()
    expect(cleared.roundRestSeconds).toBeNull()
  })

  it('replaces a template exercise without transferring exercise-specific advice', () => {
    const source = te({
      isFocus: true,
      supersetGroup: 2,
      targetDurationS: 30,
      tempoNotes: 'old cue',
      warmupSets: [{ reps: 5, weightKg: 40 }],
    })

    const updated = buildReplacedTemplateExercise(source, 'replacement')

    expect(updated).toMatchObject({
      id: source.id,
      templateId: source.templateId,
      exerciseId: 'replacement',
      orderIndex: source.orderIndex,
      isFocus: true,
      supersetGroup: 2,
      targetSets: source.targetSets,
      targetReps: source.targetReps,
      targetWeightKg: null,
      targetDurationS: null,
      tempoNotes: null,
      warmupSets: null,
      restSeconds: source.restSeconds,
    })
    expect(source.exerciseId).toBe(EXERCISES[0].id)
    expect(() => buildReplacedTemplateExercise(source, source.exerciseId)).toThrow(/differ/i)
    expect(() => buildReplacedTemplateExercise(source, '  ')).toThrow(/required/i)
  })

  it('builds a program update only when the session replacement still matches its source slot', () => {
    const source = te({
      targetDurationS: 30,
      roundDurationsS: [30, 30, 30],
      roundRestSeconds: [15, 15, 15],
      warmupSets: [{ reps: 5, weightKg: 40 }],
    })

    const updated = buildProgramReplacementFromWorkout(
      source,
      we({ exerciseId: 'replacement' }),
      source.exerciseId,
    )

    expect(updated).toMatchObject({
      id: source.id,
      templateId: source.templateId,
      exerciseId: 'replacement',
      orderIndex: source.orderIndex,
      targetSets: source.targetSets,
      targetReps: source.targetReps,
      targetWeightKg: null,
      targetDurationS: null,
      roundDurationsS: null,
      roundRestSeconds: null,
      warmupSets: null,
    })
    expect(() =>
      buildProgramReplacementFromWorkout(source, we({ exerciseId: source.exerciseId }), source.exerciseId),
    ).toThrow(/replaced/i)
    expect(() =>
      buildProgramReplacementFromWorkout(source, we({ exerciseId: 'replacement' }), 'other'),
    ).toThrow(/match/i)
  })
})

describe('Workout template JSON export/import', () => {
  beforeEach(() => {
    atomicDb.reset()
  })

  function templateExportFixture() {
    return {
      app: 'HypertrophyOS',
      kind: 'workout_template',
      version: 1,
      exportedAt: 2000,
      data: {
        template: tpl({
          id: 'wt_exported',
          name: '  Push Template  ',
          source: 'from_workout',
          sourceWorkoutId: 'w_remote',
          programId: 'prog_remote',
          programOrderIndex: 3,
          createdAt: 1000,
          updatedAt: 1500,
        }),
        templateExercises: [
          te({
            id: 'te_late',
            templateId: 'wt_exported',
            exerciseId: EXERCISES[1].id,
            orderIndex: 4,
            targetWeightKg: -5,
            minReps: 6,
            maxReps: 10,
            progressionMode: 'reps_first',
          }),
          te({
            id: 'te_early',
            templateId: 'wt_exported',
            exerciseId: EXERCISES[2].id,
            orderIndex: 1,
          }),
        ],
        customExercises: [] as unknown[],
      },
    }
  }

  async function seedPortableTemplate(
    customExercises: readonly ReturnType<typeof portableCustomExercise>[],
  ): Promise<string> {
    const template = tpl({
      id: 'wt_custom_validation',
      name: 'Custom validation template',
      source: 'manual',
      sourceWorkoutId: null,
    })
    await atomicDb.workoutTemplates.put(template)
    for (const [index, custom] of customExercises.entries()) {
      await atomicDb.customExercises.put(custom)
      await atomicDb.templateExercises.put(te({
        id: `te_custom_validation_${index}`,
        templateId: template.id,
        exerciseId: custom.id,
        orderIndex: index,
      }))
    }
    return template.id
  }

  it('normalizes a portable template file with backup-grade sanitation', () => {
    const exported = normalizeWorkoutTemplateExport(templateExportFixture())

    expect(exported.app).toBe('HypertrophyOS')
    expect(exported.kind).toBe('workout_template')
    expect(exported.version).toBe(1)
    expect(exported.exportedAt).toBe(2000)
    expect(exported.data.template.name).toBe('Push Template')
    expect(exported.data.templateExercises[0].targetWeightKg).toBeNull()
    expect(exported.data.templateExercises[0].minReps).toBe(6)
    expect(exported.data.templateExercises[0].maxReps).toBe(10)
    expect(exported.data.templateExercises[0].progressionMode).toBe('reps_first')
  })

  it('canonicalizes positive timed prescriptions during portable import normalization', () => {
    const fixture = templateExportFixture()
    fixture.data.templateExercises[0] = te({
      ...fixture.data.templateExercises[0],
      targetSets: 2,
      targetReps: 12,
      targetWeightKg: 80,
      setType: 'amrap',
      minReps: 8,
      maxReps: 12,
      progressionMode: 'weight_first',
      tempoNotes: '3-1-1',
      targetRir: 2,
      targetDurationS: 30,
      roundDurationsS: [30, 45],
      roundRestSeconds: [15, 20],
      warmupSets: [{ reps: 5, weightKg: 40 }],
    })

    const normalized = normalizeWorkoutTemplateExport(fixture).data.templateExercises[0]

    expect(normalized).toMatchObject({
      targetSets: 2,
      targetReps: null,
      targetWeightKg: null,
      setType: null,
      minReps: null,
      maxReps: null,
      progressionMode: null,
      tempoNotes: null,
      targetRir: null,
      targetDurationS: 30,
      roundDurationsS: [30, 45],
      roundRestSeconds: [15, 20],
      warmupSets: null,
    })
  })

  it('builds imported template records with fresh standalone ids and contiguous order', () => {
    const exported = normalizeWorkoutTemplateExport(templateExportFixture())
    const result = buildImportedTemplateRecords(exported, { now: 8000, makeId: idGen() })

    expect(result.template.id).toBe('wt_1')
    expect(result.template.name).toBe('Push Template')
    expect(result.template.source).toBe('manual')
    expect(result.template.sourceWorkoutId).toBeNull()
    expect(result.template.programId).toBeNull()
    expect(result.template.programOrderIndex).toBeNull()
    expect(result.template.createdAt).toBe(8000)
    expect(result.template.updatedAt).toBe(8000)

    expect(result.templateExercises.map((t) => t.id)).toEqual(['te_2', 'te_3'])
    expect(result.templateExercises.map((t) => t.templateId)).toEqual(['wt_1', 'wt_1'])
    expect(result.templateExercises.map((t) => t.orderIndex)).toEqual([0, 1])
    expect(result.templateExercises.map((t) => t.exerciseId)).toEqual([
      EXERCISES[2].id,
      EXERCISES[1].id,
    ])
    expect(result.templateExercises[1].minReps).toBe(6)
    expect(result.templateExercises[1].maxReps).toBe(10)
    expect(result.templateExercises[1].progressionMode).toBe('reps_first')
  })

  it('imports referenced custom exercise content with a fresh remapped id', () => {
    const fixture = templateExportFixture()
    const custom = portableCustomExercise()
    fixture.data.customExercises = [custom]
    fixture.data.templateExercises[0].exerciseId = custom.id

    const exported = normalizeWorkoutTemplateExport(fixture)
    const result = buildImportedTemplateRecords(exported, { now: 8000, makeId: idGen() })

    expect(result.customExercises).toMatchObject([
      { id: 'custom_2', name: 'Personal Export Press', isCustom: true, source: 'user' },
    ])
    expect(result.templateExercises.find((exercise) => exercise.exerciseId === 'custom_2')).toBeDefined()
    expect(result.templateExercises.some((exercise) => exercise.exerciseId === custom.id)).toBe(false)
  })

  it.each(portableCustomImportValidationCases)(
    'rejects %s before a portable template import writes anything',
    async (_name, mutate, error) => {
      const fixture = templateExportFixture()
      mutate(fixture.data as unknown as Record<string, unknown>)
      const before = await backupSourceSnapshot()

      await expect(importWorkoutTemplateJson(JSON.stringify(fixture))).rejects.toThrow(error)

      expect(await backupSourceSnapshot()).toEqual(before)
      expect(atomicDb.transactionTables).toEqual([])
    },
  )

  it('normalizes blank portable aliases away while preserving the usable aliases', () => {
    const fixture = templateExportFixture()
    const custom = portableCustomExercise()
    custom.aliases = ['   ', 'Useful Export Alias']
    fixture.data.customExercises = [custom]

    const normalized = normalizeWorkoutTemplateExport(fixture)

    expect(normalized.data.customExercises?.[0]?.aliases).toEqual(['Useful Export Alias'])
  })

  it.each([
    ['blank persisted name', (customExercises: ReturnType<typeof portableCustomExercise>[]) => {
      customExercises[0]!.name = '   '
    }, /must have a name/i],
    ['bundled persisted name', (customExercises: ReturnType<typeof portableCustomExercise>[]) => {
      customExercises[0]!.name = 'Pushups'
    }, /duplicates bundled exercise/i],
    ['duplicate persisted names', (customExercises: ReturnType<typeof portableCustomExercise>[]) => {
      customExercises.push(portableCustomExercise('custom_second_validation'))
      customExercises[1]!.name = customExercises[0]!.name
      customExercises[1]!.aliases = []
    }, /duplicate custom exercise name/i],
    ['alias matching another persisted custom name', (customExercises: ReturnType<typeof portableCustomExercise>[]) => {
      customExercises[0]!.name = 'First Persisted Press'
      const second = portableCustomExercise('custom_second_validation')
      second.name = 'Second Persisted Press'
      second.aliases = ['First Persisted Press']
      customExercises.push(second)
    }, /conflicts with a custom exercise name/i],
    ['duplicate persisted aliases', (customExercises: ReturnType<typeof portableCustomExercise>[]) => {
      customExercises[0]!.aliases = ['Shared Persisted Alias']
      const second = portableCustomExercise('custom_second_validation')
      second.name = 'Second Persisted Press'
      second.aliases = ['Shared Persisted Alias']
      customExercises.push(second)
    }, /duplicate custom exercise alias/i],
    ['alias matching a bundled exercise', (customExercises: ReturnType<typeof portableCustomExercise>[]) => {
      customExercises[0]!.aliases = ['Pushups']
    }, /matches bundled exercise/i],
  ] as const)(
    'rejects %s while exporting a portable custom definition',
    async (_name, mutate, error) => {
      const customExercises = [portableCustomExercise('custom_first_validation')]
      mutate(customExercises)
      const templateId = await seedPortableTemplate(customExercises)
      const before = await backupSourceSnapshot()

      await expect(exportWorkoutTemplateJson(templateId)).rejects.toThrow(error)

      expect(await backupSourceSnapshot()).toEqual(before)
    },
  )

  it('skips blank aliases while exporting a portable custom definition', async () => {
    const custom = portableCustomExercise('custom_blank_alias_validation')
    custom.aliases = ['   ', 'Kept Persisted Alias']
    const templateId = await seedPortableTemplate([custom])
    const before = await backupSourceSnapshot()

    const exported = JSON.parse(await exportWorkoutTemplateJson(templateId)) as {
      data: { customExercises: ReturnType<typeof portableCustomExercise>[] }
    }

    expect(exported.data.customExercises).toHaveLength(1)
    expect(exported.data.customExercises[0]?.aliases).toEqual(['   ', 'Kept Persisted Alias'])
    expect(await backupSourceSnapshot()).toEqual(before)
  })

  it('rejects a portable export row that does not retain the custom id prefix', async () => {
    const custom = portableCustomExercise('custom_proxy_validation')
    const template = tpl({
      id: 'wt_proxy_validation',
      name: 'Proxy validation template',
      source: 'manual',
      sourceWorkoutId: null,
    })
    await atomicDb.workoutTemplates.put(template)
    await atomicDb.templateExercises.put(te({
      id: 'te_proxy_validation',
      templateId: template.id,
      exerciseId: custom.id,
    }))
    const before = await backupSourceSnapshot()
    let idReads = 0
    const corrupt = new Proxy(custom, {
      get(target, property, receiver) {
        if (property === 'id') {
          idReads += 1
          return idReads === 1 ? custom.id : 'portable_id_without_prefix'
        }
        return Reflect.get(target, property, receiver)
      },
    })
    const read = vi.spyOn(atomicDb.customExercises, 'toArray')
      .mockResolvedValue([corrupt as unknown as AtomicMemoryRow])

    try {
      await expect(exportWorkoutTemplateJson(template.id)).rejects.toThrow(/custom_.*prefix/i)
    } finally {
      read.mockRestore()
    }

    expect(idReads).toBeGreaterThan(1)
    expect(await backupSourceSnapshot()).toEqual(before)
  })

  it('rejects a portable template custom exercise reference without its definition', () => {
    const fixture = templateExportFixture()
    fixture.data.templateExercises[0].exerciseId = 'custom_missing'

    expect(() => normalizeWorkoutTemplateExport(fixture)).toThrow(/missing custom exercise/i)
  })

  it('rejects an exercise that points outside the exported template', () => {
    const fixture = templateExportFixture()
    fixture.data.templateExercises[0].templateId = 'wt_other'

    expect(() => normalizeWorkoutTemplateExport(fixture)).toThrow(/different template/i)
  })

  it('rejects duplicate portable template exercise ids before import remapping', () => {
    const fixture = templateExportFixture()
    fixture.data.templateExercises.push({ ...fixture.data.templateExercises[0] })

    expect(() => normalizeWorkoutTemplateExport(fixture)).toThrow(/duplicate template exercise/i)
  })

  it('reports wrong files and invalid JSON clearly', () => {
    const wrongKind = templateExportFixture()
    wrongKind.kind = 'backup'
    expect(() => normalizeWorkoutTemplateExport(wrongKind)).toThrow(/wrong kind/i)

    const wrongVersion = templateExportFixture()
    wrongVersion.version = 2
    expect(() => normalizeWorkoutTemplateExport(wrongVersion)).toThrow(/unsupported.*template version/i)

    expect(() => parseWorkoutTemplateExportJson('{nope')).toThrow(/not valid JSON/i)
  })
})

describe('Program JSON export/import', () => {
  beforeEach(() => {
    atomicDb.reset()
  })

  function programExportFixture() {
    return {
      app: 'HypertrophyOS',
      kind: 'program',
      version: 1,
      exportedAt: 7000,
      data: {
        program: {
          id: 'prog_old',
          name: '  Program  ',
          notes: null,
          status: 'active',
          source: 'manual',
          cycleCount: 4,
          currentCycleIndex: 2,
          currentTemplateIndex: 1,
          workoutsPerWeek: 3,
          scheduleDays: [1, 3, 5],
          sessionDurationMin: 45,
          trainingSplit: 'upper_lower',
          goal: 'build_muscle',
          focusExerciseIds: [] as string[],
          gymProfileId: null,
          deloadMode: 'none',
          createdAt: 1000,
          updatedAt: 2000,
        },
        workoutTemplates: [
          tpl({ id: 'wt_second', name: 'Lower', programId: 'prog_old', programOrderIndex: 1 }),
          tpl({ id: 'wt_first', name: 'Upper', programId: 'prog_old', programOrderIndex: 0 }),
        ],
        templateExercises: [
          te({ id: 'te_second', templateId: 'wt_second', orderIndex: 0, exerciseId: EXERCISES[1].id }),
          te({ id: 'te_first', templateId: 'wt_first', orderIndex: 0, exerciseId: EXERCISES[0].id }),
        ],
        programCycleOverrides: [
          {
            id: 'pco_old',
            programId: 'prog_old',
            cycleIndex: 2,
            templateExerciseId: 'te_first',
            exerciseId: null as string | null,
            targetSets: 4,
            targetReps: 8,
            targetWeightKg: 65,
            setType: null,
            minReps: null,
            maxReps: null,
            progressionMode: null,
            tempoNotes: null,
            targetRir: null,
            targetDurationS: null,
            roundDurationsS: null,
            roundRestSeconds: null,
            restSeconds: 120,
            createdAt: 3000,
            updatedAt: 4000,
          },
        ],
        customExercises: [] as unknown[],
      },
    }
  }

  it('normalizes a portable program export', () => {
    const exported = normalizeProgramExport(programExportFixture())
    expect(exported.kind).toBe('program')
    expect(exported.data.program.name).toBe('Program')
    expect(exported.data.program.focusMuscleTargets).toEqual([])
    expect(exported.data.program.deprioritizedMuscleGroupIds).toEqual([])
    expect(exported.data.program.focusExerciseIds).toEqual([])
    expect(exported.data.workoutTemplates).toHaveLength(2)
    expect(exported.data.workoutTemplates.every((template) => template.isRestDay === false)).toBe(true)
    expect(exported.data.templateExercises).toHaveLength(2)
    expect(exported.data.programCycleOverrides).toHaveLength(1)
    expect(exported.data.programCycleOverrides?.[0]?.exerciseId).toBeNull()
  })

  it('defaults optional pack fields, drops unknown data, and leaves the source object untouched', () => {
    const fixture = programExportFixture()
    const program = fixture.data.program as unknown as Record<string, unknown>
    const override = fixture.data.programCycleOverrides[0] as unknown as Record<string, unknown>
    delete program.focusExerciseIds
    delete program.deloadMode
    delete override.exerciseId
    ;(fixture as unknown as Record<string, unknown>).unknownRoot = { overwrite: true }
    ;(fixture.data as unknown as Record<string, unknown>).unknownData = ['ignored']
    program.unknownProgramField = 'ignored'
    ;(fixture.data.workoutTemplates[0] as unknown as Record<string, unknown>).unknownTemplateField = true
    ;(fixture.data.templateExercises[0] as unknown as Record<string, unknown>).unknownSlotField = 999
    override.unknownOverrideField = 'ignored'
    const before = structuredClone(fixture)

    const exported = normalizeProgramExport(fixture)

    expect(exported.data.program).toMatchObject({
      revision: 0,
      focusMuscleTargets: [],
      deprioritizedMuscleGroupIds: [],
      focusExerciseIds: [],
      deloadMode: 'none',
    })
    expect(exported.data.workoutTemplates.every((template) =>
      template.programRevision === 0 && template.isRestDay === false
    )).toBe(true)
    expect(exported.data.programCycleOverrides?.[0]?.exerciseId).toBeNull()
    expect(exported).not.toHaveProperty('unknownRoot')
    expect(exported.data).not.toHaveProperty('unknownData')
    expect(exported.data.program).not.toHaveProperty('unknownProgramField')
    expect(exported.data.workoutTemplates[0]).not.toHaveProperty('unknownTemplateField')
    expect(exported.data.templateExercises[0]).not.toHaveProperty('unknownSlotField')
    expect(exported.data.programCycleOverrides?.[0]).not.toHaveProperty('unknownOverrideField')
    expect(fixture).toEqual(before)
  })

  it('defaults an omitted cycle-override collection for legacy program packs', () => {
    const fixture = programExportFixture()
    delete (fixture.data as unknown as Record<string, unknown>).programCycleOverrides

    expect(normalizeProgramExport(fixture).data.programCycleOverrides).toEqual([])
  })

  it('preserves valid rest slots and rejects exercise rows under them', () => {
    const fixture = programExportFixture()
    fixture.data.workoutTemplates = [
      tpl({ id: 'wt_rest', name: 'Recovery', programId: 'prog_old', programOrderIndex: 0, isRestDay: true }),
      tpl({ id: 'wt_training', name: 'Upper', programId: 'prog_old', programOrderIndex: 1 }),
    ]
    fixture.data.templateExercises = [
      te({ id: 'te_training', templateId: 'wt_training', orderIndex: 0 }),
    ]
    fixture.data.programCycleOverrides = []
    const exported = normalizeProgramExport(fixture)
    expect(exported.data.workoutTemplates[0].isRestDay).toBe(true)
    expect(exported.data.templateExercises).toHaveLength(1)

    fixture.data.templateExercises = [
      te({ id: 'te_rest', templateId: 'wt_rest', orderIndex: 0 }),
      te({ id: 'te_training', templateId: 'wt_training', orderIndex: 0 }),
    ]
    expect(() => normalizeProgramExport(fixture)).toThrow(/rest day.*cannot contain exercises/i)
  })

  it('imports a portable program with fresh local ids and library status', () => {
    const exported = normalizeProgramExport(programExportFixture())
    const result = buildImportedProgramRecords(exported, { now: 9000, makeId: idGen() })

    expect(result.program).toMatchObject({
      id: 'prog_1',
      name: 'Program',
      status: 'library',
      source: 'imported',
      currentCycleIndex: 0,
      currentTemplateIndex: 0,
      createdAt: 9000,
      updatedAt: 9000,
    })
    expect(result.workoutTemplates.map((template) => template.id)).toEqual(['wt_2', 'wt_3'])
    expect(result.workoutTemplates.map((template) => template.name)).toEqual(['Upper', 'Lower'])
    expect(result.workoutTemplates.map((template) => template.programId)).toEqual(['prog_1', 'prog_1'])
    expect(result.workoutTemplates.map((template) => template.programOrderIndex)).toEqual([0, 1])
    expect(result.templateExercises.map((exercise) => exercise.id)).toEqual(['te_4', 'te_5'])
    expect(result.templateExercises.map((exercise) => exercise.templateId)).toEqual(['wt_2', 'wt_3'])
    expect(result.programCycleOverrides).toMatchObject([
      {
        id: 'pco_6',
        programId: 'prog_1',
        cycleIndex: 2,
        templateExerciseId: 'te_4',
        targetSets: 4,
        restSeconds: 120,
      },
    ])
  })

  it('rejects empty packs and incomplete training days before import can write', async () => {
    const existing = atomicProgramRecord({ id: 'prog-existing', name: 'Keep me' })
    await atomicDb.programs.put(existing)

    const empty = programExportFixture()
    empty.data.workoutTemplates = []
    empty.data.templateExercises = []
    empty.data.programCycleOverrides = []
    await expect(importProgramJson(JSON.stringify(empty))).rejects.toThrow(/at least one program day/i)

    const incomplete = programExportFixture()
    incomplete.data.templateExercises = incomplete.data.templateExercises.filter(
      (exercise) => exercise.templateId === 'wt_first',
    )
    incomplete.data.programCycleOverrides = []
    await expect(importProgramJson(JSON.stringify(incomplete))).rejects.toThrow(
      /training day.*at least one exercise/i,
    )

    expect(await atomicDb.programs.toArray()).toEqual([existing])
    expect(await atomicDb.workoutTemplates.count()).toBe(0)
    expect(await atomicDb.templateExercises.count()).toBe(0)
    expect(await atomicDb.programCycleOverrides.count()).toBe(0)
    expect(atomicDb.transactionTables).toEqual([])
  })

  it('imports additively across source-id collisions and clears the foreign gym link', async () => {
    const localProgram = atomicProgramRecord({ id: 'prog_old', name: 'Local source' })
    const localTemplate = tpl({
      id: 'wt_first',
      name: 'Local day',
      source: 'manual',
      sourceWorkoutId: null,
      programId: localProgram.id,
      programOrderIndex: 0,
      programRevision: 0,
    })
    const localSlot = te({ id: 'te_first', templateId: localTemplate.id })
    const localOverride = buildProgramCycleOverrideRecord(
      localProgram.id,
      0,
      localSlot.id,
      localSlot,
      { now: 10, makeId: () => 'pco_old' },
    )
    await atomicDb.programs.put(localProgram)
    await atomicDb.workoutTemplates.put(localTemplate)
    await atomicDb.templateExercises.put(localSlot)
    await atomicDb.programCycleOverrides.put(localOverride)
    const before = await programSourceSnapshot()
    const fixture = programExportFixture()
    ;(fixture.data.program as unknown as Record<string, unknown>).gymProfileId =
      'gp_from_another_device'

    const importedId = await importProgramJson(JSON.stringify(fixture))

    expect(importedId).not.toBe(localProgram.id)
    expect(await atomicDb.programs.get(localProgram.id)).toEqual(before.programs[0])
    expect(await atomicDb.workoutTemplates.get(localTemplate.id)).toEqual(before.workoutTemplates[0])
    expect(await atomicDb.templateExercises.get(localSlot.id)).toEqual(before.templateExercises[0])
    expect(await atomicDb.programCycleOverrides.get(localOverride.id)).toEqual(
      before.programCycleOverrides[0],
    )
    expect(await atomicDb.programs.get(importedId)).toMatchObject({
      status: 'library',
      source: 'imported',
      gymProfileId: null,
    })
  })

  it('rejects a generated local-id collision instead of overwriting an existing program', async () => {
    const existing = atomicProgramRecord({ id: 'prog_collision', name: 'Do not overwrite' })
    await atomicDb.programs.put(existing)
    let sequence = 0
    idControl.make = (prefix) => prefix === 'prog' ? existing.id : `${prefix}_fresh_${++sequence}`

    await expect(importProgramJson(JSON.stringify(programExportFixture()))).rejects.toThrow(
      /already exists/i,
    )

    expect(await atomicDb.programs.toArray()).toEqual([existing])
    expect(await atomicDb.workoutTemplates.count()).toBe(0)
    expect(await atomicDb.templateExercises.count()).toBe(0)
    expect(await atomicDb.programCycleOverrides.count()).toBe(0)
  })

  it('rolls back every imported source row after a late pack write failure', async () => {
    const existing = atomicProgramRecord({ id: 'prog-existing', name: 'Keep me' })
    await atomicDb.programs.put(existing)
    const before = await programSourceSnapshot()
    atomicDb.failNext('programCycleOverrides', 'bulkAdd')

    await expect(importProgramJson(JSON.stringify(programExportFixture()))).rejects.toThrow(
      /injected programCycleOverrides\.bulkAdd failure/i,
    )

    expect(await programSourceSnapshot()).toEqual(before)
    expect(atomicTransactionTables()).toEqual([
      'programs',
      'workoutTemplates',
      'templateExercises',
      'programCycleOverrides',
      'customExercises',
    ])
  })

  it('imports custom program slots, cycle replacements, and focus intent as one remapped definition', () => {
    const fixture = programExportFixture()
    const custom = portableCustomExercise()
    fixture.data.customExercises = [custom]
    fixture.data.program.focusExerciseIds = [custom.id]
    fixture.data.templateExercises[0].exerciseId = custom.id
    fixture.data.programCycleOverrides[0].exerciseId = custom.id

    const exported = normalizeProgramExport(fixture)
    const result = buildImportedProgramRecords(exported, { now: 9000, makeId: idGen() })

    expect(result.customExercises).toMatchObject([
      { id: 'custom_2', name: 'Personal Export Press', isCustom: true, source: 'user' },
    ])
    expect(result.program.focusExerciseIds).toEqual(['custom_2'])
    expect(result.templateExercises.some((exercise) => exercise.exerciseId === 'custom_2')).toBe(true)
    expect(result.programCycleOverrides[0]?.exerciseId).toBe('custom_2')
    expect(result.templateExercises.some((exercise) => exercise.exerciseId === custom.id)).toBe(false)
  })

  it.each(portableCustomImportValidationCases)(
    'rejects %s before a portable program import writes anything',
    async (_name, mutate, error) => {
      const fixture = programExportFixture()
      mutate(fixture.data as unknown as Record<string, unknown>)
      const before = await backupSourceSnapshot()

      await expect(importProgramJson(JSON.stringify(fixture))).rejects.toThrow(error)

      expect(await backupSourceSnapshot()).toEqual(before)
      expect(atomicDb.transactionTables).toEqual([])
    },
  )

  it('round-trips program emphasis in portable exports while keeping legacy links fresh', () => {
    const base = programExportFixture()
    const fixture = {
      ...base,
      data: {
        ...base.data,
        program: {
          ...base.data.program,
          focusMuscleTargets: [
            { muscleGroupId: 9, points: 3 },
            { muscleGroupId: 1, points: 4 },
          ],
          deprioritizedMuscleGroupIds: [1, 4, 5, 6, 7, 8],
          focusExerciseIds: ['  bench  ', 'bench', 'squat', 'deadlift', 'press'],
        },
      },
    }
    const exported = normalizeProgramExport(fixture)
    expect(exported.data.program.focusMuscleTargets).toEqual([
      { muscleGroupId: 1, points: 2 },
      { muscleGroupId: 9, points: 3 },
    ])
    expect(exported.data.program.deprioritizedMuscleGroupIds).toEqual([4, 5, 6, 7, 8])
    expect(exported.data.program.focusExerciseIds).toEqual(['bench', 'squat', 'deadlift'])

    const imported = buildImportedProgramRecords(exported, { now: 9000, makeId: idGen() })
    expect(imported.program.focusMuscleTargets).toEqual([
      { muscleGroupId: 1, points: 2 },
      { muscleGroupId: 9, points: 3 },
    ])
    expect(imported.program.deprioritizedMuscleGroupIds).toEqual([4, 5, 6, 7, 8])
    expect(imported.program.focusExerciseIds).toEqual(['bench', 'squat', 'deadlift'])
  })

  it('rejects malformed portable program exports', () => {
    const wrongProgram = programExportFixture()
    wrongProgram.data.workoutTemplates[0].programId = 'other'
    expect(() => normalizeProgramExport(wrongProgram)).toThrow(/different program/i)

    const missingTemplate = programExportFixture()
    missingTemplate.data.templateExercises[0].templateId = 'missing'
    expect(() => normalizeProgramExport(missingTemplate)).toThrow(/missing template/i)

    const wrongKind = { ...programExportFixture(), kind: 'workout_template' }
    expect(() => normalizeProgramExport(wrongKind)).toThrow(/wrong kind/i)

    const wrongVersion = { ...programExportFixture(), version: 99 }
    expect(() => normalizeProgramExport(wrongVersion)).toThrow(/unsupported.*program version/i)

    expect(() => parseProgramExportJson('{nope')).toThrow(/not valid JSON/i)
  })

  it.each([
    ['workoutTemplates', 'workoutTemplates must be an array', (fixture: ReturnType<typeof programExportFixture>) => {
      ;(fixture.data as unknown as Record<string, unknown>).workoutTemplates = null
    }],
    ['templateExercises', 'templateExercises must be an array', (fixture: ReturnType<typeof programExportFixture>) => {
      ;(fixture.data as unknown as Record<string, unknown>).templateExercises = {}
    }],
    ['programCycleOverrides', 'programCycleOverrides must be an array', (fixture: ReturnType<typeof programExportFixture>) => {
      ;(fixture.data as unknown as Record<string, unknown>).programCycleOverrides = {}
    }],
  ])('rejects a non-array %s collection before import', (_label, message, mutate) => {
    const fixture = programExportFixture()
    mutate(fixture)

    expect(() => normalizeProgramExport(fixture)).toThrow(new RegExp(message, 'i'))
  })

  it('rejects program revision and cycle links that do not belong to the exported graph', () => {
    const mismatchedRevision = programExportFixture()
    ;(mismatchedRevision.data.workoutTemplates[0] as unknown as Record<string, unknown>).programRevision = 1
    expect(() => normalizeProgramExport(mismatchedRevision)).toThrow(/different program revision/i)

    const wrongProgram = programExportFixture()
    ;(wrongProgram.data.programCycleOverrides[0] as unknown as Record<string, unknown>).programId = 'other'
    expect(() => normalizeProgramExport(wrongProgram)).toThrow(/different program/i)

    const invalidCycle = programExportFixture()
    ;(invalidCycle.data.programCycleOverrides[0] as unknown as Record<string, unknown>).cycleIndex = 4
    expect(() => normalizeProgramExport(invalidCycle)).toThrow(/invalid cycle/i)

    const missingSlot = programExportFixture()
    ;(missingSlot.data.programCycleOverrides[0] as unknown as Record<string, unknown>).templateExerciseId = 'missing'
    expect(() => normalizeProgramExport(missingSlot)).toThrow(/missing template exercise/i)
  })

  it('rejects a portable program custom reference without its definition', () => {
    const fixture = programExportFixture()
    fixture.data.programCycleOverrides[0].exerciseId = 'custom_missing'

    expect(() => normalizeProgramExport(fixture)).toThrow(/missing custom exercise/i)
  })

  it('rejects a focus-lift custom reference without its definition', () => {
    const fixture = programExportFixture()
    fixture.data.program.focusExerciseIds = ['custom_missing']

    expect(() => normalizeProgramExport(fixture)).toThrow(/missing custom exercise/i)
  })

  it('rejects duplicate portable program source ids before import remapping', () => {
    const duplicateTemplate = programExportFixture()
    duplicateTemplate.data.workoutTemplates.push({ ...duplicateTemplate.data.workoutTemplates[0] })
    expect(() => normalizeProgramExport(duplicateTemplate)).toThrow(/duplicate program template/i)

    const duplicateExercise = programExportFixture()
    duplicateExercise.data.templateExercises.push({ ...duplicateExercise.data.templateExercises[0] })
    expect(() => normalizeProgramExport(duplicateExercise)).toThrow(/duplicate program template exercise/i)

    const duplicateOverride = programExportFixture()
    duplicateOverride.data.programCycleOverrides.push({
      ...duplicateOverride.data.programCycleOverrides[0],
    })
    expect(() => normalizeProgramExport(duplicateOverride)).toThrow(/duplicate program cycle override/i)
  })
})

describe('custom exercise name matching', () => {
  it('allows unique aliases and rejects canonical or bundled-name collisions', () => {
    const unique = buildCustomExerciseRecord(
      {
        name: 'Personal Landmine Press',
        aliases: ['My Landmine Press'],
        level: 'intermediate',
        mechanic: 'compound',
        primaryMuscleGroupId: 2,
      },
      'custom_personal_landmine_press',
    )
    expect(() => assertCustomExerciseNamesAvailable(unique)).not.toThrow()

    const bundledAlias = buildCustomExerciseRecord(
      {
        name: 'Personal Push Variation',
        aliases: ['Pushups'],
        level: 'beginner',
        mechanic: 'compound',
        primaryMuscleGroupId: 1,
      },
      'custom_personal_push_variation',
    )
    expect(() => assertCustomExerciseNamesAvailable(bundledAlias)).toThrow(/alternate name/i)

    const bundledCanonical = { ...bundledAlias, name: 'Pushups', aliases: [] }
    expect(() => assertCustomExerciseNamesAvailable(bundledCanonical)).toThrow(/name already exists/i)
  })
})

describe('HypertrophyOS JSON backup', () => {
  beforeEach(() => {
    atomicDb.reset()
  })

  function backupFixture() {
    return {
      app: 'HypertrophyOS',
      version: 1,
      exportedAt: 2000,
      data: {
        settings: {
          id: 'singleton',
          units: 'lb',
          defaultRestSeconds: 4000,
          bodyweightKg: 1200,
          onboardingCompletedAt: 1234,
        },
        planConfig: {
          id: 'singleton',
          workoutsPerWeek: 20,
          scheduleDays: [5, 1, 1, 99],
          sessionDurationMin: 5,
          experience: 'intermediate',
          trainingSplit: 'push_pull_legs',
          goal: 'build_muscle',
          fitnessDiscipline: 'powerlifting',
          exerciseVariability: 'balanced',
          focusExercisesEnabled: true,
          focusExerciseIds: ['  focus-a  ', 'focus-a', '', 'focus-b', 'focus-c', 'focus-d'],
          warmupSetsEnabled: true,
          circuitsSupersetsEnabled: false,
          timedIntervalsEnabled: true,
          cardioEnabled: true,
          stretchingEnabled: false,
          equipment: ['dumbbell', 'dumbbell', ' '],
          bodyweightOnly: false,
          focusMuscleTargets: [
            { muscleGroupId: 2, points: 3 },
            { muscleGroupId: 1, points: 4 },
            { muscleGroupId: 2, points: 1 },
            { muscleGroupId: 99, points: 1 },
          ],
          deprioritizedMuscleGroupIds: [1, 3, 3, 4, 5, 6, 7],
          limitationTags: ['avoid_impact', 'avoid_overhead', 'avoid_impact'],
          limitationNotes: '  cranky knee  ',
          loadingIncrementKg: 0.1,
          availableWeightsKg: [20, 20, -5, 30.1234, 1001],
          dumbbellWeightsKg: [10, 10, -1, 12.1234],
          kettlebellWeightsKg: [16, 24, 16],
          cableWeightsKg: [2.5, 5, 5],
          machineWeightsKg: [30, 40, 30],
          bandResistanceKg: [5, 5, -1, 7.1234],
          machineStationProfiles: [
            {
              id: 'station-row',
              name: '  Row station ',
              exerciseIds: ['machine-row', 'machine-row'],
              availableWeightsKg: [7.5, 12.5, 7.5],
              loadingIncrementKg: 1.25,
            },
          ],
          barWeightKg: 0.5,
          availablePlatesKg: [20, 20, -5, 101, 10.1234],
        },
        workouts: [
          {
            id: 'w_backup',
            name: 'Backup Workout',
            status: 'completed',
            source: 'manual',
            startedAt: 1000,
            completedAt: 1500,
          },
        ],
        workoutExercises: [
          {
            id: 'we_backup',
            workoutId: 'w_backup',
            exerciseId: EXERCISES[0].id,
            orderIndex: 0,
            isFocus: false,
            supersetGroup: null,
            targetSets: 3,
            targetReps: 10,
            targetWeightKg: null,
            minReps: 6,
            maxReps: 10,
            progressionMode: 'weight_first',
            restSeconds: 90,
            progressionAction: 'add_reps',
            progressionReasons: ['All sets met the target.'],
          },
        ],
        exerciseSets: [
          {
            id: 's_backup',
            workoutExerciseId: 'we_backup',
            setIndex: 0,
            reps: -5,
            weightKg: 60,
            durationS: null,
            distanceM: null,
            incline: null,
            resistance: null,
            isWarmup: false,
            note: 'felt good',
            multiplier: 0,
            rir: 15,
            hitFailure: true,
            loggedAt: 1500,
          },
        ],
        bodyMetrics: [
          {
            id: 'bm_backup',
            loggedAt: 900,
            bodyweightKg: 82,
            bodyFatPct: 101,
            chestCm: null,
            waistCm: 84,
            hipsCm: null,
            armCm: null,
            thighCm: null,
            note: 'check-in',
          },
        ],
      },
    }
  }

  it('rejects wrong-format, malformed, missing-required, and malformed optional backups', async () => {
    const wrongFormat = backupFixture()
    wrongFormat.app = 'OtherApp'
    expect(() => normalizeHypertrophyOSBackup(wrongFormat)).toThrow(/not a HypertrophyOS file/i)
    expect(() => parseHypertrophyOSBackupJson('{nope')).toThrow(/not valid JSON/i)

    for (const key of [
      'settings',
      'planConfig',
      'workouts',
      'workoutExercises',
      'exerciseSets',
      'bodyMetrics',
    ]) {
      const missing = backupFixture()
      delete (missing.data as Record<string, unknown>)[key]
      expect(() => normalizeHypertrophyOSBackup(missing)).toThrow(
        new RegExp(`backup\\.data\\.${key}`),
      )
    }

    const malformedOptional = backupFixture()
    ;(malformedOptional.data as Record<string, unknown>).progressPhotos = null
    expect(() => normalizeHypertrophyOSBackup(malformedOptional)).toThrow(
      /backup\.data\.progressPhotos must be an array/i,
    )

    const oldWorkout = atomicWorkoutRecord({ id: 'w-before-invalid-backup' })
    await atomicDb.workouts.put(oldWorkout)
    await expect(restoreHypertrophyOSBackup(JSON.stringify(wrongFormat))).rejects.toThrow(
      /not a HypertrophyOS file/i,
    )
    await expect(restoreHypertrophyOSBackup('{nope')).rejects.toThrow(/not valid JSON/i)
    expect(await atomicDb.workouts.toArray()).toEqual([oldWorkout])
    expect(atomicTransactionTables()).toEqual([])
  })

  it('round-trips an older backup with omitted optional arrays into current empty arrays', async () => {
    const restored = await restoreHypertrophyOSBackup(JSON.stringify(backupFixture()))
    expect(restored).toMatchObject({
      workoutsRestored: 1,
      workoutExercisesRestored: 1,
      setsRestored: 1,
      setSegmentsRestored: 0,
      bodyMetricsRestored: 1,
      progressPhotosRestored: 0,
      programsRestored: 0,
      templatesRestored: 0,
      customExercisesRestored: 0,
    })

    const exported = JSON.parse(await exportHypertrophyOSBackup()) as {
      version: number
      data: Record<string, unknown>
    }
    expect(exported.version).toBe(9)
    for (const key of [
      'exerciseSetSegments',
      'progressPhotos',
      'gymProfiles',
      'gymEquipment',
      'programs',
      'workoutTemplates',
      'templateExercises',
      'programCycleOverrides',
      'exerciseFeedback',
      'customExercises',
    ]) {
      expect(exported.data[key]).toEqual([])
    }
    expect(exported.data.workouts).toEqual([
      expect.objectContaining({ id: 'w_backup', source: 'manual' }),
    ])
    expect(exported.data.exerciseSets).toEqual([
      expect.objectContaining({ id: 's_backup', workoutExerciseId: 'we_backup' }),
    ])
  })

  it('orders every populated export array by its documented stable keys', async () => {
    await atomicDb.workouts.bulkPut([
      atomicWorkoutRecord({ id: 'w-started', startedAt: 100, completedAt: null }),
      atomicWorkoutRecord({ id: 'w-zero-b', startedAt: null, completedAt: null }),
      atomicWorkoutRecord({ id: 'w-completed', startedAt: null, completedAt: 100 }),
      atomicWorkoutRecord({ id: 'w-zero-a', startedAt: null, completedAt: null, generationReasons: undefined }),
    ])
    await atomicDb.workoutExercises.bulkPut([
      we({ id: 'we-z', workoutId: 'w-z', orderIndex: 0 }),
      { ...we({ id: 'we-c', workoutId: 'w-a', orderIndex: 1 }), selectionReasons: undefined },
      we({ id: 'we-a', workoutId: 'w-a', orderIndex: 2 }),
      we({ id: 'we-b', workoutId: 'w-a', orderIndex: 1 }),
    ])
    await atomicDb.exerciseSets.bulkPut([
      loggedSet({ id: 'set-last', workoutExerciseId: 'we-z', loggedAt: 20 }),
      loggedSet({ id: 'set-c', workoutExerciseId: 'we-b', setIndex: 1, loggedAt: 10 }),
      loggedSet({ id: 'set-a', workoutExerciseId: 'we-a', setIndex: 1, loggedAt: 10 }),
      loggedSet({ id: 'set-b', workoutExerciseId: 'we-a', setIndex: 1, loggedAt: 10 }),
    ])
    await atomicDb.exerciseSetSegments.bulkPut([
      { id: 'segment-c', exerciseSetId: 'set-b', segmentIndex: 0, reps: 4, weightKg: 20, partialReps: null, rir: null, hitFailure: false, restSeconds: null, loggedAt: 10 },
      { id: 'segment-b', exerciseSetId: 'set-a', segmentIndex: 1, reps: 4, weightKg: 20, partialReps: null, rir: null, hitFailure: false, restSeconds: null, loggedAt: 10 },
      { id: 'segment-z', exerciseSetId: 'set-a', segmentIndex: 0, reps: 4, weightKg: 20, partialReps: null, rir: null, hitFailure: false, restSeconds: null, loggedAt: 10 },
      { id: 'segment-a', exerciseSetId: 'set-a', segmentIndex: 0, reps: 4, weightKg: 20, partialReps: null, rir: null, hitFailure: false, restSeconds: null, loggedAt: 10 },
    ])
    await atomicDb.bodyMetrics.bulkPut([
      { id: 'bm-b', loggedAt: 10, bodyweightKg: 80, bodyFatPct: null, chestCm: null, waistCm: null, hipsCm: null, armCm: null, thighCm: null, note: null },
      { id: 'bm-c', loggedAt: 20, bodyweightKg: 80, bodyFatPct: null, chestCm: null, waistCm: null, hipsCm: null, armCm: null, thighCm: null, note: null },
      { id: 'bm-a', loggedAt: 10, bodyweightKg: 80, bodyFatPct: null, chestCm: null, waistCm: null, hipsCm: null, armCm: null, thighCm: null, note: null },
    ])
    await atomicDb.progressPhotos.bulkPut([
      { id: 'pp-b', takenAt: 10, pose: 'front', imageDataUrl: 'data:image/png;base64,b', note: null, createdAt: 1 },
      { id: 'pp-a', takenAt: 10, pose: 'front', imageDataUrl: 'data:image/png;base64,a', note: null, createdAt: 1 },
      { id: 'pp-c', takenAt: 20, pose: 'front', imageDataUrl: 'data:image/png;base64,c', note: null, createdAt: 1 },
    ])

    const gymProfile = (id: string, updatedAt: number, includeBand = true) => ({
      id,
      name: id,
      bodyweightOnly: false,
      loadingIncrementKg: 1,
      availableWeightsKg: [],
      dumbbellWeightsKg: [],
      kettlebellWeightsKg: [],
      cableWeightsKg: [],
      machineWeightsKg: [],
      ...(includeBand ? { bandResistanceKg: [5] } : {}),
      barWeightKg: 20,
      availablePlatesKg: [],
      createdAt: 1,
      updatedAt,
    })
    await atomicDb.gymProfiles.bulkPut([
      gymProfile('gp-b', 20),
      gymProfile('gp-c', 10),
      gymProfile('gp-a', 10, false),
    ])
    await atomicDb.gymEquipment.bulkPut([
      { id: 'ge-c', gymProfileId: 'gp-b', equipment: 'dumbbell' },
      { id: 'ge-b', gymProfileId: 'gp-a', equipment: 'dumbbell' },
      { id: 'ge-a', gymProfileId: 'gp-a', equipment: 'dumbbell' },
      { id: 'ge-d', gymProfileId: 'gp-a', equipment: 'machine' },
    ])
    await atomicDb.programs.bulkPut([
      atomicProgramRecord({ id: 'prog-b', updatedAt: 20 }),
      atomicProgramRecord({ id: 'prog-c', updatedAt: 10 }),
      atomicProgramRecord({ id: 'prog-a', updatedAt: 10 }),
    ])
    await atomicDb.workoutTemplates.bulkPut([
      tpl({ id: 'wt-b', updatedAt: 20 }),
      tpl({ id: 'wt-c', updatedAt: 10 }),
      tpl({ id: 'wt-a', updatedAt: 10 }),
    ])
    await atomicDb.templateExercises.bulkPut([
      te({ id: 'te-c', templateId: 'wt-b', orderIndex: 0 }),
      te({ id: 'te-b', templateId: 'wt-a', orderIndex: 1 }),
      te({ id: 'te-a', templateId: 'wt-a', orderIndex: 1 }),
      te({ id: 'te-d', templateId: 'wt-a', orderIndex: 2 }),
    ])
    await atomicDb.programCycleOverrides.bulkPut([
      { id: 'pco-d', programId: 'prog-b', cycleIndex: 1, templateExerciseId: 'te-b' },
      { id: 'pco-c', programId: 'prog-a', cycleIndex: 1, templateExerciseId: 'te-b' },
      { id: 'pco-b', programId: 'prog-a', cycleIndex: 1, templateExerciseId: 'te-a' },
      { id: 'pco-a', programId: 'prog-a', cycleIndex: 1, templateExerciseId: 'te-a' },
    ])
    await atomicDb.exerciseFeedback.bulkPut([
      { id: 'feedback-z', exerciseId: 'exercise-z', rating: null, recommendation: null, updatedAt: 20 },
      { id: 'feedback-b', exerciseId: 'exercise-b', rating: null, recommendation: null, updatedAt: 10 },
      { id: 'feedback-a', exerciseId: 'exercise-a', rating: null, recommendation: null, updatedAt: 10 },
    ])
    await atomicDb.customExercises.bulkPut([
      portableCustomExercise('custom_export_b'),
      portableCustomExercise('custom_export_a'),
    ])

    const exported = JSON.parse(await exportHypertrophyOSBackup()) as {
      data: Record<string, unknown>
    }
    const ids = (key: string) => (exported.data[key] as { id: string }[]).map((row) => row.id)

    expect(exported.data.settings).toEqual(DEFAULT_SETTINGS)
    expect(exported.data.planConfig).toEqual(DEFAULT_PLAN)
    expect(ids('workouts')).toEqual(['w-zero-a', 'w-zero-b', 'w-completed', 'w-started'])
    expect((exported.data.workouts as { id: string; generationReasons: string[] }[])[0]?.generationReasons).toEqual([])
    expect(ids('workoutExercises')).toEqual(['we-b', 'we-c', 'we-a', 'we-z'])
    expect((exported.data.workoutExercises as { id: string; selectionReasons: string[] }[])[1]?.selectionReasons).toEqual([])
    expect(ids('exerciseSets')).toEqual(['set-a', 'set-b', 'set-c', 'set-last'])
    expect(ids('exerciseSetSegments')).toEqual(['segment-a', 'segment-z', 'segment-b', 'segment-c'])
    expect(ids('bodyMetrics')).toEqual(['bm-a', 'bm-b', 'bm-c'])
    expect(ids('progressPhotos')).toEqual(['pp-a', 'pp-b', 'pp-c'])
    expect(ids('gymProfiles')).toEqual(['gp-a', 'gp-c', 'gp-b'])
    expect((exported.data.gymProfiles as { id: string; bandResistanceKg: number[] }[])[0]?.bandResistanceKg).toEqual([])
    expect(ids('gymEquipment')).toEqual(['ge-a', 'ge-b', 'ge-d', 'ge-c'])
    expect(ids('programs')).toEqual(['prog-a', 'prog-c', 'prog-b'])
    expect(ids('workoutTemplates')).toEqual(['wt-a', 'wt-c', 'wt-b'])
    expect(ids('templateExercises')).toEqual(['te-a', 'te-b', 'te-d', 'te-c'])
    expect(ids('programCycleOverrides')).toEqual(['pco-a', 'pco-b', 'pco-c', 'pco-d'])
    expect(ids('exerciseFeedback')).toEqual(['feedback-a', 'feedback-b', 'feedback-z'])
    expect(ids('customExercises')).toEqual(['custom_export_a', 'custom_export_b'])
  })

  it('round-trips canonical long notes on their exact warm-up and working-set records', async () => {
    const workout = atomicWorkoutRecord({
      id: 'w-note-backup',
      status: 'completed',
      completedAt: 1_700_000_100_000,
    })
    const firstSlot = we({
      id: 'we-note-backup-a',
      workoutId: workout.id,
      exerciseId: EXERCISES[0].id,
      orderIndex: 0,
    })
    const secondSlot = we({
      id: 'we-note-backup-b',
      workoutId: workout.id,
      exerciseId: EXERCISES[1].id,
      orderIndex: 1,
    })
    const longNote = `First line.\n${'Keep the same setup. '.repeat(250)}Final line.`
    const sourceSets = [
      loggedSet({
        id: 'set-note-backup-warmup',
        workoutExerciseId: firstSlot.id,
        setIndex: 0,
        reps: 5,
        weightKg: 40,
        setType: 'warmup',
        isWarmup: true,
        note: '  warm-up shoulder cue  ',
        loggedAt: 1_700_000_000_001,
      }),
      loggedSet({
        id: 'set-note-backup-working',
        workoutExerciseId: firstSlot.id,
        setIndex: 1,
        note: `  ${longNote}  `,
        loggedAt: 1_700_000_000_002,
      }),
      loggedSet({
        id: 'set-note-backup-other',
        workoutExerciseId: secondSlot.id,
        setIndex: 0,
        note: '   ',
        loggedAt: 1_700_000_000_003,
      }),
    ]
    await atomicDb.workouts.put(workout)
    await atomicDb.workoutExercises.bulkPut([firstSlot, secondSlot])
    await atomicDb.exerciseSets.bulkPut(sourceSets)

    const text = await exportHypertrophyOSBackup()
    const exported = JSON.parse(text) as { data: { exerciseSets: ExerciseSet[] } }
    expect(exported.data.exerciseSets.map((set) => [set.id, set.note])).toEqual([
      ['set-note-backup-warmup', 'warm-up shoulder cue'],
      ['set-note-backup-working', longNote],
      ['set-note-backup-other', null],
    ])
    expect(await atomicDb.exerciseSets.toArray()).toEqual(sourceSets)

    await restoreHypertrophyOSBackup(text)
    const restored = (await atomicDb.exerciseSets.toArray()).sort((a, b) =>
      String(a.id).localeCompare(String(b.id)),
    )
    expect(restored.map((set) => ({
      id: set.id,
      workoutExerciseId: set.workoutExerciseId,
      setIndex: set.setIndex,
      isWarmup: set.isWarmup,
      note: set.note,
    }))).toEqual([
      {
        id: 'set-note-backup-other',
        workoutExerciseId: secondSlot.id,
        setIndex: 0,
        isWarmup: false,
        note: null,
      },
      {
        id: 'set-note-backup-warmup',
        workoutExerciseId: firstSlot.id,
        setIndex: 0,
        isWarmup: true,
        note: 'warm-up shoulder cue',
      },
      {
        id: 'set-note-backup-working',
        workoutExerciseId: firstSlot.id,
        setIndex: 1,
        isWarmup: false,
        note: longNote,
      },
    ])
  })

  it('keeps future source rows in the backup while excluding them from current body views', async () => {
    const asOf = Date.now()
    const future = asOf + 60_000
    const fixture = v4ProgramFixture() as ReturnType<typeof v4ProgramFixture> & {
      data: Record<string, unknown>
    }
    const bodyMetrics = fixture.data.bodyMetrics as Record<string, unknown>[]
    bodyMetrics.push({
      ...(bodyMetrics[0] as Record<string, unknown>),
      id: 'bm_latest',
      loggedAt: asOf - 1,
      bodyweightKg: 83,
    })
    bodyMetrics.push({
      ...(bodyMetrics[0] as Record<string, unknown>),
      id: 'bm_future',
      loggedAt: future,
      bodyweightKg: 999,
    })
    const progressPhotos = fixture.data.progressPhotos as Record<string, unknown>[]
    progressPhotos.push({
      ...(progressPhotos[0] as Record<string, unknown>),
      id: 'pp_future',
      takenAt: future,
      createdAt: future,
    })
    const workouts = fixture.data.workouts as Record<string, unknown>[]
    workouts.push({
      ...(workouts[0] as Record<string, unknown>),
      id: 'w_future',
      name: 'Future Workout',
      startedAt: future,
      completedAt: future + 1,
    })
    const workoutExercises = fixture.data.workoutExercises as Record<string, unknown>[]
    workoutExercises.push({
      ...(workoutExercises[0] as Record<string, unknown>),
      id: 'we_future',
      workoutId: 'w_future',
    })
    const exerciseSets = fixture.data.exerciseSets as Record<string, unknown>[]
    exerciseSets.push({
      ...(exerciseSets[0] as Record<string, unknown>),
      id: 's_future',
      workoutExerciseId: 'we_future',
      loggedAt: future,
      weightKg: 999,
    })

    await restoreHypertrophyOSBackup(JSON.stringify(fixture))

    expect((await listBodyMetrics(asOf)).map((metric) => metric.id)).not.toContain('bm_future')
    expect((await listProgressPhotos(asOf)).map((photo) => photo.id)).not.toContain('pp_future')
    expect(await atomicDb.settings.get('singleton')).toMatchObject({ bodyweightKg: 83 })

    const exported = JSON.parse(await exportHypertrophyOSBackup()) as {
      data: Record<string, Array<Record<string, unknown>>>
    }
    expect(exported.data.bodyMetrics.map((metric) => metric.id)).toContain('bm_future')
    expect(exported.data.progressPhotos.map((photo) => photo.id)).toContain('pp_future')
    expect(exported.data.workouts.map((workout) => workout.id)).toContain('w_future')
    expect(exported.data.exerciseSets.map((set) => set.id)).toContain('s_future')
  })

  it('normalizes source-of-truth backup data and clamps unsafe values', () => {
    const backup = normalizeHypertrophyOSBackup(backupFixture())
    expect(backup.data.settings.defaultRestSeconds).toBe(3600)
    expect(backup.data.settings.bodyweightKg).toBe(1000)
    expect(backup.data.settings.onboardingCompletedAt).toBe(1234)
    expect(backup.data.planConfig.workoutsPerWeek).toBe(14)
    expect(backup.data.planConfig.sessionDurationMin).toBe(10)
    expect(backup.data.planConfig.timedIntervalsEnabled).toBe(true)
    expect(backup.data.planConfig.cardioEnabled).toBe(true)
    expect(backup.data.planConfig.stretchingEnabled).toBe(false)
    expect(backup.data.planConfig.fitnessDiscipline).toBe('powerlifting')
    expect(backup.data.planConfig.equipment).toEqual(['dumbbell'])
    expect(backup.data.planConfig.scheduleDays).toEqual([1, 5])
    expect(backup.data.planConfig.focusMuscleTargets).toEqual([
      { muscleGroupId: 1, points: 2 },
      { muscleGroupId: 2, points: 3 },
    ])
    expect(backup.data.planConfig.focusExerciseIds).toEqual(['focus-a', 'focus-b', 'focus-c'])
    expect(backup.data.planConfig.deprioritizedMuscleGroupIds).toEqual([3, 4, 5, 6])
    expect(backup.data.planConfig.limitationTags).toEqual(['avoid_overhead', 'avoid_impact'])
    expect(backup.data.planConfig.limitationNotes).toBe('cranky knee')
    expect(backup.data.planConfig.loadingIncrementKg).toBe(0.25)
    expect(backup.data.planConfig.availableWeightsKg).toEqual([20, 30.123])
    expect(backup.data.planConfig.dumbbellWeightsKg).toEqual([10, 12.123])
    expect(backup.data.planConfig.kettlebellWeightsKg).toEqual([16, 24])
    expect(backup.data.planConfig.cableWeightsKg).toEqual([2.5, 5])
    expect(backup.data.planConfig.machineWeightsKg).toEqual([30, 40])
    expect(backup.data.planConfig.bandResistanceKg).toEqual([5, 7.123])
    expect(backup.data.planConfig.machineStationProfiles).toEqual([{
      id: 'station-row',
      name: 'Row station',
      exerciseIds: ['machine-row'],
      availableWeightsKg: [7.5, 12.5],
      loadingIncrementKg: 1.25,
    }])
    expect(backup.data.planConfig.barWeightKg).toBe(1)
    expect(backup.data.planConfig.availablePlatesKg).toEqual([20, 10.123])
    expect(backup.data.workouts[0].programId).toBeNull()
    expect(backup.data.workouts[0].programTemplateId).toBeNull()
    expect(backup.data.workouts[0].programCycleIndex).toBeNull()
    expect(backup.data.workouts[0].generationReasons).toEqual([])
    expect(backup.data.workoutExercises[0].progressionAction).toBe('add_reps')
    expect(backup.data.workoutExercises[0].progressionReasons).toEqual(['All sets met the target.'])
    expect(backup.data.workoutExercises[0].selectionReasons).toEqual([])
    expect(backup.data.workoutExercises[0].targetRir).toBeNull()
    expect(backup.data.workoutExercises[0].targetDurationS).toBeNull()
    expect(backup.data.workoutExercises[0].minReps).toBe(6)
    expect(backup.data.workoutExercises[0].maxReps).toBe(10)
    expect(backup.data.workoutExercises[0].progressionMode).toBe('weight_first')
    expect(backup.data.workoutExercises[0].setType).toBeNull() // absent on older backups
    expect(backup.data.workoutExercises[0].tempoNotes).toBeNull() // absent on older backups
    expect(backup.data.workoutExercises[0].roundDurationsS).toBeNull()
    expect(backup.data.workoutExercises[0].roundRestSeconds).toBeNull()
    expect(backup.data.workoutExercises[0].warmupSets).toBeNull()
    expect(backup.data.exerciseSets[0].reps).toBeNull()
    expect(backup.data.exerciseSets[0].partialReps).toBeNull() // absent on older backups
    expect(backup.data.exerciseSets[0].setType).toBe('normal') // inferred from legacy warm-up/duration fields
    expect(backup.data.exerciseSets[0].multiplier).toBe(1)
    expect(backup.data.exerciseSets[0].rir).toBe(10)
    expect(backup.data.exerciseSets[0].hitFailure).toBe(true)
    expect(backup.data.bodyMetrics[0].bodyFatPct).toBe(100)

    const withPartial = backupFixture()
    Object.assign(withPartial.data.exerciseSets[0], { partialReps: 2.6 })
    expect(normalizeHypertrophyOSBackup(withPartial).data.exerciseSets[0].partialReps).toBe(3)

    const withBackoff = backupFixture()
    Object.assign(withBackoff.data.exerciseSets[0], { setType: 'backoff' })
    expect(normalizeHypertrophyOSBackup(withBackoff).data.exerciseSets[0]).toMatchObject({
      setType: 'backoff',
      isWarmup: false,
    })

    const withPlannedAmrap = backupFixture()
    Object.assign(withPlannedAmrap.data.workoutExercises[0], { setType: 'amrap' })
    expect(normalizeHypertrophyOSBackup(withPlannedAmrap).data.workoutExercises[0].setType).toBe('amrap')

    const withPlannedDrop = backupFixture()
    Object.assign(withPlannedDrop.data.workoutExercises[0], { setType: 'drop' })
    expect(normalizeHypertrophyOSBackup(withPlannedDrop).data.workoutExercises[0].setType).toBe('drop')
  })

  it('normalizes a timed logged-set backup and clears strength-only fields', () => {
    const fixture = backupFixture()
    Object.assign(fixture.data.exerciseSets[0], {
      reps: 10,
      weightKg: 60,
      durationS: 30,
      partialReps: 2.6,
      rir: 5,
      multiplier: 2,
      setType: null,
    })

    expect(normalizeHypertrophyOSBackup(fixture).data.exerciseSets[0]).toMatchObject({
      setType: 'timed',
      isWarmup: false,
      reps: null,
      weightKg: null,
      durationS: 30,
      partialReps: null,
      rir: null,
      multiplier: 2,
    })
  })

  it.each([
    ['drop', { setType: 'drop', isWarmup: true }, /warm-up.*drop/i],
    ['myo', { setType: 'myo', isWarmup: true }, /warm-up.*myo/i],
    ['timed drop', { setType: 'drop', durationS: 30 }, /timed.*drop/i],
    ['timed myo', { setType: 'myo', durationS: 30 }, /timed.*myo/i],
  ])('rejects a backup set that is both %s and incompatible', (_label, patch, error) => {
    const fixture = backupFixture()
    Object.assign(fixture.data.exerciseSets[0], patch)

    expect(() => normalizeHypertrophyOSBackup(fixture)).toThrow(error)
  })

  it('is idempotent and does not mutate an already-normalized current backup', () => {
    const once = normalizeHypertrophyOSBackup(v8CycleReplacementFixture())
    const snapshot = structuredClone(once)

    const twice = normalizeHypertrophyOSBackup(once)

    expect(twice).toEqual(once)
    expect(once).toEqual(snapshot)
  })

  it.each([
    ['settings singleton', () => backupFixture(), (fixture: ReturnType<typeof backupFixture>) => {
      ;(fixture.data.settings as Record<string, unknown>).id = 'not-singleton'
    }],
    ['plan singleton', () => backupFixture(), (fixture: ReturnType<typeof backupFixture>) => {
      ;(fixture.data.planConfig as Record<string, unknown>).id = 'not-singleton'
    }],
    ['workout', () => backupFixture(), (fixture: ReturnType<typeof backupFixture>) => {
      ;(fixture.data.workouts[0] as Record<string, unknown>).id = '   '
    }],
    ['workout exercise', () => backupFixture(), (fixture: ReturnType<typeof backupFixture>) => {
      ;(fixture.data.workoutExercises[0] as Record<string, unknown>).id = '   '
    }],
    ['exercise set', () => backupFixture(), (fixture: ReturnType<typeof backupFixture>) => {
      ;(fixture.data.exerciseSets[0] as Record<string, unknown>).id = '   '
    }],
    ['body metric', () => backupFixture(), (fixture: ReturnType<typeof backupFixture>) => {
      ;(fixture.data.bodyMetrics[0] as Record<string, unknown>).id = '   '
    }],
    ['progress photo', () => v8CycleReplacementFixture(), (fixture: ReturnType<typeof v8CycleReplacementFixture>) => {
      ;(fixture.data.progressPhotos as Record<string, unknown>[])[0].id = '   '
    }],
    ['gym profile', () => v8CycleReplacementFixture(), (fixture: ReturnType<typeof v8CycleReplacementFixture>) => {
      ;(fixture.data.gymProfiles as Record<string, unknown>[])[0].id = '   '
    }],
    ['gym equipment', () => v8CycleReplacementFixture(), (fixture: ReturnType<typeof v8CycleReplacementFixture>) => {
      ;(fixture.data.gymEquipment as Record<string, unknown>[])[0].id = '   '
    }],
    ['program', () => v8CycleReplacementFixture(), (fixture: ReturnType<typeof v8CycleReplacementFixture>) => {
      ;(fixture.data.programs as Record<string, unknown>[])[0].id = '   '
    }],
    ['workout template', () => v8CycleReplacementFixture(), (fixture: ReturnType<typeof v8CycleReplacementFixture>) => {
      ;(fixture.data.workoutTemplates as Record<string, unknown>[])[0].id = '   '
    }],
    ['template exercise', () => v8CycleReplacementFixture(), (fixture: ReturnType<typeof v8CycleReplacementFixture>) => {
      ;(fixture.data.templateExercises as Record<string, unknown>[])[0].id = '   '
    }],
    ['program cycle override', () => v8CycleReplacementFixture(), (fixture: ReturnType<typeof v8CycleReplacementFixture>) => {
      ;(fixture.data.programCycleOverrides as Record<string, unknown>[])[0].id = '   '
    }],
    ['exercise feedback', () => v8CycleReplacementFixture(), (fixture: ReturnType<typeof v8CycleReplacementFixture>) => {
      ;(fixture.data.exerciseFeedback as Record<string, unknown>[])[0].id = '   '
    }],
    ['custom exercise', () => v8CycleReplacementFixture(), (fixture: ReturnType<typeof v8CycleReplacementFixture>) => {
      ;(fixture.data.customExercises as Record<string, unknown>[])[0].id = '   '
    }],
  ])('rejects an invalid required %s id', (_label, makeFixture, mutate) => {
    const fixture = makeFixture()
    mutate(fixture as never)
    expect(() => normalizeHypertrophyOSBackup(fixture)).toThrow(/id|singleton/i)
  })

  it.each([
    ['settings units', (fixture: ReturnType<typeof v8CycleReplacementFixture>) => {
      ;(fixture.data.settings as Record<string, unknown>).units = 'stone'
    }],
    ['plan experience', (fixture: ReturnType<typeof v8CycleReplacementFixture>) => {
      ;(fixture.data.planConfig as Record<string, unknown>).experience = 'elite'
    }],
    ['plan split', (fixture: ReturnType<typeof v8CycleReplacementFixture>) => {
      ;(fixture.data.planConfig as Record<string, unknown>).trainingSplit = 'bro_split'
    }],
    ['plan goal', (fixture: ReturnType<typeof v8CycleReplacementFixture>) => {
      ;(fixture.data.planConfig as Record<string, unknown>).goal = 'invalid_goal'
    }],
    ['plan variability', (fixture: ReturnType<typeof v8CycleReplacementFixture>) => {
      ;(fixture.data.planConfig as Record<string, unknown>).exerciseVariability = 'chaotic'
    }],
    ['plan fitness discipline', (fixture: ReturnType<typeof v8CycleReplacementFixture>) => {
      ;(fixture.data.planConfig as Record<string, unknown>).fitnessDiscipline = 'cross_training'
    }],
    ['workout status', (fixture: ReturnType<typeof v8CycleReplacementFixture>) => {
      ;(fixture.data.workouts as Record<string, unknown>[])[0].status = 'deleted'
    }],
    ['workout source', (fixture: ReturnType<typeof v8CycleReplacementFixture>) => {
      ;(fixture.data.workouts as Record<string, unknown>[])[0].source = 'cloud'
    }],
    ['slot progression action', (fixture: ReturnType<typeof v8CycleReplacementFixture>) => {
      ;(fixture.data.workoutExercises as Record<string, unknown>[])[0].progressionAction = 'jump_load'
    }],
    ['slot progression mode', (fixture: ReturnType<typeof v8CycleReplacementFixture>) => {
      ;(fixture.data.workoutExercises as Record<string, unknown>[])[0].progressionMode = 'linear'
    }],
    ['logged set type', (fixture: ReturnType<typeof v8CycleReplacementFixture>) => {
      ;(fixture.data.exerciseSets as Record<string, unknown>[])[0].setType = 'cluster'
    }],
    ['template source', (fixture: ReturnType<typeof v8CycleReplacementFixture>) => {
      ;(fixture.data.workoutTemplates as Record<string, unknown>[])[0].source = 'cloud'
    }],
    ['program status', (fixture: ReturnType<typeof v8CycleReplacementFixture>) => {
      ;(fixture.data.programs as Record<string, unknown>[])[0].status = 'paused'
    }],
    ['program source', (fixture: ReturnType<typeof v8CycleReplacementFixture>) => {
      ;(fixture.data.programs as Record<string, unknown>[])[0].source = 'cloud'
    }],
    ['program deload mode', (fixture: ReturnType<typeof v8CycleReplacementFixture>) => {
      ;(fixture.data.programs as Record<string, unknown>[])[0].deloadMode = 'middle_cycle'
    }],
    ['feedback recommendation', (fixture: ReturnType<typeof v8CycleReplacementFixture>) => {
      ;(fixture.data.exerciseFeedback as Record<string, unknown>[])[0].recommendation = 'sometimes'
    }],
  ])('rejects an unsupported %s enum', (_label, mutate) => {
    const fixture = v8CycleReplacementFixture()
    mutate(fixture)
    expect(() => normalizeHypertrophyOSBackup(fixture)).toThrow(/unsupported|must be one/i)
  })

  it('canonicalizes an unsupported progress-photo pose to the documented other bucket', () => {
    const fixture = v8CycleReplacementFixture()
    ;(fixture.data.progressPhotos as Record<string, unknown>[])[0].pose = 'three-quarter'

    expect(normalizeHypertrophyOSBackup(fixture).data.progressPhotos[0].pose).toBe('other')
  })

  it('rejects non-string plan equipment instead of coercing it into a runtime label', () => {
    const fixture = backupFixture()
    ;(fixture.data.planConfig as Record<string, unknown>).equipment = ['dumbbell', { bad: true }]

    expect(() => normalizeHypertrophyOSBackup(fixture)).toThrow(/equipment\[1\].*string/i)
  })

  it('clears a non-positive timed target instead of leaking a zero-duration slot', () => {
    const fixture = v8CycleReplacementFixture()
    ;(fixture.data.workoutExercises as Record<string, unknown>[])[0].targetDurationS = 0
    ;(fixture.data.templateExercises as Record<string, unknown>[])[0].targetDurationS = 0
    ;(fixture.data.programCycleOverrides as Record<string, unknown>[])[0].targetDurationS = 0

    const backup = normalizeHypertrophyOSBackup(fixture)

    expect(backup.data.workoutExercises[0].targetDurationS).toBeNull()
    expect(backup.data.workoutExercises[0].progressionMode).toBe('weight_first')
    expect(backup.data.templateExercises[0].targetDurationS).toBeNull()
    expect(backup.data.programCycleOverrides[0].targetDurationS).toBeNull()
  })

  it('normalizes durable exercise feedback records', () => {
    expect(normalizeExerciseFeedbackPatch({ rating: 8, recommendation: 'exclude' })).toEqual({
      rating: 5,
      recommendation: 'exclude',
      restSeconds: null,
    })
    expect(normalizeExerciseFeedbackPatch({ rating: -2, recommendation: 'unknown' as never })).toEqual({
      rating: null,
      recommendation: null,
      restSeconds: null,
    })
    expect(normalizeExerciseFeedbackPatch({ restSeconds: 91.4 })).toMatchObject({ restSeconds: 91 })
    expect(normalizeExerciseFeedbackPatch({ restSeconds: -1 })).toMatchObject({ restSeconds: null })

    expect(
      buildExerciseFeedbackRecord(
        '  bench-press  ',
        { rating: 4.4, recommendation: 'more', restSeconds: 120.6 },
        { now: 2000 },
      ),
    ).toEqual({
      id: 'feedback:bench-press',
      exerciseId: 'bench-press',
      rating: 4,
      recommendation: 'more',
      restSeconds: 121,
      createdAt: 2000,
      updatedAt: 2000,
    })
  })

  it('defaults missing feedback rest targets in older backups and bounds new ones', () => {
    const legacy = backupFixture()
    Object.assign(legacy.data, {
      exerciseFeedback: [
        {
          id: 'legacy-feedback-id',
          exerciseId: 'bench-press',
          rating: 4,
          recommendation: null,
          createdAt: 1000,
          updatedAt: 2000,
        },
      ],
    })
    expect(normalizeHypertrophyOSBackup(legacy).data.exerciseFeedback[0].restSeconds).toBeNull()

    const current = backupFixture()
    Object.assign(current.data, {
      exerciseFeedback: [
        {
          id: 'current-feedback-id',
          exerciseId: 'bench-press',
          rating: null,
          recommendation: null,
          restSeconds: 120.6,
          createdAt: 1000,
          updatedAt: 2000,
        },
      ],
    })
    expect(normalizeHypertrophyOSBackup(current).data.exerciseFeedback[0].restSeconds).toBe(121)
  })

  it('normalizes and bounds generated or authored warm-up prescriptions', () => {
    const fixture = backupFixture()
    const row = fixture.data.workoutExercises[0] as Record<string, unknown>
    row.warmupSets = [
      { reps: 4.4, weightKg: -5 },
      { reps: 2, weightKg: 30 },
      { reps: 1, weightKg: 40 },
    ]

    const backup = normalizeHypertrophyOSBackup(fixture)

    expect(backup.data.workoutExercises[0].warmupSets).toEqual([
      { reps: 4, weightKg: null },
      { reps: 2, weightKg: 30 },
      { reps: 1, weightKg: 40 },
    ])
  })

  it('restores optional per-round timed schedules while keeping old rows compatible', () => {
    const fixture = backupFixture()
    const row = fixture.data.workoutExercises[0] as Record<string, unknown>
    row.targetDurationS = 30
    row.roundDurationsS = [30, 45.4, 60]
    row.roundRestSeconds = [15, 20.4, 0]

    const backup = normalizeHypertrophyOSBackup(fixture)

    expect(backup.data.workoutExercises[0].roundDurationsS).toEqual([30, 45, 60])
    expect(backup.data.workoutExercises[0].roundRestSeconds).toEqual([15, 20, 0])
  })

  it('restores target RIR with legacy defaults and timed-slot clearing', () => {
    const fixture = backupFixture()
    const row = fixture.data.workoutExercises[0] as Record<string, unknown>
    row.targetRir = 12

    const backup = normalizeHypertrophyOSBackup(fixture)

    expect(backup.data.workoutExercises[0].targetRir).toBe(10)

    row.targetDurationS = 30
    const timed = normalizeHypertrophyOSBackup(fixture)
    expect(timed.data.workoutExercises[0].targetRir).toBeNull()
    expect(timed.data.workoutExercises[0].progressionMode).toBeNull()
  })

  it('restores trimmed tempo notes and clears them for timed slots', () => {
    const fixture = backupFixture()
    const row = fixture.data.workoutExercises[0] as Record<string, unknown>
    row.tempoNotes = ' 3-1-1 '

    const backup = normalizeHypertrophyOSBackup(fixture)
    expect(backup.data.workoutExercises[0].tempoNotes).toBe('3-1-1')

    row.targetDurationS = 30
    const timed = normalizeHypertrophyOSBackup(fixture)
    expect(timed.data.workoutExercises[0].tempoNotes).toBeNull()
  })

  it('fills effort fields when restoring older backups', () => {
    const fixture = backupFixture()
    delete (fixture.data.exerciseSets[0] as Record<string, unknown>).rir
    delete (fixture.data.exerciseSets[0] as Record<string, unknown>).hitFailure

    const backup = normalizeHypertrophyOSBackup(fixture)

    expect(backup.data.exerciseSets[0].rir).toBeNull()
    expect(backup.data.exerciseSets[0].hitFailure).toBe(false)
  })

  it('fills progression explanation fields when restoring older workout slots', () => {
    const fixture = backupFixture()
    delete (fixture.data.workoutExercises[0] as Record<string, unknown>).progressionAction
    delete (fixture.data.workoutExercises[0] as Record<string, unknown>).progressionReasons

    const backup = normalizeHypertrophyOSBackup(fixture)

    expect(backup.data.workoutExercises[0].progressionAction).toBeNull()
    expect(backup.data.workoutExercises[0].progressionReasons).toEqual([])
  })

  it('fills newer plan flags when restoring older backups', () => {
    const fixture = backupFixture()
    delete (fixture.data.planConfig as Record<string, unknown>).timedIntervalsEnabled
    delete (fixture.data.planConfig as Record<string, unknown>).cardioEnabled
    delete (fixture.data.planConfig as Record<string, unknown>).stretchingEnabled
    delete (fixture.data.planConfig as Record<string, unknown>).scheduleDays
    delete (fixture.data.planConfig as Record<string, unknown>).focusMuscleTargets
    delete (fixture.data.planConfig as Record<string, unknown>).focusExerciseIds
    delete (fixture.data.planConfig as Record<string, unknown>).deprioritizedMuscleGroupIds
    delete (fixture.data.planConfig as Record<string, unknown>).fitnessDiscipline
    delete (fixture.data.planConfig as Record<string, unknown>).limitationTags
    delete (fixture.data.planConfig as Record<string, unknown>).limitationNotes
    delete (fixture.data.planConfig as Record<string, unknown>).loadingIncrementKg
    delete (fixture.data.planConfig as Record<string, unknown>).availableWeightsKg
    delete (fixture.data.planConfig as Record<string, unknown>).dumbbellWeightsKg
    delete (fixture.data.planConfig as Record<string, unknown>).kettlebellWeightsKg
    delete (fixture.data.planConfig as Record<string, unknown>).cableWeightsKg
    delete (fixture.data.planConfig as Record<string, unknown>).machineWeightsKg
    delete (fixture.data.planConfig as Record<string, unknown>).bandResistanceKg
    delete (fixture.data.planConfig as Record<string, unknown>).barWeightKg
    delete (fixture.data.planConfig as Record<string, unknown>).availablePlatesKg

    const backup = normalizeHypertrophyOSBackup(fixture)

    expect(backup.data.planConfig.timedIntervalsEnabled).toBe(false)
    expect(backup.data.planConfig.cardioEnabled).toBe(false)
    expect(backup.data.planConfig.stretchingEnabled).toBe(false)
    expect(backup.data.planConfig.scheduleDays).toEqual([1, 3, 5, 6])
    expect(backup.data.planConfig.focusMuscleTargets).toEqual([])
    expect(backup.data.planConfig.focusExerciseIds).toEqual([])
    expect(backup.data.planConfig.deprioritizedMuscleGroupIds).toEqual([])
    expect(backup.data.planConfig.fitnessDiscipline).toBe('general_fitness')
    expect(backup.data.planConfig.limitationTags).toEqual([])
    expect(backup.data.planConfig.limitationNotes).toBeNull()
    expect(backup.data.planConfig.loadingIncrementKg).toBe(2.5)
    expect(backup.data.planConfig.availableWeightsKg).toEqual([])
    expect(backup.data.planConfig.dumbbellWeightsKg).toEqual([])
    expect(backup.data.planConfig.kettlebellWeightsKg).toEqual([])
    expect(backup.data.planConfig.cableWeightsKg).toEqual([])
    expect(backup.data.planConfig.machineWeightsKg).toEqual([])
    expect(backup.data.planConfig.bandResistanceKg).toEqual([])
    expect(backup.data.planConfig.barWeightKg).toBe(20)
    expect(backup.data.planConfig.availablePlatesKg).toEqual([25, 20, 15, 10, 5, 2.5, 1.25])
    expect(backup.data.planConfig.activeGymProfileId).toBeNull()
  })

  it('rejects backups with broken parent-child links', () => {
    const fixture = backupFixture()
    fixture.data.exerciseSets[0].workoutExerciseId = 'missing'
    expect(() => normalizeHypertrophyOSBackup(fixture)).toThrow(/missing workout exercise/i)
  })

  it('reports invalid JSON clearly', () => {
    expect(() => parseHypertrophyOSBackupJson('{nope')).toThrow(/not valid JSON/i)
  })

  // --- Templates (backup v2) ---
  function v2Fixture() {
    const f = backupFixture() as ReturnType<typeof backupFixture> & {
      version: number
      data: Record<string, unknown>
    }
    f.version = 2
    f.data.workoutTemplates = [
      {
        id: 'wt_1',
        name: 'Push Day',
        notes: null,
        source: 'from_workout',
        sourceWorkoutId: 'w_backup',
        programId: null,
        programOrderIndex: null,
        createdAt: 1000,
        updatedAt: 2000,
      },
    ]
    f.data.templateExercises = [
      {
        id: 'te_1',
        templateId: 'wt_1',
        exerciseId: EXERCISES[0].id,
        orderIndex: 0,
        isFocus: false,
        supersetGroup: null,
        targetSets: 3,
        targetReps: 10,
        targetWeightKg: -5, // hand-edited bad value; must sanitize to null
        restSeconds: 90,
      },
    ]
    return f
  }

  function v3Fixture() {
    const f = v2Fixture()
    f.version = 3
    ;(f.data.planConfig as Record<string, unknown>).activeGymProfileId = 'gp_1'
    f.data.gymProfiles = [
      {
        id: 'gp_1',
        name: '  Home  ',
        bodyweightOnly: false,
        loadingIncrementKg: 1,
        availableWeightsKg: [20, 20, -5, 30.1234],
        dumbbellWeightsKg: [12.5, 10, 10],
        kettlebellWeightsKg: [16, -1, 24],
        cableWeightsKg: [2.5, 5, 5],
        machineWeightsKg: [30, 30, 40],
        bandResistanceKg: [5, 10, 5],
        barWeightKg: 15,
        availablePlatesKg: [25, 25, 10, -1],
        createdAt: 1000,
        updatedAt: 2000,
      },
    ]
    f.data.gymEquipment = [
      { id: 'ge_2', gymProfileId: 'gp_1', equipment: 'machine' },
      { id: 'ge_1', gymProfileId: 'gp_1', equipment: 'dumbbell' },
    ]
    return f
  }

  function v4Fixture() {
    const f = v3Fixture()
    f.version = 4
    f.data.progressPhotos = [
      {
        id: 'pp_1',
        takenAt: 2100,
        pose: 'front',
        imageDataUrl: TINY_PNG_DATA_URL,
        note: '  start  ',
        createdAt: 2200,
      },
    ]
    return f
  }

  function v4ProgramFixture() {
    const f = v4Fixture()
    f.data.programs = [
      {
        id: 'prog_1',
        name: '  Strength Block  ',
        notes: '  base  ',
        status: 'active',
        source: 'manual',
        cycleCount: 8,
        currentCycleIndex: 2,
        currentTemplateIndex: 0,
        workoutsPerWeek: 3,
        scheduleDays: [1, 3, 5],
        sessionDurationMin: 60,
        trainingSplit: 'upper_lower',
        goal: 'strength',
        focusMuscleTargets: [],
        deprioritizedMuscleGroupIds: [],
        focusExerciseIds: [],
        gymProfileId: 'gp_1',
        deloadMode: 'last_cycle',
        createdAt: 3000,
        updatedAt: 4000,
      },
    ]
    ;(f.data.workoutTemplates as Record<string, unknown>[])[0].programId = 'prog_1'
    ;(f.data.workoutTemplates as Record<string, unknown>[])[0].programOrderIndex = 0
    ;(f.data.workouts as Record<string, unknown>[])[0].source = 'program'
    ;(f.data.workouts as Record<string, unknown>[])[0].programId = 'prog_1'
    ;(f.data.workouts as Record<string, unknown>[])[0].programTemplateId = 'wt_1'
    ;(f.data.workouts as Record<string, unknown>[])[0].programCycleIndex = 2
    f.data.programCycleOverrides = [
      {
        id: 'pco_1',
        programId: 'prog_1',
        cycleIndex: 2,
        templateExerciseId: 'te_1',
        targetSets: 4,
        targetReps: 8,
        targetWeightKg: 65,
        setType: null,
        minReps: null,
        maxReps: null,
        progressionMode: null,
        tempoNotes: null,
        targetRir: null,
        targetDurationS: null,
        roundDurationsS: null,
        roundRestSeconds: null,
        restSeconds: 120,
        createdAt: 5000,
        updatedAt: 6000,
      },
    ]
    return f
  }

  function v5FeedbackFixture() {
    const f = v4ProgramFixture() as ReturnType<typeof v4ProgramFixture> & {
      data: Record<string, unknown>
    }
    f.version = 5
    f.data.exerciseFeedback = [
      {
        id: `feedback:${EXERCISES[0].id}`,
        exerciseId: EXERCISES[0].id,
        rating: 4,
        recommendation: 'more',
        restSeconds: null,
        createdAt: 5000,
        updatedAt: 6000,
      },
    ]
    return f
  }

  function v6CustomFixture() {
    const f = v5FeedbackFixture()
    f.version = 6
    f.data.customExercises = [
      {
        id: 'custom_landmine_press',
        name: '  Landmine Press  ',
        force: 'push',
        level: 'intermediate',
        mechanic: 'compound',
        equipment: 'landmine',
        category: 'strength',
        instructions: ['  Brace your trunk. ', 'Press upward.'],
        images: [],
        muscles: [
          { muscleGroupId: 2, role: 'primary', weight: 1 },
          { muscleGroupId: 1, role: 'secondary', weight: 0.5 },
        ],
        isCustom: true,
        source: 'user',
      },
    ]
    return f
  }

  function v7ExplainabilityFixture() {
    const f = v6CustomFixture()
    f.version = 7
    ;(f.data.workouts as Record<string, unknown>[])[0].generationReasons = [
      'Built for Push Day using the split and current recovery.',
    ]
    ;(f.data.workoutExercises as Record<string, unknown>[])[0].selectionReasons = [
      'Primary mover for Chest.',
    ]
    return f
  }

  function v8CycleReplacementFixture() {
    const f = v7ExplainabilityFixture()
    f.version = 8
    ;(f.data.programCycleOverrides as Record<string, unknown>[])[0].exerciseId = EXERCISES[1].id
    return f
  }

  function v9SetSegmentsFixture() {
    const f = v8CycleReplacementFixture()
    f.version = 9
    const parent = (f.data.exerciseSets as Record<string, unknown>[])[0]
    parent.reps = 10
    parent.setType = 'drop'
    ;(f.data as Record<string, unknown>).exerciseSetSegments = [
      {
        id: 'segment_backup',
        exerciseSetId: parent.id,
        segmentIndex: 0,
        reps: 6,
        weightKg: 40,
        partialReps: 2,
        rir: 0,
        hitFailure: true,
        restSeconds: 10,
        loggedAt: 1500,
      },
    ]
    return f
  }

  it.each([
    ['a saved-from-workout template without a usable source id', () => {
      const fixture = v2Fixture()
      ;(fixture.data.workoutTemplates as Record<string, unknown>[])[0].sourceWorkoutId = '   '
      return fixture
    }, /sourceWorkoutId|missing.*source workout/i],
    ['a saved-from-workout template with a null source id', () => {
      const fixture = v2Fixture()
      ;(fixture.data.workoutTemplates as Record<string, unknown>[])[0].sourceWorkoutId = null
      return fixture
    }, /sourceWorkoutId|missing.*source workout/i],
    ['a manual template carrying saved-workout provenance', () => {
      const fixture = v2Fixture()
      ;(fixture.data.workoutTemplates as Record<string, unknown>[])[0].source = 'manual'
      return fixture
    }, /non-workout.*source provenance/i],
    ['a standalone template carrying a program order', () => {
      const fixture = v2Fixture()
      ;(fixture.data.workoutTemplates as Record<string, unknown>[])[0].programOrderIndex = 0
      return fixture
    }, /standalone.*program order/i],
    ['a standalone template marked as a program rest day', () => {
      const fixture = v2Fixture()
      ;(fixture.data.workoutTemplates as Record<string, unknown>[])[0].isRestDay = true
      return fixture
    }, /standalone.*rest day/i],
    ['a program-owned template without an order', () => {
      const fixture = v4ProgramFixture()
      ;(fixture.data.workoutTemplates as Record<string, unknown>[])[0].programOrderIndex = null
      return fixture
    }, /program template.*order index/i],
  ])('rejects $0', (_label, makeFixture, error) => {
    expect(() => normalizeHypertrophyOSBackup(makeFixture())).toThrow(error)
  })

  it('preserves saved-workout provenance after an unfinished source workout was discarded', () => {
    const fixture = v2Fixture()
    ;(fixture.data.workoutTemplates as Record<string, unknown>[])[0].sourceWorkoutId = 'discarded-workout'

    expect(normalizeHypertrophyOSBackup(fixture).data.workoutTemplates[0].sourceWorkoutId)
      .toBe('discarded-workout')
  })

  it('accepts a non-workout template without source-workout provenance', () => {
    const fixture = v2Fixture()
    const template = (fixture.data.workoutTemplates as Record<string, unknown>[])[0]!
    template.source = 'manual'
    template.sourceWorkoutId = null

    expect(normalizeHypertrophyOSBackup(fixture).data.workoutTemplates[0]).toMatchObject({
      source: 'manual',
      sourceWorkoutId: null,
    })
  })

  it('restores v3 gym profiles and validates the active plan link', () => {
    const backup = normalizeHypertrophyOSBackup(v3Fixture())
    expect(backup.version).toBe(9)
    expect(backup.data.planConfig.activeGymProfileId).toBe('gp_1')
    expect(backup.data.gymProfiles).toHaveLength(1)
    expect(backup.data.gymProfiles[0]).toMatchObject({
      id: 'gp_1',
      name: 'Home',
      loadingIncrementKg: 1,
      availableWeightsKg: [20, 30.123],
      dumbbellWeightsKg: [10, 12.5],
      kettlebellWeightsKg: [16, 24],
      cableWeightsKg: [2.5, 5],
      machineWeightsKg: [30, 40],
      bandResistanceKg: [5, 10],
      barWeightKg: 15,
      availablePlatesKg: [25, 10],
    })
    expect(backup.data.gymEquipment.map((row) => row.equipment)).toEqual(['machine', 'dumbbell'])
  })

  it('round-trips v4 progress photos', () => {
    const backup = normalizeHypertrophyOSBackup(v4ProgramFixture())
    expect(backup.version).toBe(9)
    expect(backup.data.progressPhotos).toEqual([
      {
        id: 'pp_1',
        takenAt: 2100,
        pose: 'front',
        imageDataUrl: TINY_PNG_DATA_URL,
        note: 'start',
        createdAt: 2200,
      },
    ])
  })

  it('round-trips v4 programs and validates program-owned templates', () => {
    const backup = normalizeHypertrophyOSBackup(v4ProgramFixture())
    expect(backup.data.programs).toEqual([
      {
        id: 'prog_1',
        name: 'Strength Block',
        notes: 'base',
        status: 'active',
        source: 'manual',
        revision: 0,
        cycleCount: 8,
        currentCycleIndex: 2,
        currentTemplateIndex: 0,
        workoutsPerWeek: 3,
        scheduleDays: [1, 3, 5],
        sessionDurationMin: 60,
        trainingSplit: 'upper_lower',
        goal: 'strength',
        focusMuscleTargets: [],
        deprioritizedMuscleGroupIds: [],
        focusExerciseIds: [],
        gymProfileId: 'gp_1',
        deloadMode: 'last_cycle',
        createdAt: 3000,
        updatedAt: 4000,
      },
    ])
    expect(backup.data.workoutTemplates[0].programId).toBe('prog_1')
    expect(backup.data.workoutTemplates[0].programOrderIndex).toBe(0)
    expect(backup.data.workouts[0].source).toBe('program')
    expect(backup.data.workouts[0].programTemplateId).toBe('wt_1')
    expect(backup.data.programCycleOverrides).toMatchObject([
      {
        id: 'pco_1',
        programId: 'prog_1',
        cycleIndex: 2,
        templateExerciseId: 'te_1',
        exerciseId: null,
        targetSets: 4,
        targetWeightKg: 65,
        restSeconds: 120,
      },
    ])
  })

  it('defaults omitted focus and machine-station metadata collections on every backup graph owner', () => {
    const fixture = v6CustomFixture()
    delete (fixture.data.planConfig as Record<string, unknown>).focusExerciseIds
    delete (fixture.data.planConfig as Record<string, unknown>).machineStationProfiles
    delete (fixture.data.programs as Record<string, unknown>[])[0].focusExerciseIds
    delete (fixture.data.gymProfiles as Record<string, unknown>[])[0].machineStationProfiles

    const backup = normalizeHypertrophyOSBackup(fixture)

    expect(backup.data.planConfig.focusExerciseIds).toEqual([])
    expect(backup.data.planConfig.machineStationProfiles).toEqual([])
    expect(backup.data.programs[0]?.focusExerciseIds).toEqual([])
    expect(backup.data.gymProfiles[0]?.machineStationProfiles).toEqual([])
  })

  it('round-trips v5 exercise feedback and rejects duplicate exercise rows', () => {
    const backup = normalizeHypertrophyOSBackup(v5FeedbackFixture())
    expect(backup.version).toBe(9)
    expect(backup.data.exerciseFeedback).toEqual([
      {
        id: `feedback:${EXERCISES[0].id}`,
        exerciseId: EXERCISES[0].id,
        rating: 4,
        recommendation: 'more',
        restSeconds: null,
        createdAt: 5000,
        updatedAt: 6000,
      },
    ])

    const duplicate = v5FeedbackFixture()
    const duplicateFeedback = duplicate.data.exerciseFeedback as Record<string, unknown>[]
    duplicateFeedback.push({
      ...duplicateFeedback[0],
      id: 'feedback:duplicate',
    })
    expect(() => normalizeHypertrophyOSBackup(duplicate)).toThrow(/duplicate exercise feedback/i)
  })

  it('round-trips v6 custom exercises with canonical metadata', () => {
    const backup = normalizeHypertrophyOSBackup(v6CustomFixture())
    expect(backup.version).toBe(9)
    expect(backup.data.customExercises).toEqual([
      {
        id: 'custom_landmine_press',
        name: 'Landmine Press',
        force: 'push',
        level: 'intermediate',
        mechanic: 'compound',
        equipment: 'landmine',
        category: 'strength',
        instructions: ['Brace your trunk.', 'Press upward.'],
        images: [],
        muscles: [
          { muscleGroupId: 2, role: 'primary', weight: 1 },
          { muscleGroupId: 1, role: 'secondary', weight: 0.5 },
        ],
        isCustom: true,
        source: 'user',
      },
    ])
  })

  it('accepts null custom mechanic and laterality defaults on the backup path', () => {
    const fixture = v6CustomFixture()
    const custom = (fixture.data.customExercises as Record<string, unknown>[])[0]!
    custom.mechanic = null
    custom.laterality = null

    const backup = normalizeHypertrophyOSBackup(fixture)
    const normalized = backup.data.customExercises[0]

    expect(normalized?.mechanic).toBeNull()
    expect(normalized).not.toHaveProperty('laterality')
  })

  it.each([
    ['isCustom false', (fixture: ReturnType<typeof v6CustomFixture>) => {
      ;(fixture.data.customExercises as Record<string, unknown>[])[0]!.isCustom = false
    }, /user custom exercise/i],
    ['source other than user', (fixture: ReturnType<typeof v6CustomFixture>) => {
      ;(fixture.data.customExercises as Record<string, unknown>[])[0]!.source = 'wger'
    }, /user custom exercise/i],
    ['non-empty images', (fixture: ReturnType<typeof v6CustomFixture>) => {
      ;(fixture.data.customExercises as Record<string, unknown>[])[0]!.images = ['custom.jpg']
    }, /images.*empty/i],
    ['missing muscles', (fixture: ReturnType<typeof v6CustomFixture>) => {
      delete (fixture.data.customExercises as Record<string, unknown>[])[0]!.muscles
    }, /muscles.*primary/i],
    ['empty muscles', (fixture: ReturnType<typeof v6CustomFixture>) => {
      ;(fixture.data.customExercises as Record<string, unknown>[])[0]!.muscles = []
    }, /muscles.*primary/i],
    ['unexpected primary muscle weight', (fixture: ReturnType<typeof v6CustomFixture>) => {
      ;(fixture.data.customExercises as Record<string, unknown>[])[0]!.muscles = [
        { muscleGroupId: 2, role: 'primary', weight: 0.5 },
      ]
    }, /weight.*role/i],
    ['two primary muscles', (fixture: ReturnType<typeof v6CustomFixture>) => {
      ;(fixture.data.customExercises as Record<string, unknown>[])[0]!.muscles = [
        { muscleGroupId: 2, role: 'primary', weight: 1 },
        { muscleGroupId: 3, role: 'primary', weight: 1 },
      ]
    }, /one primary muscle/i],
    ['zero primary muscles', (fixture: ReturnType<typeof v6CustomFixture>) => {
      ;(fixture.data.customExercises as Record<string, unknown>[])[0]!.muscles = [
        { muscleGroupId: 2, role: 'secondary', weight: 0.5 },
      ]
    }, /one primary muscle/i],
    ['id without the custom prefix', (fixture: ReturnType<typeof v6CustomFixture>) => {
      ;(fixture.data.customExercises as Record<string, unknown>[])[0]!.id = 'backup_press'
    }, /custom_.*prefix/i],
    ['blank name', (fixture: ReturnType<typeof v6CustomFixture>) => {
      ;(fixture.data.customExercises as Record<string, unknown>[])[0]!.name = '   '
    }, /name.*non-empty/i],
    ['duplicate custom names', (fixture: ReturnType<typeof v6CustomFixture>) => {
      const custom = (fixture.data.customExercises as Record<string, unknown>[])[0]!
      ;(fixture.data.customExercises as Record<string, unknown>[]).push({
        ...custom,
        id: 'custom_second_backup_press',
        aliases: [],
      })
    }, /duplicate.*custom exercise name/i],
    ['alias matching another custom name', (fixture: ReturnType<typeof v6CustomFixture>) => {
      const first = (fixture.data.customExercises as Record<string, unknown>[])[0]!
      first.name = 'First Backup Press'
      ;(fixture.data.customExercises as Record<string, unknown>[]).push({
        ...first,
        id: 'custom_second_backup_press',
        name: 'Second Backup Press',
        aliases: ['First Backup Press'],
      })
    }, /conflicts with a custom exercise name/i],
    ['customExercises not an array', (fixture: ReturnType<typeof v6CustomFixture>) => {
      ;(fixture.data as Record<string, unknown>).customExercises = { invalid: true }
    }, /customExercises must be an array/i],
  ] as const)('rejects %s without writing backup source data', async (_name, mutate, error) => {
    const fixture = v6CustomFixture()
    mutate(fixture)
    const before = await backupSourceSnapshot()

    expect(() => normalizeHypertrophyOSBackup(fixture)).toThrow(error)

    expect(await backupSourceSnapshot()).toEqual(before)
  })

  it('restores custom aliases without changing the backup version and rejects collisions', () => {
    const fixture = v6CustomFixture()
    ;(fixture.data.customExercises as Record<string, unknown>[])[0].aliases = [
      '  Landmine Press Alt  ',
      'Press From a Landmine',
    ]

    const backup = normalizeHypertrophyOSBackup(fixture)

    expect(backup.version).toBe(9)
    expect(backup.data.customExercises[0].aliases).toEqual([
      'Landmine Press Alt',
      'Press From a Landmine',
    ])

    const blankAlias = v6CustomFixture()
    ;(blankAlias.data.customExercises as Record<string, unknown>[])[0].aliases = [
      '   ',
      '  Kept Backup Alias  ',
    ]
    expect(normalizeHypertrophyOSBackup(blankAlias).data.customExercises[0].aliases)
      .toEqual(['Kept Backup Alias'])

    const bundledAlias = v6CustomFixture()
    ;(bundledAlias.data.customExercises as Record<string, unknown>[])[0].aliases = ['Pushups']
    expect(() => normalizeHypertrophyOSBackup(bundledAlias)).toThrow(/matches bundled exercise/i)

    const bundledCanonical = v6CustomFixture()
    ;(bundledCanonical.data.customExercises as Record<string, unknown>[])[0].name = 'Pushups'
    expect(() => normalizeHypertrophyOSBackup(bundledCanonical)).toThrow(/duplicates bundled exercise/i)

    const duplicateAlias = v6CustomFixture()
    ;(duplicateAlias.data.customExercises as Record<string, unknown>[])[0].aliases = ['Landmine Press Alt']
    ;(duplicateAlias.data.customExercises as Record<string, unknown>[]).push({
      ...(duplicateAlias.data.customExercises as Record<string, unknown>[])[0],
      id: 'custom_second_press',
      name: 'Second Press',
      aliases: ['Landmine Press Alt'],
    })
    expect(() => normalizeHypertrophyOSBackup(duplicateAlias)).toThrow(/duplicate custom exercise alias/i)
  })

  it('preserves an optional custom exercise note without changing the backup version', () => {
    const fixture = v6CustomFixture()
    ;(fixture.data.customExercises as Record<string, unknown>[])[0].note = '  Keep the handle close.  '

    const backup = normalizeHypertrophyOSBackup(fixture)

    expect(backup.version).toBe(9)
    expect(backup.data.customExercises[0].note).toBe('Keep the handle close.')

    const blank = v6CustomFixture()
    ;(blank.data.customExercises as Record<string, unknown>[])[0].note = '   '
    expect(normalizeHypertrophyOSBackup(blank).data.customExercises[0]).not.toHaveProperty('note')
  })

  it('preserves a custom bodyweight override without changing the backup version', () => {
    const fixture = v6CustomFixture()
    ;(fixture.data.customExercises as Record<string, unknown>[])[0].bodyweightLoadFraction = 0.8

    const backup = normalizeHypertrophyOSBackup(fixture)

    expect(backup.version).toBe(9)
    expect(backup.data.customExercises[0].bodyweightLoadFraction).toBe(0.8)

    const invalid = v6CustomFixture()
    ;(invalid.data.customExercises as Record<string, unknown>[])[0].bodyweightLoadFraction = 1.26
    expect(() => normalizeHypertrophyOSBackup(invalid)).toThrow(/between 0 and 1\.25/i)
  })

  it('preserves the additive custom strength tracking metric and defaults legacy rows to reps', () => {
    const fixture = v6CustomFixture()
    ;(fixture.data.customExercises as Record<string, unknown>[])[0].trackingMetric = 'weight'

    const backup = normalizeHypertrophyOSBackup(fixture)

    expect(backup.version).toBe(9)
    expect(backup.data.customExercises[0].trackingMetric).toBe('weight')
    expect(normalizeHypertrophyOSBackup(v6CustomFixture()).data.customExercises[0])
      .not.toHaveProperty('trackingMetric')

    const invalid = v6CustomFixture()
    ;(invalid.data.customExercises as Record<string, unknown>[])[0].trackingMetric = 'duration'
    expect(() => normalizeHypertrophyOSBackup(invalid)).toThrow(/trackingMetric/i)
  })

  it('preserves additive custom laterality and logged side without changing backup version', () => {
    const fixture = v6CustomFixture()
    ;(fixture.data.customExercises as Record<string, unknown>[])[0].laterality = 'unilateral'
    ;(fixture.data.workoutExercises as Record<string, unknown>[])[0].exerciseId = 'custom_landmine_press'
    ;(fixture.data.exerciseSets as Record<string, unknown>[])[0].side = 'left'

    const backup = normalizeHypertrophyOSBackup(fixture)

    expect(backup.version).toBe(9)
    expect(backup.data.customExercises[0].laterality).toBe('unilateral')
    expect(backup.data.exerciseSets[0].side).toBe('left')
    expect(normalizeHypertrophyOSBackup(v6CustomFixture()).data.exerciseSets[0])
      .not.toHaveProperty('side')

    const invalidLaterality = v6CustomFixture()
    ;(invalidLaterality.data.customExercises as Record<string, unknown>[])[0].laterality = 'alternating'
    expect(() => normalizeHypertrophyOSBackup(invalidLaterality)).toThrow(/laterality/i)

    const invalidSide = v6CustomFixture()
    ;(invalidSide.data.exerciseSets as Record<string, unknown>[])[0].side = 'middle'
    expect(() => normalizeHypertrophyOSBackup(invalidSide)).toThrow(/side/i)
  })

  it('restores custom cardio categories without changing the backup version', () => {
    const activity = v6CustomFixture()
    ;(activity.data.customExercises as Record<string, unknown>[])[0].category = 'cardio'

    const backup = normalizeHypertrophyOSBackup(activity)

    expect(backup.version).toBe(9)
    expect(backup.data.customExercises[0].category).toBe('cardio')
  })

  it('defaults explainability arrays for older backups and preserves v7 reasons', () => {
    const older = normalizeHypertrophyOSBackup(v6CustomFixture())
    expect(older.data.workouts[0].generationReasons).toEqual([])
    expect(older.data.workoutExercises[0].selectionReasons).toEqual([])

    const current = normalizeHypertrophyOSBackup(v7ExplainabilityFixture())
    expect(current.data.workouts[0].generationReasons).toEqual([
      'Built for Push Day using the split and current recovery.',
    ])
    expect(current.data.workoutExercises[0].selectionReasons).toEqual(['Primary mover for Chest.'])
  })

  it('rejects fractional custom muscle ids and missing custom exercise links', () => {
    const fractional = v6CustomFixture()
    ;(fractional.data.customExercises as Record<string, unknown>[])[0].muscles = [
      { muscleGroupId: 1.5, role: 'primary', weight: 1 },
    ]
    expect(() => normalizeHypertrophyOSBackup(fractional)).toThrow(/canonical id/i)

    const missingLink = v6CustomFixture()
    ;(missingLink.data.workoutExercises as Record<string, unknown>[])[0].exerciseId = 'custom_missing'
    expect(() => normalizeHypertrophyOSBackup(missingLink)).toThrow(/missing custom exercise/i)
  })

  it.each([
    ['plan focus intent', (fixture: ReturnType<typeof v6CustomFixture>) => {
      ;(fixture.data.planConfig as Record<string, unknown>).focusExerciseIds = ['custom_missing']
    }],
    ['plan machine station', (fixture: ReturnType<typeof v6CustomFixture>) => {
      ;(fixture.data.planConfig as Record<string, unknown>).machineStationProfiles = [{
        id: 'station-missing',
        name: 'Missing station',
        exerciseIds: ['custom_missing'],
        availableWeightsKg: [],
        loadingIncrementKg: null,
      }]
    }],
    ['program focus intent', (fixture: ReturnType<typeof v6CustomFixture>) => {
      ;(fixture.data.programs as Record<string, unknown>[])[0].focusExerciseIds = ['custom_missing']
    }],
    ['saved gym-profile machine station', (fixture: ReturnType<typeof v6CustomFixture>) => {
      ;(fixture.data.gymProfiles as Record<string, unknown>[])[0].machineStationProfiles = [{
        id: 'station-missing',
        name: 'Missing station',
        exerciseIds: ['custom_missing'],
        availableWeightsKg: [],
        loadingIncrementKg: null,
      }]
    }],
  ])('rejects missing custom links from %s metadata', (_label, mutate) => {
    const fixture = v6CustomFixture()
    mutate(fixture)
    expect(() => normalizeHypertrophyOSBackup(fixture)).toThrow(/missing custom exercise/i)
  })

  it('round-trips v2 templates and sanitizes prescription fields like a workout exercise', () => {
    const backup = normalizeHypertrophyOSBackup(v2Fixture())
    expect(backup.data.workoutTemplates).toHaveLength(1)
    expect(backup.data.workoutTemplates[0].source).toBe('from_workout')
    expect(backup.data.workoutTemplates[0].sourceWorkoutId).toBe('w_backup')
    expect(backup.data.templateExercises).toHaveLength(1)
    expect(backup.data.templateExercises[0].targetWeightKg).toBeNull() // -5 sanitized
  })

  it('restores v1 files (no template arrays) with empty templates', () => {
    const backup = normalizeHypertrophyOSBackup(backupFixture()) // version 1, no template keys
    expect(backup.data.progressPhotos).toEqual([])
    expect(backup.data.gymProfiles).toEqual([])
    expect(backup.data.gymEquipment).toEqual([])
    expect(backup.data.programs).toEqual([])
    expect(backup.data.workoutTemplates).toEqual([])
    expect(backup.data.templateExercises).toEqual([])
    expect(backup.data.programCycleOverrides).toEqual([])
    expect(backup.data.exerciseFeedback).toEqual([])
    expect(backup.data.customExercises).toEqual([])
  })

  it('normalizes an older backup with omitted optional arrays without mutating source links', () => {
    const fixture = backupFixture() // version 1 intentionally omits newer optional table arrays
    const source = backupFixture()

    const backup = normalizeHypertrophyOSBackup(fixture)

    expect({
      progressPhotos: backup.data.progressPhotos,
      gymProfiles: backup.data.gymProfiles,
      gymEquipment: backup.data.gymEquipment,
      programs: backup.data.programs,
      workoutTemplates: backup.data.workoutTemplates,
      templateExercises: backup.data.templateExercises,
      programCycleOverrides: backup.data.programCycleOverrides,
      exerciseFeedback: backup.data.exerciseFeedback,
      customExercises: backup.data.customExercises,
    }).toEqual({
      progressPhotos: [],
      gymProfiles: [],
      gymEquipment: [],
      programs: [],
      workoutTemplates: [],
      templateExercises: [],
      programCycleOverrides: [],
      exerciseFeedback: [],
      customExercises: [],
    })
    expect(backup.data.workoutExercises).toEqual([
      expect.objectContaining({ id: 'we_backup', workoutId: 'w_backup' }),
    ])
    expect(backup.data.exerciseSets).toEqual([
      expect.objectContaining({ id: 's_backup', workoutExerciseId: 'we_backup' }),
    ])
    expect(fixture).toEqual(source)
  })

  const introducedBackupTableCases: Array<{
    version: number
    table: string
    fixture: () => unknown
  }> = [
    { version: 2, table: 'workoutTemplates', fixture: v2Fixture },
    { version: 2, table: 'templateExercises', fixture: v2Fixture },
    { version: 3, table: 'gymProfiles', fixture: v3Fixture },
    { version: 3, table: 'gymEquipment', fixture: v3Fixture },
    { version: 4, table: 'progressPhotos', fixture: v4ProgramFixture },
    { version: 4, table: 'programs', fixture: v4ProgramFixture },
    { version: 4, table: 'programCycleOverrides', fixture: v4ProgramFixture },
    { version: 5, table: 'exerciseFeedback', fixture: v5FeedbackFixture },
    { version: 6, table: 'customExercises', fixture: v6CustomFixture },
    { version: 9, table: 'exerciseSetSegments', fixture: v9SetSegmentsFixture },
  ]

  it.each(introducedBackupTableCases)(
    'rejects a missing $table table from a v$version backup',
    ({ table, fixture }) => {
      const value = fixture() as { data: Record<string, unknown> }
      delete value.data[table]

      expect(() => normalizeHypertrophyOSBackup(value)).toThrow(
        `backup.data.${table} must be an array.`,
      )
    },
  )

  it('rejects a missing current-version table before replacing persisted rows', async () => {
    await atomicDb.workouts.put(atomicWorkoutRecord({ id: 'w-preserve-on-invalid-backup' }))
    const before = await backupSourceSnapshot()
    const invalid = v9SetSegmentsFixture() as { data: Record<string, unknown> }
    delete invalid.data.customExercises

    await expect(restoreHypertrophyOSBackup(JSON.stringify(invalid))).rejects.toThrow(
      /backup\.data\.customExercises must be an array/i,
    )
    expect(await backupSourceSnapshot()).toEqual(before)
  })

  const DOCUMENTED_BACKUP_VERSION = 9
  const SHIPPED_BACKUP_VERSIONS = [1, 2, 3, 4, 5, 6, 7, 8, 9] as const

  type NormalizedBackup = ReturnType<typeof normalizeHypertrophyOSBackup>
  const backupVersionCases: Array<{
    version: number
    history: string
    fixture: () => unknown
    verifyIntroducedData: (backup: NormalizedBackup) => void
  }> = [
    {
      version: 1,
      history: 'core logs and body metrics',
      fixture: backupFixture,
      verifyIntroducedData: (backup) => {
        expect({
          progressPhotos: backup.data.progressPhotos,
          gymProfiles: backup.data.gymProfiles,
          gymEquipment: backup.data.gymEquipment,
          programs: backup.data.programs,
          workoutTemplates: backup.data.workoutTemplates,
          templateExercises: backup.data.templateExercises,
          programCycleOverrides: backup.data.programCycleOverrides,
          exerciseFeedback: backup.data.exerciseFeedback,
          customExercises: backup.data.customExercises,
        }).toEqual({
          progressPhotos: [],
          gymProfiles: [],
          gymEquipment: [],
          programs: [],
          workoutTemplates: [],
          templateExercises: [],
          programCycleOverrides: [],
          exerciseFeedback: [],
          customExercises: [],
        })
      },
    },
    {
      version: 2,
      history: 'saved workout templates',
      fixture: v2Fixture,
      verifyIntroducedData: (backup) => {
        expect(backup.data.workoutTemplates).toEqual([
          expect.objectContaining({ id: 'wt_1', sourceWorkoutId: 'w_backup' }),
        ])
        expect(backup.data.templateExercises).toEqual([
          expect.objectContaining({ id: 'te_1', templateId: 'wt_1', targetWeightKg: null }),
        ])
      },
    },
    {
      version: 3,
      history: 'gym profiles and equipment',
      fixture: v3Fixture,
      verifyIntroducedData: (backup) => {
        expect(backup.data.planConfig.activeGymProfileId).toBe('gp_1')
        expect(backup.data.gymProfiles).toEqual([
          expect.objectContaining({ id: 'gp_1', name: 'Home', availableWeightsKg: [20, 30.123] }),
        ])
        expect(backup.data.gymEquipment.map((row) => row.id)).toEqual(['ge_1', 'ge_2'])
      },
    },
    {
      version: 4,
      history: 'progress photos, programs, and cycle overrides',
      fixture: v4ProgramFixture,
      verifyIntroducedData: (backup) => {
        expect(backup.data.progressPhotos).toEqual([
          expect.objectContaining({ id: 'pp_1', imageDataUrl: TINY_PNG_DATA_URL }),
        ])
        expect(backup.data.programs).toEqual([
          expect.objectContaining({ id: 'prog_1', goal: 'strength', gymProfileId: 'gp_1' }),
        ])
        expect(backup.data.workoutTemplates[0]).toMatchObject({ id: 'wt_1', programId: 'prog_1' })
        expect(backup.data.workouts[0]).toMatchObject({
          id: 'w_backup',
          programId: 'prog_1',
          programTemplateId: 'wt_1',
        })
        expect(backup.data.programCycleOverrides).toEqual([
          expect.objectContaining({ id: 'pco_1', exerciseId: null }),
        ])
      },
    },
    {
      version: 5,
      history: 'exercise feedback',
      fixture: v5FeedbackFixture,
      verifyIntroducedData: (backup) => {
        expect(backup.data.exerciseFeedback).toEqual([
          expect.objectContaining({
            id: `feedback:${EXERCISES[0].id}`,
            exerciseId: EXERCISES[0].id,
            restSeconds: null,
          }),
        ])
      },
    },
    {
      version: 6,
      history: 'custom exercises',
      fixture: v6CustomFixture,
      verifyIntroducedData: (backup) => {
        expect(backup.data.customExercises).toEqual([
          expect.objectContaining({ id: 'custom_landmine_press', name: 'Landmine Press' }),
        ])
      },
    },
    {
      version: 7,
      history: 'generator explanations',
      fixture: v7ExplainabilityFixture,
      verifyIntroducedData: (backup) => {
        expect(backup.data.workouts[0].generationReasons).toEqual([
          'Built for Push Day using the split and current recovery.',
        ])
        expect(backup.data.workoutExercises[0].selectionReasons).toEqual([
          'Primary mover for Chest.',
        ])
      },
    },
    {
      version: 8,
      history: 'cycle-only exercise replacements',
      fixture: v8CycleReplacementFixture,
      verifyIntroducedData: (backup) => {
        expect(backup.data.programCycleOverrides).toEqual([
          expect.objectContaining({ id: 'pco_1', exerciseId: EXERCISES[1].id }),
        ])
      },
    },
    {
      version: 9,
      history: 'normalized drop/myo child bouts',
      fixture: v9SetSegmentsFixture,
      verifyIntroducedData: (backup) => {
        expect(backup.data.exerciseSets[0]).toMatchObject({ id: 's_backup', setType: 'drop' })
        expect(backup.data.exerciseSetSegments).toEqual([
          expect.objectContaining({
            id: 'segment_backup',
            exerciseSetId: 's_backup',
            segmentIndex: 0,
            reps: 6,
            partialReps: 2,
            hitFailure: true,
          }),
        ])
      },
    },
  ]

  /*
   * This matrix deliberately copies the documented format history instead of importing private
   * implementation constants. A new export version or a changed accepted range must therefore be
   * accompanied by an explicit fixture and assertion for the data that version introduced.
   */
  describe('backup version compatibility matrix', () => {
    it('enumerates every documented shipped version exactly once', () => {
      expect(backupVersionCases.map(({ version }) => version)).toEqual(SHIPPED_BACKUP_VERSIONS)
    })

    it.each(backupVersionCases)(
      'restores v$version ($history) through the database without losing introduced records',
      async ({ version, fixture, verifyIntroducedData }) => {
        const result = await restoreHypertrophyOSBackup(JSON.stringify(fixture()))
        expect(result).toMatchObject({
          workoutsRestored: 1,
          workoutExercisesRestored: 1,
          setsRestored: 1,
          setSegmentsRestored: version === 9 ? 1 : 0,
          bodyMetricsRestored: 1,
        })

        const current = parseHypertrophyOSBackupJson(await exportHypertrophyOSBackup())
        expect(current.version).toBe(DOCUMENTED_BACKUP_VERSION)
        expect(current.data.workouts).toEqual([expect.objectContaining({ id: 'w_backup' })])
        expect(current.data.workoutExercises).toEqual([
          expect.objectContaining({ id: 'we_backup', workoutId: 'w_backup' }),
        ])
        expect(current.data.exerciseSets).toEqual([
          expect.objectContaining({ id: 's_backup', workoutExerciseId: 'we_backup' }),
        ])
        expect(current.data.settings.id).toBe('singleton')
        expect(current.data.planConfig.id).toBe('singleton')
        verifyIntroducedData(current)
      },
    )

    it('refuses every unsupported version shape with an actionable message', () => {
      const rejected: unknown[] = [
        DOCUMENTED_BACKUP_VERSION + 1,
        0,
        -1,
        1.5,
        String(DOCUMENTED_BACKUP_VERSION), // a number-like string is still not a number
        null,
        undefined,
        Number.NaN,
        Number.POSITIVE_INFINITY,
        [DOCUMENTED_BACKUP_VERSION],
      ]

      for (const version of rejected) {
        const fixture = backupFixture() as Record<string, unknown>
        fixture.version = version
        expect(
          () => normalizeHypertrophyOSBackup(fixture),
          `version ${String(version)} must be refused`,
        ).toThrow(/unsupported.*version/i)
      }
    })

    it('names the offending version in the error so the user can act on it', () => {
      const fixture = backupFixture() as Record<string, unknown>
      fixture.version = 999
      expect(() => normalizeHypertrophyOSBackup(fixture)).toThrow(/999/)
    })

    it('exports the current stable shape and restores that exported file end to end', async () => {
      await restoreHypertrophyOSBackup(JSON.stringify(v8CycleReplacementFixture()))
      const exported = await exportHypertrophyOSBackup()
      const raw = JSON.parse(exported) as {
        app: string
        version: number
        exportedAt: number
        data: Record<string, unknown>
      }

      expect(Object.keys(raw)).toEqual(['app', 'version', 'exportedAt', 'data'])
      expect(raw.app).toBe('HypertrophyOS')
      expect(raw.version).toBe(DOCUMENTED_BACKUP_VERSION)
      expect(typeof raw.exportedAt).toBe('number')
      expect(Object.keys(raw.data)).toEqual([
        'settings',
        'planConfig',
        'workouts',
        'workoutExercises',
        'exerciseSets',
        'exerciseSetSegments',
        'bodyMetrics',
        'progressPhotos', 'gymProfiles', 'gymEquipment', 'programs', 'workoutTemplates',
        'templateExercises', 'programCycleOverrides', 'exerciseFeedback', 'customExercises',
      ])
      expect(raw.data.programCycleOverrides).toEqual([
        expect.objectContaining({ id: 'pco_1', exerciseId: EXERCISES[1].id }),
      ])

      const result = await restoreHypertrophyOSBackup(exported)
      expect(result.programCycleOverridesRestored).toBe(1)
      expect((await atomicDb.programCycleOverrides.get('pco_1'))?.exerciseId).toBe(EXERCISES[1].id)
    })
  })

  it('rejects duplicate source-record ids before restore can overwrite rows', () => {
    const duplicateWorkout = v4ProgramFixture()
    const workouts = duplicateWorkout.data.workouts as Record<string, unknown>[]
    workouts.push({ ...workouts[0] })
    expect(() => normalizeHypertrophyOSBackup(duplicateWorkout)).toThrow(/duplicate workout/i)

    const duplicateTemplate = v4ProgramFixture()
    const templates = duplicateTemplate.data.workoutTemplates as Record<string, unknown>[]
    templates.push({ ...templates[0] })
    expect(() => normalizeHypertrophyOSBackup(duplicateTemplate)).toThrow(/duplicate workout template/i)
  })

  it.each([
    {
      failure: 'duplicate source ids',
      fixture: () => {
        const duplicate = v4ProgramFixture()
        const workouts = duplicate.data.workouts as Record<string, unknown>[]
        workouts.push({ ...workouts[0] })
        return duplicate
      },
      error: /duplicate workout/i,
    },
    {
      failure: 'program/template ownership mismatches',
      fixture: () => {
        const mismatched = v4ProgramFixture()
        ;(mismatched.data.workoutTemplates as Record<string, unknown>[])[0].programId = null
        return mismatched
      },
      error: /outside its program template/i,
    },
  ])('rejects $failure before a transaction and preserves every local source table', async ({ fixture, error }) => {
    const oldWorkout = atomicWorkoutRecord({ id: 'w-before-invalid-restore' })
    const oldSlot = we({
      id: 'we-before-invalid-restore',
      workoutId: oldWorkout.id,
      exerciseId: ATOMIC_EXERCISE_ID,
    })
    await atomicDb.settings.put({ ...DEFAULT_SETTINGS, bodyweightKg: 77 })
    await atomicDb.planConfig.put(DEFAULT_PLAN)
    await atomicDb.workouts.put(oldWorkout)
    await atomicDb.workoutExercises.put(oldSlot)
    await atomicDb.exerciseSets.put(atomicSet(oldSlot.id))
    await atomicDb.bodyMetrics.put({ id: 'bm-before-invalid-restore', loggedAt: 1, bodyweightKg: 77 })
    const before = await backupSourceSnapshot()

    await expect(restoreHypertrophyOSBackup(JSON.stringify(fixture()))).rejects.toThrow(error)

    expect(await backupSourceSnapshot()).toEqual(before)
    expect(atomicTransactionTables()).toEqual([])
  })

  it('rejects broken gym profile links', () => {
    const orphan = v3Fixture()
    ;(orphan.data.gymEquipment as { gymProfileId: string }[])[0].gymProfileId = 'missing'
    expect(() => normalizeHypertrophyOSBackup(orphan)).toThrow(/missing gym profile/i)

    const missingActive = v3Fixture()
    ;(missingActive.data.planConfig as Record<string, unknown>).activeGymProfileId = 'missing'
    expect(() => normalizeHypertrophyOSBackup(missingActive)).toThrow(/missing gym profile/i)
  })

  it('rejects broken program links', () => {
    const missingTemplateProgram = v4ProgramFixture()
    ;(missingTemplateProgram.data.workoutTemplates as Record<string, unknown>[])[0].programId = 'missing'
    expect(() => normalizeHypertrophyOSBackup(missingTemplateProgram)).toThrow(/missing program/i)

    const missingWorkoutProgram = v4ProgramFixture()
    ;(missingWorkoutProgram.data.workouts as Record<string, unknown>[])[0].programId = 'missing'
    expect(() => normalizeHypertrophyOSBackup(missingWorkoutProgram)).toThrow(/missing program/i)

    const missingWorkoutTemplate = v4ProgramFixture()
    ;(missingWorkoutTemplate.data.workouts as Record<string, unknown>[])[0].programTemplateId = 'missing'
    expect(() => normalizeHypertrophyOSBackup(missingWorkoutTemplate)).toThrow(/missing program template/i)

    const mismatchedWorkoutTemplate = v4ProgramFixture()
    ;(mismatchedWorkoutTemplate.data.workoutTemplates as Record<string, unknown>[])[0].programId = null
    expect(() => normalizeHypertrophyOSBackup(mismatchedWorkoutTemplate)).toThrow(/outside its program template/i)

    const crossProgramTemplate = v4ProgramFixture()
    ;(crossProgramTemplate.data.programs as Record<string, unknown>[]).push({
      ...(crossProgramTemplate.data.programs as Record<string, unknown>[])[0],
      id: 'prog_2',
      name: 'Second Block',
      status: 'library',
    })
    ;(crossProgramTemplate.data.workoutTemplates as Record<string, unknown>[])[0].programId = 'prog_2'
    expect(() => normalizeHypertrophyOSBackup(crossProgramTemplate)).toThrow(/outside its program template/i)

    const crossProgramOverride = v4ProgramFixture()
    ;(crossProgramOverride.data.programs as Record<string, unknown>[]).push({
      ...(crossProgramOverride.data.programs as Record<string, unknown>[])[0],
      id: 'prog_2',
      name: 'Second Block',
      status: 'library',
    })
    ;(crossProgramOverride.data.workoutTemplates as Record<string, unknown>[])[0].programId = 'prog_2'
    const workout = (crossProgramOverride.data.workouts as Record<string, unknown>[])[0]!
    workout.source = 'manual'
    workout.programId = null
    workout.programTemplateId = null
    workout.programCycleIndex = null
    expect(() => normalizeHypertrophyOSBackup(crossProgramOverride)).toThrow(/outside its program/i)

    const duplicateActive = v4ProgramFixture()
    ;(duplicateActive.data.programs as Record<string, unknown>[]).push({
      ...(duplicateActive.data.programs as Record<string, unknown>[])[0],
      id: 'prog_2',
    })
    expect(() => normalizeHypertrophyOSBackup(duplicateActive)).toThrow(/more than one active program/i)

    const missingOverrideSlot = v4ProgramFixture()
    ;(missingOverrideSlot.data.programCycleOverrides as Record<string, unknown>[])[0].templateExerciseId = 'missing'
    expect(() => normalizeHypertrophyOSBackup(missingOverrideSlot)).toThrow(/missing template exercise/i)

    const nonProgramWithLinks = v4ProgramFixture()
    ;(nonProgramWithLinks.data.workouts as Record<string, unknown>[])[0].source = 'generated'
    expect(() => normalizeHypertrophyOSBackup(nonProgramWithLinks)).toThrow(/non-program.*provenance/i)

    const programWithoutDayLink = v4ProgramFixture()
    ;(programWithoutDayLink.data.workouts as Record<string, unknown>[])[0].programTemplateId = null
    expect(() => normalizeHypertrophyOSBackup(programWithoutDayLink)).toThrow(/missing program provenance/i)
  })

  it('rejects a workout exercise whose parent workout is missing', () => {
    const fixture = backupFixture()
    fixture.data.workoutExercises[0].workoutId = 'missing'

    expect(() => normalizeHypertrophyOSBackup(fixture)).toThrow(/missing workout/i)
  })

  it('rejects a program that points to a missing gym profile', () => {
    const fixture = v4ProgramFixture()
    ;(fixture.data.programs as Record<string, unknown>[])[0].gymProfileId = 'missing'

    expect(() => normalizeHypertrophyOSBackup(fixture)).toThrow(/missing gym profile/i)
  })

  it('rejects exercises under a program rest day', () => {
    const fixture = v4ProgramFixture()
    ;(fixture.data.workoutTemplates as Record<string, unknown>[])[0].isRestDay = true

    expect(() => normalizeHypertrophyOSBackup(fixture)).toThrow(/rest day.*cannot contain exercises/i)
  })

  it.each([
    ['warm-up parent', (parent: Record<string, unknown>) => {
      parent.isWarmup = true
      parent.setType = 'warmup'
    }, /warm-up set/i],
    ['non-grouped parent', (parent: Record<string, unknown>) => {
      parent.setType = 'normal'
    }, /non-grouped set/i],
    ['timed parent', (parent: Record<string, unknown>) => {
      parent.durationS = 30
    }, /timed.*(?:drop|set)/i],
    ['non-contiguous segment indexes', (_parent: Record<string, unknown>, segments: Record<string, unknown>[]) => {
      segments[0].segmentIndex = 2
    }, /non-contiguous segment indexes/i],
    ['duplicate segment indexes', (_parent: Record<string, unknown>, segments: Record<string, unknown>[]) => {
      segments.push({ ...segments[0], id: 'segment_backup_duplicate' })
    }, /duplicate or non-contiguous segment indexes/i],
  ])('rejects a grouped-set backup with a %s', (_label, mutate, error) => {
    const fixture = v9SetSegmentsFixture()
    const parent = (fixture.data.exerciseSets as Record<string, unknown>[])[0]
    const segments = (fixture.data as Record<string, unknown>).exerciseSetSegments as Record<string, unknown>[]
    mutate(parent, segments)

    expect(() => normalizeHypertrophyOSBackup(fixture)).toThrow(error)
  })

  it.each([
    ['an invalid cycle', (override: Record<string, unknown>) => {
      override.cycleIndex = 8
    }, /invalid cycle/i],
    ['a missing program', (override: Record<string, unknown>) => {
      override.programId = 'missing'
    }, /missing program/i],
    ['a duplicate cycle/template key', (_override: Record<string, unknown>, overrides: Record<string, unknown>[]) => {
      overrides.push({ ...overrides[0], id: 'pco_duplicate' })
    }, /duplicate program cycle override/i],
  ])('rejects a backup program cycle override with %s', (_label, mutate, error) => {
    const fixture = v4ProgramFixture()
    const overrides = fixture.data.programCycleOverrides as Record<string, unknown>[]
    mutate(overrides[0], overrides)

    expect(() => normalizeHypertrophyOSBackup(fixture)).toThrow(error)
  })

  it.each([
    ['template exercise', (fixture: ReturnType<typeof v6CustomFixture>) => {
      ;(fixture.data.templateExercises as Record<string, unknown>[])[0].exerciseId = 'custom_missing'
    }],
    ['exercise feedback', (fixture: ReturnType<typeof v6CustomFixture>) => {
      ;(fixture.data.exerciseFeedback as Record<string, unknown>[])[0].exerciseId = 'custom_missing'
    }],
    ['cycle override', (fixture: ReturnType<typeof v6CustomFixture>) => {
      ;(fixture.data.programCycleOverrides as Record<string, unknown>[])[0].exerciseId = 'custom_missing'
    }],
  ])('rejects a missing custom link from a %s row', (_label, mutate) => {
    const fixture = v6CustomFixture()
    mutate(fixture)

    expect(() => normalizeHypertrophyOSBackup(fixture)).toThrow(/missing custom exercise/i)
  })

  it('rejects an orphan template exercise', () => {
    const f = v2Fixture()
    ;(f.data.templateExercises as { templateId: string }[])[0].templateId = 'missing'
    expect(() => normalizeHypertrophyOSBackup(f)).toThrow(/missing template/i)
  })

  it('restores every source table atomically when a later backup write fails', async () => {
    const oldWorkout = atomicWorkoutRecord({ id: 'w-old-restore' })
    const oldSlot = we({ id: 'we-old-restore', workoutId: oldWorkout.id, exerciseId: ATOMIC_EXERCISE_ID })
    const oldSet = { ...atomicSet(oldSlot.id), setType: 'drop' as const }
    const oldSegment = {
      id: 'segment-old-restore',
      exerciseSetId: oldSet.id,
      segmentIndex: 0,
      reps: 4,
      weightKg: 40,
    }
    const oldProgram = atomicProgramRecord({ id: 'prog-old-restore' })
    const oldTemplate = tpl({ id: 'wt-old-restore', programId: oldProgram.id, programRevision: 0 })
    const oldTemplateExercise = te({
      id: 'te-old-restore',
      templateId: oldTemplate.id,
      exerciseId: ATOMIC_EXERCISE_ID,
    })
    await atomicDb.settings.put({ ...DEFAULT_SETTINGS, bodyweightKg: 77 })
    await atomicDb.planConfig.put(DEFAULT_PLAN)
    await atomicDb.workouts.put(oldWorkout)
    await atomicDb.workoutExercises.put(oldSlot)
    await atomicDb.exerciseSets.put(oldSet)
    await atomicDb.exerciseSetSegments.put(oldSegment)
    await atomicDb.bodyMetrics.put({ id: 'bm-old-restore' })
    await atomicDb.progressPhotos.put({ id: 'pp-old-restore' })
    await atomicDb.gymProfiles.put({ id: 'gp-old-restore' })
    await atomicDb.gymEquipment.put({ id: 'ge-old-restore' })
    await atomicDb.programs.put(oldProgram)
    await atomicDb.workoutTemplates.put(oldTemplate)
    await atomicDb.templateExercises.put(oldTemplateExercise)
    await atomicDb.programCycleOverrides.put({ id: 'pco-old-restore' })
    await atomicDb.exerciseFeedback.put({ id: 'feedback-old-restore' })
    await atomicDb.customExercises.put({ id: 'custom-old-restore' })
    const before = await Promise.all([
      atomicDb.settings.toArray(),
      atomicDb.planConfig.toArray(),
      atomicDb.workouts.toArray(),
      atomicDb.workoutExercises.toArray(),
      atomicDb.exerciseSets.toArray(),
      atomicDb.exerciseSetSegments.toArray(),
      atomicDb.bodyMetrics.toArray(),
      atomicDb.progressPhotos.toArray(),
      atomicDb.gymProfiles.toArray(),
      atomicDb.gymEquipment.toArray(),
      atomicDb.programs.toArray(),
      atomicDb.workoutTemplates.toArray(),
      atomicDb.templateExercises.toArray(),
      atomicDb.programCycleOverrides.toArray(),
      atomicDb.exerciseFeedback.toArray(),
      atomicDb.customExercises.toArray(),
    ])

    const fixture = v4ProgramFixture()
    fixture.data.exerciseSets[0].reps = 8
    atomicDb.failNext('templateExercises', 'bulkPut')

    await expect(restoreHypertrophyOSBackup(JSON.stringify(fixture))).rejects.toThrow(
      /injected templateExercises\.bulkPut failure/i,
    )

    const after = await Promise.all([
      atomicDb.settings.toArray(),
      atomicDb.planConfig.toArray(),
      atomicDb.workouts.toArray(),
      atomicDb.workoutExercises.toArray(),
      atomicDb.exerciseSets.toArray(),
      atomicDb.exerciseSetSegments.toArray(),
      atomicDb.bodyMetrics.toArray(),
      atomicDb.progressPhotos.toArray(),
      atomicDb.gymProfiles.toArray(),
      atomicDb.gymEquipment.toArray(),
      atomicDb.programs.toArray(),
      atomicDb.workoutTemplates.toArray(),
      atomicDb.templateExercises.toArray(),
      atomicDb.programCycleOverrides.toArray(),
      atomicDb.exerciseFeedback.toArray(),
      atomicDb.customExercises.toArray(),
    ])
    expect(after).toEqual(before)
    expect(await atomicDb.workouts.get('w_backup')).toBeUndefined()
    expect(await atomicDb.workoutTemplates.get('wt_1')).toBeUndefined()
    expect(await atomicDb.programs.get('prog_1')).toBeUndefined()
    expect(atomicTransactionTables()).toEqual([
      'settings',
      'planConfig',
      'workouts',
      'workoutExercises',
      'exerciseSets',
      'exerciseSetSegments',
      'bodyMetrics',
      'progressPhotos',
      'gymProfiles',
      'gymEquipment',
      'programs',
      'workoutTemplates',
      'templateExercises',
      'programCycleOverrides',
      'exerciseFeedback',
      'customExercises',
    ])
  })
})

/*
 * The `latest_logged` weight-adaptation path had no coverage at all, which is how it kept a
 * per-exercise full-table read for so long: the loop called a helper that materialised every
 * `ExerciseSet` and every `WorkoutExercise` once per template slot, so the cost grew with the
 * user's entire logging history. Reading once and mapping is only safe if the selection rules are
 * unchanged, so these pin the behaviour rather than the shape.
 */
describe('adaptTemplateExercisesToLatestLogged', () => {
  const asOf = 1_000
  const workoutExercises = [
    { id: 'we_old', exerciseId: 'bench' },
    { id: 'we_new', exerciseId: 'bench' },
    { id: 'we_future', exerciseId: 'bench' },
    { id: 'we_squat_warmup', exerciseId: 'squat' },
  ]
  const sets = [
    loggedSet({ id: 'a', workoutExerciseId: 'we_old', loggedAt: 100, weightKg: 60 }),
    loggedSet({ id: 'b', workoutExerciseId: 'we_new', loggedAt: 500, weightKg: 80 }),
    loggedSet({ id: 'c', workoutExerciseId: 'we_future', loggedAt: 5_000, weightKg: 999 }),
    loggedSet({ id: 'd', workoutExerciseId: 'we_squat_warmup', loggedAt: 400, weightKg: 40, isWarmup: true }),
  ]

  it('uses the most recent working weight for each slot', () => {
    const adapted = adaptTemplateExercisesToLatestLogged(
      [{ exerciseId: 'bench', targetWeightKg: 50 }],
      sets,
      workoutExercises,
      asOf,
    )
    expect(adapted[0].targetWeightKg).toBe(80)
  })

  it('ignores sets logged after the asOf boundary', () => {
    const adapted = adaptTemplateExercisesToLatestLogged(
      [{ exerciseId: 'bench', targetWeightKg: 50 }],
      sets,
      workoutExercises,
      asOf,
    )
    // 999kg was logged in the future relative to asOf and must not leak into the prescription.
    expect(adapted[0].targetWeightKg).not.toBe(999)
  })

  it('keeps the authored target when a slot has no usable history', () => {
    // squat has only a warm-up set, which is not a working weight.
    const adapted = adaptTemplateExercisesToLatestLogged(
      [{ exerciseId: 'squat', targetWeightKg: 70 }],
      sets,
      workoutExercises,
      asOf,
    )
    expect(adapted[0].targetWeightKg).toBe(70)
  })

  it('adapts every slot in one pass and does not mutate the input', () => {
    const input = [
      { exerciseId: 'bench', targetWeightKg: 50 },
      { exerciseId: 'squat', targetWeightKg: 70 },
    ]
    const adapted = adaptTemplateExercisesToLatestLogged(input, sets, workoutExercises, asOf)
    expect(adapted.map((a) => a.targetWeightKg)).toEqual([80, 70])
    expect(input.map((a) => a.targetWeightKg)).toEqual([50, 70])
  })
})

/*
 * Four exports with NO test coverage at all, found by checking every exported function in this file
 * against every test file for even a mention of its name. Each has exactly one non-test caller, so
 * they are live code rather than leftovers.
 *
 * `updateBodyMetric` is the consequential one: it calls `syncBodyweightSettingFromLatestMetric`, so
 * correcting a logged bodyweight is what keeps `settings.bodyweightKg` - and therefore every
 * bodyweight-loaded est-1RM in the app - in step with reality.
 */
describe('body metric and exercise feedback writers', () => {
  /*
   * A top-level describe does not inherit the resets used by the blocks above, so without this the
   * in-memory tables carry rows from earlier tests - which is exactly how the first run of this
   * block reported the previous test's metric as "latest".
   */
  beforeEach(() => {
    atomicDb.reset()
  })

  it('propagates a corrected bodyweight into the setting the engines read', async () => {
    await atomicDb.bodyMetrics.put(buildBodyMetricRecord({ loggedAt: 1_000, bodyweightKg: 80 }, 'm1'))
    await updateBodyMetric('m1', { bodyweightKg: 84 })

    // Not merely stored: the est-1RM of every bodyweight movement is scored against this number.
    expect((await atomicDb.settings.get('singleton'))?.bodyweightKg).toBe(84)
  })

  it('commits a body metric and its bodyweight setting together', async () => {
    atomicDb.transactionTables.length = 0

    await createBodyMetric({ loggedAt: 1_000, bodyweightKg: 84 })

    expect(await atomicDb.bodyMetrics.count()).toBe(1)
    expect((await atomicDb.settings.get('singleton'))?.bodyweightKg).toBe(84)
    expect(atomicTransactionTables()).toEqual(['bodyMetrics', 'settings'])
  })

  it('rejects a fresh metric id collision without replacing the existing snapshot', async () => {
    const existing = buildBodyMetricRecord({ loggedAt: 1_000, bodyweightKg: 80 }, 'bm-metric-collision')
    await atomicDb.bodyMetrics.put(existing)
    idControl.make = (prefix) => prefix === 'bm' ? existing.id : `${prefix}_fresh`

    await expect(createBodyMetric({ loggedAt: 2_000, bodyweightKg: 84 })).rejects.toThrow(/already exists/i)
    expect(await atomicDb.bodyMetrics.toArray()).toEqual([existing])
    expect(await atomicDb.settings.toArray()).toEqual([])
  })

  it('rolls back a body metric when its synchronized setting cannot be written', async () => {
    atomicDb.failNext('settings', 'put')

    await expect(createBodyMetric({ loggedAt: 1_000, bodyweightKg: 84 })).rejects.toThrow(
      /injected settings\.put failure/i,
    )

    expect(await atomicDb.bodyMetrics.count()).toBe(0)
    expect(await atomicDb.settings.count()).toBe(0)
    expect(atomicTransactionTables()).toEqual(['bodyMetrics', 'settings'])
  })

  it('leaves fields the patch does not mention alone', async () => {
    await atomicDb.bodyMetrics.put(
      buildBodyMetricRecord({ loggedAt: 1_000, bodyweightKg: 80, waistCm: 82, note: 'morning' }, 'm1'),
    )
    await updateBodyMetric('m1', { bodyweightKg: 81 })

    // A patch is a patch: correcting the weight must not blank the measurements logged beside it.
    const stored = await atomicDb.bodyMetrics.get('m1')
    expect(stored?.bodyweightKg).toBe(81)
    expect(stored?.waistCm).toBe(82)
    expect(stored?.note).toBe('morning')
  })

  it('does not touch the bodyweight setting when a non-weight field is corrected', async () => {
    await atomicDb.bodyMetrics.put(buildBodyMetricRecord({ loggedAt: 1_000, bodyweightKg: 80 }, 'm1'))
    await updateBodyMetric('m1', { bodyweightKg: 80 })
    await atomicDb.settings.put({ ...(await atomicDb.settings.get('singleton'))!, bodyweightKg: 99 })

    await updateBodyMetric('m1', { waistCm: 84 })

    /*
     * The sync only writes when the latest metric HAS a bodyweight, and it writes that weight -
     * so editing a waist measurement must not resurrect or rewrite anything. Here the stored 99 is
     * overwritten back to the metric's own 80, which is the sync doing its job rather than a leak.
     */
    expect((await atomicDb.settings.get('singleton'))?.bodyweightKg).toBe(80)
  })

  it('returns the newest metric whatever order the rows were written in', async () => {
    await atomicDb.bodyMetrics.put(buildBodyMetricRecord({ loggedAt: 5_000, bodyweightKg: 82 }, 'mid'))
    await atomicDb.bodyMetrics.put(buildBodyMetricRecord({ loggedAt: 9_000, bodyweightKg: 83 }, 'newest'))
    await atomicDb.bodyMetrics.put(buildBodyMetricRecord({ loggedAt: 1_000, bodyweightKg: 80 }, 'oldest'))

    expect((await latestBodyMetric(10_000))?.id).toBe('newest')
  })

  it('does not treat a future-dated metric as the latest', async () => {
    await atomicDb.bodyMetrics.put(buildBodyMetricRecord({ loggedAt: 1_000, bodyweightKg: 80 }, 'today'))
    await atomicDb.bodyMetrics.put(buildBodyMetricRecord({ loggedAt: 99_000, bodyweightKg: 95 }, 'future'))

    // A mistyped date must not become the weight every est-1RM is scored against.
    expect((await latestBodyMetric(10_000))?.id).toBe('today')
  })

  it('lists feedback newest first and clears it by exercise', async () => {
    /*
     * The clock is driven explicitly because `saveExerciseFeedback` stamps `updatedAt` from
     * `Date.now()` and takes no clock argument. Two saves in the same millisecond leave the order
     * undetermined, so a test written without this would be asserting whichever order the map
     * happened to yield - green today, red on a machine that runs it a fraction slower.
     */
    vi.useFakeTimers()
    try {
      vi.setSystemTime(1_000)
      await saveExerciseFeedback('bench', { rating: 4 })
      vi.setSystemTime(2_000)
      await saveExerciseFeedback('squat', { rating: 5 })

      expect((await listExerciseFeedback()).map((row) => row.exerciseId)).toEqual(['squat', 'bench'])

      await clearExerciseFeedback('squat')
      expect((await listExerciseFeedback()).map((row) => row.exerciseId)).toEqual(['bench'])
    } finally {
      vi.useRealTimers()
    }
  })

  it('merges partial feedback patches inside one read-write transaction', async () => {
    await saveExerciseFeedback('bench', { rating: 4, recommendation: 'more', restSeconds: 120 })
    atomicDb.transactionTables.length = 0

    const updated = await saveExerciseFeedback('bench', { recommendation: 'less' })

    expect(updated).toMatchObject({
      exerciseId: 'bench',
      rating: 4,
      recommendation: 'less',
      restSeconds: 120,
    })
    expect(atomicTransactionTables()).toEqual(['exerciseFeedback'])
  })

  /*
   * DELIBERATELY NOT TESTED: `clearExerciseFeedback`'s blank-id guard.
   *
   * A test was written for it and removed after mutation showed it could not fail. Deleting the id
   * built from an empty string cannot collide with a real row, and `saveExerciseFeedback` throws on
   * a blank id, so no row keyed that way is reachable in the first place. The guard is harmless, but
   * a green test that stays green when it is removed advertises protection that is not there.
   */
})

describe('gym profile persistence boundaries', () => {
  beforeEach(() => {
    atomicDb.reset()
  })

  it('applies a profile and its equipment into the plan in one transaction', async () => {
    const { profile, equipment } = buildGymProfileRecords({
      name: 'Commercial gym',
      bodyweightOnly: false,
      equipment: ['barbell', 'machine'],
      loadingIncrementKg: 2.5,
      availableWeightsKg: [20, 40],
      dumbbellWeightsKg: [10, 20],
      kettlebellWeightsKg: [16],
      cableWeightsKg: [15],
      machineWeightsKg: [30],
      bandResistanceKg: [5],
      barWeightKg: 20,
      availablePlatesKg: [20, 10],
    })
    await atomicDb.gymProfiles.put(profile)
    await atomicDb.gymEquipment.bulkPut(equipment)
    await atomicDb.planConfig.put({ ...DEFAULT_PLAN, activeGymProfileId: null, equipment: [] })
    atomicDb.transactionTables.length = 0

    await applyGymProfile(profile.id)

    expect(atomicTransactionTables()).toEqual(['gymProfiles', 'gymEquipment', 'planConfig'])
    expect(await atomicDb.planConfig.get('singleton')).toMatchObject({
      activeGymProfileId: profile.id,
      equipment: ['barbell', 'machine'],
      loadingIncrementKg: 2.5,
      machineStationProfiles: [],
    })
  })

  it('saves the source plan, profile records, and active pointer atomically', async () => {
    await atomicDb.planConfig.put({
      ...DEFAULT_PLAN,
      bodyweightOnly: true,
      equipment: ['dumbbell'],
      loadingIncrementKg: 1.25,
      availableWeightsKg: [12.5, 25],
    })
    atomicDb.transactionTables.length = 0

    const profileId = await savePlanAsGymProfile('Home gym')

    expect(atomicTransactionTables()).toEqual(['gymProfiles', 'gymEquipment', 'planConfig'])
    expect(await atomicDb.gymProfiles.get(profileId)).toMatchObject({
      name: 'Home gym',
      bodyweightOnly: true,
      loadingIncrementKg: 1.25,
      availableWeightsKg: [12.5, 25],
    })
    expect(await atomicDb.gymEquipment.where({ gymProfileId: profileId }).toArray()).toEqual([])
    expect(await atomicDb.planConfig.get('singleton')).toMatchObject({ activeGymProfileId: profileId })
  })

  it('rolls back a fresh profile graph when equipment insertion fails', async () => {
    const sourcePlan = { ...DEFAULT_PLAN, bodyweightOnly: false, equipment: ['dumbbell'] }
    await atomicDb.planConfig.put(sourcePlan)
    atomicDb.failNext('gymEquipment', 'bulkAdd')

    await expect(savePlanAsGymProfile('Broken profile')).rejects.toThrow(
      /injected gymEquipment\.bulkAdd failure/i,
    )

    expect(await atomicDb.gymProfiles.toArray()).toEqual([])
    expect(await atomicDb.gymEquipment.toArray()).toEqual([])
    expect(await atomicDb.planConfig.get('singleton')).toEqual(sourcePlan)
    expect(atomicTransactionTables()).toEqual(['gymProfiles', 'gymEquipment', 'planConfig'])
  })

  it('rejects a fresh profile id collision without replacing the existing profile', async () => {
    const sourcePlan = { ...DEFAULT_PLAN, bodyweightOnly: true, equipment: [] }
    const existing = { id: 'gp-profile-collision', name: 'Keep this profile' }
    await atomicDb.planConfig.put(sourcePlan)
    await atomicDb.gymProfiles.put(existing)
    idControl.make = (prefix) => prefix === 'gp' ? existing.id : `${prefix}_fresh`

    await expect(savePlanAsGymProfile('Colliding profile')).rejects.toThrow(/already exists/i)
    expect(await atomicDb.gymProfiles.toArray()).toEqual([existing])
    expect(await atomicDb.planConfig.get('singleton')).toEqual(sourcePlan)
  })

  it('reads profile summaries and equipment in one read-only transaction', async () => {
    const { profile, equipment } = buildGymProfileRecords({
      name: 'Home gym',
      bodyweightOnly: false,
      equipment: ['dumbbell'],
      loadingIncrementKg: 1.25,
      availableWeightsKg: [12.5],
      dumbbellWeightsKg: [12.5],
      kettlebellWeightsKg: [],
      cableWeightsKg: [],
      machineWeightsKg: [],
      bandResistanceKg: [],
      barWeightKg: 20,
      availablePlatesKg: [10],
    })
    await atomicDb.gymProfiles.put(profile)
    await atomicDb.gymEquipment.bulkPut(equipment)
    atomicDb.transactionTables.length = 0

    const summaries = await listGymProfileSummaries()

    expect(atomicTransactionTables()).toEqual(['gymProfiles', 'gymEquipment'])
    expect(summaries[0]).toMatchObject({
      profile: { id: profile.id, name: 'Home gym' },
      equipment: ['dumbbell'],
    })
  })
})

/*
 * The remaining untested exports found by the name scan in task 508.
 *
 * A revision number decides whether a program's generated workouts are still current, so a
 * normalizer that quietly accepts junk lets a stale session be handed to the lifter as though it
 * had just been planned. Legacy rows predate the field entirely, which is why "absent" has to mean
 * revision zero rather than `undefined` leaking to callers.
 */
describe('program revision helpers', () => {
  it('treats anything that is not a finite number as revision zero', () => {
    expect(normalizeProgramRevision(undefined)).toBe(0)
    expect(normalizeProgramRevision(null)).toBe(0)
    expect(normalizeProgramRevision(Number.NaN)).toBe(0)
    expect(normalizeProgramRevision(Number.POSITIVE_INFINITY)).toBe(0)
    // A stored row can carry a string if it was hand-edited or restored from a loose backup.
    expect(normalizeProgramRevision('3' as unknown as number)).toBe(0)
  })

  it('never returns a negative revision', () => {
    // Clamped, not rejected: a negative revision would compare as older than every real one.
    expect(normalizeProgramRevision(-1)).toBe(0)
    expect(normalizeProgramRevision(-99)).toBe(0)
    expect(normalizeProgramRevision(0)).toBe(0)
  })

  it('rounds a fractional revision, asserted from both sides of the boundary', () => {
    expect(normalizeProgramRevision(0.4)).toBe(0)
    expect(normalizeProgramRevision(0.5)).toBe(1)
    expect(normalizeProgramRevision(2.49)).toBe(2)
    expect(normalizeProgramRevision(2.5)).toBe(3)
  })

  it('passes a whole revision through unchanged', () => {
    expect(normalizeProgramRevision(7)).toBe(7)
  })

  it('reports a program that has never been revised as revision zero', () => {
    expect(programRevisionOf({ revision: undefined } as Pick<Program, 'revision'>)).toBe(0)
    expect(programRevisionOf({ revision: 4 } as Pick<Program, 'revision'>)).toBe(4)
  })
})
