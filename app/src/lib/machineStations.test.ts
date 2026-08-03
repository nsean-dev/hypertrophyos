import { describe, expect, it } from 'vitest'
import {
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
