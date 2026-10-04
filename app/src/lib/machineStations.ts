import { clamp } from './num'
import type { MachineStationProfile } from '../types'

export const MAX_MACHINE_STATION_PROFILES = 12
export const MAX_MACHINE_EXERCISES_PER_STATION = 20

function roundKg(value: number): number {
  return Math.round(value * 1000) / 1000
}

function finiteNumber(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null
}

function normalizeWeights(value: unknown): number[] {
  if (!Array.isArray(value)) return []
  const seen = new Set<number>()
  for (const item of value) {
    const number = finiteNumber(item)
    if (number == null || number <= 0 || number > 1000) continue
    seen.add(roundKg(number))
  }
  return [...seen].sort((a, b) => a - b)
}

function normalizeExerciseIds(value: unknown): string[] {
  if (!Array.isArray(value)) return []
  return [...new Set(
    value
      .filter((item): item is string => typeof item === 'string')
      .map((item) => item.trim())
      .filter(Boolean),
  )].slice(0, MAX_MACHINE_EXERCISES_PER_STATION)
}

function normalizeIncrement(value: unknown): number | null {
  const number = finiteNumber(value)
  if (number == null || number <= 0) return null
  return clamp(roundKg(number), 0.25, 50)
}

function stationId(value: unknown, index: number, used: Set<string>): string {
  const base = typeof value === 'string' && value.trim() ? value.trim() : `machine_station_${index + 1}`
  let id = base
  let suffix = 2
  while (used.has(id)) {
    id = `${base}_${suffix}`
    suffix += 1
  }
  used.add(id)
  return id
}

/** Normalize additive station metadata and keep an exercise mapped only once. */
export function normalizeMachineStationProfiles(value: unknown): MachineStationProfile[] {
  if (!Array.isArray(value)) return []
  const usedIds = new Set<string>()
  const mappedExerciseIds = new Set<string>()
  const output: MachineStationProfile[] = []

  for (const [index, item] of value.slice(0, MAX_MACHINE_STATION_PROFILES).entries()) {
    if (typeof item !== 'object' || item == null || Array.isArray(item)) continue
    const record = item as Record<string, unknown>
    const exerciseIds = normalizeExerciseIds(record.exerciseIds).filter((id) => {
      if (mappedExerciseIds.has(id)) return false
      mappedExerciseIds.add(id)
      return true
    })
    if (exerciseIds.length === 0) continue
    const rawName = typeof record.name === 'string' ? record.name.trim() : ''
    output.push({
      id: stationId(record.id, index, usedIds),
      name: rawName.slice(0, 80) || `Machine ${output.length + 1}`,
      exerciseIds,
      availableWeightsKg: normalizeWeights(record.availableWeightsKg),
      loadingIncrementKg: normalizeIncrement(record.loadingIncrementKg),
    })
  }

  return output
}

export function machineStationForExercise(
  profiles: readonly MachineStationProfile[] | null | undefined,
  exerciseId: string,
): MachineStationProfile | null {
  return profiles?.find((profile) => profile.exerciseIds.includes(exerciseId)) ?? null
}
