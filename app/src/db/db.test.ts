// @vitest-environment node

import { beforeEach, describe, expect, it, vi } from 'vitest'

const { MockDexie } = vi.hoisted(() => {
  class MockTable<T extends { id: string }> {
    private readonly rows = new Map<string, T>()

    async get(id: string): Promise<T | undefined> {
      return this.rows.get(id)
    }

    async put(row: T): Promise<string> {
      this.rows.set(row.id, row)
      return row.id
    }

    async bulkPut(rows: T[]): Promise<void> {
      for (const row of rows) await this.put(row)
    }

    async toArray(): Promise<T[]> {
      return [...this.rows.values()]
    }

    async count(): Promise<number> {
      return this.rows.size
    }

    async clear(): Promise<void> {
      this.rows.clear()
    }
  }

  class MockDexie {
    static readonly databases = new Map<string, MockDexie>()

    static async exists(name: string): Promise<boolean> {
      return MockDexie.databases.has(name)
    }

    workouts = new MockTable()
    workoutExercises = new MockTable()
    exerciseSets = new MockTable()
    settings = new MockTable()
    planConfig = new MockTable()
    bodyMetrics = new MockTable()
    progressPhotos = new MockTable()
    gymProfiles = new MockTable()
    gymEquipment = new MockTable()
    programs = new MockTable()
    workoutTemplates = new MockTable()
    templateExercises = new MockTable()
    programCycleOverrides = new MockTable()
    exerciseFeedback = new MockTable()
    customExercises = new MockTable()

    constructor(name: string) {
      const existing = MockDexie.databases.get(name)
      if (existing) return existing

      const database = new Proxy(this, {
        set: (target, property, value, receiver) => {
          if (value === undefined && property in target) return true
          return Reflect.set(target, property, value, receiver)
        },
        defineProperty: (target, property, descriptor) => {
          if (descriptor.value === undefined && property in target) return true
          return Reflect.defineProperty(target, property, descriptor)
        },
      })
      MockDexie.databases.set(name, database)
      return database
    }

    private tableList(): MockTable<{ id: string }>[] {
      return [
        this.workouts,
        this.workoutExercises,
        this.exerciseSets,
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

    static async clearAll(): Promise<void> {
      for (const database of MockDexie.databases.values()) {
        await Promise.all(database.tableList().map((table) => table.clear()))
      }
    }

    async transaction<T>(_mode: string, _tables: unknown, scope: () => Promise<T>): Promise<T> {
      return scope()
    }

    close(): void {
      // The in-memory test double has no open connection to close.
    }

    version(_version: number): { stores: (_schema: Record<string, string>) => void } {
      return { stores: () => undefined }
    }
  }

  return { MockDexie }
})

vi.mock('dexie', () => ({ default: MockDexie }))

import {
  db,
  DEFAULT_PLAN,
  DEFAULT_SETTINGS,
  getPlanConfig,
  getSettings,
  migrateLegacyDatabase,
} from './db'
import type { PlanConfig, Settings } from '../types'

describe('early database schema upgrades', () => {
  beforeEach(async () => {
    vi.restoreAllMocks()
    await MockDexie.clearAll()
  })

  it('reads a v1-shaped settings row after the newer onboarding field was added', async () => {
    const legacySettings = {
      id: 'singleton',
      units: 'lb',
      defaultRestSeconds: 120,
      bodyweightKg: 82.4,
    } as unknown as Settings

    await db.settings.put(legacySettings)

    await expect(getSettings()).resolves.toEqual({
      ...legacySettings,
      onboardingCompletedAt: null,
    })
  })

  it('reads a v2-shaped plan row after later plan fields were added', async () => {
    const legacyPlan = {
      id: 'singleton',
      workoutsPerWeek: 3,
      sessionDurationMin: 60,
      experience: 'beginner',
      trainingSplit: 'upper_lower',
      goal: 'strength',
      exerciseVariability: 'consistent',
      focusExercisesEnabled: false,
      warmupSetsEnabled: false,
      circuitsSupersetsEnabled: true,
      equipment: ['barbell'],
      bodyweightOnly: false,
    } as unknown as PlanConfig

    await db.planConfig.put(legacyPlan)

    await expect(getPlanConfig()).resolves.toEqual({
      ...DEFAULT_PLAN,
      ...legacyPlan,
    })
  })

  it('seeds default settings once, then reads the persisted singleton', async () => {
    const put = vi.spyOn(db.settings, 'put')

    await expect(getSettings()).resolves.toEqual(DEFAULT_SETTINGS)
    await expect(getSettings()).resolves.toEqual(DEFAULT_SETTINGS)

    expect(put).toHaveBeenCalledTimes(1)
    expect(put).toHaveBeenCalledWith(DEFAULT_SETTINGS)
    await expect(db.settings.get('singleton')).resolves.toEqual(DEFAULT_SETTINGS)
  })

  it('seeds the default plan once, then reads the persisted singleton', async () => {
    const put = vi.spyOn(db.planConfig, 'put')

    await expect(getPlanConfig()).resolves.toEqual(DEFAULT_PLAN)
    await expect(getPlanConfig()).resolves.toEqual(DEFAULT_PLAN)

    expect(put).toHaveBeenCalledTimes(1)
    expect(put).toHaveBeenCalledWith(DEFAULT_PLAN)
    await expect(db.planConfig.get('singleton')).resolves.toEqual(DEFAULT_PLAN)
  })

  it('preserves an existing settings singleton instead of reseeding defaults', async () => {
    const persistedSettings: Settings = {
      ...DEFAULT_SETTINGS,
      units: 'lb',
      bodyweightKg: 92.4,
      onboardingCompletedAt: 123,
    }
    await db.settings.put(persistedSettings)
    const put = vi.spyOn(db.settings, 'put')

    await expect(getSettings()).resolves.toEqual(persistedSettings)

    expect(put).not.toHaveBeenCalled()
    await expect(db.settings.get('singleton')).resolves.toEqual(persistedSettings)
  })

  it('preserves an existing plan singleton instead of reseeding defaults', async () => {
    const persistedPlan: PlanConfig = {
      ...DEFAULT_PLAN,
      workoutsPerWeek: 3,
      focusExerciseIds: ['bench'],
    }
    await db.planConfig.put(persistedPlan)
    const put = vi.spyOn(db.planConfig, 'put')

    await expect(getPlanConfig()).resolves.toEqual(persistedPlan)

    expect(put).not.toHaveBeenCalled()
    await expect(db.planConfig.get('singleton')).resolves.toEqual(persistedPlan)
  })

  it('normalizes malformed optional plan arrays without throwing', async () => {
    const malformedPlan = {
      ...DEFAULT_PLAN,
      scheduleDays: [6, 'bad', 1.4, 7, -1, 2.2, 1],
      focusMuscleTargets: [null, 'bad', { muscleGroupId: 15, points: 1 }],
      deprioritizedMuscleGroupIds: [0, 15, Number.NaN, 'bad'],
      limitationTags: ['avoid_impact', 'unknown', null],
      equipment: null,
      availableWeightsKg: [20, 20, 0, -1, 1001, Number.NaN, '40'],
      dumbbellWeightsKg: null,
      kettlebellWeightsKg: 'bad',
      cableWeightsKg: [],
      machineWeightsKg: { bad: true },
      bandResistanceKg: [Number.POSITIVE_INFINITY],
      machineStationProfiles: null,
      availablePlatesKg: ['bad', 0],
    } as unknown as PlanConfig

    await db.planConfig.put(malformedPlan)

    await expect(getPlanConfig()).resolves.toMatchObject({
      scheduleDays: [1, 2, 6],
      focusMuscleTargets: [],
      deprioritizedMuscleGroupIds: [],
      limitationTags: ['avoid_impact'],
      equipment: [],
      availableWeightsKg: [20],
      dumbbellWeightsKg: [],
      kettlebellWeightsKg: [],
      cableWeightsKg: [],
      machineWeightsKg: [],
      bandResistanceKg: [],
      machineStationProfiles: [],
      availablePlatesKg: DEFAULT_PLAN.availablePlatesKg,
    })
  })

  it('bounds focus muscle points, deprioritized muscles, and focus exercises', async () => {
    await db.planConfig.put({
      ...DEFAULT_PLAN,
      focusMuscleTargets: [
        { muscleGroupId: 3, points: 2 },
        { muscleGroupId: 1, points: 2 },
        { muscleGroupId: 2, points: 2 },
        { muscleGroupId: 15, points: 1 },
      ],
      deprioritizedMuscleGroupIds: [1, 2, 3, 4, 5, 6],
      focusExerciseIds: [' first ', 'second', 'third', 'fourth'],
    })

    await expect(getPlanConfig()).resolves.toMatchObject({
      focusMuscleTargets: [
        { muscleGroupId: 1, points: 2 },
        { muscleGroupId: 2, points: 1 },
        { muscleGroupId: 3, points: 2 },
      ],
      deprioritizedMuscleGroupIds: [4, 5],
      focusExerciseIds: ['first', 'second', 'third'],
    })
  })

  it('migrates legacy rows once and returns the same promise on repeat calls', async () => {
    const legacy = new MockDexie('workout-app')
    const legacySettings = {
      id: 'singleton',
      units: 'lb',
      defaultRestSeconds: 120,
      bodyweightKg: 82.4,
    } as unknown as Settings
    const legacyPlan = {
      ...DEFAULT_PLAN,
      id: 'singleton',
      workoutsPerWeek: 3,
      focusExerciseIds: [' legacy-bench '],
    }
    const legacyWorkout = { id: 'legacy-workout' }

    await legacy.settings.put(legacySettings)
    await legacy.planConfig.put(legacyPlan)
    await legacy.workouts.put(legacyWorkout)

    const settingsBulkPut = vi.spyOn(db.settings, 'bulkPut')
    const planBulkPut = vi.spyOn(db.planConfig, 'bulkPut')
    const workoutsBulkPut = vi.spyOn(db.workouts, 'bulkPut')

    const firstMigration = migrateLegacyDatabase()
    expect(migrateLegacyDatabase()).toBe(firstMigration)

    await firstMigration
    await migrateLegacyDatabase()

    expect(settingsBulkPut).toHaveBeenCalledTimes(1)
    expect(planBulkPut).toHaveBeenCalledTimes(1)
    expect(workoutsBulkPut).toHaveBeenCalledTimes(1)
    await expect(db.settings.count()).resolves.toBe(1)
    await expect(db.planConfig.count()).resolves.toBe(1)
    await expect(db.workouts.count()).resolves.toBe(1)
    await expect(getSettings()).resolves.toEqual({
      ...DEFAULT_SETTINGS,
      ...legacySettings,
      onboardingCompletedAt: null,
    })
    await expect(getPlanConfig()).resolves.toMatchObject({
      workoutsPerWeek: 3,
      focusExerciseIds: ['legacy-bench'],
    })
  })

  it('clamps focus exercise ids to unique non-empty values and three selections', async () => {
    await db.planConfig.put({
      ...DEFAULT_PLAN,
      focusExerciseIds: [' first ', 'first', '', 'second', 'third', 'fourth'],
    })

    await expect(getPlanConfig()).resolves.toMatchObject({
      focusExerciseIds: ['first', 'second', 'third'],
    })
  })
})
