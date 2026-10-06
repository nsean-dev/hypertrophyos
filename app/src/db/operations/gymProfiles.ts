import {
db,
newId,getPlanConfig,DEFAULT_PLAN
} from '../db'
import { clamp } from '../../lib/num'
import { normalizeMachineStationProfiles } from '../../lib/machineStations'
import type {
GymProfile,
GymEquipment,MachineStationProfile
} from '../../types'
import { gymProfilePlanPatch } from './programs'
import type { BuilderOptions } from './templateRecords'

// ---- Gym profiles ----------------------------------------------------------

export interface GymProfileInput {
  name: string
  bodyweightOnly: boolean
  equipment: string[]
  loadingIncrementKg: number
  availableWeightsKg: number[]
  dumbbellWeightsKg: number[]
  kettlebellWeightsKg: number[]
  cableWeightsKg: number[]
  machineWeightsKg: number[]
  bandResistanceKg?: number[]
  machineStationProfiles?: MachineStationProfile[]
  barWeightKg: number
  availablePlatesKg: number[]
}

export interface GymProfileSummary {
  profile: GymProfile
  equipment: string[]
}

function roundKgValue(value: number): number {
  return Math.round(value * 1000) / 1000
}

export function sanitizeWeightList(values: unknown): number[] {
  if (!Array.isArray(values)) return []
  const seen = new Set<number>()
  for (const item of values) {
    const n = typeof item === 'number' && Number.isFinite(item) ? item : null
    if (n == null || n <= 0 || n > 1000) continue
    seen.add(roundKgValue(n))
  }
  return [...seen].sort((a, b) => a - b)
}

export function sanitizeLoadingIncrement(value: unknown): number {
  const n = typeof value === 'number' && Number.isFinite(value) ? value : DEFAULT_PLAN.loadingIncrementKg
  return clamp(roundKgValue(n), 0.25, 50)
}

export function sanitizeBarWeight(value: unknown): number {
  const n = typeof value === 'number' && Number.isFinite(value) ? value : DEFAULT_PLAN.barWeightKg
  return clamp(roundKgValue(n), 1, 100)
}

export function sanitizePlateList(values: unknown): number[] {
  if (!Array.isArray(values)) return DEFAULT_PLAN.availablePlatesKg
  const seen = new Set<number>()
  for (const item of values) {
    const n = typeof item === 'number' && Number.isFinite(item) ? item : null
    if (n == null || n <= 0 || n > 100) continue
    seen.add(roundKgValue(n))
  }
  const out = [...seen].sort((a, b) => b - a)
  return out.length > 0 ? out : DEFAULT_PLAN.availablePlatesKg
}

export function sanitizeEquipmentList(values: unknown): string[] {
  if (!Array.isArray(values)) return []
  return [...new Set(values.map((item) => String(item).trim()).filter(Boolean))].sort()
}

export function buildGymProfileRecords(
  input: GymProfileInput,
  { now = Date.now(), makeId = newId }: BuilderOptions = {},
): { profile: GymProfile; equipment: GymEquipment[] } {
  const profileId = makeId('gp')
  const bodyweightOnly = input.bodyweightOnly === true
  const profile: GymProfile = {
    id: profileId,
    name: input.name.trim() || 'Gym Profile',
    bodyweightOnly,
    loadingIncrementKg: sanitizeLoadingIncrement(input.loadingIncrementKg),
    availableWeightsKg: sanitizeWeightList(input.availableWeightsKg),
    dumbbellWeightsKg: sanitizeWeightList(input.dumbbellWeightsKg),
    kettlebellWeightsKg: sanitizeWeightList(input.kettlebellWeightsKg),
    cableWeightsKg: sanitizeWeightList(input.cableWeightsKg),
    machineWeightsKg: sanitizeWeightList(input.machineWeightsKg),
    bandResistanceKg: sanitizeWeightList(input.bandResistanceKg),
    machineStationProfiles: normalizeMachineStationProfiles(input.machineStationProfiles),
    barWeightKg: sanitizeBarWeight(input.barWeightKg),
    availablePlatesKg: sanitizePlateList(input.availablePlatesKg),
    createdAt: now,
    updatedAt: now,
  }
  const equipment = (bodyweightOnly ? [] : sanitizeEquipmentList(input.equipment)).map((item) => ({
    id: makeId('ge'),
    gymProfileId: profileId,
    equipment: item,
  }))
  return { profile, equipment }
}

export async function listGymProfileSummaries(): Promise<GymProfileSummary[]> {
  return db.transaction('r', db.gymProfiles, db.gymEquipment, async () => {
    const profiles = await db.gymProfiles.orderBy('updatedAt').reverse().toArray()
    if (profiles.length === 0) return []
    const equipmentRows = await db.gymEquipment.toArray()
    const byProfile = new Map<string, string[]>()
    for (const row of equipmentRows) {
      const list = byProfile.get(row.gymProfileId)
      if (list) list.push(row.equipment)
      else byProfile.set(row.gymProfileId, [row.equipment])
    }
    return profiles.map((profile) => ({
      profile: {
        ...profile,
        bandResistanceKg: profile.bandResistanceKg ?? [],
        machineStationProfiles: normalizeMachineStationProfiles(profile.machineStationProfiles),
      },
      equipment: (byProfile.get(profile.id) ?? []).sort(),
    }))
  })
}

export async function savePlanAsGymProfile(name: string): Promise<string> {
  return db.transaction('rw', db.gymProfiles, db.gymEquipment, db.planConfig, async () => {
    const plan = await getPlanConfig()
    const { profile, equipment } = buildGymProfileRecords({
      name,
      bodyweightOnly: plan.bodyweightOnly,
      equipment: plan.equipment,
      loadingIncrementKg: plan.loadingIncrementKg,
      availableWeightsKg: plan.availableWeightsKg,
      dumbbellWeightsKg: plan.dumbbellWeightsKg,
      kettlebellWeightsKg: plan.kettlebellWeightsKg,
      cableWeightsKg: plan.cableWeightsKg,
      machineWeightsKg: plan.machineWeightsKg,
      bandResistanceKg: plan.bandResistanceKg,
      machineStationProfiles: plan.machineStationProfiles,
      barWeightKg: plan.barWeightKg,
      availablePlatesKg: plan.availablePlatesKg,
    })
    await db.gymProfiles.add(profile)
    if (equipment.length > 0) await db.gymEquipment.bulkAdd(equipment)
    const current = await getPlanConfig()
    await db.planConfig.put({ ...current, activeGymProfileId: profile.id })
    return profile.id
  })
}

export async function applyGymProfile(profileId: string): Promise<void> {
  await db.transaction('rw', db.gymProfiles, db.gymEquipment, db.planConfig, async () => {
    const profile = await db.gymProfiles.get(profileId)
    if (!profile) throw new Error('Gym profile not found.')
    const equipment = await db.gymEquipment.where('gymProfileId').equals(profileId).sortBy('equipment')
    const current = await getPlanConfig()
    await db.planConfig.put({ ...current, ...gymProfilePlanPatch(profile, equipment), id: 'singleton' })
  })
}

/** Check a program's parent inside the caller's gym/program write transaction. */
export async function assertGymProfileExists(profileId: string | null | undefined): Promise<void> {
  if (profileId != null && !(await db.gymProfiles.get(profileId))) {
    throw new Error('Gym profile not found.')
  }
}

export async function deleteGymProfile(profileId: string): Promise<void> {
  await db.transaction('rw', db.gymProfiles, db.gymEquipment, db.planConfig, db.programs, async () => {
    await db.gymEquipment.where({ gymProfileId: profileId }).delete()
    await db.gymProfiles.delete(profileId)
    const linkedPrograms = (await db.programs.toArray()).filter((program) => program.gymProfileId === profileId)
    if (linkedPrograms.length > 0) {
      const updatedAt = Date.now()
      await db.programs.bulkPut(linkedPrograms.map((program) => ({ ...program, gymProfileId: null, updatedAt })))
    }
    const current = await getPlanConfig()
    if (current.activeGymProfileId === profileId) {
      await db.planConfig.put({ ...current, activeGymProfileId: null })
    }
  })
}
