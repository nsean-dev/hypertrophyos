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

    async clear(): Promise<void> {
      this.rows.clear()
    }
  }

  class MockDexie {
    static async exists(): Promise<boolean> {
      return false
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

    constructor(_name: string) {
      return new Proxy(this, {
        set: (target, property, value, receiver) => {
          if (value === undefined && property in target) return true
          return Reflect.set(target, property, value, receiver)
        },
        defineProperty: (target, property, descriptor) => {
          if (descriptor.value === undefined && property in target) return true
          return Reflect.defineProperty(target, property, descriptor)
        },
      })
    }

    version(_version: number): { stores: (_schema: Record<string, string>) => void } {
      return { stores: () => undefined }
    }
  }

  return { MockDexie }
})

vi.mock('dexie', () => ({ default: MockDexie }))

import { db, DEFAULT_PLAN, DEFAULT_SETTINGS, getPlanConfig, getSettings } from './db'
import type { PlanConfig, Settings } from '../types'

describe('early database schema upgrades', () => {
  beforeEach(async () => {
    vi.restoreAllMocks()
    await db.settings.clear()
    await db.planConfig.clear()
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
  })

  it('seeds the default plan once, then reads the persisted singleton', async () => {
    const put = vi.spyOn(db.planConfig, 'put')

    await expect(getPlanConfig()).resolves.toEqual(DEFAULT_PLAN)
    await expect(getPlanConfig()).resolves.toEqual(DEFAULT_PLAN)

    expect(put).toHaveBeenCalledTimes(1)
    expect(put).toHaveBeenCalledWith(DEFAULT_PLAN)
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
