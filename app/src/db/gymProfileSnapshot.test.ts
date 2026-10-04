// @vitest-environment node

import 'fake-indexeddb/auto'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { db } from './db'
import { hydrateCustomExercises } from './content'
import { buildGymProfileRecords, createGeneratedProgram } from './operations'
import { DEFAULT_PLAN } from './db'

describe('gym profile source snapshots', () => {
  beforeEach(async () => {
    await db.delete()
    await db.open()
  })

  afterEach(async () => {
    vi.restoreAllMocks()
    await db.delete()
    hydrateCustomExercises([])
  })

  it('captures a selected profile and its equipment in one read-only transaction', async () => {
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
    await db.gymProfiles.put(profile)
    await db.gymEquipment.bulkPut(equipment)
    await db.planConfig.put({
      ...DEFAULT_PLAN,
      workoutsPerWeek: 1,
      scheduleDays: [1],
      sessionDurationMin: 60,
      activeGymProfileId: null,
    })

    const transaction = vi.spyOn(db.core, 'transaction')
    const programId = await createGeneratedProgram({
      name: 'Profile-backed program',
      cycleCount: 1,
      workoutsPerWeek: 1,
      scheduleDays: [1],
      sessionDurationMin: 60,
      trainingSplit: 'full_body',
      goal: 'build_muscle',
      gymProfileId: profile.id,
    })

    expect(transaction.mock.calls.some(([stores, mode]) =>
      mode === 'readonly' &&
      stores.includes('gymProfiles') &&
      stores.includes('gymEquipment'),
    )).toBe(true)
    expect(await db.programs.get(programId)).toMatchObject({ gymProfileId: profile.id })
  })
})
