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
})
