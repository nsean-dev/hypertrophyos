import { beforeEach,describe,expect,it,vi } from 'vitest'

const { atomicDb, idControl } = await vi.hoisted(() => import('./testing/memoryDb'))

vi.mock('../db', async () =>
  (await import('./testing/memoryDb')).mockDbModule(await vi.importActual<typeof import('../db')>('../db')),
)

beforeEach(() => {
  idControl.make = null
})

import {
buildGymProfileRecords,applyGymProfile,listGymProfileSummaries,savePlanAsGymProfile
} from '../operations'
import { DEFAULT_PLAN } from '../db'
import { idGen,atomicTransactionTables } from './testing/fixtures'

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
