import { describe, expect, it } from 'vitest'
import {
  MAX_MACHINE_EXERCISES_PER_STATION,
  MAX_MACHINE_STATION_PROFILES,
  machineStationForExercise,
  normalizeMachineStationProfiles,
} from './machineStations'

describe('machine station profiles', () => {
  it('normalizes ids, names, loads, increments, and duplicate exercise mappings', () => {
    const profiles = normalizeMachineStationProfiles([
      {
        id: '  leg-press  ',
        name: '  Leg Press  ',
        exerciseIds: ['machine-leg-press', 'machine-leg-press', ' machine-hack-squat '],
        availableWeightsKg: [40, 20, 40, -5, 1001, 30.1234],
        loadingIncrementKg: 0.1,
      },
      {
        id: 'leg-press',
        name: '',
        exerciseIds: ['machine-leg-press', 'machine-row'],
        availableWeightsKg: [10],
        loadingIncrementKg: 3.3333,
      },
    ])

    expect(profiles).toEqual([
      {
        id: 'leg-press',
        name: 'Leg Press',
        exerciseIds: ['machine-leg-press', 'machine-hack-squat'],
        availableWeightsKg: [20, 30.123, 40],
        loadingIncrementKg: 0.25,
      },
      {
        id: 'leg-press_2',
        name: 'Machine 2',
        exerciseIds: ['machine-row'],
        availableWeightsKg: [10],
        loadingIncrementKg: 3.333,
      },
    ])
  })

  it('drops empty stations and finds the first matching station', () => {
    const profiles = normalizeMachineStationProfiles([
      { id: 'empty', name: 'Unused', exerciseIds: [] },
      { id: 'row', name: 'Row', exerciseIds: ['machine-row'] },
    ])

    expect(profiles).toHaveLength(1)
    expect(machineStationForExercise(profiles, 'machine-row')?.name).toBe('Row')
    expect(machineStationForExercise(profiles, 'machine-press')).toBeNull()
  })
})

/*
 * The two caps below are SILENT truncations - a 13th station and a 21st exercise are dropped with
 * no error and nothing shown to the user. That is a deliberate bound, but an untested one: nothing
 * pinned either number, so a change to the slice would have gone unnoticed. Both are expressed
 * through the exported constants so tuning the cap moves the test with it.
 */
describe('machine station bounds and malformed input', () => {
  it('keeps at most MAX_MACHINE_STATION_PROFILES stations', () => {
    const overCap = Array.from({ length: MAX_MACHINE_STATION_PROFILES + 1 }, (_unused, index) => ({
      id: `station-${index}`,
      name: `Station ${index}`,
      exerciseIds: [`exercise-${index}`],
    }))

    const profiles = normalizeMachineStationProfiles(overCap)

    expect(profiles).toHaveLength(MAX_MACHINE_STATION_PROFILES)
    // The cap keeps the FIRST stations, so the one past the edge is the one that disappears.
    expect(profiles.at(-1)?.id).toBe(`station-${MAX_MACHINE_STATION_PROFILES - 1}`)
    expect(profiles.some((profile) => profile.id === `station-${MAX_MACHINE_STATION_PROFILES}`)).toBe(false)
  })

  it('keeps at most MAX_MACHINE_EXERCISES_PER_STATION exercises on one station', () => {
    const ids = Array.from({ length: MAX_MACHINE_EXERCISES_PER_STATION + 1 }, (_unused, index) => `exercise-${index}`)

    const [station] = normalizeMachineStationProfiles([{ id: 'cable', name: 'Cable', exerciseIds: ids }])

    expect(station.exerciseIds).toHaveLength(MAX_MACHINE_EXERCISES_PER_STATION)
    expect(station.exerciseIds).not.toContain(`exercise-${MAX_MACHINE_EXERCISES_PER_STATION}`)
  })

  it('truncates an overlong station name instead of storing it whole', () => {
    const [station] = normalizeMachineStationProfiles([
      { id: 'long', name: 'M'.repeat(200), exerciseIds: ['exercise-1'] },
    ])

    expect(station.name).toHaveLength(80)
  })

  it('skips malformed entries rather than throwing on them', () => {
    const profiles = normalizeMachineStationProfiles([
      null,
      'not an object',
      42,
      ['an', 'array'],
      { id: 'good', name: 'Good', exerciseIds: ['exercise-1'] },
    ])

    expect(profiles).toHaveLength(1)
    expect(profiles[0].id).toBe('good')
  })

  it('returns an empty list for input that is not an array at all', () => {
    expect(normalizeMachineStationProfiles(null)).toEqual([])
    expect(normalizeMachineStationProfiles({ id: 'solo' })).toEqual([])
    expect(normalizeMachineStationProfiles('stations')).toEqual([])
  })

  it('never maps one exercise to two stations, even across the cap boundary', () => {
    const profiles = normalizeMachineStationProfiles([
      { id: 'a', name: 'A', exerciseIds: ['shared', 'only-a'] },
      { id: 'b', name: 'B', exerciseIds: ['shared', 'only-b'] },
    ])

    expect(machineStationForExercise(profiles, 'shared')?.id).toBe('a')
    expect(profiles[1].exerciseIds).toEqual(['only-b'])
  })
})
