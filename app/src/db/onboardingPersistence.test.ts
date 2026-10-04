// @vitest-environment node

import 'fake-indexeddb/auto'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  completeOnboarding,
  db,
  DEFAULT_PLAN,
  DEFAULT_SETTINGS,
  getPlanConfig,
  getSettings,
} from './db'
import { standardBarbellEquipmentKg } from '../lib/plates'

describe('first-run persistence with real Dexie transactions', () => {
  beforeEach(async () => {
    await db.delete()
    await db.open()
  })

  afterEach(async () => {
    vi.restoreAllMocks()
    await db.delete()
  })

  it('keeps setup incomplete and rolls the plan back when saving settings fails', async () => {
    await db.planConfig.put({ ...DEFAULT_PLAN, warmupSetsEnabled: false })
    await db.settings.put({ ...DEFAULT_SETTINGS, defaultRestSeconds: 150 })
    const priorPlan = await db.planConfig.get('singleton')
    const priorSettings = await db.settings.get('singleton')
    vi.spyOn(db.settings, 'put').mockRejectedValueOnce(new Error('Storage refused settings'))

    await expect(completeOnboarding(
      { goal: 'strength', workoutsPerWeek: 3 },
      { units: 'lb', bodyweightKg: 85 },
    )).rejects.toThrow('Storage refused settings')

    await expect(db.planConfig.get('singleton')).resolves.toEqual(priorPlan)
    await expect(db.settings.get('singleton')).resolves.toEqual(priorSettings)

    await completeOnboarding(
      { goal: 'strength', workoutsPerWeek: 3 },
      { units: 'lb', bodyweightKg: 85 },
    )
    await expect(getPlanConfig()).resolves.toMatchObject({
      goal: 'strength', workoutsPerWeek: 3, warmupSetsEnabled: false,
    })
    await expect(getSettings()).resolves.toMatchObject({
      units: 'lb', bodyweightKg: 85, defaultRestSeconds: 150,
      onboardingCompletedAt: expect.any(Number),
    })
  })
  it('gives a pounds lifter standard lb plates, and survives the plan clamp unchanged', async () => {
    await completeOnboarding({ workoutsPerWeek: 4 }, { units: 'lb', bodyweightKg: 80 })
    const plan = await getPlanConfig()
    expect(plan).toMatchObject(standardBarbellEquipmentKg('lb'))
  })

  it('keeps kg defaults for a kilogram lifter', async () => {
    await completeOnboarding({ workoutsPerWeek: 4 }, { units: 'kg', bodyweightKg: 80 })
    expect(await getPlanConfig()).toMatchObject(standardBarbellEquipmentKg('kg'))
  })

  it('never overwrites a barbell setup the lifter already changed (e.g. restored from backup)', async () => {
    await db.planConfig.put({ ...DEFAULT_PLAN, barWeightKg: 15, availablePlatesKg: [20, 10, 5] })
    await completeOnboarding({ workoutsPerWeek: 4 }, { units: 'lb', bodyweightKg: 80 })
    expect(await getPlanConfig()).toMatchObject({ barWeightKg: 15, availablePlatesKg: [20, 10, 5] })
  })
})
